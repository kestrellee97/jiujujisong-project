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

if (process.getMaxListeners() < 64) process.setMaxListeners(64);
const app = express();
const port = process.env.PORT || 3100;

setOrderStatusTransitionGuard(({ order, toStatus, context }) =>
  ensureOrderStateTransition({ order, toStatus, context })
);
app.use(cors());
app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf?.toString("utf8") || ""; } }));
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
startOrderTimeoutSweeper({ runFn: runOrderTimeoutSweep });
startDispatchReassignSweeper({
  runFn: () => runDispatchTimeoutReassignSweep({ timeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES, limit: 100, trigger: "scheduler", dryRun: false }),
  intervalMs: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS * 1000
});
startRefundReconcileSweeper({
  runFn: () => runRefundReconcileSweep({ limit: 100, minAgeMs: 30 * 1000, trigger: "scheduler" }),
  intervalMs: envSec("REFUND_RECONCILE_INTERVAL_SECONDS", 300)
});
startAfterSaleSlaSweeper({
  runFn: () => runAfterSaleSlaSweep({ trigger: "scheduler", limit: 500 }),
  intervalMs: envSec("AFTERSALE_SLA_SWEEP_INTERVAL_SECONDS", 600)
});
startOpsMonitorSweeper({
  runFn: () => runOpsMonitorSweep({ trigger: "scheduler" }),
  intervalMs: envSec("OPS_MONITOR_SWEEP_INTERVAL_SECONDS", 60)
});
