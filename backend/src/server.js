import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import cors from "cors";
import express from "express";
import { catalogByWarehouse, warehouses } from "./data.js";
import { reverseGeocode } from "./geocoder.js";
import { isWithinServiceArea } from "./geo.js";
import { estimateDeliveryFee, haversineKm } from "./lbs.js";
import {
  getWechatRefundMode,
  queryWechatRefundStatus,
  submitWechatRefund,
  registerWechatRefundCallback,
  registerPaymentCallback,
  requestWechatRefund,
  verifyCallbackSignature,
  verifyRefundCallbackSignature,
  verifyWechatPaySerial,
  verifyWechatPayV3Signature
} from "./payment.js";
import { getStateStoreMeta } from "./repositories/state-store.js";
import {
  sendAfterSaleSlaAlert,
  sendOpsHealthAlert,
  sendOrderStateMachineAlert,
  sendRefundReconcileAlert,
  shouldSendRefundReconcileAlert
} from "./alerts.js";
import { appendAuditLog, listAuditLogs } from "./audit.js";
import { createTraceId, logError, logInfo, logWarn } from "./logger.js";
import {
  buildIdempotencyFingerprint,
  claimIdempotency,
  completeIdempotency,
  releaseIdempotency
} from "./idempotency.js";
import {
  getPermissionPolicyAdminView,
  resolvePermissionSnapshot,
  updatePermissionPolicyConfig
} from "./permission-policy.js";
import {
  appendAfterSaleSlaRun,
  listAfterSaleSlaRuns,
  markAfterSaleAlerted,
  shouldAlertAfterSale
} from "./aftersale-sla.js";
import {
  canTriggerOpsAlert,
  getOpsMetricsSummary,
  markOpsAlertTriggered,
  recordHttpMetric,
  shouldSendOpsHealthAlert
} from "./utils/monitoring.js";
import {
  ADDRESS_BLOCKED_KEYWORDS,
  AFTERSALE_PROCESS_SLA_HOURS,
  AFTERSALE_REVIEW_SLA_HOURS,
  AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES,
  DELIVERY_DELAY_COMPENSATION_COUPON_CODE,
  DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES,
  DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS,
  DISPATCH_WAITING_TIMEOUT_MINUTES,
  MAX_DELIVERY_DISTANCE_KM,
  MEMBER_POINTS_PER_CNY,
  OPS_MONITOR_5XX_THRESHOLD,
  OPS_MONITOR_ALERT_COOLDOWN_MINUTES,
  OPS_MONITOR_ERROR_RATE_THRESHOLD,
  OPS_MONITOR_FORBIDDEN_THRESHOLD,
  OPS_MONITOR_WINDOW_MINUTES,
  ORDER_STATE_MACHINE_ALERT_ACTIONS,
  RIDER_MAX_ACTIVE_ORDERS,
  STOCK_DEDUCT_POLICY,
  WAREHOUSE_BUSY_ORDER_THRESHOLD,
  WAREHOUSE_SATURATED_ORDER_THRESHOLD,
  WECHAT_OPEN_API_AES_KEY,
  WECHAT_OPEN_API_AES_KEY_ID,
  WECHAT_OPEN_API_PUBLIC_KEY_PATH,
  WECHAT_OPEN_API_PUBLIC_KEY_PEM,
  WECHAT_OPEN_API_RSA_KEY_ID
} from "./config/constants.js";
import {
  claimCouponForUser,
  consumeCouponForOrder,
  listCoupons,
  listUserCoupons,
  quoteCouponDiscount,
  releaseCouponForOrder,
  upsertCoupon
} from "./coupon.js";
import {
  assignAbExperiment,
  claimNewUserGift,
  getAbExperimentReport,
  getChannelReport,
  getNewUserGiftConfig,
  listAbExperiments,
  listFullReductionRules,
  recordAbOrderPaidConversion,
  recordChannelEvent,
  resolveBestFullReductionRule,
  updateNewUserGiftConfig,
  upsertAbExperiment,
  upsertFullReductionRule
} from "./marketing.js";
import {
  adjustMemberPoints,
  getMemberBenefitsSnapshot,
  getMemberDispatchPriority,
  getMemberProfile,
  listMemberPointsLedger,
  recordMemberOrderCompletion
} from "./member.js";
import {
  evaluateOrderRisk,
  getCityCompliancePolicy,
  getRiskPolicyConfig,
  listCityCompliancePolicies,
  listDeviceRiskProfiles,
  listRiskEvaluationLogs,
  listRiskUserLabels,
  updateRiskPolicyConfig,
  upsertCityCompliancePolicy,
  upsertDeviceRiskProfile,
  upsertRiskUserLabel
} from "./risk-control.js";
import {
  getWarehouseCatalogItems,
  listInventoryBatches,
  listSkuCatalog,
  listSpuCatalog,
  resolveSkuOrderLine,
  upsertInventoryBatch,
  upsertSkuRule,
  upsertSpu
} from "./product-center.js";
import {
  buildShopHome,
  deleteUserAddress,
  enrichCartForShop,
  getShopProduct,
  listShopCategories,
  listShopProducts,
  listUserAddresses,
  setDefaultUserAddress,
  upsertUserAddress
} from "./c-end-shop.js";
import {
  addUserCartItem,
  clearUserCart,
  getUserCart,
  listCheckedCartItems,
  removeUserCartItem,
  setUserCartAddress,
  updateUserCartItem
} from "./cart-service.js";
import {
  getFinanceDailyReport,
  getFinanceMonthlyReport,
  listFinanceLedger,
  recordPaymentLedger,
  recordRefundLedger
} from "./finance.js";
import { createTradeRecord, getTradeRecord, listTradeRecords } from "./trade-center.js";
import {
  acceptDispatch,
  appendRefundReconcileRun,
  cancelOrder,
  countOrdersByCustomer,
  countRiderActiveOrders,
  createAfterSaleTicket,
  createOrderFromReservation,
  createReservation,
  expirePendingPaymentOrders,
  findOrderByReservationToken,
  getAfterSaleTicket,
  getAvailableStock,
  getOrder,
  inspectReservation,
  listRefundReconcileCandidates,
  listRefundReconcileRuns,
  listAfterSaleTickets,
  listAfterSaleTicketsForAnalytics,
  listDispatchTimeoutOrders,
  listOrders,
  listOrdersForAnalytics,
  countActiveOrdersByWarehouse,
  lockStockForPendingPayment,
  markReservationUsed,
  markOrderStockRestored,
  markOrderCompleted,
  markOrderMemberRewardIssued,
  markOrderFulfilling,
  markOrderPaid,
  setOrderStatusTransitionGuard,
  markAfterSaleRefundCallback,
  markAfterSaleRefundProbe,
  progressAfterSaleTicket,
  reassignDispatch,
  requestAfterSaleRefund,
  reviewAfterSaleTicket,
  releaseStockLock,
  updateDeliveryStage,
  updateRiderLocation
} from "./order.js";
import { getRouteEstimate } from "./route.js";
import { WebSocketServer } from "ws";

// The service composes many modules that each register a shutdown hook.
// Raising the listener cap avoids noisy warnings during regression spins.
if (process.getMaxListeners() < 64) {
  process.setMaxListeners(64);
}

const app = express();
const port = process.env.PORT || 3100;
// 业务常量已抽至 config/constants.js（M1 Round 1）
const EXCLUSIVE_COUPON_DEFS = {
  SILVER5: {
    name: "白银会员立减券",
    discountAmount: 5,
    minSpendAmount: 39
  },
  GOLD10: {
    name: "黄金会员立减券",
    discountAmount: 10,
    minSpendAmount: 69
  },
  PLAT20: {
    name: "铂金会员立减券",
    discountAmount: 20,
    minSpendAmount: 109
  },
  [DELIVERY_DELAY_COMPENSATION_COUPON_CODE]: {
    name: "延迟送达补偿券",
    discountAmount: 8,
    minSpendAmount: 49
  }
};
// STOCK_DEDUCT_POLICY / RIDER_MAX_ACTIVE_ORDERS / DISPATCH_* 已抽至 config/constants.js
const riders = [
  { riderId: "rider_001", riderName: "张三", phone: "13800000001", active: true, maxInFlight: RIDER_MAX_ACTIVE_ORDERS },
  { riderId: "rider_002", riderName: "李四", phone: "13800000002", active: true, maxInFlight: RIDER_MAX_ACTIVE_ORDERS },
  { riderId: "rider_003", riderName: "王五", phone: "13800000003", active: true, maxInFlight: RIDER_MAX_ACTIVE_ORDERS }
];
const wsClients = new Set();
const inFlightRefundRequests = new Set();
// AFTERSALE_* / OPS_MONITOR_* 已抽至 config/constants.js
const ORDER_STATE_MACHINE_DEFAULT = {
  version: "2026-04-22.v1",
  states: ["PENDING_PAYMENT", "PAID", "FULFILLING", "COMPLETED", "CANCELLED"],
  transitions: [
    { from: "PENDING_PAYMENT", to: "PAID", event: "PAY" },
    { from: "PENDING_PAYMENT", to: "CANCELLED", event: "CANCEL" },
    { from: "PAID", to: "FULFILLING", event: "FULFILL_START" },
    { from: "FULFILLING", to: "COMPLETED", event: "FULFILL_COMPLETE" }
  ]
};
let orderStateMachineConfig = {
  ...ORDER_STATE_MACHINE_DEFAULT
};
const ORDER_STATE_MACHINE_CRITICAL_TRANSITIONS = [
  { from: "PENDING_PAYMENT", to: "PAID", event: "PAY", scene: "订单支付/支付回调" },
  { from: "PENDING_PAYMENT", to: "CANCELLED", event: "CANCEL", scene: "用户取消/支付超时取消" },
  { from: "PAID", to: "FULFILLING", event: "FULFILL_START", scene: "接单/开始履约/配送阶段推进" },
  { from: "FULFILLING", to: "COMPLETED", event: "FULFILL_COMPLETE", scene: "配送完成/履约完成" }
];
// ORDER_STATE_MACHINE_ALERT_ACTIONS / WECHAT_OPEN_API_* 已抽至 config/constants.js

function normalizeOrderStateToken(value = "") {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function normalizeOrderStateMachineConfig(input = {}, { fallbackVersion = "" } = {}) {
  const rawStates = Array.isArray(input.states) ? input.states : [];
  const rawTransitions = Array.isArray(input.transitions) ? input.transitions : [];
  const states = [];
  const stateSet = new Set();
  for (const item of rawStates) {
    const state = normalizeOrderStateToken(item);
    if (!state || stateSet.has(state)) {
      continue;
    }
    stateSet.add(state);
    states.push(state);
  }
  if (states.length === 0) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: "states 不能为空"
    };
  }
  const transitions = [];
  const transitionSet = new Set();
  const routeToMap = new Map();
  for (let i = 0; i < rawTransitions.length; i += 1) {
    const item = rawTransitions[i] || {};
    const from = normalizeOrderStateToken(item.from);
    const to = normalizeOrderStateToken(item.to);
    const event = normalizeOrderStateToken(item.event);
    if (!from || !to || !event) {
      return {
        ok: false,
        code: "INVALID_ORDER_STATE_MACHINE_CONFIG",
        message: `transitions[${i}] 缺少 from/to/event`
      };
    }
    if (!stateSet.has(from) || !stateSet.has(to)) {
      return {
        ok: false,
        code: "INVALID_ORDER_STATE_MACHINE_CONFIG",
        message: `transitions[${i}] 引用了未定义状态`
      };
    }
    const routeKey = `${from}|${event}`;
    const resolvedTo = routeToMap.get(routeKey);
    if (resolvedTo && resolvedTo !== to) {
      return {
        ok: false,
        code: "INVALID_ORDER_STATE_MACHINE_CONFIG",
        message: `同一 from+event 仅允许一个 to（${from} + ${event}）`
      };
    }
    routeToMap.set(routeKey, to);
    const transitionKey = `${routeKey}|${to}`;
    if (transitionSet.has(transitionKey)) {
      continue;
    }
    transitionSet.add(transitionKey);
    transitions.push({ from, to, event });
  }
  if (transitions.length === 0) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: "transitions 不能为空"
    };
  }
  return {
    ok: true,
    config: {
      version: String(input.version || fallbackVersion || `ops-${Date.now()}`).trim(),
      states,
      transitions
    }
  };
}

function buildOrderStateMachineGraph(config = {}) {
  const states = Array.isArray(config.states) ? config.states : [];
  const transitions = Array.isArray(config.transitions) ? config.transitions : [];
  return states.map((state) => ({
    state,
    outgoing: transitions
      .filter((item) => item.from === state)
      .map((item) => ({
        event: item.event,
        to: item.to
      }))
  }));
}

function toTransitionTriple(item = {}) {
  return {
    from: normalizeOrderStateToken(item.from),
    event: normalizeOrderStateToken(item.event),
    to: normalizeOrderStateToken(item.to)
  };
}

function toTransitionKey(item = {}) {
  const normalized = toTransitionTriple(item);
  return `${normalized.from}|${normalized.event}|${normalized.to}`;
}

function toTransitionRouteKey(item = {}) {
  const normalized = toTransitionTriple(item);
  return `${normalized.from}|${normalized.to}`;
}

function buildOrderStateMachineDiff(beforeConfig = {}, afterConfig = {}) {
  const beforeStates = new Set((beforeConfig.states || []).map((item) => normalizeOrderStateToken(item)));
  const afterStates = new Set((afterConfig.states || []).map((item) => normalizeOrderStateToken(item)));
  const beforeTransitions = new Set((beforeConfig.transitions || []).map((item) => toTransitionKey(item)));
  const afterTransitions = new Set((afterConfig.transitions || []).map((item) => toTransitionKey(item)));

  const statesAdded = Array.from(afterStates).filter((item) => !beforeStates.has(item));
  const statesRemoved = Array.from(beforeStates).filter((item) => !afterStates.has(item));
  const transitionsAdded = Array.from(afterTransitions).filter((item) => !beforeTransitions.has(item));
  const transitionsRemoved = Array.from(beforeTransitions).filter((item) => !afterTransitions.has(item));

  const lines = [];
  if (statesAdded.length > 0) {
    lines.push(`新增状态: ${statesAdded.join(",")}`);
  }
  if (statesRemoved.length > 0) {
    lines.push(`移除状态: ${statesRemoved.join(",")}`);
  }
  if (transitionsAdded.length > 0) {
    lines.push(`新增流转: ${transitionsAdded.join(" / ")}`);
  }
  if (transitionsRemoved.length > 0) {
    lines.push(`移除流转: ${transitionsRemoved.join(" / ")}`);
  }
  if (lines.length === 0) {
    lines.push("状态机配置无变化");
  }
  return {
    statesAdded,
    statesRemoved,
    transitionsAdded,
    transitionsRemoved,
    changed:
      statesAdded.length > 0 ||
      statesRemoved.length > 0 ||
      transitionsAdded.length > 0 ||
      transitionsRemoved.length > 0,
    lines
  };
}

function buildOrderStateMachineImpact(config = {}, { sampleLimit = 20 } = {}) {
  const orders = listOrdersForAnalytics({ limit: 50000 });
  const stateSet = new Set((config.states || []).map((item) => normalizeOrderStateToken(item)));
  const transitions = Array.isArray(config.transitions) ? config.transitions : [];
  const routeSet = new Set(transitions.map((item) => toTransitionRouteKey(item)));
  const outgoingCount = new Map();
  for (const item of transitions) {
    const from = normalizeOrderStateToken(item.from);
    if (!from) {
      continue;
    }
    outgoingCount.set(from, Number(outgoingCount.get(from) || 0) + 1);
  }

  const statusDistribution = {};
  const outOfStateOrders = [];
  const activeNoOutgoingOrders = [];
  for (const order of orders) {
    const status = normalizeOrderStateToken(order.status);
    statusDistribution[status] = Number(statusDistribution[status] || 0) + 1;
    if (!stateSet.has(status)) {
      outOfStateOrders.push(order);
      continue;
    }
    if (["PENDING_PAYMENT", "PAID", "FULFILLING"].includes(status) && !outgoingCount.get(status)) {
      activeNoOutgoingOrders.push(order);
    }
  }

  const missingCriticalTransitions = ORDER_STATE_MACHINE_CRITICAL_TRANSITIONS.filter(
    (item) => !routeSet.has(toTransitionRouteKey(item))
  );
  let riskLevel = "LOW";
  if (
    missingCriticalTransitions.length > 0 ||
    outOfStateOrders.length > 0 ||
    activeNoOutgoingOrders.length > 0
  ) {
    riskLevel = "HIGH";
  }
  const warnings = [];
  if (missingCriticalTransitions.length > 0) {
    warnings.push(`缺少关键流转 ${missingCriticalTransitions.length} 条`);
  }
  if (outOfStateOrders.length > 0) {
    warnings.push(`现存订单中有 ${outOfStateOrders.length} 单状态不在新状态集合中`);
  }
  if (activeNoOutgoingOrders.length > 0) {
    warnings.push(`现存进行中订单有 ${activeNoOutgoingOrders.length} 单所在状态无后续流转`);
  }
  return {
    generatedAt: Date.now(),
    riskLevel,
    warnings,
    totalOrders: orders.length,
    statusDistribution,
    outOfStateCount: outOfStateOrders.length,
    outOfStateSample: outOfStateOrders.slice(0, sampleLimit).map((item) => ({
      orderId: item.orderId,
      status: normalizeOrderStateToken(item.status),
      createdAt: Number(item.createdAt || 0)
    })),
    activeNoOutgoingCount: activeNoOutgoingOrders.length,
    activeNoOutgoingSample: activeNoOutgoingOrders.slice(0, sampleLimit).map((item) => ({
      orderId: item.orderId,
      status: normalizeOrderStateToken(item.status),
      createdAt: Number(item.createdAt || 0)
    })),
    missingCriticalTransitions: missingCriticalTransitions.map((item) => ({
      from: item.from,
      to: item.to,
      event: item.event,
      scene: item.scene
    }))
  };
}

async function trySendOrderStateMachineRiskAlert({
  trigger = "update",
  actor = {},
  config = {},
  diff = {},
  impactAfter = {}
} = {}) {
  if (!diff?.changed) {
    return { ok: false, skipped: true, reason: "no_change" };
  }
  if (String(impactAfter?.riskLevel || "").toUpperCase() !== "HIGH") {
    return { ok: false, skipped: true, reason: "risk_not_high" };
  }
  const alert = await sendOrderStateMachineAlert({
    trigger,
    actor,
    config,
    impact: impactAfter,
    diff
  });
  if (!alert.ok && !alert.skipped) {
    logWarn("order_state_machine.alert_failed", {
      trigger,
      version: String(config?.version || "unknown"),
      reason: alert.reason || "unknown"
    });
  }
  return alert;
}

function resolveOrderStateMachineAlertTriggerByAction(action = "") {
  const normalized = String(action || "")
    .trim()
    .toUpperCase();
  if (normalized === "ORDER_STATE_MACHINE_PREVIEW") {
    return "preview";
  }
  if (normalized === "ORDER_STATE_MACHINE_UPDATE") {
    return "update";
  }
  return "unknown";
}

function normalizeOrderStateMachineAlertRecord(log = {}) {
  const meta = typeof log.meta === "object" && log.meta ? log.meta : {};
  const alert = typeof meta.alert === "object" && meta.alert ? meta.alert : {};
  const impactAfter = typeof meta.impactAfter === "object" && meta.impactAfter ? meta.impactAfter : {};
  const diff = typeof meta.diff === "object" && meta.diff ? meta.diff : {};
  const warnings = Array.isArray(impactAfter.warnings) ? impactAfter.warnings : [];
  const diffLines = Array.isArray(diff.lines) ? diff.lines : [];
  let sendResult = "FAILED";
  if (alert.ok === true) {
    sendResult = "SENT";
  } else if (alert.skipped === true) {
    sendResult = "SKIPPED";
  }
  const reason = String(
    alert.reason || (sendResult === "SENT" ? "sent" : sendResult === "SKIPPED" ? "skipped" : "unknown")
  ).trim();
  return {
    logId: String(log.id || ""),
    at: Number(log.at || 0),
    action: String(log.action || ""),
    trigger: resolveOrderStateMachineAlertTriggerByAction(log.action),
    operator: String(log.operator || "unknown"),
    role: String(log.role || "unknown"),
    targetId: String(log.targetId || ""),
    version: String(log.after?.version || log.before?.version || log.targetId || ""),
    sendResult,
    sendReason: reason,
    riskLevel: String(impactAfter.riskLevel || "UNKNOWN")
      .trim()
      .toUpperCase(),
    warnings,
    outOfStateCount: Number(impactAfter.outOfStateCount || 0),
    activeNoOutgoingCount: Number(impactAfter.activeNoOutgoingCount || 0),
    missingCriticalTransitionCount: Number(impactAfter.missingCriticalTransitionCount || 0),
    diffChanged: Boolean(diff.changed),
    diffPreview: diffLines.slice(0, 5),
    alert,
    impactAfter
  };
}

function decodeBase64Safe(value = "") {
  try {
    const buf = Buffer.from(String(value || ""), "base64");
    if (!buf || buf.length === 0) {
      return { ok: false, bytes: 0 };
    }
    return { ok: true, bytes: buf.length };
  } catch (_err) {
    return { ok: false, bytes: 0 };
  }
}

