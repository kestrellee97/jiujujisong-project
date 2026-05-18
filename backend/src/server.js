// V2 重构主体收官（M3-M8）。server.js 只承载基础设施 wiring。
// 详细迁移记录见 docs/refactor/M3-M8-execution-log.md。
import { createServer } from "node:http";
import cors from "cors";
import express from "express";
import { analyzeWechatOpenApiSecurityStatus } from "./utils/wechat-open-api-security.js";
import { resolveActor } from "./middlewares/auth.js";
import { createTraceMiddleware } from "./middlewares/trace.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { registerRoutes } from "./routes/index.js";
import { attachRealtimeServer } from "./realtime/ws-server.js";
import { logInfo, logWarn } from "./utils/logger.js";
import { ensureOrderStateTransition, setOrderStatusTransitionGuard, runOrderTimeoutSweep } from "./services/order/state-machine.service.js";
import { runDispatchTimeoutReassignSweep } from "./services/order/fulfillment.service.js";
import { runRefundReconcileSweep } from "./services/aftersale/refund.service.js";
import { runAfterSaleSlaSweep } from "./services/aftersale/sla.service.js";
import { runOpsMonitorSweep } from "./services/ops/monitor.service.js";
import { startOrderTimeoutSweeper } from "./jobs/order-timeout.sweeper.js";
import { startDispatchReassignSweeper } from "./jobs/dispatch-reassign.sweeper.js";
import { startRefundReconcileSweeper } from "./jobs/refund-reconcile.sweeper.js";
import { startAfterSaleSlaSweeper } from "./jobs/aftersale-sla.sweeper.js";
import { startOpsMonitorSweeper } from "./jobs/ops-monitor.sweeper.js";
import { DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS, DISPATCH_WAITING_TIMEOUT_MINUTES } from "./config/constants.js";

// post-v2 #23: setMaxListeners(64) 保留 —— 5 个 sweeper + ws-server + cors + express +
// trace middleware + bootstrap signal handlers 接近默认 10 上限。审计后保留 64 防御性配置；
// 后续可写 listener leak 检测脚本（依赖运行时观察，非静态可改）
if (process.getMaxListeners() < 64) process.setMaxListeners(64);
const app = express();
const port = process.env.PORT || 3100;

setOrderStatusTransitionGuard(({ order, toStatus, context }) =>
  ensureOrderStateTransition({ order, toStatus, context })
);
// post-v2 #2: CORS allowlist。prod 必须显式 ALLOWED_ORIGINS；dev 不设默认放开。
const corsOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
  : (process.env.NODE_ENV === "production" ? false : true);
app.use(cors({ origin: corsOrigins, credentials: true }));
// post-v2 #26: json body 显式 limit（默认 200kb）。aftersale attachments 路径单独放宽（见 routes/aftersale.routes.js）。
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || "200kb";
app.use(express.json({ limit: JSON_BODY_LIMIT, verify: (req, _res, buf) => { req.rawBody = buf?.toString("utf8") || ""; } }));
app.use(createTraceMiddleware({ resolveActor }));
registerRoutes(app);
app.use(errorHandler);

const server = createServer(app);
attachRealtimeServer(server);

server.listen(port, () => {
  const sec = analyzeWechatOpenApiSecurityStatus();
  logInfo("server.started", { port: Number(port), baseUrl: `http://127.0.0.1:${port}` });
  (sec.ready ? logInfo : logWarn)(
    sec.ready ? "wechat.open_api_security.ready" : "wechat.open_api_security.not_ready",
    {
      aesKeyIdConfigured: sec.aes256.keyIdConfigured,
      aesConfigured: sec.aes256.configured, aesLengthOk: sec.aes256.lengthOk,
      rsaKeyIdConfigured: sec.rsaPublicKey.keyIdConfigured,
      rsaPemExists: sec.rsaPublicKey.fileExists, rsaPemValid: sec.rsaPublicKey.pemValid,
      rsaPemPath: sec.rsaPublicKey.path
    }
  );
});

const envSec = (key, def) => Math.max(1, Number(process.env[key] || def)) * 1000;

// post-v2 #21: 5 个 sweeper 启动加 jitter，避免 cold start 后第一波同时触发
const sweeperStops = [];
function startWithJitter(name, startFn, args) {
  const intervalMs = Number(args.intervalMs || 0);
  const delay = Math.floor(Math.random() * (intervalMs || 1000));
  setTimeout(() => {
    const handle = startFn(args);
    // sweeper start* 函数返回 setInterval handle；wrap 成 clearInterval thunk
    if (handle) sweeperStops.push({ name, stop: () => clearInterval(handle) });
  }, delay);
}
startWithJitter("order-timeout", startOrderTimeoutSweeper, { runFn: runOrderTimeoutSweep });
startWithJitter("dispatch-reassign", startDispatchReassignSweeper, {
  runFn: () => runDispatchTimeoutReassignSweep({ timeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES, limit: 100, trigger: "scheduler", dryRun: false }),
  intervalMs: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS * 1000
});
startWithJitter("refund-reconcile", startRefundReconcileSweeper, {
  runFn: () => runRefundReconcileSweep({ limit: 100, minAgeMs: 30 * 1000, trigger: "scheduler" }),
  intervalMs: envSec("REFUND_RECONCILE_INTERVAL_SECONDS", 300)
});
startWithJitter("aftersale-sla", startAfterSaleSlaSweeper, {
  runFn: () => runAfterSaleSlaSweep({ trigger: "scheduler", limit: 500 }),
  intervalMs: envSec("AFTERSALE_SLA_SWEEP_INTERVAL_SECONDS", 600)
});
startWithJitter("ops-monitor", startOpsMonitorSweeper, {
  runFn: () => runOpsMonitorSweep({ trigger: "scheduler" }),
  intervalMs: envSec("OPS_MONITOR_SWEEP_INTERVAL_SECONDS", 60)
});

// post-v2 #22: graceful shutdown on SIGTERM / SIGINT
// 关闭顺序：1) 停 5 个 sweeper (clearInterval) 2) 关 HTTP server (drain in-flight)
// 3) 让 store beforeExit hook 触发 flush 4) process.exit(0)
let shuttingDown = false;
function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logInfo("server.shutdown_initiated", { signal });
  for (const { name, stop } of sweeperStops) {
    try { stop(); } catch (err) { logWarn("server.sweeper_stop_failed", { name, error: String(err?.message || err) }); }
  }
  server.close((err) => {
    if (err) {
      logWarn("server.close_failed", { error: String(err?.message || err) });
      process.exit(1);
    }
    logInfo("server.shutdown_complete", {});
    // 让 beforeExit 钩子触发 flush（order-store/marketing-store/catalog-store init 注册）
    process.exit(0);
  });
  // 强制超时：30 秒后还在 drain 就硬退
  setTimeout(() => {
    logWarn("server.shutdown_forced", { signal });
    process.exit(1);
  }, 30000).unref();
}
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
