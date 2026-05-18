// V2 重构 M3 Round C.3：order state-machine service（状态机 + 生命周期跃迁）
// 来源（逐字搬迁，业务规则零变化）：
//   - order.js L11/17 statusTransitionGuard + setOrderStatusTransitionGuard
//   - order.js L21-44 ensureTransitionAllowed（export 给 C.4/C.5 残留函数复用）
//   - order.js L56-66 validateOrderExists（export 给 order.js 残留函数复用，单一来源）
//   - order.js L68-100 markOrderPaid / L102-126 cancelOrder / L128-155 markOrderFulfilling /
//                       L368-391 markOrderCompleted / L395-415 expirePendingPaymentOrders
//   - server.js L285-303 ORDER_STATE_MACHINE_DEFAULT + orderStateMachineConfig + ORDER_STATE_MACHINE_CRITICAL_TRANSITIONS
//                       （mutable state 由本 service 拥有；server.js 通过 getter/setter 读写）
//   - server.js L306-310 normalizeOrderStateToken
//   - server.js L312-386 normalizeOrderStateMachineConfig
//   - server.js L388-400 buildOrderStateMachineGraph
//   - server.js L402-418 toTransitionTriple / toTransitionKey / toTransitionRouteKey（私有）
//   - server.js L420-459 buildOrderStateMachineDiff
//   - server.js L461-536 buildOrderStateMachineImpact
//   - server.js L538-566 trySendOrderStateMachineRiskAlert（async）
//   - server.js L624-637 getAllowedNextStates
//   - server.js L639-672 ensureOrderStateTransition
//
// 跨域 dep：
//   - sendOrderStateMachineAlert from alerts.js（domain module）
//   - logWarn from logger.js
//   - listOrdersForAnalytics from order.service.js（被 buildOrderStateMachineImpact 用）—— 单向 forward dep
//
// server.js wire-up（保留在 server.js L674-680）：
//   setOrderStatusTransitionGuard(({ order, toStatus, context }) =>
//     ensureOrderStateTransition({ order, toStatus, context }));

import { sendOrderStateMachineAlert } from "../../utils/alerts.js";
import { logWarn } from "../../utils/logger.js";
import { orders, getOrdersByStatus } from "./order-store.js";
import { listOrdersForAnalytics } from "./order.service.js";
// D.1 commit 2：runOrderTimeoutSweep 搬入；依赖 broadcastOrderUpdate + settleInventoryForCancelledOrder
import { broadcastOrderUpdate } from "./presenter.js";
import { settleInventoryForCancelledOrder } from "../inventory/stock-settle.service.js";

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

let statusTransitionGuard = null;

function now() {
  return Date.now();
}

export function getOrderStateMachineConfig() {
  return orderStateMachineConfig;
}

export function setOrderStateMachineConfig(config) {
  orderStateMachineConfig = config;
}

export function setOrderStatusTransitionGuard(guard) {
  statusTransitionGuard = typeof guard === "function" ? guard : null;
}

export function ensureTransitionAllowed(order, toStatus, context = "") {
  if (!order) {
    return { ok: false, code: "ORDER_NOT_FOUND", message: "订单不存在" };
  }
  const fromStatus = String(order.status || "").trim().toUpperCase();
  const nextStatus = String(toStatus || "").trim().toUpperCase();
  if (!nextStatus || fromStatus === nextStatus || typeof statusTransitionGuard !== "function") {
    return { ok: true };
  }
  const result = statusTransitionGuard({
    order,
    fromStatus,
    toStatus: nextStatus,
    context: String(context || "")
  });
  if (!result || result.ok !== false) {
    return { ok: true };
  }
  return {
    ok: false,
    code: String(result.code || "ORDER_STATE_MACHINE_DENIED"),
    message: String(result.message || `状态机不允许 ${fromStatus} -> ${nextStatus}`)
  };
}