function analyzeWechatOpenApiSecurityStatus() {
  const aesDecoded = decodeBase64Safe(WECHAT_OPEN_API_AES_KEY);
  const aesPatternOk = /^[A-Za-z0-9+/=]+$/.test(WECHAT_OPEN_API_AES_KEY);
  const aesLengthOk = WECHAT_OPEN_API_AES_KEY.length === 44 && aesDecoded.bytes === 32;

  const resolvedPemPath = resolvePath(process.cwd(), WECHAT_OPEN_API_PUBLIC_KEY_PATH || "");
  const pemFromEnv = WECHAT_OPEN_API_PUBLIC_KEY_PEM;
  const pemExists = existsSync(resolvedPemPath);
  let pemText = pemFromEnv;
  if (!pemText && pemExists) {
    try {
      pemText = String(readFileSync(resolvedPemPath, "utf8") || "");
    } catch (_err) {
      pemText = "";
    }
  }
  // Support PEM passed as escaped one-line env var, e.g. "-----BEGIN...-----\n....\n-----END...-----"
  const normalizedPemText = String(pemText || "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .trim();
  const pemHasBegin = normalizedPemText.includes("-----BEGIN PUBLIC KEY-----");
  const pemHasEnd = normalizedPemText.includes("-----END PUBLIC KEY-----");
  const pemBody = normalizedPemText
    .replace("-----BEGIN PUBLIC KEY-----", "")
    .replace("-----END PUBLIC KEY-----", "")
    .replace(/\s+/g, "");
  const pemBodyPatternOk = pemBody.length > 0 && /^[A-Za-z0-9+/=]+$/.test(pemBody);
  const pemValid = pemHasBegin && pemHasEnd && pemBodyPatternOk;

  return {
    provider: "WECHAT_OPEN_API_SECURITY",
    aes256: {
      keyIdConfigured: WECHAT_OPEN_API_AES_KEY_ID.length > 0,
      configured: WECHAT_OPEN_API_AES_KEY.length > 0,
      patternOk: aesPatternOk,
      base64Decoded: aesDecoded.ok,
      decodedBytes: aesDecoded.bytes,
      lengthOk: aesLengthOk
    },
    rsaPublicKey: {
      keyIdConfigured: WECHAT_OPEN_API_RSA_KEY_ID.length > 0,
      pathConfigured: WECHAT_OPEN_API_PUBLIC_KEY_PATH.length > 0,
      providedBy: pemFromEnv ? "env" : "file",
      path: WECHAT_OPEN_API_PUBLIC_KEY_PATH,
      fileExists: pemExists,
      pemValid
    },
    ready:
      WECHAT_OPEN_API_AES_KEY_ID.length > 0 &&
      WECHAT_OPEN_API_RSA_KEY_ID.length > 0 &&
      aesLengthOk &&
      pemValid
  };
}

function getAllowedNextStates(fromStatus = "") {
  const normalizedFrom = normalizeOrderStateToken(fromStatus);
  const transitions = Array.isArray(orderStateMachineConfig?.transitions)
    ? orderStateMachineConfig.transitions
    : [];
  return Array.from(
    new Set(
      transitions
        .filter((item) => normalizeOrderStateToken(item?.from) === normalizedFrom)
        .map((item) => normalizeOrderStateToken(item?.to))
        .filter(Boolean)
    )
  );
}

function ensureOrderStateTransition({ order, toStatus, context = "" }) {
  if (!order) {
    return {
      ok: false,
      code: "ORDER_NOT_FOUND",
      message: "订单不存在"
    };
  }
  const from = normalizeOrderStateToken(order.status);
  const to = normalizeOrderStateToken(toStatus);
  if (!to || from === to) {
    return { ok: true };
  }
  const transitions = Array.isArray(orderStateMachineConfig?.transitions)
    ? orderStateMachineConfig.transitions
    : [];
  const matched = transitions.find(
    (item) =>
      normalizeOrderStateToken(item?.from) === from && normalizeOrderStateToken(item?.to) === to
  );
  if (matched) {
    return {
      ok: true,
      event: normalizeOrderStateToken(matched.event)
    };
  }
  const allowedNextStates = getAllowedNextStates(from);
  return {
    ok: false,
    code: "ORDER_STATE_MACHINE_DENIED",
    message: `状态机不允许 ${from} -> ${to}${context ? `（${context}）` : ""}`,
    allowedNextStates
  };
}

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
app.use((req, res, next) => {
  const traceId = String(req.headers["x-trace-id"] || "").trim() || createTraceId();
  req.traceId = traceId;
  req.requestAt = Date.now();
  res.setHeader("x-trace-id", traceId);
  res.on("finish", () => {
    const elapsedMs = Math.max(0, Date.now() - Number(req.requestAt || Date.now()));
    const actor = req.actor || resolveActor(req);
    recordHttpMetric({
      ts: Date.now(),
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      elapsedMs
    });
    logInfo("http.request", {
      traceId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      elapsedMs,
      role: actor.role,
      operator: actor.operator,
      ip: req.ip
    });
  });
  next();
});

function resolveActor(req) {
  const role = String(req.headers["x-role"] || "customer")
    .trim()
    .toLowerCase();
  const operator = String(req.headers["x-operator"] || role || "customer").trim();
  return { role, operator };
}

function requireRoles(allowedRoles) {
  const allowed = new Set((allowedRoles || []).map((r) => String(r).toLowerCase()));
  return (req, res, next) => {
    const actor = resolveActor(req);
    req.actor = actor;
    if (allowed.size > 0 && !allowed.has(actor.role)) {
      appendAuditLog({
        operator: actor.operator,
        role: actor.role,
        action: `AUTH_DENIED:${req.method} ${req.path}`,
        result: "DENIED",
        message: `role ${actor.role} not allowed`,
        meta: { path: req.path, method: req.method, allowedRoles: Array.from(allowed) }
      });
      return res.status(403).json({
        code: "FORBIDDEN",
        message: "当前角色无权限执行该操作"
      });
    }
    return next();
  };
}

function normalizeScopeType(value) {
  const normalized = String(value || "ALL")
    .trim()
    .toUpperCase();
  return ["ALL", "WAREHOUSE", "CITY", "SELF"].includes(normalized) ? normalized : "ALL";
}

function uniqueStringList(values = []) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    )
  );
}

function splitCsv(value = "") {
  return uniqueStringList(
    String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

function resolveActorDataScope({
  actor,
  requestedWarehouseId = "",
  requestedCity = "",
  req
}) {
  const snapshot = resolvePermissionSnapshot({
    role: actor?.role || "customer",
    operator: actor?.operator || "anonymous"
  });
  const currentDataScope = snapshot.currentDataScope || {
    scopeType: "ALL",
    warehouseIds: [],
    cityCodes: []
  };
  const scopeType = normalizeScopeType(currentDataScope.scopeType);
  const requestedWh = String(requestedWarehouseId || "").trim();
  const requestedCityCode = String(requestedCity || "").trim();
  const headerWarehouseIds = splitCsv(req?.headers?.["x-data-warehouse-id"] || "");
  const headerCityCodes = splitCsv(req?.headers?.["x-data-city"] || "");

  const allowedWarehouseIds = uniqueStringList(
    (currentDataScope.warehouseIds || []).concat(headerWarehouseIds)
  );
  const allowedCityCodes = uniqueStringList((currentDataScope.cityCodes || []).concat(headerCityCodes));

  if (scopeType === "ALL") {
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh,
      city: requestedCityCode,
      allowedWarehouseIds,
      allowedCityCodes,
      snapshot
    };
  }
  if (scopeType === "WAREHOUSE") {
    const candidates = allowedWarehouseIds.length > 0 ? allowedWarehouseIds : requestedWh ? [requestedWh] : [];
    if (candidates.length === 0) {
      return {
        denied: true,
        message: "当前角色未配置可访问仓库数据域",
        scopeType,
        snapshot
      };
    }
    if (requestedWh && !candidates.includes(requestedWh)) {
      return {
        denied: true,
        message: "请求仓库不在当前角色数据域内",
        scopeType,
        snapshot
      };
    }
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh || candidates[0],
      city: requestedCityCode,
      allowedWarehouseIds: candidates,
      allowedCityCodes,
      snapshot
    };
  }
  if (scopeType === "CITY") {
    const candidates = allowedCityCodes.length > 0 ? allowedCityCodes : requestedCityCode ? [requestedCityCode] : [];
    if (candidates.length === 0) {
      return {
        denied: true,
        message: "当前角色未配置可访问城市数据域",
        scopeType,
        snapshot
      };
    }
    if (requestedCityCode && !candidates.includes(requestedCityCode)) {
      return {
        denied: true,
        message: "请求城市不在当前角色数据域内",
        scopeType,
        snapshot
      };
    }
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh,
      city: requestedCityCode || candidates[0],
      allowedWarehouseIds,
      allowedCityCodes: candidates,
      snapshot
    };
  }
  return {
    denied: false,
    scopeType: "SELF",
    warehouseId: requestedWh,
    city: requestedCityCode,
    allowedWarehouseIds,
    allowedCityCodes,
    snapshot
  };
}

function toDayKey(ts = Date.now()) {
  const date = new Date(Number(ts || Date.now()));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function startOfDayTs(ts = Date.now()) {
  const date = new Date(Number(ts || Date.now()));
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function buildOpsDashboardOverview({
  windowDays = 7,
  warehouseId = "",
  city = "",
  scope = {}
} = {}) {
  const nowTs = Date.now();
  const rangeDays = Math.max(1, Math.min(30, Number(windowDays || 7)));
  const fromTs = nowTs - rangeDays * 24 * 3600 * 1000;
  const warehouseCityMap = new Map(
    warehouses.map((wh) => [String(wh.id || ""), String(wh.city || "")])
  );
  const scopedWarehouseId = String(scope.warehouseId || warehouseId || "").trim();
  const scopedCity = String(scope.city || city || "").trim();
  const sourceOrders = listOrdersForAnalytics({ limit: 50000 });
  const orders = sourceOrders
    .filter((order) => Number(order?.createdAt || 0) >= fromTs)
    .filter((order) => (!scopedWarehouseId ? true : String(order.warehouseId || "") === scopedWarehouseId))
    .filter((order) => {
      if (!scopedCity) {
        return true;
      }
      const orderCity = String(warehouseCityMap.get(String(order.warehouseId || "")) || "");
      return orderCity === scopedCity;
    });
  const orderById = new Map(orders.map((order) => [String(order.orderId || ""), order]));

  const paidStatusSet = new Set(["PAID", "FULFILLING", "COMPLETED"]);
  const summary = {
    windowDays: rangeDays,
    fromTs,
    toTs: nowTs,
    totalOrders: orders.length,
    paidOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    pendingDispatchOrders: 0,
    gmv: 0,
    conversionRate: 0,
    cancelRate: 0,
    avgOrderAmount: 0,
    onTimeFulfillmentRate: 0,
    avgFulfillmentMinutes: 0,
    refundRate: 0,
    complaintRate: 0,
    riskBlockedCount: 0
  };

  const fulfillmentMinutes = [];
  let onTimeCount = 0;
  for (const order of orders) {
    const status = String(order.status || "");
    if (status === "CANCELLED") {
      summary.cancelledOrders += 1;
    }
    if (paidStatusSet.has(status)) {
      summary.paidOrders += 1;
    }
    if (status === "COMPLETED") {
      summary.completedOrders += 1;
    }
    if (status === "PAID" && String(order.dispatchStatus || "") === "WAITING_ACCEPT") {
      summary.pendingDispatchOrders += 1;
    }
    const paidAt = Number(order.paidAt || 0);
    const amount = Number(order?.summary?.totalAmount || 0);
    if (paidAt > 0 && Number.isFinite(amount) && amount > 0) {
      summary.gmv += amount;
    }
    const completedAt = Number(order.completedAt || 0);
    const etaMinutes = Number(order?.summary?.etaMinutes || 0);
    if (paidAt > 0 && completedAt > paidAt) {
      const minutes = Math.ceil((completedAt - paidAt) / 60000);
      fulfillmentMinutes.push(minutes);
      if (etaMinutes > 0 && minutes <= etaMinutes + DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES) {
        onTimeCount += 1;
      }
    }
  }
  summary.gmv = Number(summary.gmv.toFixed(2));
  summary.conversionRate =
    summary.totalOrders > 0 ? Number((summary.paidOrders / summary.totalOrders).toFixed(4)) : 0;
  summary.cancelRate =
    summary.totalOrders > 0 ? Number((summary.cancelledOrders / summary.totalOrders).toFixed(4)) : 0;
  summary.avgOrderAmount =
    summary.paidOrders > 0 ? Number((summary.gmv / summary.paidOrders).toFixed(2)) : 0;
  summary.onTimeFulfillmentRate =
    fulfillmentMinutes.length > 0 ? Number((onTimeCount / fulfillmentMinutes.length).toFixed(4)) : 0;
  summary.avgFulfillmentMinutes =
    fulfillmentMinutes.length > 0
      ? Number(
          (
            fulfillmentMinutes.reduce((acc, current) => acc + Number(current || 0), 0) /
            fulfillmentMinutes.length
          ).toFixed(2)
        )
      : 0;

  const sourceAfterSales = listAfterSaleTicketsForAnalytics({ limit: 50000 });
  const afterSales = sourceAfterSales
    .filter((ticket) => Number(ticket.createdAt || 0) >= fromTs)
    .filter((ticket) => {
      if (!scopedWarehouseId && !scopedCity) {
        return true;
      }
      const order = orderById.get(String(ticket.orderId || ""));
      if (!order) {
        return false;
      }
      if (scopedWarehouseId && String(order.warehouseId || "") !== scopedWarehouseId) {
        return false;
      }
      if (scopedCity) {
        const orderCity = String(warehouseCityMap.get(String(order.warehouseId || "")) || "");
        if (orderCity !== scopedCity) {
          return false;
        }
      }
      return true;
    });
  const refundDoneOrderIds = new Set(
    afterSales
      .filter(
        (ticket) =>
          String(ticket.type || "") === "REFUND" && String(ticket.refundStatus || "") === "DONE"
      )
      .map((ticket) => String(ticket.orderId || ""))
      .filter(Boolean)
  );
  summary.refundRate =
    summary.paidOrders > 0 ? Number((refundDoneOrderIds.size / summary.paidOrders).toFixed(4)) : 0;
  const complaintCount = afterSales.filter((ticket) => {
    const reason = String(ticket.reason || "");
    const description = String(ticket.description || "");
    return reason.includes("投诉") || description.includes("投诉");
  }).length;
  summary.complaintRate =
    summary.completedOrders > 0 ? Number((complaintCount / summary.completedOrders).toFixed(4)) : 0;

  const riskLogs = listRiskEvaluationLogs({ allowed: false, limit: 1000 });
  summary.riskBlockedCount = riskLogs.filter((item) => {
    if (Number(item.ts || 0) < fromTs) {
      return false;
    }
    if (scopedCity && String(item.city || "") !== scopedCity) {
      return false;
    }
    return true;
  }).length;

  const trend = [];
  const dailyMap = new Map();
  for (const order of orders) {
    const key = toDayKey(order.createdAt || nowTs);
    const existing = dailyMap.get(key) || {
      day: key,
      orderCount: 0,
      paidOrderCount: 0,
      gmv: 0
    };
    existing.orderCount += 1;
    if (paidStatusSet.has(String(order.status || ""))) {
      existing.paidOrderCount += 1;
    }
    if (Number(order.paidAt || 0) > 0) {
      existing.gmv = Number((existing.gmv + Number(order?.summary?.totalAmount || 0)).toFixed(2));
    }
    dailyMap.set(key, existing);
  }
  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    const dayTs = startOfDayTs(nowTs - offset * 24 * 3600 * 1000);
    const key = toDayKey(dayTs);
    const item = dailyMap.get(key) || {
      day: key,
      orderCount: 0,
      paidOrderCount: 0,
      gmv: 0
    };
    trend.push(item);
  }

  return {
    summary,
    trend,
    scope: {
      warehouseId: scopedWarehouseId,
      city: scopedCity,
      scopeType: String(scope.scopeType || "ALL")
    }
  };
}

async function runWithIdempotency(req, res, { scope, handler }) {
  const idempotencyKey = String(req.headers["x-idempotency-key"] || "").trim();
  if (!idempotencyKey) {
    const direct = await handler({ enabled: false, key: "" });
    return res.status(direct.statusCode || 200).json(direct.body || {});
  }
  const claim = claimIdempotency({
    scope: String(scope || req.path),
    key: idempotencyKey,
    fingerprint: buildIdempotencyFingerprint({
      method: req.method,
      path: req.path,
      body: req.body || {}
    })
  });
  if (!claim.ok) {
    return res.status(409).json({
      code: claim.code,
      message: claim.message
    });
  }
  if (claim.replay) {
    return res.status(claim.record.statusCode || 200).json({
      ...(claim.record.response || {}),
      idempotent: true,
      replayed: true
    });
  }

  try {
    const out = await handler({ enabled: true, key: idempotencyKey });
    const statusCode = Number(out?.statusCode || 200);
    const body = out?.body || {};
    completeIdempotency({
      claimKey: claim.claimKey,
      statusCode,
      response: body
    });
    return res.status(statusCode).json({
      ...body,
      idempotent: false
    });
  } catch (err) {
    releaseIdempotency({ claimKey: claim.claimKey });
    logError("idempotency.handler_error", {
      traceId: String(req.traceId || ""),
      scope: String(scope || req.path),
      message: err?.message || "unknown_error"
    });
    return res.status(500).json({
      code: "INTERNAL_ERROR",
      message: "系统繁忙，请稍后重试"
    });
  }
}

function safeWsSend(socket, payload) {
  if (socket.readyState !== 1) {
    return;
  }
  socket.send(JSON.stringify(payload));
}

function broadcastOrderUpdate(order, reason = "order_update") {
  const orderId = String(order?.orderId || "");
  if (!orderId) {
    return;
  }
  const message = {
    type: "order_update",
    reason,
    order: toOrderResponse(order),
    ts: Date.now()
  };

  for (const client of wsClients) {
    if (client.orderIds.size > 0 && !client.orderIds.has(orderId)) {
      continue;
    }
    safeWsSend(client.socket, message);
  }
}

function attachRealtimeServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (socket) => {
    const client = {
      socket,
      orderIds: new Set()
    };
    wsClients.add(client);
    safeWsSend(socket, { type: "connected", ts: Date.now() });

    socket.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw || ""));
        if (msg?.action === "subscribe_order" && msg.orderId) {
          client.orderIds.add(String(msg.orderId));
          safeWsSend(socket, {
            type: "subscribed",
            orderId: String(msg.orderId),
            ts: Date.now()
          });
          return;
        }
        if (msg?.action === "unsubscribe_order" && msg.orderId) {
          client.orderIds.delete(String(msg.orderId));
          safeWsSend(socket, {
            type: "unsubscribed",
            orderId: String(msg.orderId),
            ts: Date.now()
          });
          return;
        }
        if (msg?.action === "subscribe_all") {
          client.orderIds.clear();
          safeWsSend(socket, { type: "subscribed_all", ts: Date.now() });
          return;
        }
        if (msg?.action === "ping") {
          safeWsSend(socket, { type: "pong", ts: Date.now() });
        }
      } catch (_err) {
        safeWsSend(socket, { type: "error", message: "invalid_message" });
      }
    });

    socket.on("close", () => {
      wsClients.delete(client);
    });
    socket.on("error", () => {
      wsClients.delete(client);
    });
  });
}

function parseLatLng(body) {
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  const valid = Number.isFinite(lat) && Number.isFinite(lng);
  return valid ? { lat, lng } : null;
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  return items
    .map((line) => ({
      skuId: String(line?.skuId || "").trim(),
      qty: Number(line?.qty || 0)
    }))
    .filter((line) => line.skuId && line.qty > 0);
}

function attachAvailableStock(warehouseId, rawItems) {
  const enrichedCatalog = getWarehouseCatalogItems(warehouseId, {
    includeOffShelf: true
  });
  const detailBySkuId = new Map(enrichedCatalog.map((item) => [item.skuId, item]));
  return rawItems.map((item) => {
    const availableStock = getAvailableStock(warehouseId, item.skuId, item.stock);
    const detail = detailBySkuId.get(item.skuId) || {};
    return { ...item, ...detail, availableStock };
  });
}

async function findBestWarehouse(lat, lng) {
  const selection = await selectWarehouseByRules(lat, lng);
  return selection.best;
}

function canFulfillAllItems(warehouseId, normalizedItems) {
  const warehouseItems = catalogByWarehouse[warehouseId] || [];
  for (const line of normalizedItems) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (!sku) {
      return false;
    }
    const availableStock = getAvailableStock(warehouseId, sku.skuId, sku.stock);
    if (line.qty > availableStock) {
      return false;
    }
  }
  return true;
}

