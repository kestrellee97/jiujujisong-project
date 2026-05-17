import { createServer } from "node:http";
import cors from "cors";
import express from "express";
// 业务行为零变化 —— V2 重构 M7 完成后，server.js 只承载基础设施 wiring。
//
// 30+ god-file → services/{12 子域}（M3-M7）
// 79 业务路由 → routes/{18 子域}（M2-M7）
// 5 sweeper runFn → services/{order,aftersale,ops}/...（M3 + M7）
// 1 state-machine guard wire 仍在 server.js（infrastructure / not domain-owned）
//
// Detail：见 docs/refactor/M3-M7-execution-log.md（按里程碑）

// bootstrap (DB / schema / seeds) 由入口 bootstrap.js 加载，server.js 直接走业务装配
import { analyzeWechatOpenApiSecurityStatus } from "./utils/wechat-open-api-security.js";
import { resolveActor } from "./middlewares/auth.js";
import { createTraceMiddleware } from "./middlewares/trace.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { registerRoutes } from "./routes/index.js";
import { attachRealtimeServer } from "./realtime/ws-server.js";
import { logInfo, logWarn } from "./utils/logger.js";
// state-machine guard wire — server.js 跨域注入 ensureOrderStateTransition 守护
import {
  ensureOrderStateTransition,
  setOrderStatusTransitionGuard
} from "./services/order/state-machine.service.js";
// 5 个 sweeper schedulers
import { startOrderTimeoutSweeper } from "./jobs/order-timeout.sweeper.js";
import { startDispatchReassignSweeper } from "./jobs/dispatch-reassign.sweeper.js";
import { startRefundReconcileSweeper } from "./jobs/refund-reconcile.sweeper.js";
import { startAfterSaleSlaSweeper } from "./jobs/aftersale-sla.sweeper.js";
import { startOpsMonitorSweeper } from "./jobs/ops-monitor.sweeper.js";
// 5 个 sweeper runFn（业务函数）
import { runOrderTimeoutSweep } from "./services/order/state-machine.service.js";
import { runDispatchTimeoutReassignSweep } from "./services/order/fulfillment.service.js";
import { runRefundReconcileSweep } from "./services/aftersale/refund.service.js";
import { runAfterSaleSlaSweep } from "./services/aftersale/sla.service.js";
import { runOpsMonitorSweep } from "./services/ops/monitor.service.js";
// sweeper 配置
import {
  DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS,
  DISPATCH_WAITING_TIMEOUT_MINUTES
} from "./config/constants.js";

// The service composes many modules that each register a shutdown hook.
// Raising the listener cap avoids noisy warnings during regression spins.
if (process.getMaxListeners() < 64) {
  process.setMaxListeners(64);
}

const app = express();
const port = process.env.PORT || 3100;
// 业务常量已抽至 config/constants.js（M1 Round 1）
// EXCLUSIVE_COUPON_DEFS 已迁至 services/coupon/exclusive-grant.service.js（M3 Round D.3a）
// STOCK_DEDUCT_POLICY / RIDER_MAX_ACTIVE_ORDERS / DISPATCH_* 已抽至 config/constants.js
// riders fixture 已迁至 services/dispatch/capacity.service.js（M3 Round D.1）
// wsClients 已迁至 realtime/ws-server.js（M1 Round 3 私有持有）
// AFTERSALE_* / OPS_MONITOR_* 已抽至 config/constants.js
// 订单状态机配置（默认 + critical transitions）+ 状态校验 helper 全套
// （normalizeOrderStateToken / normalizeConfig / buildGraph / toTransition* /
//  buildDiff / buildImpact / trySendRiskAlert / getAllowedNextStates /
//  ensureOrderStateTransition）已迁至 services/order/state-machine.service.js（M3 Round C.3）
// 配置 mutable state 由该 service 拥有，server.js 通过 getOrderStateMachineConfig() /
// setOrderStateMachineConfig() 读写
// ORDER_STATE_MACHINE_ALERT_ACTIONS / WECHAT_OPEN_API_* 已抽至 config/constants.js
//
// 下面两个 audit 解析 helper 留在 server.js —— 它们只服务于 ops 路由展示状态机告警历史，
// 属于 route presentation 层；Round D 路由实迁时跟那条 ops 路由一起处理