export function validateOrderExists(orderId) {
  const order = orders.get(orderId);
  if (!order) {
    return {
      ok: false,
      code: "ORDER_NOT_FOUND",
      message: "订单不存在"
    };
  }
  return { ok: true, order };
}

function normalizeOrderStateToken(value = "") {
  return String(value || "")
    .trim()
    .toUpperCase();
}

export function normalizeOrderStateMachineConfig(input = {}, { fallbackVersion = "" } = {}) {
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

export function buildOrderStateMachineGraph(config = {}) {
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

export function buildOrderStateMachineDiff(beforeConfig = {}, afterConfig = {}) {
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

export function buildOrderStateMachineImpact(config = {}, { sampleLimit = 20 } = {}) {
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

export async function trySendOrderStateMachineRiskAlert({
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

export function getAllowedNextStates(fromStatus = "") {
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

export function ensureOrderStateTransition({ order, toStatus, context = "" }) {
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

export function markOrderPaid(orderId) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "PENDING_PAYMENT") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可支付`
    };
  }
  if (order.payExpireAt <= now()) {
    return {
      ok: false,
      code: "PAYMENT_EXPIRED",
      message: "支付超时，请重新下单"
    };
  }
  const transition = ensureTransitionAllowed(order, "PAID", "MARK_PAID");
  if (!transition.ok) {
    return transition;
  }

  order.status = "PAID";
  order.paidAt = now();
  order.dispatchStatus = "WAITING_ACCEPT";
  order.dispatchQueuedAt = now();
  orders.set(orderId, order);
  return { ok: true, order };
}

export function cancelOrder(orderId, reason = "USER_CANCELLED") {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "PENDING_PAYMENT") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可取消`
    };
  }
  const transition = ensureTransitionAllowed(order, "CANCELLED", "CANCEL");
  if (!transition.ok) {
    return transition;
  }

  order.status = "CANCELLED";
  order.cancelledAt = now();
  order.cancelReason = reason;
  orders.set(orderId, order);
  return { ok: true, order };
}

export function markOrderFulfilling(orderId) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "PAID") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可开始履约`
    };
  }
  const transition = ensureTransitionAllowed(order, "FULFILLING", "FULFILL_START");
  if (!transition.ok) {
    return transition;
  }

  order.status = "FULFILLING";
  order.fulfillingAt = now();
  if (order.dispatchStatus !== "ACCEPTED") {
    order.dispatchStatus = "ACCEPTED";
    order.dispatchAcceptedAt = now();
  }
  orders.set(orderId, order);
  return { ok: true, order };
}

export function markOrderCompleted(orderId) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "FULFILLING") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可完成`
    };
  }
  const transition = ensureTransitionAllowed(order, "COMPLETED", "FULFILL_COMPLETE");
  if (!transition.ok) {
    return transition;
  }

  order.status = "COMPLETED";
  order.completedAt = now();
  orders.set(orderId, order);
  return { ok: true, order };
}

export function expirePendingPaymentOrders() {
  const expiredOrders = [];
  // post-v2 #6: use byStatus index (snapshot before mutation to avoid index churn during iteration)
  const pending = getOrdersByStatus(["PENDING_PAYMENT"]);
  for (const order of pending) {
    if (order.payExpireAt > now()) {
      continue;
    }
    const transition = ensureTransitionAllowed(order, "CANCELLED", "PAYMENT_TIMEOUT");
    if (!transition.ok) {
      continue;
    }
    order.status = "CANCELLED";
    order.cancelledAt = now();
    order.cancelReason = "PAYMENT_TIMEOUT";
    orders.set(order.orderId, order);
    expiredOrders.push(order);
  }
  return expiredOrders;
}

// V2 重构 M3 Round D.1 commit 2：sweeper runFn 迁入
// 来源：server.js L1575-1588 runOrderTimeoutSweep（逐字搬迁）
// 调用方：server.js 末尾的 startOrderTimeoutSweeper({ runFn: runOrderTimeoutSweep })
export function runOrderTimeoutSweep() {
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