async function selectWarehouseByRules(lat, lng, normalizedItems = []) {
  const rawCandidates = warehouses.filter((wh) => isWithinServiceArea(wh, lat, lng));
  if (rawCandidates.length === 0) {
    return {
      rawCandidates,
      withinDistanceCandidates: [],
      stockMatchedCandidates: [],
      best: null
    };
  }

  const scored = await Promise.all(
    rawCandidates.map(async (warehouse) => {
      const route = await getRouteEstimate(warehouse, lat, lng);
      return { warehouse, route };
    })
  );

  const withinDistanceCandidates = scored.filter(
    (candidate) => Number(candidate.route.distanceKm) <= MAX_DELIVERY_DISTANCE_KM
  );
  withinDistanceCandidates.sort((a, b) => a.route.etaMinutes - b.route.etaMinutes);

  const stockMatchedCandidates =
    normalizedItems.length > 0
      ? withinDistanceCandidates.filter((candidate) =>
          canFulfillAllItems(candidate.warehouse.id, normalizedItems)
        )
      : withinDistanceCandidates;

  return {
    rawCandidates,
    withinDistanceCandidates,
    stockMatchedCandidates,
    best: stockMatchedCandidates[0] || null
  };
}

function getWarehouseCapacityStatus(warehouseId = "") {
  const activeOrderCount = countActiveOrdersByWarehouse(warehouseId);
  if (activeOrderCount >= WAREHOUSE_SATURATED_ORDER_THRESHOLD) {
    return {
      status: "SATURATED",
      activeOrderCount,
      etaMultiplier: 1.5,
      tip: "当前运力紧张，送达时效会有明显波动"
    };
  }
  if (activeOrderCount >= WAREHOUSE_BUSY_ORDER_THRESHOLD) {
    return {
      status: "BUSY",
      activeOrderCount,
      etaMultiplier: 1.25,
      tip: "当前仓配送繁忙，预计送达会稍有延迟"
    };
  }
  return {
    status: "NORMAL",
    activeOrderCount,
    etaMultiplier: 1,
    tip: "当前运力充足"
  };
}

function getRiderMaxInFlight(rider) {
  const configured = Number(rider?.maxInFlight || RIDER_MAX_ACTIVE_ORDERS);
  return Math.max(1, Number.isFinite(configured) ? configured : RIDER_MAX_ACTIVE_ORDERS);
}

function buildRiderWorkload(rider, { excludeOrderId = "" } = {}) {
  const activeOrderCount = countRiderActiveOrders(String(rider?.riderId || ""), { excludeOrderId });
  const maxInFlight = getRiderMaxInFlight(rider);
  return {
    riderId: String(rider?.riderId || ""),
    riderName: String(rider?.riderName || ""),
    active: Boolean(rider?.active),
    maxInFlight,
    activeOrderCount,
    availableSlots: Math.max(0, maxInFlight - activeOrderCount)
  };
}

function listRiderWorkloads({ excludeOrderId = "", includeInactive = false } = {}) {
  return riders
    .filter((rider) => (includeInactive ? true : rider.active !== false))
    .map((rider) => buildRiderWorkload(rider, { excludeOrderId }))
    .sort((a, b) => {
      const activeDiff = Number(a.activeOrderCount || 0) - Number(b.activeOrderCount || 0);
      if (activeDiff !== 0) {
        return activeDiff;
      }
      return String(a.riderId || "").localeCompare(String(b.riderId || ""));
    });
}

function ensureRiderCapacityAvailable({ riderId, orderId = "" }) {
  const normalizedRiderId = String(riderId || "").trim();
  if (!normalizedRiderId) {
    return {
      ok: false,
      code: "INVALID_RIDER",
      message: "缺少骑手信息"
    };
  }
  const rider = riders.find((item) => item.riderId === normalizedRiderId);
  if (!rider || rider.active === false) {
    return {
      ok: false,
      code: "RIDER_NOT_AVAILABLE",
      message: "骑手不存在或不可用"
    };
  }
  const workload = buildRiderWorkload(rider, { excludeOrderId: orderId });
  if (workload.activeOrderCount >= workload.maxInFlight) {
    return {
      ok: false,
      code: "RIDER_CAPACITY_EXCEEDED",
      message: `骑手在途单已达上限(${workload.maxInFlight})`,
      workload
    };
  }
  return {
    ok: true,
    rider,
    workload
  };
}

function pickRiderForTimeoutDispatch({ orderId = "" } = {}) {
  const workloads = listRiderWorkloads({ excludeOrderId: orderId, includeInactive: false }).filter(
    (item) => item.availableSlots > 0
  );
  return workloads[0] || null;
}

function recordPaymentFinanceLedger({ order, transactionId, source = "payment_callback" }) {
  if (!order?.orderId || !transactionId) {
    return { ok: false, code: "INVALID_PAYMENT_LEDGER_REQUEST" };
  }
  const amount = Number(order?.summary?.totalAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: "INVALID_FINANCE_AMOUNT" };
  }
  return recordPaymentLedger({
    eventKey: `payment:${order.orderId}`,
    orderId: order.orderId,
    transactionId,
    amount,
    channel: "WECHAT_PAY",
    occurredAt: Number(order.paidAt || Date.now()),
    operator: source,
    note: "订单支付入账",
    meta: {
      orderStatus: String(order.status || "")
    }
  });
}

function recordPaidChannelEvent(order, { source = "payment", traceId = "", transactionId = "" } = {}) {
  if (!order?.orderId) {
    return { ok: false, code: "INVALID_ORDER_ID" };
  }
  const channelCode = normalizeChannelCode(order?.summary?.channelCode || "DIRECT");
  const event = recordChannelEvent({
    eventKey: `channel:order_paid:${order.orderId}`,
    channelCode,
    userId: String(order.customerId || "").trim(),
    orderId: order.orderId,
    eventType: "ORDER_PAID",
    amount: Number(order?.summary?.totalAmount || 0),
    ts: Number(order.paidAt || Date.now())
  });
  if (!event.ok) {
    logWarn("marketing.channel_event_failed", {
      traceId,
      source,
      orderId: order.orderId,
      eventType: "ORDER_PAID",
      transactionId: String(transactionId || ""),
      code: event.code
    });
  }
  const abConversion = recordAbOrderPaidConversion({
    userId: String(order.customerId || "").trim(),
    orderId: order.orderId,
    amount: Number(order?.summary?.totalAmount || 0),
    ts: Number(order.paidAt || Date.now())
  });
  if (!abConversion.ok) {
    logWarn("marketing.ab_conversion_record_failed", {
      traceId,
      source,
      orderId: order.orderId,
      code: abConversion.code
    });
  }
  return event;
}

function recordRefundFinanceLedger({
  ticket,
  source = "refund_callback",
  channel = "WECHAT_PAY",
  refundId = "",
  channelRefundNo = ""
}) {
  if (!ticket?.afterSaleId) {
    return { ok: false, code: "INVALID_REFUND_LEDGER_REQUEST" };
  }
  const amount = Number(ticket.refundRequestedAmount || ticket.approvedAmount || ticket.requestedAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: "INVALID_FINANCE_AMOUNT" };
  }
  const normalizedRefundId = String(refundId || ticket.refundId || "").trim();
  const eventKey = `refund:${ticket.afterSaleId}:${normalizedRefundId || "MANUAL"}`;
  return recordRefundLedger({
    eventKey,
    orderId: ticket.orderId,
    afterSaleId: ticket.afterSaleId,
    refundId: normalizedRefundId,
    amount,
    channel,
    occurredAt: Number(ticket.refundDoneAt || Date.now()),
    operator: source,
    note: "售后退款出账",
    meta: {
      channelRefundNo: String(channelRefundNo || ticket.channelRefundNo || ""),
      refundStatus: String(ticket.refundStatus || "")
    }
  });
}

function calcAdjustedEta(baseEtaMinutes, etaMultiplier = 1) {
  const eta = Number(baseEtaMinutes || 0);
  const multiplier = Number(etaMultiplier || 1);
  if (!Number.isFinite(eta) || eta <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(eta * Math.max(1, multiplier)));
}

function hitBlockedAddressKeyword(addressText = "") {
  const text = String(addressText || "").trim();
  if (!text) {
    return "";
  }
  return ADDRESS_BLOCKED_KEYWORDS.find((kw) => text.includes(kw)) || "";
}

function normalizeChannelCode(channelCode = "") {
  const normalized = String(channelCode || "")
    .trim()
    .toUpperCase();
  return normalized || "DIRECT";
}

function applyMarketingDiscountToSummary({
  summary,
  warehouse,
  userId = "",
  hasCoupon = false
}) {
  const baseOriginal = Number(summary?.originalTotalAmount || 0);
  const couponDiscountAmount = Number(summary?.discountAmount || 0);
  const matched = resolveBestFullReductionRule({
    amount: baseOriginal,
    city: warehouse?.city || "",
    warehouseId: warehouse?.id || "",
    at: Date.now()
  });
  let marketingDiscountAmount = 0;
  if (matched && (!hasCoupon || matched.stackableWithCoupon)) {
    marketingDiscountAmount = Math.min(
      Math.max(0, baseOriginal - couponDiscountAmount),
      Number(matched.discountAmount || 0)
    );
  }
  const totalDiscountAmount = Number((couponDiscountAmount + marketingDiscountAmount).toFixed(2));
  const totalAmount = Number(Math.max(0, baseOriginal - totalDiscountAmount).toFixed(2));
  const marketingTags = [];
  if (matched && marketingDiscountAmount > 0) {
    marketingTags.push({
      type: "FULL_REDUCTION",
      ruleId: matched.ruleId,
      name: matched.name,
      discountAmount: marketingDiscountAmount
    });
  }
  return {
    ...summary,
    discountAmount: totalDiscountAmount,
    totalAmount,
    couponDiscountAmount: Number(couponDiscountAmount.toFixed(2)),
    marketingDiscountAmount: Number(marketingDiscountAmount.toFixed(2)),
    marketingTags,
    channelCode: normalizeChannelCode(summary?.channelCode || ""),
    pricingVersion: "v3.marketing_risk"
  };
}

function evaluateRiskForOrderRequest({
  userId,
  warehouse,
  userAgeConfirmed,
  userAge = 0,
  realNameVerified = false,
  deviceFingerprint = ""
}) {
  if (!userAgeConfirmed) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "AGE_CONFIRM_REQUIRED",
        message: "请先确认已满 18 周岁"
      }
    };
  }
  const risk = evaluateOrderRisk({
    userId,
    deviceFingerprint,
    realNameVerified,
    userAge,
    city: warehouse?.city || "",
    currentHour: new Date().getHours()
  });
  if (!risk.allowed) {
    return {
      ok: false,
      httpStatus: 403,
      error: {
        code: risk.code || "RISK_BLOCKED",
        message: risk.message || "订单触发风控限制",
        riskScore: risk.riskScore,
        riskTags: risk.tags || []
      }
    };
  }
  return {
    ok: true,
    risk
  };
}

function ensureCouponTemplate(couponCode) {
  const normalizedCode = String(couponCode || "")
    .trim()
    .toUpperCase();
  const def = EXCLUSIVE_COUPON_DEFS[normalizedCode];
  if (!normalizedCode || !def) {
    return { ok: false, code: "COUPON_TEMPLATE_NOT_FOUND" };
  }
  const nowTs = Date.now();
  return upsertCoupon({
    couponCode: normalizedCode,
    name: def.name,
    discountAmount: Number(def.discountAmount || 0),
    minSpendAmount: Number(def.minSpendAmount || 0),
    perUserLimit: 1,
    totalLimit: 0,
    claimRequired: true,
    validFrom: nowTs - 3600 * 1000,
    validTo: nowTs + 180 * 24 * 3600 * 1000,
    status: "ACTIVE",
    remark: "SYSTEM_AUTO_TEMPLATE"
  });
}

function grantExclusiveCouponsForUser(userId, couponCodes = []) {
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId || !Array.isArray(couponCodes) || couponCodes.length === 0) {
    return [];
  }
  const granted = [];
  const uniqueCodes = Array.from(
    new Set(
      couponCodes
        .map((code) =>
          String(code || "")
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    )
  );
  for (const code of uniqueCodes) {
    const template = ensureCouponTemplate(code);
    if (!template.ok) {
      continue;
    }
    const claim = claimCouponForUser({
      couponCode: code,
      userId: normalizedUserId
    });
    if (!claim.ok) {
      continue;
    }
    granted.push({
      couponCode: code,
      idempotent: Boolean(claim.idempotent)
    });
  }
  return granted;
}

async function buildDispatchDecision(lat, lng) {
  const selection = await selectWarehouseByRules(lat, lng);
  const best = selection.best;
  if (!best) {
    if (selection.rawCandidates.length > 0 && selection.withinDistanceCandidates.length === 0) {
      return {
        serviceable: false,
        code: "OUT_OF_MAX_DISTANCE",
        message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
      };
    }
    return {
      serviceable: false,
      code: "OUT_OF_ZONE",
      message: "当前位置暂无可配送前置仓"
    };
  }

  const { warehouse, route } = best;
  const capacity = getWarehouseCapacityStatus(warehouse.id);
  const adjustedEtaMinutes = calcAdjustedEta(route.etaMinutes, capacity.etaMultiplier);
  return {
    serviceable: true,
    warehouse: {
      id: warehouse.id,
      name: warehouse.name,
      city: warehouse.city,
      businessHours: warehouse.businessHours,
      distanceKm: Number(route.distanceKm.toFixed(2)),
      etaMinutes: adjustedEtaMinutes,
      baseEtaMinutes: route.etaMinutes,
      deliveryFee: estimateDeliveryFee(route.distanceKm),
      routeProvider: route.provider,
      serviceCheck: "polygon",
      capacity
    }
  };
}

async function validateAndPriceOrder({
  warehouseId,
  items,
  userAgeConfirmed,
  userAge = 0,
  realNameVerified = false,
  deviceFingerprint = "",
  position,
  selectedAddressText = "",
  couponCode = "",
  channelCode = "",
  userId = ""
}) {
  if (!warehouseId || !Array.isArray(items) || items.length === 0 || !position) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_ORDER_REQUEST",
        message: "warehouseId、items、lat、lng 必填"
      }
    };
  }

  const requestedWarehouse = warehouses.find((wh) => wh.id === warehouseId);
  if (!requestedWarehouse) {
    return {
      ok: false,
      httpStatus: 404,
      error: {
        code: "WAREHOUSE_NOT_FOUND",
        message: "仓库不存在"
      }
    };
  }

  const normalizedItems = normalizeItems(items);
  if (normalizedItems.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_ITEM",
        message: "下单商品无效"
      }
    };
  }
  const blockedKeyword = hitBlockedAddressKeyword(selectedAddressText);
  if (blockedKeyword) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "ADDRESS_RISK_BLOCKED",
        message: `该地址命中禁配规则（${blockedKeyword}），暂不支持酒类配送`
      }
    };
  }

  const selection = await selectWarehouseByRules(position.lat, position.lng, normalizedItems);
  if (selection.rawCandidates.length > 0 && selection.withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "OUT_OF_MAX_DISTANCE",
        message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
      }
    };
  }
  if (!selection.best) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "OUT_OF_STOCK",
        message: "附近可配送仓库存不足，暂无法履约配送"
      }
    };
  }

  const { warehouse, route } = selection.best;
  const riskResult = evaluateRiskForOrderRequest({
    userId,
    warehouse,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint
  });
  if (!riskResult.ok) {
    return {
      ok: false,
      httpStatus: riskResult.httpStatus,
      error: riskResult.error
    };
  }
  const warehouseItems = catalogByWarehouse[warehouse.id] || [];
  let goodsAmount = 0;
  const pricedItems = [];
  const giftItems = [];
  const addOnOptions = [];
  const pricingTags = [];

  for (const line of normalizedItems) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (!sku) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: "INVALID_ITEM",
          message: `商品无效: ${line.skuId}`
        }
      };
    }

    const resolvedLine = resolveSkuOrderLine({
      warehouseId: warehouse.id,
      skuId: line.skuId,
      qty: line.qty,
      userId
    });
    if (!resolvedLine.ok) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: resolvedLine.code,
          message: resolvedLine.message
        }
      };
    }

    const availableStock = getAvailableStock(warehouse.id, sku.skuId, sku.stock);
    if (line.qty > availableStock) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: "OUT_OF_STOCK",
          message: `${sku.name} 库存不足，当前可用 ${availableStock}`
        }
      };
    }

    goodsAmount += Number(resolvedLine.line.lineAmount || 0);
    pricedItems.push({
      ...resolvedLine.line,
      qty: line.qty
    });
    if (Array.isArray(resolvedLine.extension?.gifts)) {
      giftItems.push(...resolvedLine.extension.gifts);
    }
    if (Array.isArray(resolvedLine.extension?.addOnOptions)) {
      addOnOptions.push(...resolvedLine.extension.addOnOptions);
    }
    if (Array.isArray(resolvedLine.extension?.priceTags)) {
      pricingTags.push(...resolvedLine.extension.priceTags);
    }
  }

  const linearDistanceKm = haversineKm(position.lat, position.lng, warehouse.lat, warehouse.lng);
  const capacity = getWarehouseCapacityStatus(warehouse.id);
  const adjustedEtaMinutes = calcAdjustedEta(route.etaMinutes, capacity.etaMultiplier);
  const deliveryFee = estimateDeliveryFee(route.distanceKm);
  const originalTotalAmount = goodsAmount + deliveryFee;
  const couponQuote = quoteCouponDiscount({
    couponCode,
    userId,
    amount: originalTotalAmount
  });
  if (!couponQuote.ok) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: couponQuote.code,
        message: couponQuote.message
      }
    };
  }
  const discountAmount = Number(couponQuote.discountAmount || 0);
  const normalizedChannelCode = normalizeChannelCode(channelCode);
  const warehouseSwitched = warehouse.id !== requestedWarehouse.id;
  const baseSummary = {
    warehouseId: warehouse.id,
    goodsAmount,
    deliveryFee,
    originalTotalAmount: Number(originalTotalAmount.toFixed(2)),
    discountAmount,
    totalAmount: Number(Math.max(0, originalTotalAmount - discountAmount).toFixed(2)),
    coupon: couponQuote.applied
      ? {
          couponCode: String(couponCode || "").trim().toUpperCase(),
          discountAmount,
          userId: String(userId || "")
        }
      : null,
    channelCode: normalizedChannelCode,
    etaMinutes: adjustedEtaMinutes,
    baseEtaMinutes: route.etaMinutes,
    capacityStatus: capacity.status,
    capacityTip: capacity.tip,
    activeOrderCount: capacity.activeOrderCount,
    giftItems,
    addOnOptions,
    pricingTags,
    routeProvider: route.provider,
    routeDistanceKm: Number(route.distanceKm.toFixed(2)),
    linearDistanceKm: Number(linearDistanceKm.toFixed(2))
  };
  const summary = applyMarketingDiscountToSummary({
    summary: baseSummary,
    warehouse,
    userId,
    hasCoupon: Boolean(baseSummary.coupon)
  });
  summary.riskScore = Number(riskResult.risk?.riskScore || 0);
  summary.riskTags = Array.isArray(riskResult.risk?.tags) ? riskResult.risk.tags : [];
  summary.riskReviewRequired = Boolean(riskResult.risk?.requiresReview);
  summary.realNameVerified = Boolean(realNameVerified);
  summary.deviceFingerprint = String(deviceFingerprint || "");

  return {
    ok: true,
    payload: {
      warehouse,
      warehouseSwitched,
      requestedWarehouseId: requestedWarehouse.id,
      pricedItems,
      summary
    }
  };
}

function toOrderResponse(order) {
  const deliveryMeta = computeDeliveryProgress(order);
  return {
    orderId: order.orderId,
    status: order.status,
    createdAt: order.createdAt,
    payExpireAt: order.payExpireAt,
    paidAt: order.paidAt,
    fulfillingAt: order.fulfillingAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
    cancelReason: order.cancelReason,
    stockRestored: order.stockRestored,
    stockDeductPolicy: order.stockDeductPolicy,
    stockDeducted: order.stockDeducted,
    dispatchStatus: order.dispatchStatus,
    dispatchQueuedAt: order.dispatchQueuedAt,
    dispatchAcceptedAt: order.dispatchAcceptedAt,
    dispatchReassignedAt: order.dispatchReassignedAt,
    dispatchReassignReason: order.dispatchReassignReason,
    riderId: order.riderId,
    riderName: order.riderName,
    deliveryStage: order.deliveryStage,
    pickingAt: order.pickingAt,
    deliveringAt: order.deliveringAt,
    deliveredAt: order.deliveredAt,
    riderLastLocation: order.riderLastLocation,
    remainingDistanceKm: deliveryMeta.remainingDistanceKm,
    dynamicEtaMinutes: deliveryMeta.dynamicEtaMinutes,
    position: order.position,
    warehouseId: order.warehouseId,
    parentTradeNo: String(order.parentTradeNo || ""),
    splitIndex: Number(order.splitIndex || 0),
    customerId: order.customerId,
    memberLevel: String(order.memberLevel || ""),
    dispatchPriority: Number(order.dispatchPriority || 0),
    dispatchPriorityReason: String(order.dispatchPriorityReason || ""),
    selectedAddressText: order.selectedAddressText,
    memberRewardIssued: Boolean(order.memberRewardIssued),
    memberRewardIssuedAt: Number(order.memberRewardIssuedAt || 0) || null,
    memberRewardPoints: Number(order.memberRewardPoints || 0),
    memberRewardUserId: String(order.memberRewardUserId || ""),
    summary: order.summary,
    items: order.items
  };
}