setOrderStatusTransitionGuard(({ order, toStatus, context }) =>
  ensureOrderStateTransition({
    order,
    toStatus,
    context
  })
);

app.use(cors());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf?.toString("utf8") || "";
    }
  })
);
// trace 中间件已抽至 middlewares/trace.js（M1 Round 3）
app.use(createTraceMiddleware({ resolveActor }));

// resolveActor + requireRoles 已抽至 middlewares/auth.js（M2 Round A）

// runWithIdempotency 已迁至 middlewares/idempotency-wrapper.js（M3 Round A）

// safeWsSend / attachRealtimeServer 已迁至 realtime/ws-server.js（M1 Round 3）
// broadcastOrderUpdate + toOrderResponse 已迁至 services/order/presenter.js（M3 Round A）

// parseLatLng 已抽至 lbs.js（M2 Round A）

// normalizeItems 已迁至 services/order/order.service.js（M3 Round C.2）

// attachAvailableStock 已迁至 routes/catalog.routes.js（M2 Round C）

// canFulfillAllItems 已迁至 services/order/reservation.service.js（M3 Round C.1）

// selectWarehouseByRules / getWarehouseCapacityStatus 已迁至 services/dispatch/capacity.service.js（M3 Round C.2，M4 深化）

// getRiderMaxInFlight / buildRiderWorkload / listRiderWorkloads / ensureRiderCapacityAvailable /
// pickRiderForTimeoutDispatch 已迁至 services/dispatch/capacity.service.js（M3 Round D.1）

// recordPaymentFinanceLedger / recordPaidChannelEvent 已迁至 services/payment/payment-ledger.service.js（M3 Round D.3a）

// recordRefundFinanceLedger 已迁至 services/aftersale/refund-ledger.service.js（M3 Round D.1）

// calcAdjustedEta 已迁至 services/dispatch/capacity.service.js（M3 Round C.2，M4 深化）
// hitBlockedAddressKeyword / evaluateRiskForOrderRequest 已迁至 services/risk/order-risk.service.js（M3 Round C.2，M5/M7 深化）
// normalizeChannelCode / applyMarketingDiscountToSummary 已迁至 services/marketing/pricing.service.js（M3 Round C.2，M5 深化）

// ensureCouponTemplate / grantExclusiveCouponsForUser 已迁至 services/coupon/exclusive-grant.service.js（M3 Round D.3a）

// validateAndPriceOrder 已迁至 services/order/order.service.js（M3 Round C.2）

// toOrderResponse + toAfterSaleResponse + computeDeliveryProgress 已迁至 services/{order,aftersale}/presenter.js（M3 Round A）

// calculateMemberRewardPoints / shouldIssueDelayCompensationCoupon / issueMemberRewardForCompletedOrder
// 已迁至 services/order/fulfillment.service.js（M3 Round D.3a）

// V2 重构 M3 Round D.2：以下 helper 全部已迁出 server.js
//   deductStockForOrder + restoreStockForDraft → services/inventory/stock-settle.service.js
//   createOrderByReservationToken → services/order/order.service.js
//   splitCartItemsByWarehouse → services/trade/trade.service.js
//   quoteOrderForAssignedWarehouse → services/order/order.service.js

// ensureStockDeductedBeforePay 已迁至 services/inventory/stock-settle.service.js（M3 Round D.3a）

// runOrderTimeoutSweep 已迁至 services/order/state-machine.service.js（M3 Round D.1 commit 2）