function toAfterSaleResponse(ticket) {
  return {
    afterSaleId: ticket.afterSaleId,
    orderId: ticket.orderId,
    type: ticket.type,
    status: ticket.status,
    reason: ticket.reason,
    description: ticket.description,
    requestedAmount: ticket.requestedAmount,
    approvedAmount: ticket.approvedAmount,
    refundStatus: ticket.refundStatus,
    reverseStatus: ticket.reverseStatus,
    resendStatus: ticket.resendStatus,
    logisticsNo: ticket.logisticsNo,
    reverseWaybillNo: ticket.reverseWaybillNo,
    refundDoneAt: ticket.refundDoneAt,
    reversePickedAt: ticket.reversePickedAt,
    reverseReceivedAt: ticket.reverseReceivedAt,
    reverseRestockedAt: ticket.reverseRestockedAt,
    resendShippedAt: ticket.resendShippedAt,
    resendDeliveredAt: ticket.resendDeliveredAt,
    refundId: ticket.refundId,
    refundRequestedAmount: ticket.refundRequestedAmount,
    refundRequestedAt: ticket.refundRequestedAt,
    refundFailReason: ticket.refundFailReason,
    channelRefundNo: ticket.channelRefundNo,
    refundLastProbeAt: ticket.refundLastProbeAt,
    refundProviderStatus: ticket.refundProviderStatus,
    refundProviderMessage: ticket.refundProviderMessage,
    reviewRemark: ticket.reviewRemark,
    completeRemark: ticket.completeRemark,
    applicant: ticket.applicant,
    reviewer: ticket.reviewer,
    operator: ticket.operator,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    logs: Array.isArray(ticket.logs) ? ticket.logs : []
  };
}

function computeDeliveryProgress(order) {
  const riderLoc = order?.riderLastLocation;
  const userLoc = order?.position;
  if (
    !riderLoc ||
    !userLoc ||
    !Number.isFinite(Number(riderLoc.lat)) ||
    !Number.isFinite(Number(riderLoc.lng)) ||
    !Number.isFinite(Number(userLoc.lat)) ||
    !Number.isFinite(Number(userLoc.lng))
  ) {
    return { remainingDistanceKm: null, dynamicEtaMinutes: null };
  }

  const remainingDistanceKm = haversineKm(
    Number(riderLoc.lat),
    Number(riderLoc.lng),
    Number(userLoc.lat),
    Number(userLoc.lng)
  );
  const speedKmh = Math.max(8, Number(riderLoc.speedKmh || 18));
  const dynamicEtaMinutes =
    order.deliveryStage === "DELIVERED"
      ? 0
      : Math.max(1, Math.ceil((remainingDistanceKm / speedKmh) * 60));
  return {
    remainingDistanceKm: Number(remainingDistanceKm.toFixed(2)),
    dynamicEtaMinutes
  };
}

function calculateMemberRewardPoints(order) {
  const amount = Number(order?.summary?.totalAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0 || MEMBER_POINTS_PER_CNY <= 0) {
    return 0;
  }
  return Math.max(1, Math.floor(amount * MEMBER_POINTS_PER_CNY));
}

function shouldIssueDelayCompensationCoupon(order) {
  const paidAt = Number(order?.paidAt || 0);
  const completedAt = Number(order?.completedAt || 0);
  const promisedEtaMinutes = Number(order?.summary?.etaMinutes || 0);
  if (!Number.isFinite(paidAt) || !Number.isFinite(completedAt) || paidAt <= 0 || completedAt <= paidAt) {
    return false;
  }
  if (!Number.isFinite(promisedEtaMinutes) || promisedEtaMinutes <= 0) {
    return false;
  }
  const actualMinutes = Math.ceil((completedAt - paidAt) / 60000);
  return actualMinutes > promisedEtaMinutes + DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES;
}

function issueMemberRewardForCompletedOrder(order, operator = "system") {
  if (!order || !order.orderId) {
    return { rewarded: false, reason: "INVALID_ORDER" };
  }
  if (order.memberRewardIssued) {
    return { rewarded: false, idempotent: true, reason: "ALREADY_REWARDED", order };
  }
  const userId = String(order.customerId || order?.summary?.coupon?.userId || "").trim();
  if (!userId) {
    return { rewarded: false, reason: "NO_CUSTOMER" };
  }
  const rewardPoints = calculateMemberRewardPoints(order);
  if (rewardPoints <= 0) {
    return { rewarded: false, reason: "ZERO_POINTS" };
  }

  const statsResult = recordMemberOrderCompletion({
    userId,
    orderId: order.orderId,
    amount: Number(order?.summary?.totalAmount || 0),
    completedAt: Number(order.completedAt || Date.now())
  });
  if (!statsResult.ok) {
    return { rewarded: false, reason: statsResult.code, error: statsResult };
  }

  const adjustResult = adjustMemberPoints({
    userId,
    delta: rewardPoints,
    reason: "ORDER_COMPLETED_REWARD",
    sourceType: "ORDER",
    sourceId: order.orderId,
    operator
  });
  if (!adjustResult.ok) {
    return { rewarded: false, reason: adjustResult.code, error: adjustResult };
  }
  const benefitsSnapshot = getMemberBenefitsSnapshot(userId);
  const exclusiveCodes = Array.isArray(benefitsSnapshot?.benefits?.exclusiveCouponCodes)
    ? benefitsSnapshot.benefits.exclusiveCouponCodes
    : [];
  const levelGrantedCoupons = grantExclusiveCouponsForUser(userId, exclusiveCodes);
  const delayCompensationGrantedCoupons = shouldIssueDelayCompensationCoupon(order)
    ? grantExclusiveCouponsForUser(userId, [DELIVERY_DELAY_COMPENSATION_COUPON_CODE])
    : [];

  const markReward = markOrderMemberRewardIssued(order.orderId, {
    userId,
    points: rewardPoints
  });
  if (!markReward.ok) {
    return { rewarded: false, reason: markReward.code, error: markReward };
  }

  return {
    rewarded: true,
    points: rewardPoints,
    profile: adjustResult.profile,
    levelGrantedCoupons,
    delayCompensationGrantedCoupons,
    order: markReward.order
  };
}

function deductStockForOrder(order) {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return { ok: false, code: "INVALID_ORDER_ITEMS", message: "订单商品无效" };
  }
  const warehouseItems = catalogByWarehouse[order.warehouseId] || [];
  for (const line of order.items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (!sku || sku.stock < line.qty) {
      return {
        ok: false,
        code: "STOCK_CHANGED",
        message: `${line.name} 库存发生变化，请重新下单`
      };
    }
  }
  for (const line of order.items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    sku.stock -= line.qty;
  }
  return { ok: true };
}

function restoreStockForOrder(order) {
  if (!order || order.stockRestored || !order.stockDeducted) {
    return;
  }
  const warehouseItems = catalogByWarehouse[order.warehouseId] || [];
  for (const line of order.items || []) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (sku) {
      sku.stock += line.qty;
    }
  }
  markOrderStockRestored(order.orderId);
}

function restoreStockForDraft({ warehouseId, items = [] }) {
  const warehouseItems = catalogByWarehouse[String(warehouseId || "")] || [];
  for (const line of items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (sku) {
      sku.stock += Number(line.qty || 0);
    }
  }
}

function settleInventoryForCancelledOrder(order) {
  if (!order) {
    return;
  }
  releaseStockLock(order.orderId);
  releaseCouponForOrder(order.orderId, order.cancelReason || "ORDER_CANCELLED");
  if (order.stockDeducted) {
    restoreStockForOrder(order);
  }
}

function nextTradeNo() {
  return `trd_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

async function createOrderByReservationToken({
  actor,
  reservationToken,
  orderExt = {}
}) {
  const normalizedToken = String(reservationToken || "").trim();
  if (!normalizedToken) {
    return {
      ok: false,
      httpStatus: 400,
      body: { code: "MISSING_RESERVATION_TOKEN", message: "缺少 reservationToken" }
    };
  }
  const existingOrder = findOrderByReservationToken(normalizedToken);
  if (existingOrder) {
    return {
      ok: true,
      httpStatus: 200,
      body: { ok: true, order: toOrderResponse(existingOrder) },
      order: existingOrder,
      reused: true
    };
  }

  const inspected = inspectReservation(normalizedToken);
  if (!inspected.ok) {
    return {
      ok: false,
      httpStatus: 400,
      body: { code: inspected.code, message: inspected.message }
    };
  }
  const reservation = inspected.reservation;
  const orderId = `ord_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const memberBenefits = getMemberBenefitsSnapshot(actor.operator);
  const dispatchPriority = getMemberDispatchPriority(actor.operator);
  const couponCode = String(reservation?.summary?.coupon?.couponCode || "");
  const couponUserId = String(reservation?.summary?.coupon?.userId || actor.operator || "customer").trim();
  let couponConsumed = false;
  if (couponCode) {
    const couponResult = consumeCouponForOrder({
      couponCode,
      userId: couponUserId,
      orderId,
      amount: Number(reservation?.summary?.originalTotalAmount || reservation?.summary?.totalAmount || 0)
    });
    if (!couponResult.ok) {
      return {
        ok: false,
        httpStatus: 400,
        body: {
          code: couponResult.code,
          message: couponResult.message
        }
      };
    }
    couponConsumed = Boolean(couponResult.applied);
  }

  let stockDeducted = false;
  if (STOCK_DEDUCT_POLICY === "CREATE") {
    const deductResult = deductStockForOrder({
      warehouseId: reservation.warehouseId,
      items: reservation.items
    });
    if (!deductResult.ok) {
      if (couponConsumed) {
        releaseCouponForOrder(orderId, "STOCK_DEDUCT_FAILED");
      }
      return {
        ok: false,
        httpStatus: 409,
        body: {
          code: deductResult.code,
          message: deductResult.message
        }
      };
    }
    stockDeducted = true;
  }

  const marked = markReservationUsed(normalizedToken);
  if (!marked.ok) {
    if (stockDeducted) {
      restoreStockForDraft({
        warehouseId: reservation.warehouseId,
        items: reservation.items
      });
    }
    if (couponConsumed) {
      releaseCouponForOrder(orderId, "RESERVATION_MARK_FAILED");
    }
    return {
      ok: false,
      httpStatus: 400,
      body: { code: marked.code, message: marked.message }
    };
  }

  const order = createOrderFromReservation(marked.reservation, {
    orderId,
    customerId: actor.operator,
    memberLevel: String(memberBenefits?.currentLevel || "BRONZE"),
    dispatchPriority,
    dispatchPriorityReason: String(memberBenefits?.benefits?.deliveryPriorityText || "标准出单"),
    stockDeductPolicy: STOCK_DEDUCT_POLICY,
    stockDeducted: stockDeducted,
    stockDeductedAt: stockDeducted ? Date.now() : null,
    ...orderExt
  });

  if (STOCK_DEDUCT_POLICY === "PAY") {
    lockStockForPendingPayment(order);
  }
  const channelCode = normalizeChannelCode(order?.summary?.channelCode || "DIRECT");
  const createdEvent = recordChannelEvent({
    eventKey: `channel:order_created:${order.orderId}`,
    channelCode,
    userId: actor.operator,
    orderId: order.orderId,
    eventType: "ORDER_CREATED",
    amount: Number(order?.summary?.totalAmount || 0),
    ts: Number(order.createdAt || Date.now())
  });
  if (!createdEvent.ok) {
    logWarn("marketing.channel_event_failed", {
      traceId: "",
      orderId: order.orderId,
      eventType: "ORDER_CREATED",
      code: createdEvent.code
    });
  }
  broadcastOrderUpdate(order, "order_created");
  return {
    ok: true,
    httpStatus: 200,
    body: {
      ok: true,
      order: toOrderResponse(order)
    },
    order
  };
}

async function splitCartItemsByWarehouse({ items, position }) {
  const normalizedItems = normalizeItems(items);
  if (!position || normalizedItems.length === 0) {
    return {
      ok: false,
      code: "INVALID_TRADE_SPLIT_REQUEST",
      message: "拆单参数无效"
    };
  }
  const scored = await Promise.all(
    warehouses.map(async (warehouse) => ({
      warehouse,
      route: await getRouteEstimate(warehouse, position.lat, position.lng)
    }))
  );
  const withinDistanceCandidates = scored
    .filter((item) => Number(item.route.distanceKm) <= MAX_DELIVERY_DISTANCE_KM)
    .sort((a, b) => Number(a.route.etaMinutes || 0) - Number(b.route.etaMinutes || 0));
  if (scored.length > 0 && withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_MAX_DISTANCE",
      message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
    };
  }
  if (withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_ZONE",
      message: "当前位置暂无可配送前置仓"
    };
  }
  const groups = new Map();
  for (const line of normalizedItems) {
    const matched = withinDistanceCandidates.find((candidate) =>
      canFulfillAllItems(candidate.warehouse.id, [line])
    );
    if (!matched) {
      return {
        ok: false,
        code: "OUT_OF_STOCK",
        message: `商品 ${line.skuId} 在附近前置仓库存不足`
      };
    }
    const warehouseId = matched.warehouse.id;
    if (!groups.has(warehouseId)) {
      groups.set(warehouseId, []);
    }
    groups.get(warehouseId).push(line);
  }
  return {
    ok: true,
    groups: Array.from(groups.entries()).map(([warehouseId, groupedItems]) => ({
      warehouseId,
      items: groupedItems
    }))
  };
}

async function quoteOrderForAssignedWarehouse({
  warehouseId,
  items,
  position,
  userAgeConfirmed = true,
  userAge = 0,
  realNameVerified = false,
  deviceFingerprint = "",
  selectedAddressText = "",
  channelCode = "",
  userId = ""
}) {
  const warehouse = warehouses.find((item) => item.id === String(warehouseId || ""));
  if (!warehouse) {
    return {
      ok: false,
      httpStatus: 404,
      error: {
        code: "WAREHOUSE_NOT_FOUND",
        message: "仓库不存在"
      }
    };
  }
  const normalizedItems = normalizeItems(items);
  if (normalizedItems.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_ITEM",
        message: "下单商品无效"
      }
    };
  }
  const blockedKeyword = hitBlockedAddressKeyword(selectedAddressText);
  if (blockedKeyword) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "ADDRESS_RISK_BLOCKED",
        message: `该地址命中禁配规则（${blockedKeyword}），暂不支持酒类配送`
      }
    };
  }
  const route = await getRouteEstimate(warehouse, position.lat, position.lng);
  if (Number(route.distanceKm) > MAX_DELIVERY_DISTANCE_KM) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "OUT_OF_MAX_DISTANCE",
        message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
      }
    };
  }
  const riskResult = evaluateRiskForOrderRequest({
    userId,
    warehouse,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint
  });
  if (!riskResult.ok) {
    return {
      ok: false,
      httpStatus: riskResult.httpStatus,
      error: riskResult.error
    };
  }
  const warehouseItems = catalogByWarehouse[warehouse.id] || [];
  const pricedItems = [];
  const giftItems = [];
  const addOnOptions = [];
  const pricingTags = [];
  let goodsAmount = 0;

  for (const line of normalizedItems) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (!sku) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: "INVALID_ITEM",
          message: `商品无效: ${line.skuId}`
        }
      };
    }
    const resolvedLine = resolveSkuOrderLine({
      warehouseId: warehouse.id,
      skuId: line.skuId,
      qty: line.qty,
      userId
    });
    if (!resolvedLine.ok) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: resolvedLine.code,
          message: resolvedLine.message
        }
      };
    }
    const availableStock = getAvailableStock(warehouse.id, sku.skuId, sku.stock);
    if (line.qty > availableStock) {
      return {
        ok: false,
        httpStatus: 400,
        error: {
          code: "OUT_OF_STOCK",
          message: `${sku.name} 库存不足，当前可用 ${availableStock}`
        }
      };
    }
    pricedItems.push({
      ...resolvedLine.line,
      qty: line.qty
    });
    goodsAmount += Number(resolvedLine.line.lineAmount || 0);
    if (Array.isArray(resolvedLine.extension?.gifts)) {
      giftItems.push(...resolvedLine.extension.gifts);
    }
    if (Array.isArray(resolvedLine.extension?.addOnOptions)) {
      addOnOptions.push(...resolvedLine.extension.addOnOptions);
    }
    if (Array.isArray(resolvedLine.extension?.priceTags)) {
      pricingTags.push(...resolvedLine.extension.priceTags);
    }
  }
  const deliveryFee = estimateDeliveryFee(route.distanceKm);
  const capacity = getWarehouseCapacityStatus(warehouse.id);
  const adjustedEtaMinutes = calcAdjustedEta(route.etaMinutes, capacity.etaMultiplier);
  const baseSummary = {
    warehouseId: warehouse.id,
    goodsAmount: Number(goodsAmount.toFixed(2)),
    deliveryFee,
    originalTotalAmount: Number((goodsAmount + deliveryFee).toFixed(2)),
    discountAmount: 0,
    totalAmount: Number((goodsAmount + deliveryFee).toFixed(2)),
    coupon: null,
    channelCode: normalizeChannelCode(channelCode),
    etaMinutes: adjustedEtaMinutes,
    baseEtaMinutes: route.etaMinutes,
    capacityStatus: capacity.status,
    capacityTip: capacity.tip,
    activeOrderCount: capacity.activeOrderCount,
    giftItems,
    addOnOptions,
    pricingTags,
    routeProvider: route.provider,
    routeDistanceKm: Number(route.distanceKm.toFixed(2)),
    linearDistanceKm: Number(haversineKm(position.lat, position.lng, warehouse.lat, warehouse.lng).toFixed(2))
  };
  const summary = applyMarketingDiscountToSummary({
    summary: baseSummary,
    warehouse,
    userId,
    hasCoupon: false
  });
  summary.riskScore = Number(riskResult.risk?.riskScore || 0);
  summary.riskTags = Array.isArray(riskResult.risk?.tags) ? riskResult.risk.tags : [];
  summary.riskReviewRequired = Boolean(riskResult.risk?.requiresReview);
  summary.realNameVerified = Boolean(realNameVerified);
  summary.deviceFingerprint = String(deviceFingerprint || "");
  return {
    ok: true,
    payload: {
      warehouse,
      pricedItems,
      summary
    }
  };
}

function ensureStockDeductedBeforePay(orderId) {
  const order = getOrder(orderId);
  if (!order) {
    return { ok: false, httpStatus: 404, code: "ORDER_NOT_FOUND", message: "订单不存在" };
  }
  if (order.status !== "PENDING_PAYMENT") {
    return { ok: true };
  }
  if (order.stockDeductPolicy !== "PAY" || order.stockDeducted) {
    return { ok: true };
  }
  if (order.payExpireAt <= Date.now()) {
    return { ok: false, httpStatus: 400, code: "PAYMENT_EXPIRED", message: "支付超时，请重新下单" };
  }

  const deductResult = deductStockForOrder(order);
  if (!deductResult.ok) {
    return {
      ok: false,
      httpStatus: 409,
      code: deductResult.code,
      message: deductResult.message
    };
  }
  order.stockDeducted = true;
  order.stockDeductedAt = Date.now();
  releaseStockLock(orderId);
  return { ok: true };
}

function runOrderTimeoutSweep() {
  const expiredOrders = expirePendingPaymentOrders();
  for (const order of expiredOrders) {
    settleInventoryForCancelledOrder(order);
    broadcastOrderUpdate(order, "payment_timeout_cancelled");
  }
  if (expiredOrders.length > 0) {
    logWarn("order.timeout_sweep", {
      expiredCount: expiredOrders.length,
      orderIds: expiredOrders.map((item) => item.orderId)
    });
  }
  return expiredOrders;
}

function runDispatchTimeoutReassignSweep({
  timeoutMinutes = DISPATCH_WAITING_TIMEOUT_MINUTES,
  limit = 50,
  trigger = "manual",
  dryRun = false
} = {}) {
  const resolvedTimeoutMinutesRaw = Number(timeoutMinutes);
  const resolvedTimeoutMinutes = Number.isFinite(resolvedTimeoutMinutesRaw)
    ? Math.max(0, resolvedTimeoutMinutesRaw)
    : DISPATCH_WAITING_TIMEOUT_MINUTES;
  const candidates = listDispatchTimeoutOrders({ timeoutMinutes: resolvedTimeoutMinutes, limit });
  const summary = {
    scanned: candidates.length,
    reassigned: 0,
    capacityBlocked: 0,
    failed: 0,
    items: []
  };

  for (const order of candidates) {
    const rider = pickRiderForTimeoutDispatch({ orderId: order.orderId });
    if (!rider) {
      summary.capacityBlocked += 1;
      summary.items.push({
        orderId: order.orderId,
        result: "capacity_blocked",
        reason: "NO_RIDER_SLOT_AVAILABLE"
      });
      continue;
    }

    if (dryRun) {
      summary.items.push({
        orderId: order.orderId,
        result: "dry_run_candidate",
        riderId: rider.riderId,
        riderName: rider.riderName
      });
      continue;
    }

    const reassignResult = reassignDispatch(
      order.orderId,
      {
        riderId: rider.riderId,
        riderName: rider.riderName
      },
      `AUTO_TIMEOUT_${Math.max(0, Math.trunc(resolvedTimeoutMinutes))}MIN`
    );
    if (!reassignResult.ok) {
      summary.failed += 1;
      summary.items.push({
        orderId: order.orderId,
        result: "failed",
        code: reassignResult.code,
        message: reassignResult.message
      });
      continue;
    }
    summary.reassigned += 1;
    summary.items.push({
      orderId: order.orderId,
      result: "reassigned",
      riderId: rider.riderId,
      riderName: rider.riderName
    });
    broadcastOrderUpdate(reassignResult.order, "dispatch_timeout_auto_reassigned");
  }

  logInfo("dispatch.timeout_reassign_sweep", {
    trigger,
    dryRun: Boolean(dryRun),
    timeoutMinutes: resolvedTimeoutMinutes,
    scanned: summary.scanned,
    reassigned: summary.reassigned,
    capacityBlocked: summary.capacityBlocked,
    failed: summary.failed
  });
  return {
    trigger,
    timeoutMinutes: resolvedTimeoutMinutes,
    dryRun: Boolean(dryRun),
    summary
  };
}

async function runRefundReconcileSweep({
  limit = 50,
  minAgeMs = 30 * 1000,
  trigger = "manual"
} = {}) {
  const candidates = listRefundReconcileCandidates({ limit, minAgeMs });
  const mode = getWechatRefundMode();
  const summary = {
    scanned: candidates.length,
    completed: 0,
    failed: 0,
    processing: 0,
    errors: 0,
    items: []
  };

  for (const ticket of candidates) {
    const probe = await queryWechatRefundStatus(ticket.refundId);
    if (!probe.ok) {
      summary.errors += 1;
      summary.items.push({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        result: "error",
        code: probe.code,
        message: probe.message
      });
      markAfterSaleRefundProbe({
        afterSaleId: ticket.afterSaleId,
        providerStatus: "QUERY_ERROR",
        providerMessage: probe.message
      });
      continue;
    }

    if (probe.final === true) {
      const settled = markAfterSaleRefundCallback({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        success: Boolean(probe.success),
        channelRefundNo: probe.channelRefundNo,
        failReason: probe.failReason
      });
      if (!settled.ok) {
        summary.errors += 1;
        summary.items.push({
          afterSaleId: ticket.afterSaleId,
          refundId: ticket.refundId,
          result: "error",
          code: settled.code,
          message: settled.message
        });
        continue;
      }
      if (probe.success) {
        summary.completed += 1;
        const ledger = recordRefundFinanceLedger({
          ticket: settled.ticket,
          source: "refund_reconcile",
          channel: "WECHAT_PAY",
          refundId: ticket.refundId,
          channelRefundNo: probe.channelRefundNo
        });
        if (!ledger.ok) {
          logWarn("finance.refund_ledger_failed", {
            traceId: "refund_reconcile",
            afterSaleId: ticket.afterSaleId,
            refundId: ticket.refundId,
            code: ledger.code
          });
        }
      } else {
        summary.failed += 1;
      }
      summary.items.push({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        result: probe.success ? "refunded" : "failed",
        providerStatus: probe.providerStatus
      });
      continue;
    }

    summary.processing += 1;
    markAfterSaleRefundProbe({
      afterSaleId: ticket.afterSaleId,
      providerStatus: probe.providerStatus || "PROCESSING",
      providerMessage: ""
    });
    summary.items.push({
      afterSaleId: ticket.afterSaleId,
      refundId: ticket.refundId,
      result: "processing",
      providerStatus: probe.providerStatus
    });
  }

  const run = appendRefundReconcileRun({
    mode,
    trigger,
    summary
  });
  let alert = { ok: false, skipped: true, reason: "no_alert" };
  if (shouldSendRefundReconcileAlert(summary)) {
    alert = await sendRefundReconcileAlert({ mode, trigger, summary });
  }
  logInfo("refund.reconcile_sweep", {
    mode,
    trigger,
    scanned: summary.scanned,
    completed: summary.completed,
    failed: summary.failed,
    processing: summary.processing,
    errors: summary.errors,
    alert: alert?.ok === true ? "sent" : "skipped"
  });

  return {
    mode,
    trigger,
    runId: run.runId,
    runAt: run.runAt,
    summary,
    alert
  };
}

async function runAfterSaleSlaSweep({ trigger = "manual", limit = 300 } = {}) {
  const allTickets = listAfterSaleTickets({ limit: Math.max(1, Math.min(1000, Number(limit || 300))) });
  const nowTs = Date.now();
  const reviewSlaMs = AFTERSALE_REVIEW_SLA_HOURS * 3600 * 1000;
  const processSlaMs = AFTERSALE_PROCESS_SLA_HOURS * 3600 * 1000;
  const cooldownMs = AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES * 60 * 1000;
  const summary = {
    scanned: allTickets.length,
    overdueReview: 0,
    overdueProcessing: 0,
    alertsSent: 0,
    alertsSkipped: 0,
    items: []
  };

  for (const ticket of allTickets) {
    const status = String(ticket?.status || "");
    let code = "";
    let overdueMinutes = 0;
    if (status === "APPLIED") {
      const ageMs = nowTs - Number(ticket.createdAt || nowTs);
      if (ageMs > reviewSlaMs) {
        code = "REVIEW_OVERDUE";
        overdueMinutes = Math.floor((ageMs - reviewSlaMs) / 60000);
        summary.overdueReview += 1;
      }
    } else if (status === "APPROVED" || status === "PROCESSING") {
      const ageMs = nowTs - Number(ticket.updatedAt || ticket.createdAt || nowTs);
      if (ageMs > processSlaMs) {
        code = "PROCESS_OVERDUE";
        overdueMinutes = Math.floor((ageMs - processSlaMs) / 60000);
        summary.overdueProcessing += 1;
      }
    }
    if (!code) {
      continue;
    }
    const item = {
      afterSaleId: ticket.afterSaleId,
      orderId: ticket.orderId,
      type: ticket.type,
      status,
      code,
      overdueMinutes
    };
    summary.items.push(item);
    if (
      shouldAlertAfterSale({
        afterSaleId: ticket.afterSaleId,
        code,
        cooldownMs
      })
    ) {
      summary.alertsSent += 1;
      markAfterSaleAlerted({
        afterSaleId: ticket.afterSaleId,
        code
      });
    } else {
      summary.alertsSkipped += 1;
    }
  }

  const run = appendAfterSaleSlaRun({ trigger, summary });
  let alert = { ok: false, skipped: true, reason: "no_overdue" };
  if (summary.alertsSent > 0) {
    alert = await sendAfterSaleSlaAlert({ trigger, summary });
  }
  logInfo("aftersale.sla_sweep", {
    trigger,
    runId: run.runId,
    scanned: summary.scanned,
    overdueReview: summary.overdueReview,
    overdueProcessing: summary.overdueProcessing,
    alertsSent: summary.alertsSent,
    alertsSkipped: summary.alertsSkipped,
    alert: alert?.ok === true ? "sent" : "skipped"
  });
  return {
    runId: run.runId,
    runAt: run.runAt,
    trigger,
    summary,
    alert
  };
}

async function runOpsMonitorSweep({ trigger = "scheduler" } = {}) {
  const summary = getOpsMetricsSummary({ windowMinutes: OPS_MONITOR_WINDOW_MINUTES });
  const shouldAlert = shouldSendOpsHealthAlert({
    summary,
    errorRateThreshold: OPS_MONITOR_ERROR_RATE_THRESHOLD,
    forbiddenThreshold: OPS_MONITOR_FORBIDDEN_THRESHOLD,
    serverErrorThreshold: OPS_MONITOR_5XX_THRESHOLD
  });
  let alert = { ok: false, skipped: true, reason: "below_threshold" };
  if (
    shouldAlert &&
    canTriggerOpsAlert({
      cooldownMs: OPS_MONITOR_ALERT_COOLDOWN_MINUTES * 60 * 1000
    })
  ) {
    alert = await sendOpsHealthAlert({
      summary,
      windowMinutes: OPS_MONITOR_WINDOW_MINUTES
    });
    if (alert.ok) {
      markOpsAlertTriggered();
    }
  }
  logInfo("ops.monitor_sweep", {
    trigger,
    windowMinutes: OPS_MONITOR_WINDOW_MINUTES,
    total: summary.total,
    forbidden403: summary.forbidden403,
    server5xx: summary.server5xx,
    alert: alert?.ok === true ? "sent" : "skipped"
  });
  return {
    trigger,
    summary,
    alert
  };
}

function parseWechatCallbackBody(body) {
  return {
    orderId: String(body?.orderId || ""),
    transactionId: String(body?.transactionId || "")
  };
}

function parseWechatRefundCallbackBody(body) {
  const successRaw = body?.success;
  const success =
    successRaw === true || successRaw === 1 || String(successRaw || "").toLowerCase() === "true";
  return {
    afterSaleId: String(body?.afterSaleId || ""),
    refundId: String(body?.refundId || ""),
    success,
    channelRefundNo: String(body?.channelRefundNo || ""),
    failReason: String(body?.failReason || "")
  };
}

function getCallbackHeaders(req) {
  return {
    signature: String(req.headers["x-wechat-signature"] || ""),
    timestamp: String(req.headers["x-wechat-timestamp"] || ""),
    nonce: String(req.headers["x-wechat-nonce"] || "")
  };
}

function getWechatPayV3Headers(req) {
  return {
    signature: String(req.headers["wechatpay-signature"] || ""),
    timestamp: String(req.headers["wechatpay-timestamp"] || ""),
    nonce: String(req.headers["wechatpay-nonce"] || ""),
    serial: String(req.headers["wechatpay-serial"] || "")
  };
}

function handleWechatRefundCallback({
  afterSaleId,
  refundId,
  success,
  channelRefundNo,
  failReason
}) {
  if (!afterSaleId || !refundId) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_REFUND_CALLBACK",
        message: "缺少 afterSaleId / refundId"
      }
    };
  }
  const callback = registerWechatRefundCallback({
    refundId,
    success,
    channelRefundNo,
    failReason
  });
  if (!callback.ok) {
    return {
      ok: false,
      httpStatus: callback.code === "REFUND_REQUEST_NOT_FOUND" ? 404 : 400,
      error: {
        code: callback.code,
        message: callback.message
      }
    };
  }
  const result = markAfterSaleRefundCallback({
    afterSaleId,
    refundId,
    success,
    channelRefundNo,
    failReason
  });
  if (!result.ok) {
    return {
      ok: false,
      httpStatus: result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400,
      error: {
        code: result.code,
        message: result.message
      }
    };
  }
  if (success) {
    const ledger = recordRefundFinanceLedger({
      ticket: result.ticket,
      source: "refund_callback",
      channel: "WECHAT_PAY",
      refundId,
      channelRefundNo
    });
    if (!ledger.ok) {
      logWarn("finance.refund_ledger_failed", {
        traceId: "refund_callback",
        afterSaleId,
        refundId,
        code: ledger.code
      });
    }
  }
  return {
    ok: true,
    payload: {
      duplicate: callback.duplicate,
      ticket: toAfterSaleResponse(result.ticket)
    }
  };
}

function handleWechatPaymentCallback({ orderId, transactionId }) {
  if (!orderId || !transactionId) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_PAYMENT_CALLBACK",
        message: "缺少 orderId 或 transactionId"
      }
    };
  }

  const order = getOrder(orderId);
  if (!order) {
    return {
      ok: false,
      httpStatus: 404,
      error: {
        code: "ORDER_NOT_FOUND",
        message: "订单不存在"
      }
    };
  }

  const registration = registerPaymentCallback({ orderId, transactionId });
  if (!registration.ok) {
    return {
      ok: false,
      httpStatus: 409,
      error: {
        code: registration.code,
        message: registration.message
      }
    };
  }

  if (registration.duplicate) {
    if (order.status === "PAID" || order.status === "FULFILLING" || order.status === "COMPLETED") {
      const ledger = recordPaymentFinanceLedger({
        order,
        transactionId,
        source: "payment_callback_duplicate"
      });
      if (!ledger.ok) {
        logWarn("finance.payment_ledger_failed", {
          traceId: "payment_callback_duplicate",
          orderId,
          transactionId,
          code: ledger.code
        });
      }
      recordPaidChannelEvent(order, {
        source: "payment_callback_duplicate",
        traceId: "payment_callback_duplicate",
        transactionId
      });
    }
    return {
      ok: true,
      payload: {
        idempotent: true,
        payment: {
          channel: "WECHAT_PAY",
          transactionId
        },
        order: toOrderResponse(order)
      }
    };
  }

  if (order.status === "PAID" || order.status === "FULFILLING" || order.status === "COMPLETED") {
    const ledger = recordPaymentFinanceLedger({
      order,
      transactionId,
      source: "payment_callback_idempotent"
    });
    if (!ledger.ok) {
      logWarn("finance.payment_ledger_failed", {
        traceId: "payment_callback_idempotent",
        orderId,
        transactionId,
        code: ledger.code
      });
    }
    recordPaidChannelEvent(order, {
      source: "payment_callback_idempotent",
      traceId: "payment_callback_idempotent",
      transactionId
    });
    return {
      ok: true,
      payload: {
        idempotent: true,
        payment: {
          channel: "WECHAT_PAY",
          transactionId
        },
        order: toOrderResponse(order)
      }
    };
  }

  const deductCheck = ensureStockDeductedBeforePay(orderId);
  if (!deductCheck.ok) {
    if (deductCheck.code === "PAYMENT_EXPIRED") {
      const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
      if (cancelResult.ok) {
        settleInventoryForCancelledOrder(cancelResult.order);
        broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
      }
    }
    return {
      ok: false,
      httpStatus: deductCheck.httpStatus,
      error: {
        code: deductCheck.code,
        message: deductCheck.message
      }
    };
  }

  const payResult = markOrderPaid(orderId);
  if (!payResult.ok) {
    if (payResult.code === "PAYMENT_EXPIRED") {
      const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
      if (cancelResult.ok) {
        settleInventoryForCancelledOrder(cancelResult.order);
        broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
      }
    }
    return {
      ok: false,
      httpStatus: payResult.code === "ORDER_NOT_FOUND" ? 404 : 400,
      error: {
        code: payResult.code,
        message: payResult.message
      }
    };
  }

  const ledger = recordPaymentFinanceLedger({
    order: payResult.order,
    transactionId,
    source: "payment_callback"
  });
  if (!ledger.ok) {
    logWarn("finance.payment_ledger_failed", {
      traceId: "payment_callback",
      orderId,
      transactionId,
      code: ledger.code
    });
  }
  recordPaidChannelEvent(payResult.order, {
    source: "payment_callback",
    traceId: "payment_callback",
    transactionId
  });

  broadcastOrderUpdate(payResult.order, "order_paid");
  return {
    ok: true,
    payload: {
      idempotent: false,
      payment: {
        channel: "WECHAT_PAY",
        transactionId
      },
      order: toOrderResponse(payResult.order)
    }
  };
}

function startOrderTimeoutSweeper() {
  setInterval(() => {
    runOrderTimeoutSweep();
  }, 15 * 1000);
}

function startDispatchTimeoutReassignSweeper() {
  setInterval(() => {
    runDispatchTimeoutReassignSweep({
      timeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      limit: 100,
      trigger: "scheduler",
      dryRun: false
    });
  }, DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS * 1000);
}

function startRefundReconcileSweeper() {
  const intervalSeconds = Math.max(
    60,
    Number(process.env.REFUND_RECONCILE_INTERVAL_SECONDS || 300)
  );
  setInterval(() => {
    runRefundReconcileSweep({
      limit: 100,
      minAgeMs: 30 * 1000,
      trigger: "scheduler"
    }).catch((err) => {
      logError("refund.reconcile_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalSeconds * 1000);
}

function startAfterSaleSlaSweeper() {
  const intervalSeconds = Math.max(
    300,
    Number(process.env.AFTERSALE_SLA_SWEEP_INTERVAL_SECONDS || 600)
  );
  setInterval(() => {
    runAfterSaleSlaSweep({
      trigger: "scheduler",
      limit: 500
    }).catch((err) => {
      logError("aftersale.sla_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalSeconds * 1000);
}

function startOpsMonitorSweeper() {
  const intervalSeconds = Math.max(
    60,
    Number(process.env.OPS_MONITOR_SWEEP_INTERVAL_SECONDS || 60)
  );
  setInterval(() => {
    runOpsMonitorSweep({ trigger: "scheduler" }).catch((err) => {
      logError("ops.monitor_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalSeconds * 1000);
}

app.get("/health", (_req, res) => {
  const openApiSecurity = analyzeWechatOpenApiSecurityStatus();
  res.json({
    ok: true,
    service: "wechat-liquor-backend",
    realtime: { wsPath: "/ws" },
    storage: getStateStoreMeta(),
    dispatch: {
      riderMaxActiveOrders: RIDER_MAX_ACTIVE_ORDERS,
      waitingTimeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      autoReassignIntervalSeconds: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
    },
    risk: {
      config: getRiskPolicyConfig()
    },
    marketing: {
      newUserGift: getNewUserGiftConfig()
    },
    refund: {
      mode: getWechatRefundMode()
    },
    wechatOpenApiSecurity: {
      ready: Boolean(openApiSecurity.ready),
      checks: {
        aesKeyIdConfigured: Boolean(openApiSecurity?.aes256?.keyIdConfigured),
        aesKeyConfigured: Boolean(openApiSecurity?.aes256?.configured),
        aesLengthOk: Boolean(openApiSecurity?.aes256?.lengthOk),
        rsaKeyIdConfigured: Boolean(openApiSecurity?.rsaPublicKey?.keyIdConfigured),
        rsaPemValid: Boolean(openApiSecurity?.rsaPublicKey?.pemValid),
        rsaPemSource: String(openApiSecurity?.rsaPublicKey?.providedBy || "unknown")
      }
    }
  });
});

app.get("/api/ops/wechat-open/security/status", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const status = analyzeWechatOpenApiSecurityStatus();
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "WECHAT_OPEN_API_SECURITY_STATUS_VIEW",
    targetType: "wechatOpenApiSecurity",
    targetId: status.ready ? "ready" : "not_ready",
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    status
  });
});

app.get("/api/meta/permissions", (req, res) => {
  const actor = resolveActor(req);
  const snapshot = resolvePermissionSnapshot({
    role: actor.role,
    operator: actor.operator
  });
  return res.json({
    ok: true,
    ...snapshot
  });
});

app.get("/api/ops/permissions/policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const config = getPermissionPolicyAdminView();
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "PERMISSION_POLICY_VIEW",
    targetType: "permissionPolicy",
    targetId: String(config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config
  });
});

app.post("/api/ops/permissions/policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  try {
    const updated = updatePermissionPolicyConfig({
      version: req.body?.version,
      effectiveAt: req.body?.effectiveAt,
      policy: req.body?.policy,
      menuPolicy: req.body?.menuPolicy,
      buttonPolicy: req.body?.buttonPolicy,
      dataScopePolicy: req.body?.dataScopePolicy,
      features: req.body?.features,
      rolloutPercent: req.body?.rolloutPercent
    });
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: String(updated.version || "unknown"),
      result: "SUCCESS",
      after: {
        version: updated.version,
        effectiveAt: updated.effectiveAt,
        rolloutPercent: updated.rolloutPercent
      }
    });
    return res.json({
      ok: true,
      config: updated
    });
  } catch (err) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: "unknown",
      result: "FAILED",
      message: err?.message || "update_failed"
    });
    return res.status(400).json({
      code: "INVALID_PERMISSION_POLICY_CONFIG",
      message: err?.message || "权限策略配置不合法"
    });
  }
});

app.get("/api/ops/dashboard/overview", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const requestedWarehouseId = String(req.query.warehouseId || "");
  const requestedCity = String(req.query.city || "");
  const scope = resolveActorDataScope({
    actor,
    requestedWarehouseId,
    requestedCity,
    req
  });
  if (scope.denied) {
    return res.status(403).json({
      code: "DATA_SCOPE_DENIED",
      message: scope.message || "当前角色无权限访问该数据域"
    });
  }
  const windowDays = Math.max(1, Math.min(30, Number(req.query.windowDays || 7)));
  const overview = buildOpsDashboardOverview({
    windowDays,
    warehouseId: scope.warehouseId,
    city: scope.city,
    scope
  });
  const summary = getOpsMetricsSummary({
    windowMinutes: Math.max(1, Number(req.query.windowMinutes || OPS_MONITOR_WINDOW_MINUTES))
  });
  return res.json({
    ok: true,
    generatedAt: Date.now(),
    actor,
    dataScope: {
      scopeType: scope.scopeType,
      warehouseId: scope.warehouseId || "",
      city: scope.city || "",
      allowedWarehouseIds: scope.allowedWarehouseIds || [],
      allowedCityCodes: scope.allowedCityCodes || []
    },
    business: overview,
    platform: {
      httpMetrics: summary
    }
  });
});

app.get("/api/ops/config-center", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const snapshot = resolvePermissionSnapshot({
    role: actor.role,
    operator: actor.operator
  });
  const fullReductionRules = listFullReductionRules({ limit: 1000 });
  const abExperiments = listAbExperiments({ limit: 1000 });
  const cityPolicies = listCityCompliancePolicies({ limit: 1000 });
  const permissionConfig = actor.role === "admin" ? getPermissionPolicyAdminView() : null;
  return res.json({
    ok: true,
    generatedAt: Date.now(),
    actor,
    permission: {
      current: snapshot.current,
      currentMenu: snapshot.currentMenu,
      currentButtons: snapshot.currentButtons,
      currentDataScope: snapshot.currentDataScope,
      version: snapshot.version,
      effectiveAt: snapshot.effectiveAt,
      features: snapshot.features,
      rolloutPercent: snapshot.cohort?.rolloutPercent ?? 0,
      fullConfig: permissionConfig
    },
    risk: {
      policy: getRiskPolicyConfig(),
      cityPolicyCount: cityPolicies.length
    },
    marketing: {
      newUserGift: getNewUserGiftConfig(),
      fullReductionRuleCount: fullReductionRules.length,
      abExperimentCount: abExperiments.length
    },
    dispatch: {
      riderMaxActiveOrders: RIDER_MAX_ACTIVE_ORDERS,
      waitingTimeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      autoReassignIntervalSeconds: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
    },
    monitoring: {
      windowMinutes: OPS_MONITOR_WINDOW_MINUTES,
      errorRateThreshold: OPS_MONITOR_ERROR_RATE_THRESHOLD,
      forbiddenThreshold: OPS_MONITOR_FORBIDDEN_THRESHOLD,
      serverErrorThreshold: OPS_MONITOR_5XX_THRESHOLD
    },
    orderStateMachine: orderStateMachineConfig
  });
});

app.post("/api/ops/config-center/risk-policy", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateRiskPolicyConfig({
    version: req.body?.version,
    requireRealName: req.body?.requireRealName,
    enabled: req.body?.enabled,
    whitelistBypass: req.body?.whitelistBypass,
    blockScoreThreshold: req.body?.blockScoreThreshold,
    reviewScoreThreshold: req.body?.reviewScoreThreshold,
    unknownDeviceScore: req.body?.unknownDeviceScore
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "CONFIG_CENTER_RISK_POLICY_UPDATE",
    targetType: "riskPolicy",
    targetId: String(updated.config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

app.post("/api/ops/config-center/new-user-gift", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateNewUserGiftConfig({
    campaignId: req.body?.campaignId,
    enabled: req.body?.enabled,
    couponCode: req.body?.couponCode,
    couponName: req.body?.couponName,
    discountAmount: req.body?.discountAmount,
    minSpendAmount: req.body?.minSpendAmount,
    validDays: req.body?.validDays,
    pointsReward: req.body?.pointsReward
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "CONFIG_CENTER_NEW_USER_GIFT_UPDATE",
    targetType: "marketingNewUserGift",
    targetId: String(updated.config.campaignId || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

app.post("/api/ops/config-center/permission-policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  try {
    const updated = updatePermissionPolicyConfig({
      version: req.body?.version,
      effectiveAt: req.body?.effectiveAt,
      policy: req.body?.policy,
      menuPolicy: req.body?.menuPolicy,
      buttonPolicy: req.body?.buttonPolicy,
      dataScopePolicy: req.body?.dataScopePolicy,
      features: req.body?.features,
      rolloutPercent: req.body?.rolloutPercent
    });
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "CONFIG_CENTER_PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: String(updated.version || "unknown"),
      result: "SUCCESS"
    });
    return res.json({
      ok: true,
      config: updated
    });
  } catch (err) {
    return res.status(400).json({
      code: "INVALID_PERMISSION_POLICY_CONFIG",
      message: err?.message || "权限策略配置不合法"
    });
  }
});

app.get("/api/ops/coupons", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 200);
  const items = listCoupons({ status, limit });
  return res.json({
    ok: true,
    count: items.length,
    coupons: items
  });
});

app.post("/api/ops/coupons/upsert", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertCoupon({
    couponCode: req.body?.couponCode,
    name: req.body?.name,
    status: req.body?.status,
    discountAmount: req.body?.discountAmount,
    minSpendAmount: req.body?.minSpendAmount,
    perUserLimit: req.body?.perUserLimit,
    claimRequired: req.body?.claimRequired,
    totalLimit: req.body?.totalLimit,
    validFrom: req.body?.validFrom,
    validTo: req.body?.validTo,
    remark: req.body?.remark
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "COUPON_UPSERT",
      targetType: "coupon",
      targetId: String(req.body?.couponCode || ""),
      result: "FAILED",
      message: result.message
    });
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "COUPON_UPSERT",
    targetType: "coupon",
    targetId: result.coupon.couponCode,
    result: "SUCCESS",
    after: {
      status: result.coupon.status,
      discountAmount: result.coupon.discountAmount,
      minSpendAmount: result.coupon.minSpendAmount
    }
  });
  return res.json({
    ok: true,
    coupon: result.coupon
  });
});