// runDispatchTimeoutReassignSweep 已迁至 services/order/fulfillment.service.js（M3 Round D.1 commit 3）

// runRefundReconcileSweep + runAfterSaleSlaSweep 已迁至 services/aftersale/aftersale.service.js（M3 Round D.1 commit 4）


// 5 个 sweeper 启动函数已抽至 jobs/*.sweeper.js（M1 Round 3）
// runFn 业务函数（runOrderTimeoutSweep 等）仍在本文件，M3-M5 重构对应领域时再迁出

// /health 路由已迁至 routes/health.routes.js（M2 Round B）

// /api/meta/permissions 已迁至 routes/meta.routes.js（M2 Round B）

// catalog 7 条 + inventory 2 条已迁至 routes/catalog.routes.js（M2 Round C）
// attachAvailableStock helper 一并迁出（M3+ catalog service 抽离时再单独整理）

// 3 条 trade 路由已迁至 routes/trade.routes.js（M3 Round D.2）

// V2 重构 M2 Round A：注册 18 个 domain router（M2 Round B/C 起逐步填实，目前 5 个已迁、其余空骨架）
registerRoutes(app);

// 全局 error handler 已抽至 middlewares/error-handler.js（M1 Round 3）
app.use(errorHandler);

const server = createServer(app);
attachRealtimeServer(server);

server.listen(port, () => {
  const openApiSecurity = analyzeWechatOpenApiSecurityStatus();
  logInfo("server.started", {
    port: Number(port),
    baseUrl: `http://127.0.0.1:${port}`
  });
  if (openApiSecurity.ready) {
    logInfo("wechat.open_api_security.ready", {
      aesKeyIdConfigured: openApiSecurity.aes256.keyIdConfigured,
      rsaKeyIdConfigured: openApiSecurity.rsaPublicKey.keyIdConfigured,
      rsaPemPath: openApiSecurity.rsaPublicKey.path
    });
  } else {
    logWarn("wechat.open_api_security.not_ready", {
      aesKeyIdConfigured: openApiSecurity.aes256.keyIdConfigured,
      aesConfigured: openApiSecurity.aes256.configured,
      aesLengthOk: openApiSecurity.aes256.lengthOk,
      rsaKeyIdConfigured: openApiSecurity.rsaPublicKey.keyIdConfigured,
      rsaPemExists: openApiSecurity.rsaPublicKey.fileExists,
      rsaPemValid: openApiSecurity.rsaPublicKey.pemValid,
      rsaPemPath: openApiSecurity.rsaPublicKey.path
    });
  }
});

// 5 个 sweeper 启动（M1 Round 3：runFn 由 server.js 注入，sweeper 文件只管定时与错误处理）
startOrderTimeoutSweeper({ runFn: runOrderTimeoutSweep });
startDispatchReassignSweeper({
  runFn: () =>
    runDispatchTimeoutReassignSweep({
      timeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      limit: 100,
      trigger: "scheduler",
      dryRun: false
    }),
  intervalMs: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS * 1000
});
startRefundReconcileSweeper({
  runFn: () =>
    runRefundReconcileSweep({
      limit: 100,
      minAgeMs: 30 * 1000,
      trigger: "scheduler"
    }),
  intervalMs:
    Math.max(60, Number(process.env.REFUND_RECONCILE_INTERVAL_SECONDS || 300)) * 1000
});
startAfterSaleSlaSweeper({
  runFn: () =>
    runAfterSaleSlaSweep({
      trigger: "scheduler",
      limit: 500
    }),
  intervalMs:
    Math.max(300, Number(process.env.AFTERSALE_SLA_SWEEP_INTERVAL_SECONDS || 600)) * 1000
});
startOpsMonitorSweeper({
  runFn: () => runOpsMonitorSweep({ trigger: "scheduler" }),
  intervalMs:
    Math.max(60, Number(process.env.OPS_MONITOR_SWEEP_INTERVAL_SECONDS || 60)) * 1000
});