app.get("/api/member/profile", (req, res) => {
  const actor = resolveActor(req);
  const profile = getMemberProfile(actor.operator);
  return res.json({
    ok: true,
    profile,
    pointsLedger: listMemberPointsLedger({ userId: actor.operator, limit: Number(req.query.limit || 20) })
  });
});

app.get("/api/member/benefits", (req, res) => {
  const actor = resolveActor(req);
  const snapshot = getMemberBenefitsSnapshot(actor.operator);
  return res.json({
    ok: true,
    snapshot
  });
});

app.post("/api/member/coupon/claim", (req, res) => {
  const actor = resolveActor(req);
  const couponCode = String(req.body?.couponCode || "");
  if (!couponCode) {
    return res.status(400).json({
      code: "INVALID_COUPON_CODE",
      message: "couponCode 不能为空"
    });
  }
  const result = claimCouponForUser({
    couponCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    claimed: true,
    idempotent: Boolean(result.idempotent),
    claim: result.claim
  });
});

app.get("/api/member/coupons", (req, res) => {
  const actor = resolveActor(req);
  const coupons = listUserCoupons({ userId: actor.operator });
  return res.json({
    ok: true,
    coupons,
    count: coupons.length
  });
});

app.post("/api/ops/member/points/adjust", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const userId = String(req.body?.userId || "").trim();
  const delta = Number(req.body?.delta || 0);
  const reason = String(req.body?.reason || "OPS_MANUAL_ADJUST");
  if (!userId || !Number.isFinite(delta) || Math.trunc(delta) === 0) {
    return res.status(400).json({
      code: "INVALID_MEMBER_POINTS_ADJUST_REQUEST",
      message: "缺少 userId 或 delta 非法（delta 需为非 0 整数）"
    });
  }
  const result = adjustMemberPoints({
    userId,
    delta: Math.trunc(delta),
    reason,
    sourceType: "OPS",
    sourceId: String(req.body?.sourceId || ""),
    operator: actor.operator
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "MEMBER_POINTS_ADJUST",
      targetType: "member",
      targetId: userId,
      result: "FAILED",
      message: result.message
    });
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  const benefitsSnapshot = getMemberBenefitsSnapshot(userId);
  const grantedCoupons = grantExclusiveCouponsForUser(
    userId,
    Array.isArray(benefitsSnapshot?.benefits?.exclusiveCouponCodes)
      ? benefitsSnapshot.benefits.exclusiveCouponCodes
      : []
  );
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MEMBER_POINTS_ADJUST",
    targetType: "member",
    targetId: userId,
    result: "SUCCESS",
    after: {
      delta: result.ledger.delta,
      points: result.profile.points,
      level: result.profile.level,
      grantedCoupons: grantedCoupons.map((item) => item.couponCode)
    }
  });
  return res.json({
    ok: true,
    profile: result.profile,
    ledger: result.ledger,
    benefits: benefitsSnapshot,
    grantedCoupons
  });
});

app.get("/api/marketing/full-reduction/rules", (req, res) => {
  const status = String(req.query.status || "");
  const city = String(req.query.city || "");
  const warehouseId = String(req.query.warehouseId || "");
  const limit = Number(req.query.limit || 200);
  const rules = listFullReductionRules({ status, city, warehouseId, limit });
  return res.json({
    ok: true,
    count: rules.length,
    rules
  });
});

app.post("/api/ops/marketing/full-reduction/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertFullReductionRule({
    ruleId: req.body?.ruleId,
    name: req.body?.name,
    status: req.body?.status,
    city: req.body?.city,
    warehouseId: req.body?.warehouseId,
    minSpendAmount: req.body?.minSpendAmount,
    discountAmount: req.body?.discountAmount,
    stackableWithCoupon: req.body?.stackableWithCoupon,
    startAt: req.body?.startAt,
    endAt: req.body?.endAt
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MARKETING_FULL_REDUCTION_UPSERT",
    targetType: "marketingRule",
    targetId: result.rule.ruleId,
    result: "SUCCESS",
    after: {
      status: result.rule.status,
      minSpendAmount: result.rule.minSpendAmount,
      discountAmount: result.rule.discountAmount
    }
  });
  return res.json({
    ok: true,
    rule: result.rule
  });
});

app.get("/api/ops/marketing/ab/experiments", requireRoles(["ops", "admin"]), (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 200);
  const experiments = listAbExperiments({ status, limit });
  return res.json({
    ok: true,
    count: experiments.length,
    experiments
  });
});

app.post("/api/ops/marketing/ab/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertAbExperiment({
    experimentId: req.body?.experimentId,
    name: req.body?.name,
    status: req.body?.status,
    variants: req.body?.variants,
    startAt: req.body?.startAt,
    endAt: req.body?.endAt
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MARKETING_AB_UPSERT",
    targetType: "abExperiment",
    targetId: result.experiment.experimentId,
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    experiment: result.experiment
  });
});

app.post("/api/marketing/ab/assign", (req, res) => {
  const actor = resolveActor(req);
  const experimentId = String(req.body?.experimentId || "");
  const stableSeed = String(req.body?.stableSeed || "");
  const result = assignAbExperiment({
    experimentId,
    userId: actor.operator,
    stableSeed
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    idempotent: Boolean(result.idempotent),
    assignment: result.assignment,
    experiment: result.experiment,
    exposure: result.exposure
  });
});

app.get("/api/ops/marketing/ab/report", requireRoles(["ops", "admin"]), (req, res) => {
  const experimentId = String(req.query.experimentId || "");
  const fromDate = String(req.query.fromDate || "");
  const toDate = String(req.query.toDate || "");
  const limit = Number(req.query.limit || 300);
  const rows = getAbExperimentReport({
    experimentId,
    fromDate,
    toDate,
    limit
  });
  return res.json({
    ok: true,
    count: rows.length,
    rows
  });
});

app.get("/api/ops/marketing/channel/report", requireRoles(["ops", "admin"]), (req, res) => {
  const fromDate = String(req.query.fromDate || "");
  const toDate = String(req.query.toDate || "");
  const channelCode = String(req.query.channelCode || "");
  const limit = Number(req.query.limit || 300);
  const rows = getChannelReport({ fromDate, toDate, channelCode, limit });
  return res.json({
    ok: true,
    count: rows.length,
    rows
  });
});

app.get("/api/marketing/new-user/gift/config", (req, res) => {
  const config = getNewUserGiftConfig();
  return res.json({
    ok: true,
    config
  });
});

app.post("/api/ops/marketing/new-user/gift/config", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateNewUserGiftConfig({
    campaignId: req.body?.campaignId,
    enabled: req.body?.enabled,
    couponCode: req.body?.couponCode,
    couponName: req.body?.couponName,
    discountAmount: req.body?.discountAmount,
    minSpendAmount: req.body?.minSpendAmount,
    validDays: req.body?.validDays,
    pointsReward: req.body?.pointsReward
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MARKETING_NEW_USER_GIFT_CONFIG_UPDATE",
    targetType: "marketingNewUserGift",
    targetId: updated.config.campaignId,
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

app.post("/api/marketing/new-user/gift/claim", (req, res) => {
  const actor = resolveActor(req);
  const config = getNewUserGiftConfig();
  const existedOrders = countOrdersByCustomer(actor.operator);
  if (existedOrders > 0) {
    return res.status(400).json({
      code: "NEW_USER_GIFT_NOT_ELIGIBLE",
      message: "当前账号已有下单记录，无法领取新人礼"
    });
  }
  const claimed = claimNewUserGift({
    userId: actor.operator,
    campaignId: req.body?.campaignId
  });
  if (!claimed.ok) {
    return res.status(400).json({
      code: claimed.code,
      message: claimed.message
    });
  }
  const nowTs = Date.now();
  const couponUpsert = upsertCoupon({
    couponCode: config.couponCode,
    name: config.couponName,
    status: "ACTIVE",
    discountAmount: config.discountAmount,
    minSpendAmount: config.minSpendAmount,
    perUserLimit: 1,
    claimRequired: true,
    totalLimit: 0,
    validFrom: nowTs - 3600 * 1000,
    validTo: nowTs + Number(config.validDays || 30) * 24 * 3600 * 1000,
    remark: "NEW_USER_GIFT_AUTO"
  });
  if (!couponUpsert.ok) {
    return res.status(400).json({
      code: couponUpsert.code,
      message: couponUpsert.message
    });
  }
  const couponClaim = claimCouponForUser({
    couponCode: config.couponCode,
    userId: actor.operator
  });
  if (!couponClaim.ok) {
    return res.status(400).json({
      code: couponClaim.code,
      message: couponClaim.message
    });
  }
  let pointsLedger = null;
  if (Number(config.pointsReward || 0) > 0) {
    const points = adjustMemberPoints({
      userId: actor.operator,
      delta: Math.trunc(Number(config.pointsReward || 0)),
      reason: "NEW_USER_GIFT",
      sourceType: "MARKETING",
      sourceId: String(config.campaignId || ""),
      operator: "marketing_system"
    });
    if (points.ok) {
      pointsLedger = points.ledger;
    }
  }
  return res.json({
    ok: true,
    idempotent: Boolean(claimed.idempotent),
    claim: claimed.claim,
    couponCode: config.couponCode,
    couponClaim: couponClaim.claim,
    pointsLedger
  });
});

app.get("/api/ops/risk/policy", requireRoles(["ops", "admin"]), (_req, res) => {
  return res.json({
    ok: true,
    config: getRiskPolicyConfig()
  });
});

app.post("/api/ops/risk/policy", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateRiskPolicyConfig({
    version: req.body?.version,
    requireRealName: req.body?.requireRealName,
    enabled: req.body?.enabled,
    whitelistBypass: req.body?.whitelistBypass,
    blockScoreThreshold: req.body?.blockScoreThreshold,
    reviewScoreThreshold: req.body?.reviewScoreThreshold,
    unknownDeviceScore: req.body?.unknownDeviceScore
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "RISK_POLICY_UPDATE",
    targetType: "riskPolicy",
    targetId: String(updated.config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

app.get("/api/ops/risk/users", requireRoles(["ops", "admin"]), (req, res) => {
  const label = String(req.query.label || "");
  const limit = Number(req.query.limit || 200);
  const items = listRiskUserLabels({ label, limit });
  return res.json({
    ok: true,
    count: items.length,
    users: items
  });
});

app.post("/api/ops/risk/user/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertRiskUserLabel({
    userId: req.body?.userId,
    label: req.body?.label,
    reason: req.body?.reason,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    ...result
  });
});

app.get("/api/ops/risk/devices", requireRoles(["ops", "admin"]), (req, res) => {
  const limit = Number(req.query.limit || 200);
  const items = listDeviceRiskProfiles({ limit });
  return res.json({
    ok: true,
    count: items.length,
    devices: items
  });
});

app.post("/api/ops/risk/device/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertDeviceRiskProfile({
    deviceFingerprint: req.body?.deviceFingerprint,
    score: req.body?.score,
    label: req.body?.label,
    reason: req.body?.reason,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    profile: result.profile
  });
});

app.get("/api/ops/compliance/city-policies", requireRoles(["ops", "admin"]), (req, res) => {
  const city = String(req.query.city || "");
  const limit = Number(req.query.limit || 200);
  const list = listCityCompliancePolicies({ city, limit });
  return res.json({
    ok: true,
    count: list.length,
    policies: list
  });
});

app.post("/api/ops/compliance/city-policy/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertCityCompliancePolicy({
    city: req.body?.city,
    enabled: req.body?.enabled,
    allowSale: req.body?.allowSale,
    minAge: req.body?.minAge,
    saleStartHour: req.body?.saleStartHour,
    saleEndHour: req.body?.saleEndHour,
    remark: req.body?.remark,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    policy: result.policy
  });
});

app.post("/api/risk/evaluate", requireRoles(["ops", "admin"]), (req, res) => {
  const city = String(req.body?.city || "").trim();
  const fallbackCityPolicy = getCityCompliancePolicy(city);
  const risk = evaluateOrderRisk({
    userId: req.body?.userId,
    deviceFingerprint: req.body?.deviceFingerprint,
    realNameVerified: req.body?.realNameVerified,
    userAge: req.body?.userAge,
    city: city || fallbackCityPolicy?.city || "",
    currentHour: req.body?.currentHour
  });
  return res.json({
    ok: true,
    risk
  });
});

app.get("/api/ops/risk/evaluations", requireRoles(["ops", "admin"]), (req, res) => {
  const allowed = req.query.allowed;
  const code = String(req.query.code || "");
  const userId = String(req.query.userId || "");
  const city = String(req.query.city || "");
  const limit = Number(req.query.limit || 200);
  const items = listRiskEvaluationLogs({
    allowed,
    code,
    userId,
    city,
    limit
  });
  return res.json({
    ok: true,
    count: items.length,
    evaluations: items
  });
});

app.get("/api/dispatch/capacity/status", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "").trim();
  if (!warehouseId) {
    return res.status(400).json({
      code: "MISSING_WAREHOUSE_ID",
      message: "缺少 warehouseId"
    });
  }
  const warehouse = warehouses.find((item) => item.id === warehouseId);
  if (!warehouse) {
    return res.status(404).json({
      code: "WAREHOUSE_NOT_FOUND",
      message: "仓库不存在"
    });
  }
  const capacity = getWarehouseCapacityStatus(warehouseId);
  return res.json({
    ok: true,
    warehouseId,
    capacity
  });
});

app.post("/api/dispatch/match", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const decision = await buildDispatchDecision(position.lat, position.lng);
  return res.json(decision);
});

app.get("/api/shop/home", async (req, res) => {
  const position = parseLatLng(req.query);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }
  const decision = await buildDispatchDecision(position.lat, position.lng);
  if (!decision?.serviceable || !decision?.warehouse?.id) {
    return res.json({
      ...buildShopHome({ serviceable: false }),
      ...decision
    });
  }
  return res.json({
    ...buildShopHome({
      serviceable: true,
      warehouseId: decision.warehouse.id,
      warehouse: decision.warehouse
    }),
    warehouseSwitched: false
  });
});

app.get("/api/shop/categories", (_req, res) => {
  const categories = listShopCategories();
  return res.json({
    ok: true,
    count: categories.length,
    categories
  });
});

app.get("/api/shop/products", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "").trim();
  if (!warehouseId) {
    return res.status(400).json({ code: "MISSING_WAREHOUSE_ID", message: "缺少 warehouseId" });
  }
  const items = listShopProducts({
    warehouseId,
    categoryId: req.query.categoryId,
    keyword: req.query.keyword,
    includeOffShelf: String(req.query.includeOffShelf || "") === "1",
    limit: req.query.limit
  });
  return res.json({
    ok: true,
    warehouseId,
    count: items.length,
    items
  });
});

app.get("/api/shop/product/:skuId", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "").trim();
  const skuId = String(req.params.skuId || "").trim();
  if (!warehouseId || !skuId) {
    return res.status(400).json({ code: "INVALID_PRODUCT_QUERY", message: "warehouseId、skuId 必填" });
  }
  const goods = getShopProduct({ warehouseId, skuId });
  if (!goods) {
    return res.status(404).json({ code: "PRODUCT_NOT_FOUND", message: "商品不存在或已下架" });
  }
  return res.json({
    ok: true,
    warehouseId,
    goods
  });
});

app.post("/api/address/check", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const decision = await buildDispatchDecision(position.lat, position.lng);
  return res.json(decision);
});

app.post("/api/address/reverse", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const reverse = await reverseGeocode(position.lat, position.lng);
  if (!reverse) {
    return res.status(502).json({ code: "REVERSE_GEOCODE_FAILED", message: "逆地理解析失败" });
  }

  return res.json({ ok: true, ...reverse });
});

app.get("/api/address/list", (req, res) => {
  const actor = resolveActor(req);
  const addresses = listUserAddresses(actor.operator);
  return res.json({
    ok: true,
    count: addresses.length,
    addresses
  });
});

app.post("/api/address/upsert", (req, res) => {
  const actor = resolveActor(req);
  const result = upsertUserAddress(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

app.post("/api/address/default", (req, res) => {
  const actor = resolveActor(req);
  const result = setDefaultUserAddress(actor.operator, req.body?.addressId || req.body?.id);
  if (!result.ok) {
    return res.status(404).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

app.post("/api/address/delete", (req, res) => {
  const actor = resolveActor(req);
  return res.json(deleteUserAddress(actor.operator, req.body?.addressId || req.body?.id));
});

app.get("/api/catalog", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const includeOffShelf = String(req.query.includeOffShelf || "") === "1";
  if (!warehouseId) {
    return res.status(400).json({ code: "MISSING_WAREHOUSE_ID", message: "缺少 warehouseId" });
  }

  const items = catalogByWarehouse[warehouseId];
  if (!items) {
    return res.status(404).json({ code: "WAREHOUSE_NOT_FOUND", message: "仓库不存在" });
  }
  const mergedItems = attachAvailableStock(warehouseId, items).filter((item) =>
    includeOffShelf ? true : String(item.status || "ON") === "ON"
  );
  return res.json({ warehouseId, items: mergedItems });
});

app.get("/api/catalog/spu", (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 500);
  const spus = listSpuCatalog({ status, limit });
  return res.json({
    ok: true,
    count: spus.length,
    spus
  });
});

app.get("/api/catalog/skus", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 500);
  const skus = listSkuCatalog({ warehouseId, status, limit });
  return res.json({
    ok: true,
    count: skus.length,
    skus
  });
});

app.post("/api/ops/catalog/spu/upsert", requireRoles(["admin"]), (req, res) => {
  const result = upsertSpu(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    spu: result.spu
  });
});

app.post("/api/ops/catalog/sku/upsert", requireRoles(["admin"]), (req, res) => {
  const result = upsertSkuRule(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    sku: result.sku
  });
});

app.get("/api/inventory/batches", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const skuId = String(req.query.skuId || "");
  if (!warehouseId || !skuId) {
    return res.status(400).json({
      code: "INVALID_BATCH_QUERY",
      message: "warehouseId、skuId 必填"
    });
  }
  const batches = listInventoryBatches({ warehouseId, skuId });
  return res.json({
    ok: true,
    warehouseId,
    skuId,
    count: batches.length,
    batches
  });
});

app.post("/api/ops/inventory/batch/upsert", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const result = upsertInventoryBatch(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

app.get("/api/cart", (req, res) => {
  const actor = resolveActor(req);
  const cart = getUserCart(actor.operator);
  return res.json({
    ok: true,
    cart: enrichCartForShop(cart, {
      warehouseId: req.query.warehouseId
    })
  });
});

app.post("/api/cart/address", (req, res) => {
  const actor = resolveActor(req);
  const result = setUserCartAddress(actor.operator, {
    selectedAddressText: req.body?.selectedAddressText,
    selectedCoords: req.body?.selectedCoords
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

app.post("/api/cart/item", (req, res) => {
  const actor = resolveActor(req);
  const result = addUserCartItem(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

app.post("/api/cart/item/update", (req, res) => {
  const actor = resolveActor(req);
  const result = updateUserCartItem(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

app.post("/api/cart/item/remove", (req, res) => {
  const actor = resolveActor(req);
  const result = removeUserCartItem(actor.operator, req.body?.skuId);
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

app.post("/api/cart/clear", (req, res) => {
  const actor = resolveActor(req);
  const result = clearUserCart(actor.operator);
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

app.get("/api/ops/order-state-machine", requireRoles(["ops", "admin"]), (_req, res) => {
  const impact = buildOrderStateMachineImpact(orderStateMachineConfig);
  return res.json({
    ok: true,
    config: orderStateMachineConfig,
    graph: buildOrderStateMachineGraph(orderStateMachineConfig),
    impact
  });
});

app.post("/api/ops/order-state-machine/preview", requireRoles(["admin"]), async (req, res) => {
  const actor = req.actor || resolveActor(req);
  const normalized = normalizeOrderStateMachineConfig(req.body || {}, {
    fallbackVersion: orderStateMachineConfig.version
  });
  if (!normalized.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "ORDER_STATE_MACHINE_PREVIEW",
      targetType: "orderStateMachine",
      targetId: String(orderStateMachineConfig.version || "unknown"),
      result: "FAILED",
      message: normalized.message || "预演配置不合法"
    });
    return res.status(400).json({
      code: normalized.code || "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: normalized.message || "状态机配置不合法"
    });
  }
  const diff = buildOrderStateMachineDiff(orderStateMachineConfig, normalized.config);
  const impactBefore = buildOrderStateMachineImpact(orderStateMachineConfig);
  const impactAfter = buildOrderStateMachineImpact(normalized.config);
  const alert = await trySendOrderStateMachineRiskAlert({
    trigger: "preview",
    actor,
    config: normalized.config,
    diff,
    impactAfter
  });
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "ORDER_STATE_MACHINE_PREVIEW",
    targetType: "orderStateMachine",
    targetId: String(orderStateMachineConfig.version || "unknown"),
    result: "SUCCESS",
    before: {
      version: orderStateMachineConfig.version,
      states: orderStateMachineConfig.states,
      transitions: orderStateMachineConfig.transitions
    },
    after: {
      version: normalized.config.version,
      states: normalized.config.states,
      transitions: normalized.config.transitions
    },
    meta: {
      diff,
      impactBefore: {
        riskLevel: impactBefore.riskLevel,
        warnings: impactBefore.warnings,
        outOfStateCount: impactBefore.outOfStateCount,
        activeNoOutgoingCount: impactBefore.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactBefore.missingCriticalTransitions.length
      },
      impactAfter: {
        riskLevel: impactAfter.riskLevel,
        warnings: impactAfter.warnings,
        outOfStateCount: impactAfter.outOfStateCount,
        activeNoOutgoingCount: impactAfter.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactAfter.missingCriticalTransitions.length
      },
      alert
    }
  });
  return res.json({
    ok: true,
    config: normalized.config,
    graph: buildOrderStateMachineGraph(normalized.config),
    diff,
    impactBefore,
    impactAfter,
    alert
  });
});

app.post("/api/ops/order-state-machine", requireRoles(["admin"]), async (req, res) => {
  const actor = req.actor || resolveActor(req);
  const normalized = normalizeOrderStateMachineConfig(req.body || {}, {
    fallbackVersion: orderStateMachineConfig.version
  });
  if (!normalized.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "ORDER_STATE_MACHINE_UPDATE",
      targetType: "orderStateMachine",
      targetId: String(orderStateMachineConfig.version || "unknown"),
      result: "FAILED",
      message: normalized.message || "状态机配置不合法"
    });
    return res.status(400).json({
      code: normalized.code || "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: normalized.message || "状态机配置不合法"
    });
  }
  const beforeConfig = {
    version: orderStateMachineConfig.version,
    states: orderStateMachineConfig.states,
    transitions: orderStateMachineConfig.transitions
  };
  const diff = buildOrderStateMachineDiff(beforeConfig, normalized.config);
  const impactBefore = buildOrderStateMachineImpact(beforeConfig);
  const impactAfter = buildOrderStateMachineImpact(normalized.config);
  orderStateMachineConfig = normalized.config;
  const alert = await trySendOrderStateMachineRiskAlert({
    trigger: "update",
    actor,
    config: orderStateMachineConfig,
    diff,
    impactAfter
  });
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "ORDER_STATE_MACHINE_UPDATE",
    targetType: "orderStateMachine",
    targetId: String(orderStateMachineConfig.version || "unknown"),
    result: "SUCCESS",
    before: beforeConfig,
    after: {
      version: orderStateMachineConfig.version,
      states: orderStateMachineConfig.states,
      transitions: orderStateMachineConfig.transitions
    },
    meta: {
      diff,
      impactBefore: {
        riskLevel: impactBefore.riskLevel,
        warnings: impactBefore.warnings,
        outOfStateCount: impactBefore.outOfStateCount,
        activeNoOutgoingCount: impactBefore.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactBefore.missingCriticalTransitions.length
      },
      impactAfter: {
        riskLevel: impactAfter.riskLevel,
        warnings: impactAfter.warnings,
        outOfStateCount: impactAfter.outOfStateCount,
        activeNoOutgoingCount: impactAfter.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactAfter.missingCriticalTransitions.length
      },
      alert
    }
  });
  return res.json({
    ok: true,
    config: orderStateMachineConfig,
    graph: buildOrderStateMachineGraph(orderStateMachineConfig),
    diff,
    impactBefore,
    impactAfter,
    alert
  });
});

app.get("/api/ops/order-state-machine/alerts", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const trigger = String(req.query.trigger || "")
    .trim()
    .toLowerCase();
  const sendResult = String(req.query.sendResult || "")
    .trim()
    .toUpperCase();
  const riskLevel = String(req.query.riskLevel || "HIGH")
    .trim()
    .toUpperCase();
  const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));
  const scanLimit = Math.max(100, Math.min(1000, Math.max(limit * 6, 120)));
  const applyRiskFilter = riskLevel !== "" && riskLevel !== "ALL";

  const logs = listAuditLogs({
    targetType: "orderStateMachine",
    limit: scanLimit
  });
  const items = logs
    .filter((log) => ORDER_STATE_MACHINE_ALERT_ACTIONS.includes(String(log.action || "").toUpperCase()))
    .map((log) => normalizeOrderStateMachineAlertRecord(log))
    .filter((item) => (trigger ? item.trigger === trigger : true))
    .filter((item) => (sendResult ? item.sendResult === sendResult : true))
    .filter((item) => (applyRiskFilter ? item.riskLevel === riskLevel : true))
    .slice(0, limit);

  return res.json({
    ok: true,
    count: items.length,
    scanned: logs.length,
    filters: {
      trigger: trigger || "",
      sendResult: sendResult || "",
      riskLevel: applyRiskFilter ? riskLevel : "ALL"
    },
    items
  });
});

app.post("/api/trade/order/create-from-cart", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "trade:create_from_cart",
    handler: async () => {
      const actor = resolveActor(req);
      const userAgeConfirmed = Boolean(req.body?.userAgeConfirmed);
      if (!userAgeConfirmed) {
        return {
          statusCode: 400,
          body: {
            code: "AGE_CONFIRM_REQUIRED",
            message: "请先确认已满 18 周岁"
          }
        };
      }
      const cart = getUserCart(actor.operator);
      const inputItems = Array.isArray(req.body?.items) && req.body.items.length > 0
        ? req.body.items
        : listCheckedCartItems(actor.operator);
      if (!Array.isArray(inputItems) || inputItems.length === 0) {
        return {
          statusCode: 400,
          body: {
            code: "EMPTY_CART",
            message: "购物车为空或未选择商品"
          }
        };
      }
      const selectedAddressText = String(
        req.body?.selectedAddressText || cart?.selectedAddressText || ""
      ).trim();
      const channelCode = String(req.body?.channelCode || cart?.channelCode || "DIRECT");
      const realNameVerified = req.body?.realNameVerified === true || String(req.body?.realNameVerified || "") === "1";
      const deviceFingerprint = String(req.body?.deviceFingerprint || cart?.deviceFingerprint || "").trim();
      const userAge = Number(req.body?.userAge || 0);
      const position = parseLatLng(req.body) ||
        (cart?.selectedCoords &&
        Number.isFinite(Number(cart.selectedCoords.lat)) &&
        Number.isFinite(Number(cart.selectedCoords.lng))
          ? {
              lat: Number(cart.selectedCoords.lat),
              lng: Number(cart.selectedCoords.lng)
            }
          : null);
      if (!position) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_LBS",
            message: "缺少有效下单坐标"
          }
        };
      }

      const split = await splitCartItemsByWarehouse({
        items: inputItems,
        position
      });
      if (!split.ok) {
        return {
          statusCode: 400,
          body: {
            code: split.code,
            message: split.message
          }
        };
      }
      const tradeNo = nextTradeNo();
      const orders = [];
      const reservedTokens = [];
      for (const group of split.groups) {
        const priced = await quoteOrderForAssignedWarehouse({
          warehouseId: group.warehouseId,
          items: group.items,
          position,
          userAgeConfirmed,
          userAge,
          realNameVerified,
          deviceFingerprint,
          selectedAddressText,
          channelCode,
          userId: actor.operator
        });
        if (!priced.ok) {
          return {
            statusCode: priced.httpStatus,
            body: priced.error
          };
        }
        const reservation = createReservation({
          warehouseId: priced.payload.warehouse.id,
          items: priced.payload.pricedItems,
          summary: priced.payload.summary,
          position,
          selectedAddressText
        });
        reservedTokens.push(reservation.token);
      }
      for (let i = 0; i < reservedTokens.length; i += 1) {
        const token = reservedTokens[i];
        const created = await createOrderByReservationToken({
          actor,
          reservationToken: token,
          orderExt: {
            parentTradeNo: tradeNo,
            splitIndex: i + 1
          }
        });
        if (!created.ok) {
          return {
            statusCode: created.httpStatus,
            body: {
              ...created.body,
              tradeNo,
              partialOrderIds: orders.map((item) => item.orderId)
            }
          };
        }
        orders.push(created.order);
      }
      const summary = orders.reduce(
        (acc, item) => {
          acc.goodsAmount += Number(item.summary?.goodsAmount || 0);
          acc.deliveryFee += Number(item.summary?.deliveryFee || 0);
          acc.discountAmount += Number(item.summary?.discountAmount || 0);
          acc.totalAmount += Number(item.summary?.totalAmount || 0);
          return acc;
        },
        {
          goodsAmount: 0,
          deliveryFee: 0,
          discountAmount: 0,
          totalAmount: 0
        }
      );
      createTradeRecord({
        tradeNo,
        userId: actor.operator,
        status: "CREATED",
        splitType: orders.length > 1 ? "MULTI_WAREHOUSE" : "SINGLE",
        selectedAddressText,
        position,
        items: normalizeItems(inputItems),
        childOrderIds: orders.map((item) => item.orderId),
        summary: {
          ...summary,
          orderCount: orders.length
        }
      });
      if (req.body?.clearCartAfterCreate !== false) {
        clearUserCart(actor.operator);
      }
      return {
        statusCode: 200,
        body: {
          ok: true,
          tradeNo,
          splitType: orders.length > 1 ? "MULTI_WAREHOUSE" : "SINGLE",
          orders: orders.map(toOrderResponse),
          summary: {
            ...summary,
            orderCount: orders.length
          }
        }
      };
    }
  })
);

app.get("/api/trade/:tradeNo", (req, res) => {
  const tradeNo = String(req.params.tradeNo || "");
  const trade = getTradeRecord(tradeNo);
  if (!trade) {
    return res.status(404).json({
      code: "TRADE_NOT_FOUND",
      message: "交易单不存在"
    });
  }
  const orders = (trade.childOrderIds || []).map((orderId) => getOrder(orderId)).filter(Boolean);
  return res.json({
    ok: true,
    trade,
    orders: orders.map(toOrderResponse)
  });
});

app.get("/api/trades", (req, res) => {
  const actor = resolveActor(req);
  const limit = Number(req.query.limit || 50);
  const list = listTradeRecords({ userId: actor.operator, limit });
  return res.json({
    ok: true,
    count: list.length,
    trades: list
  });
});

app.post("/api/order/preview", async (req, res) => {
  const {
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    selectedAddressText,
    couponCode,
    channelCode
  } = req.body || {};
  const position = parseLatLng(req.body);
  const actor = resolveActor(req);

  const result = await validateAndPriceOrder({
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    position,
    selectedAddressText,
    couponCode,
    channelCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(result.httpStatus).json(result.error);
  }

  return res.json({
    ok: true,
    warehouse: {
      id: result.payload.warehouse.id,
      name: result.payload.warehouse.name,
      city: result.payload.warehouse.city,
      businessHours: result.payload.warehouse.businessHours
    },
    warehouseSwitched: result.payload.warehouseSwitched,
    requestedWarehouseId: result.payload.requestedWarehouseId,
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

app.post("/api/order/reserve", async (req, res) => {
  const {
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    selectedAddressText,
    couponCode,
    channelCode
  } = req.body || {};
  const position = parseLatLng(req.body);
  const actor = resolveActor(req);

  const result = await validateAndPriceOrder({
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    position,
    selectedAddressText,
    couponCode,
    channelCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(result.httpStatus).json(result.error);
  }

  const reservation = createReservation({
    warehouseId: result.payload.warehouse.id,
    items: result.payload.pricedItems,
    summary: result.payload.summary,
    position,
    selectedAddressText
  });

  return res.json({
    ok: true,
    warehouse: {
      id: result.payload.warehouse.id,
      name: result.payload.warehouse.name,
      city: result.payload.warehouse.city,
      businessHours: result.payload.warehouse.businessHours
    },
    warehouseSwitched: result.payload.warehouseSwitched,
    requestedWarehouseId: result.payload.requestedWarehouseId,
    reservation: {
      token: reservation.token,
      expiresAt: reservation.expiresAt,
      ttlSeconds: Math.floor((reservation.expiresAt - Date.now()) / 1000)
    },
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

app.post("/api/order/create", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:create",
    handler: async () => {
      const actor = resolveActor(req);
      const reservationToken = String(req.body?.reservationToken || "");
      const created = await createOrderByReservationToken({
        actor,
        reservationToken
      });
      if (!created.ok) {
        return {
          statusCode: created.httpStatus,
          body: created.body
        };
      }
      return {
        statusCode: created.httpStatus,
        body: created.body
      };
    }
  })
);

app.post("/api/order/cancel", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:cancel",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
        };
      }
      const reason = String(req.body?.reason || "USER_CANCELLED");
      const result = cancelOrder(orderId, reason);
      if (!result.ok) {
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }

      settleInventoryForCancelledOrder(result.order);
      broadcastOrderUpdate(result.order, "order_cancelled");
      return {
        statusCode: 200,
        body: { ok: true, order: toOrderResponse(result.order) }
      };
    }
  })
);

app.get("/api/order/:orderId", (req, res) => {
  const orderId = String(req.params.orderId || "");
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  return res.json({ ok: true, order: toOrderResponse(order) });
});

app.get("/api/orders", (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 50);
  const orders = listOrders({ status, limit }).map(toOrderResponse);
  return res.json({ ok: true, orders, count: orders.length });
});

app.get("/api/aftersale/list", (req, res) => {
  const orderId = String(req.query.orderId || "");
  const status = String(req.query.status || "");
  const type = String(req.query.type || "");
  const limit = Number(req.query.limit || 50);
  const tickets = listAfterSaleTickets({ orderId, status, type, limit }).map(toAfterSaleResponse);
  return res.json({
    ok: true,
    tickets,
    count: tickets.length
  });
});

app.get("/api/aftersale/:afterSaleId", (req, res) => {
  const afterSaleId = String(req.params.afterSaleId || "");
  const ticket = getAfterSaleTicket(afterSaleId);
  if (!ticket) {
    return res.status(404).json({ code: "AFTERSALE_NOT_FOUND", message: "售后单不存在" });
  }
  return res.json({ ok: true, ticket: toAfterSaleResponse(ticket) });
});

app.post("/api/aftersale/apply", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "aftersale:apply",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      const type = String(req.body?.type || "");
      const reason = String(req.body?.reason || "");
      const description = String(req.body?.description || "");
      const requestedAmount = Number(req.body?.requestedAmount || 0);
      const applicant = String(req.body?.applicant || "customer");
      if (!orderId || !type || !reason) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_AFTERSALE_REQUEST",
            message: "缺少 orderId / type / reason"
          }
        };
      }

      const result = createAfterSaleTicket({
        orderId,
        type,
        reason,
        description,
        requestedAmount,
        applicant
      });
      if (!result.ok) {
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }
      return {
        statusCode: 200,
        body: { ok: true, ticket: toAfterSaleResponse(result.ticket) }
      };
    }
  })
);

app.post("/api/aftersale/review", requireRoles(["ops", "admin"]), (req, res) => {
  const afterSaleId = String(req.body?.afterSaleId || "");
  const decision = String(req.body?.decision || "").toUpperCase();
  const reviewer = String(req.body?.reviewer || "ops");
  const remark = String(req.body?.remark || "");
  const approvedAmount = Number(req.body?.approvedAmount || 0);
  if (!afterSaleId || !decision) {
    return res.status(400).json({
      code: "INVALID_AFTERSALE_REVIEW",
      message: "缺少 afterSaleId / decision"
    });
  }

  const result = reviewAfterSaleTicket({
    afterSaleId,
    approve: decision === "APPROVE",
    reviewer,
    remark,
    approvedAmount
  });
  if (!result.ok) {
    const actor = req.actor || resolveActor(req);
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_REVIEW",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "FAILED",
      message: result.message
    });
    return res.status(result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_REVIEW",
    targetType: "afterSale",
    targetId: afterSaleId,
    result: "SUCCESS",
    before: { decision },
    after: { status: result.ticket.status, approvedAmount: result.ticket.approvedAmount }
  });
  return res.json({ ok: true, ticket: toAfterSaleResponse(result.ticket) });
});

app.post("/api/aftersale/progress", requireRoles(["ops", "warehouse", "finance", "admin"]), (req, res) => {
  const afterSaleId = String(req.body?.afterSaleId || "");
  const action = String(req.body?.action || "");
  const operator = String(req.body?.operator || "ops");
  const remark = String(req.body?.remark || "");
  const logisticsNo = String(req.body?.logisticsNo || "");
  const reverseWaybillNo = String(req.body?.reverseWaybillNo || "");
  if (!afterSaleId || !action) {
    return res.status(400).json({
      code: "INVALID_AFTERSALE_PROGRESS",
      message: "缺少 afterSaleId / action"
    });
  }
  const actor = req.actor || resolveActor(req);
  const normalizedAction = action.trim().toUpperCase();
  if (normalizedAction === "REFUND_DONE" && !["finance", "admin"].includes(actor.role)) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_PROGRESS",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "DENIED",
      message: "REFUND_DONE requires finance/admin"
    });
    return res.status(403).json({
      code: "FORBIDDEN",
      message: "仅财务角色可执行退款完成操作"
    });
  }
  const result = progressAfterSaleTicket({
    afterSaleId,
    action,
    operator,
    remark,
    logisticsNo,
    reverseWaybillNo
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_PROGRESS",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "FAILED",
      message: result.message,
      meta: { action: normalizedAction }
    });
    return res.status(result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  if (normalizedAction === "REFUND_DONE") {
    const ledger = recordRefundFinanceLedger({
      ticket: result.ticket,
      source: "aftersale_progress_manual",
      channel: "MANUAL",
      refundId: result.ticket.refundId || `manual_${result.ticket.afterSaleId}`
    });
    if (!ledger.ok) {
      logWarn("finance.refund_ledger_failed", {
        traceId: String(req.traceId || ""),
        afterSaleId,
        code: ledger.code
      });
    }
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_PROGRESS",
    targetType: "afterSale",
    targetId: afterSaleId,
    result: "SUCCESS",
    meta: { action: normalizedAction },
    after: {
      status: result.ticket.status,
      refundStatus: result.ticket.refundStatus,
      reverseStatus: result.ticket.reverseStatus,
      resendStatus: result.ticket.resendStatus
    }
  });
  return res.json({ ok: true, ticket: toAfterSaleResponse(result.ticket) });
});

app.post("/api/aftersale/refund/request", requireRoles(["finance", "admin"]), (req, res) =>
  runWithIdempotency(req, res, {
    scope: "aftersale:refund:request",
    handler: async () => {
      const afterSaleId = String(req.body?.afterSaleId || "");
      const operator = String(req.body?.operator || "ops");
      const reason = String(req.body?.reason || "AFTERSALE_REFUND");
      if (!afterSaleId) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_REFUND_REQUEST",
            message: "缺少 afterSaleId"
          }
        };
      }
      const actor = req.actor || resolveActor(req);

      if (inFlightRefundRequests.has(afterSaleId)) {
        return {
          statusCode: 409,
          body: {
            code: "REFUND_REQUEST_IN_PROGRESS",
            message: "该售后单退款正在处理中，请稍后重试"
          }
        };
      }

      inFlightRefundRequests.add(afterSaleId);
      try {
        const ticket = getAfterSaleTicket(afterSaleId);
        if (!ticket) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: "售后单不存在"
          });
          return {
            statusCode: 404,
            body: { code: "AFTERSALE_NOT_FOUND", message: "售后单不存在" }
          };
        }

        const order = getOrder(ticket.orderId);
        const amount = Number(ticket.approvedAmount || ticket.requestedAmount || 0);
        const totalAmount = Number(order?.summary?.totalAmount || amount);
        const wechatReq = requestWechatRefund({
          afterSaleId,
          orderId: ticket.orderId,
          amount,
          totalAmount,
          reason,
          operator
        });
        if (!wechatReq.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: wechatReq.message
          });
          return {
            statusCode: 400,
            body: {
              code: wechatReq.code,
              message: wechatReq.message
            }
          };
        }

        const submitted = await submitWechatRefund(wechatReq.request);
        if (!submitted.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: submitted.message
          });
          return {
            statusCode: 502,
            body: {
              code: submitted.code,
              message: submitted.message,
              providerStatus: submitted.providerStatus,
              providerResponse: submitted.providerResponse
            }
          };
        }

        const result = requestAfterSaleRefund({
          afterSaleId,
          refundId: submitted.request.refundId,
          amount,
          operator,
          reason
        });
        if (!result.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: result.message
          });
          return {
            statusCode: 400,
            body: {
              code: result.code,
              message: result.message
            }
          };
        }

        appendAuditLog({
          operator: actor.operator,
          role: actor.role,
          action: "AFTERSALE_REFUND_REQUEST",
          targetType: "afterSale",
          targetId: afterSaleId,
          result: "SUCCESS",
          meta: { refundId: submitted.request.refundId, amount }
        });
        return {
          statusCode: 200,
          body: {
            ok: true,
            refund: submitted.request,
            ticket: toAfterSaleResponse(result.ticket)
          }
        };
      } finally {
        inFlightRefundRequests.delete(afterSaleId);
      }
    }
  })
);

app.post("/api/payment/wechat/refund/callback/mock", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_mock_failed", {
      traceId: String(req.traceId || ""),
      code: handled.error?.code,
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback_mock",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK_MOCK",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback_mock", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload, mock: true });
});

app.post("/api/payment/wechat/refund/callback", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const headers = getCallbackHeaders(req);
  const signatureResult = verifyRefundCallbackSignature({
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    success: payload.success,
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature
  });
  if (!signatureResult.ok) {
    logWarn("refund.callback_sign_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: signatureResult.code
    });
    return res.status(401).json({
      code: signatureResult.code,
      message: signatureResult.message
    });
  }
  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_handle_failed", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload });
});

app.post("/api/payment/wechat/refund/callback/v3", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const headers = getWechatPayV3Headers(req);
  const serialCheck = verifyWechatPaySerial(headers.serial);
  if (!serialCheck.ok) {
    logWarn("refund.callback_v3_serial_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: serialCheck.code
    });
    return res.status(401).json({
      code: serialCheck.code,
      message: serialCheck.message
    });
  }

  const signatureCheck = verifyWechatPayV3Signature({
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature,
    rawBody: req.rawBody || ""
  });
  if (!signatureCheck.ok) {
    logWarn("refund.callback_v3_sign_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: signatureCheck.code
    });
    return res.status(401).json({
      code: signatureCheck.code,
      message: signatureCheck.message
    });
  }

  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_v3_handle_failed", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback_v3",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK_V3",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback_v3", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload, mode: "v3" });
});

app.post("/api/ops/refund/reconcile/run", requireRoles(["ops", "finance", "admin"]), async (req, res) => {
  const limit = Number(req.body?.limit || 50);
  const minAgeMs = Number(req.body?.minAgeMs || 30 * 1000);
  const result = await runRefundReconcileSweep({
    limit,
    minAgeMs,
    trigger: "manual"
  });
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "REFUND_RECONCILE_RUN",
    targetType: "refundReconcile",
    targetId: result.runId,
    result: "SUCCESS",
    meta: { limit, minAgeMs, summary: result.summary, alert: result.alert }
  });
  logInfo("refund.reconcile_manual", {
    traceId: String(req.traceId || ""),
    runId: result.runId,
    mode: result.mode,
    trigger: "manual",
    scanned: result.summary?.scanned || 0,
    errors: result.summary?.errors || 0
  });
  return res.json({
    ok: true,
    mode: result.mode,
    runId: result.runId,
    runAt: result.runAt,
    summary: result.summary,
    alert: result.alert
  });
});

app.get("/api/ops/refund/reconcile/report/daily", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const dateText = String(req.query.date || "").trim();
  const date = dateText ? new Date(`${dateText}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({
      code: "INVALID_DATE",
      message: "date 参数格式应为 YYYY-MM-DD"
    });
  }
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  const to = new Date(date);
  to.setHours(23, 59, 59, 999);
  const runs = listRefundReconcileRuns({
    from: from.getTime(),
    to: to.getTime(),
    limit: 500
  });

  const report = {
    date: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(
      from.getDate()
    ).padStart(2, "0")}`,
    runCount: runs.length,
    scanned: 0,
    completed: 0,
    failed: 0,
    processing: 0,
    errors: 0
  };
  for (const run of runs) {
    const summary = run.summary || {};
    report.scanned += Number(summary.scanned || 0);
    report.completed += Number(summary.completed || 0);
    report.failed += Number(summary.failed || 0);
    report.processing += Number(summary.processing || 0);
    report.errors += Number(summary.errors || 0);
  }
  return res.json({
    ok: true,
    mode: getWechatRefundMode(),
    report,
    runs
  });
});

app.post("/api/ops/aftersale/sla/run", requireRoles(["ops", "admin"]), async (req, res) => {
  const limit = Number(req.body?.limit || 300);
  const result = await runAfterSaleSlaSweep({
    trigger: "manual",
    limit
  });
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_SLA_RUN",
    targetType: "afterSaleSla",
    targetId: result.runId,
    result: "SUCCESS",
    meta: { limit, summary: result.summary, alert: result.alert }
  });
  return res.json({
    ok: true,
    runId: result.runId,
    runAt: result.runAt,
    summary: result.summary,
    alert: result.alert
  });
});

app.get("/api/ops/aftersale/sla/report/daily", requireRoles(["ops", "admin"]), (req, res) => {
  const dateText = String(req.query.date || "").trim();
  const date = dateText ? new Date(`${dateText}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({
      code: "INVALID_DATE",
      message: "date 参数格式应为 YYYY-MM-DD"
    });
  }
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  const to = new Date(date);
  to.setHours(23, 59, 59, 999);
  const runs = listAfterSaleSlaRuns({
    from: from.getTime(),
    to: to.getTime(),
    limit: 500
  });
  const report = {
    date: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(
      from.getDate()
    ).padStart(2, "0")}`,
    runCount: runs.length,
    scanned: 0,
    overdueReview: 0,
    overdueProcessing: 0,
    alertsSent: 0,
    alertsSkipped: 0
  };
  for (const run of runs) {
    const summary = run.summary || {};
    report.scanned += Number(summary.scanned || 0);
    report.overdueReview += Number(summary.overdueReview || 0);
    report.overdueProcessing += Number(summary.overdueProcessing || 0);
    report.alertsSent += Number(summary.alertsSent || 0);
    report.alertsSkipped += Number(summary.alertsSkipped || 0);
  }
  return res.json({
    ok: true,
    report,
    runs
  });
});

app.get("/api/ops/metrics/summary", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const windowMinutes = Number(req.query.windowMinutes || OPS_MONITOR_WINDOW_MINUTES);
  const summary = getOpsMetricsSummary({ windowMinutes });
  return res.json({
    ok: true,
    summary,
    thresholds: {
      errorRate: OPS_MONITOR_ERROR_RATE_THRESHOLD,
      forbidden403: OPS_MONITOR_FORBIDDEN_THRESHOLD,
      server5xx: OPS_MONITOR_5XX_THRESHOLD
    }
  });
});

app.get("/api/ops/audit/logs", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const action = String(req.query.action || "");
  const operator = String(req.query.operator || "");
  const result = String(req.query.result || "");
  const targetType = String(req.query.targetType || "");
  const targetId = String(req.query.targetId || "");
  const limit = Number(req.query.limit || 100);
  const from = Number(req.query.from || 0);
  const to = Number(req.query.to || 0);
  const logs = listAuditLogs({
    action,
    operator,
    result,
    targetType,
    targetId,
    from,
    to,
    limit
  });
  return res.json({
    ok: true,
    count: logs.length,
    logs
  });
});

app.get("/api/finance/ledger", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const from = Number(req.query.from || 0);
  const to = Number(req.query.to || 0);
  const type = String(req.query.type || "");
  const channel = String(req.query.channel || "");
  const orderId = String(req.query.orderId || "");
  const afterSaleId = String(req.query.afterSaleId || "");
  const refundId = String(req.query.refundId || "");
  const limit = Number(req.query.limit || 100);
  const items = listFinanceLedger({
    from,
    to,
    type,
    channel,
    orderId,
    afterSaleId,
    refundId,
    limit
  });
  return res.json({
    ok: true,
    count: items.length,
    entries: items
  });
});

app.get("/api/finance/report/daily", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const date = String(req.query.date || "");
  const { report, entries } = getFinanceDailyReport({ date });
  return res.json({
    ok: true,
    report,
    entries
  });
});

app.get("/api/finance/report/monthly", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const month = String(req.query.month || "");
  const { report, entries } = getFinanceMonthlyReport({ month });
  return res.json({
    ok: true,
    report,
    entries
  });
});

app.get("/api/riders", (_req, res) => {
  const workloads = listRiderWorkloads({ includeInactive: true });
  const workloadMap = new Map(workloads.map((item) => [item.riderId, item]));
  return res.json({
    ok: true,
    riders: riders.map((rider) => ({
      ...rider,
      workload: workloadMap.get(rider.riderId) || null
    }))
  });
});

app.get("/api/dispatch/riders/workload", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const includeInactive = String(req.query.includeInactive || "") === "1";
  const items = listRiderWorkloads({ includeInactive });
  return res.json({
    ok: true,
    count: items.length,
    riders: items
  });
});

app.get("/api/dispatch/board", (_req, res) => {
  const boardOrders = listOrders({ limit: 200 })
    .filter((order) => order.status === "PAID" || order.status === "FULFILLING")
    .sort((a, b) => {
      const priorityDiff = Number(b.dispatchPriority || 0) - Number(a.dispatchPriority || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return Number(b.createdAt || 0) - Number(a.createdAt || 0);
    })
    .map(toOrderResponse);
  return res.json({
    ok: true,
    orders: boardOrders,
    count: boardOrders.length
  });
});

app.post("/api/dispatch/accept", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const orderId = String(req.body?.orderId || "");
  const riderId = String(req.body?.riderId || "");
  const riderName = String(req.body?.riderName || "");
  if (!orderId || !riderId || !riderName) {
    return res.status(400).json({ code: "INVALID_DISPATCH_REQUEST", message: "缺少 orderId 或骑手信息" });
  }
  if (!getOrder(orderId)) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }

  const capacityCheck = ensureRiderCapacityAvailable({ riderId, orderId });
  if (!capacityCheck.ok) {
    return res.status(409).json({
      code: capacityCheck.code,
      message: capacityCheck.message,
      workload: capacityCheck.workload || null
    });
  }

  const result = acceptDispatch(orderId, { riderId, riderName });
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  broadcastOrderUpdate(result.order, "dispatch_accepted");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.post("/api/dispatch/reassign", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const orderId = String(req.body?.orderId || "");
  const riderId = String(req.body?.riderId || "");
  const riderName = String(req.body?.riderName || "");
  const reason = String(req.body?.reason || "MANUAL_REASSIGN");
  if (!orderId || !riderId || !riderName) {
    return res.status(400).json({ code: "INVALID_DISPATCH_REQUEST", message: "缺少 orderId 或骑手信息" });
  }
  if (!getOrder(orderId)) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }

  const capacityCheck = ensureRiderCapacityAvailable({ riderId, orderId });
  if (!capacityCheck.ok) {
    return res.status(409).json({
      code: capacityCheck.code,
      message: capacityCheck.message,
      workload: capacityCheck.workload || null
    });
  }

  const result = reassignDispatch(orderId, { riderId, riderName }, reason);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  broadcastOrderUpdate(result.order, "dispatch_reassigned");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.post("/api/dispatch/timeout/reassign/run", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const timeoutMinutes =
    req.body?.timeoutMinutes === undefined
      ? DISPATCH_WAITING_TIMEOUT_MINUTES
      : Number(req.body?.timeoutMinutes);
  const limit = Number(req.body?.limit || 100);
  const dryRun = req.body?.dryRun === true || String(req.body?.dryRun || "") === "1";
  const result = runDispatchTimeoutReassignSweep({
    timeoutMinutes: Number.isFinite(timeoutMinutes)
      ? Math.max(0, timeoutMinutes)
      : DISPATCH_WAITING_TIMEOUT_MINUTES,
    limit: Math.max(1, Math.min(500, limit)),
    trigger: "manual",
    dryRun
  });
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "DISPATCH_TIMEOUT_REASSIGN_RUN",
    targetType: "dispatch",
    targetId: "timeout_reassign",
    result: "SUCCESS",
    meta: {
      timeoutMinutes: result.timeoutMinutes,
      dryRun: result.dryRun,
      scanned: result.summary.scanned,
      reassigned: result.summary.reassigned,
      capacityBlocked: result.summary.capacityBlocked,
      failed: result.summary.failed
    }
  });
  return res.json({
    ok: true,
    ...result
  });
});

app.post("/api/dispatch/stage", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const orderId = String(req.body?.orderId || "");
  const deliveryStage = String(req.body?.deliveryStage || "");
  if (!orderId || !deliveryStage) {
    return res.status(400).json({ code: "INVALID_DISPATCH_STAGE", message: "缺少 orderId 或 deliveryStage" });
  }
  const result = updateDeliveryStage(orderId, deliveryStage);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  if (String(deliveryStage || "").trim().toUpperCase() === "DELIVERED") {
    const reward = issueMemberRewardForCompletedOrder(result.order, actor.operator);
    if (reward.rewarded) {
      result.order = reward.order;
    } else if (!reward.idempotent && reward.reason !== "NO_CUSTOMER" && reward.reason !== "ZERO_POINTS") {
      logWarn("member.reward_issue_failed", {
        traceId: String(req.traceId || ""),
        orderId,
        reason: reward.reason
      });
    }
  }
  broadcastOrderUpdate(result.order, "delivery_stage_updated");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.post("/api/dispatch/rider/location", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const orderId = String(req.body?.orderId || "");
  if (!orderId) {
    return res.status(400).json({ code: "INVALID_RIDER_LOCATION", message: "缺少 orderId" });
  }
  const result = updateRiderLocation(orderId, {
    lat: req.body?.lat,
    lng: req.body?.lng,
    speedKmh: req.body?.speedKmh
  });
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  broadcastOrderUpdate(result.order, "rider_location_updated");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.get("/api/dispatch/track/:orderId", (req, res) => {
  const orderId = String(req.params.orderId || "");
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  return res.json({
    ok: true,
    orderId: order.orderId,
    deliveryStage: order.deliveryStage,
    riderId: order.riderId,
    riderName: order.riderName,
    riderLastLocation: order.riderLastLocation,
    riderTrack: Array.isArray(order.riderTrack) ? order.riderTrack : []
  });
});

app.post("/api/order/pay", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:pay",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
        };
      }

      const deductCheck = ensureStockDeductedBeforePay(orderId);
      if (!deductCheck.ok) {
        if (deductCheck.code === "PAYMENT_EXPIRED") {
          const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
          if (cancelResult.ok) {
            settleInventoryForCancelledOrder(cancelResult.order);
            broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
          }
        }
        return {
          statusCode: deductCheck.httpStatus,
          body: {
            code: deductCheck.code,
            message: deductCheck.message
          }
        };
      }

      const result = markOrderPaid(orderId);
      if (!result.ok) {
        if (result.code === "PAYMENT_EXPIRED") {
          const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
          if (cancelResult.ok) {
            settleInventoryForCancelledOrder(cancelResult.order);
            broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
          }
        }
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }
      const ledger = recordPaymentFinanceLedger({
        order: result.order,
        transactionId: `manual_${result.order.orderId}`,
        source: "order_pay_api"
      });
      if (!ledger.ok) {
        logWarn("finance.payment_ledger_failed", {
          traceId: String(req.traceId || ""),
          orderId,
          transactionId: `manual_${result.order.orderId}`,
          code: ledger.code
        });
      }
      recordPaidChannelEvent(result.order, {
        source: "order_pay_api",
        traceId: String(req.traceId || ""),
        transactionId: `manual_${result.order.orderId}`
      });
      broadcastOrderUpdate(result.order, "order_paid");
      return {
        statusCode: 200,
        body: { ok: true, order: toOrderResponse(result.order) }
      };
    }
  })
);

app.post("/api/payment/wechat/callback", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const headers = getCallbackHeaders(req);
  const signatureResult = verifyCallbackSignature({
    orderId,
    transactionId,
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature
  });
  if (!signatureResult.ok) {
    logWarn("payment.callback_sign_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: signatureResult.code
    });
    return res.status(401).json({
      code: signatureResult.code,
      message: signatureResult.message
    });
  }

  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_handle_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload });
});

app.post("/api/payment/wechat/callback/v3", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const headers = getWechatPayV3Headers(req);
  const serialCheck = verifyWechatPaySerial(headers.serial);
  if (!serialCheck.ok) {
    logWarn("payment.callback_v3_serial_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: serialCheck.code
    });
    return res.status(401).json({
      code: serialCheck.code,
      message: serialCheck.message
    });
  }

  const signatureCheck = verifyWechatPayV3Signature({
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature,
    rawBody: req.rawBody || ""
  });
  if (!signatureCheck.ok) {
    logWarn("payment.callback_v3_sign_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: signatureCheck.code
    });
    return res.status(401).json({
      code: signatureCheck.code,
      message: signatureCheck.message
    });
  }

  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_v3_handle_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback_v3", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload, mode: "v3" });
});

app.post("/api/payment/wechat/callback/mock", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_mock_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback_mock", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload, mock: true });
});

app.post("/api/order/fulfill/start", (req, res) => {
  const orderId = String(req.body?.orderId || "");
  if (!orderId) {
    return res.status(400).json({ code: "MISSING_ORDER_ID", message: "缺少 orderId" });
  }
  const result = markOrderFulfilling(orderId);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  broadcastOrderUpdate(result.order, "order_fulfilling");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.post("/api/order/fulfill/complete", (req, res) => {
  const actor = resolveActor(req);
  const orderId = String(req.body?.orderId || "");
  if (!orderId) {
    return res.status(400).json({ code: "MISSING_ORDER_ID", message: "缺少 orderId" });
  }
  const result = markOrderCompleted(orderId);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  const reward = issueMemberRewardForCompletedOrder(result.order, actor.operator);
  if (reward.rewarded) {
    result.order = reward.order;
  } else if (!reward.idempotent && reward.reason !== "NO_CUSTOMER" && reward.reason !== "ZERO_POINTS") {
    logWarn("member.reward_issue_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      reason: reward.reason
    });
  }
  broadcastOrderUpdate(result.order, "order_completed");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

app.post("/api/order/expire/run", (_req, res) => {
  const expired = runOrderTimeoutSweep();
  return res.json({
    ok: true,
    expiredOrderIds: expired.map((order) => order.orderId),
    count: expired.length
  });
});

app.use((err, req, res, _next) => {
  const traceId = String(req?.traceId || "");
  logError("http.unhandled_error", {
    traceId,
    method: req?.method,
    path: req?.path,
    message: err?.message || "unknown_error"
  });
  if (res.headersSent) {
    return;
  }
  res.status(500).json({
    code: "INTERNAL_ERROR",
    message: "系统繁忙，请稍后重试"
  });
});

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

startOrderTimeoutSweeper();
startDispatchTimeoutReassignSweeper();
startRefundReconcileSweeper();
startAfterSaleSlaSweeper();
startOpsMonitorSweeper();
