import { randomUUID } from "node:crypto";
import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const DEFAULT_RESERVATION_TTL_SECONDS = 300;

let persistTimer = null;

function persistStateNow() {
  saveStateSnapshot({
    reservations: Array.from(reservations.entries()),
    orders: Array.from(orders.entries()),
    pendingPaymentLocks: Array.from(pendingPaymentLocks.entries()),
    afterSales: Array.from(afterSales.entries()),
    refundReconcileRuns: Array.from(refundReconcileRuns.entries())
  });
}

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistStateNow();
  }, 120);
}

function createPersistentMap(key) {
  const base = new Map(loadStateEntries(key));
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === "set") {
        return (mapKey, value) => {
          target.set(mapKey, value);
          schedulePersist();
          return receiver;
        };
      }
      if (prop === "delete") {
        return (mapKey) => {
          const deleted = target.delete(mapKey);
          if (deleted) {
            schedulePersist();
          }
          return deleted;
        };
      }
      if (prop === "clear") {
        return () => {
          if (target.size === 0) {
            return undefined;
          }
          target.clear();
          schedulePersist();
          return undefined;
        };
      }

      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

const reservations = createPersistentMap("reservations");
const orders = createPersistentMap("orders");
const pendingPaymentLocks = createPersistentMap("pendingPaymentLocks");
const afterSales = createPersistentMap("afterSales");
const refundReconcileRuns = createPersistentMap("refundReconcileRuns");
let statusTransitionGuard = null;

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistStateNow();
});

function now() {
  return Date.now();
}

export function setOrderStatusTransitionGuard(guard) {
  statusTransitionGuard = typeof guard === "function" ? guard : null;
}

function ensureTransitionAllowed(order, toStatus, context = "") {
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

function isReservationActive(reservation) {
  return !reservation.used && reservation.expiresAt > now();
}

export function cleanupExpiredReservations() {
  for (const [token, reservation] of reservations.entries()) {
    if (!reservation.used && reservation.expiresAt <= now()) {
      reservations.delete(token);
    }
  }
}

export function getReservedQty(warehouseId, skuId, excludeToken = "") {
  cleanupExpiredReservations();

  let qty = 0;
  for (const [token, reservation] of reservations.entries()) {
    if (!isReservationActive(reservation)) {
      continue;
    }
    if (excludeToken && token === excludeToken) {
      continue;
    }
    if (reservation.warehouseId !== warehouseId) {
      continue;
    }
    const line = reservation.items.find((item) => item.skuId === skuId);
    if (line) {
      qty += line.qty;
    }
  }
  return qty;
}

export function getPaymentLockedQty(warehouseId, skuId) {
  let qty = 0;
  for (const lock of pendingPaymentLocks.values()) {
    if (!lock.active || lock.warehouseId !== warehouseId) {
      continue;
    }
    const line = lock.items.find((item) => item.skuId === skuId);
    if (line) {
      qty += line.qty;
    }
  }
  return qty;
}

export function getAvailableStock(warehouseId, skuId, stock, excludeToken = "") {
  const reservedQty = getReservedQty(warehouseId, skuId, excludeToken);
  const paymentLockedQty = getPaymentLockedQty(warehouseId, skuId);
  return Math.max(0, stock - reservedQty - paymentLockedQty);
}

export function createReservation({
  warehouseId,
  items,
  summary,
  position,
  selectedAddressText = "",
  ttlSeconds = DEFAULT_RESERVATION_TTL_SECONDS
}) {
  cleanupExpiredReservations();

  const token = `rsv_${randomUUID().replaceAll("-", "")}`;
  const createdAt = now();
  const expiresAt = createdAt + Math.max(60, ttlSeconds) * 1000;

  const reservation = {
    token,
    warehouseId,
    items,
    summary,
    position,
    selectedAddressText,
    createdAt,
    expiresAt,
    used: false
  };

  reservations.set(token, reservation);
  return reservation;
}

export function inspectReservation(reservationToken) {
  cleanupExpiredReservations();

  const reservation = reservations.get(reservationToken);
  if (!reservation) {
    return { ok: false, code: "RESERVATION_NOT_FOUND", message: "预占单不存在或已过期" };
  }
  if (reservation.used) {
    return { ok: false, code: "RESERVATION_USED", message: "预占单已被使用，请重新下单" };
  }
  if (reservation.expiresAt <= now()) {
    reservations.delete(reservationToken);
    return { ok: false, code: "RESERVATION_EXPIRED", message: "预占已超时，请重新预占库存" };
  }

  return { ok: true, reservation };
}

export function markReservationUsed(reservationToken) {
  const inspected = inspectReservation(reservationToken);
  if (!inspected.ok) {
    return inspected;
  }
  const reservation = inspected.reservation;
  reservation.used = true;
  reservations.set(reservationToken, reservation);
  return { ok: true, reservation };
}

export function consumeReservation(reservationToken) {
  return markReservationUsed(reservationToken);
}

export function createOrderFromReservation(reservation, orderExt = {}) {
  const generatedOrderId = `ord_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdAt = now();
  const order = {
    orderId: generatedOrderId,
    status: "PENDING_PAYMENT",
    createdAt,
    payExpireAt: createdAt + 15 * 60 * 1000,
    paidAt: null,
    fulfillingAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: "",
    stockRestored: false,
    parentTradeNo: "",
    splitIndex: 0,
    customerId: "",
    memberLevel: "BRONZE",
    dispatchPriority: 0,
    dispatchPriorityReason: "标准出单",
    dispatchStatus: "NONE",
    dispatchQueuedAt: null,
    dispatchAcceptedAt: null,
    dispatchReassignedAt: null,
    dispatchReassignReason: "",
    riderId: "",
    riderName: "",
    deliveryStage: "NONE",
    pickingAt: null,
    deliveringAt: null,
    deliveredAt: null,
    riderLastLocation: null,
    riderTrack: [],
    memberRewardIssued: false,
    memberRewardIssuedAt: null,
    memberRewardPoints: 0,
    memberRewardUserId: "",
    reservationToken: reservation.token,
    warehouseId: reservation.warehouseId,
    items: reservation.items,
    summary: reservation.summary,
    position: reservation.position,
    selectedAddressText: reservation.selectedAddressText,
    ...orderExt
  };
  const finalOrderId = String(order.orderId || generatedOrderId);
  order.orderId = finalOrderId;
  orders.set(finalOrderId, order);
  return order;
}

export function getOrder(orderId) {
  return orders.get(orderId) || null;
}

export function findOrderByReservationToken(reservationToken) {
  const token = String(reservationToken || "");
  if (!token) {
    return null;
  }
  for (const order of orders.values()) {
    if (order.reservationToken === token) {
      return order;
    }
  }
  return null;
}

export function listOrders({ status = "", limit = 50 } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  const all = Array.from(orders.values())
    .filter((order) => (!status ? true : order.status === status))
    .sort((a, b) => b.createdAt - a.createdAt);
  return all.slice(0, max);
}

export function listOrdersForAnalytics({ limit = 5000 } = {}) {
  const max = Math.max(1, Math.min(50000, Number(limit) || 5000));
  return Array.from(orders.values())
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

export function countOrdersByCustomer(customerId = "") {
  const normalizedCustomerId = String(customerId || "").trim();
  if (!normalizedCustomerId) {
    return 0;
  }
  let count = 0;
  for (const order of orders.values()) {
    if (String(order.customerId || "").trim() === normalizedCustomerId) {
      count += 1;
    }
  }
  return count;
}

export function countActiveOrdersByWarehouse(warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedWarehouseId) {
    return 0;
  }
  let count = 0;
  for (const order of orders.values()) {
    if (order.warehouseId !== normalizedWarehouseId) {
      continue;
    }
    if (order.status === "PAID" || order.status === "FULFILLING") {
      count += 1;
    }
  }
  return count;
}

export function countRiderActiveOrders(riderId = "", { excludeOrderId = "" } = {}) {
  const normalizedRiderId = String(riderId || "").trim();
  const normalizedExcludeOrderId = String(excludeOrderId || "").trim();
  if (!normalizedRiderId) {
    return 0;
  }
  let count = 0;
  for (const order of orders.values()) {
    if (normalizedExcludeOrderId && String(order.orderId) === normalizedExcludeOrderId) {
      continue;
    }
    if (String(order.riderId || "") !== normalizedRiderId) {
      continue;
    }
    if (order.status === "PAID" || order.status === "FULFILLING") {
      count += 1;
    }
  }
  return count;
}

export function listDispatchTimeoutOrders({ timeoutMinutes = 3, limit = 100 } = {}) {
  const resolvedTimeoutMinutesRaw = Number(timeoutMinutes);
  const resolvedTimeoutMinutes = Number.isFinite(resolvedTimeoutMinutesRaw)
    ? Math.max(0, resolvedTimeoutMinutesRaw)
    : 3;
  const timeoutMs = resolvedTimeoutMinutes * 60 * 1000;
  const max = Math.max(1, Math.min(500, Number(limit || 100)));
  const threshold = now() - timeoutMs;
  return Array.from(orders.values())
    .filter((order) => order.status === "PAID")
    .filter((order) => String(order.dispatchStatus || "") === "WAITING_ACCEPT")
    .filter((order) => Number(order.dispatchQueuedAt || 0) > 0)
    .filter((order) => Number(order.dispatchQueuedAt || 0) <= threshold)
    .sort((a, b) => Number(a.dispatchQueuedAt || 0) - Number(b.dispatchQueuedAt || 0))
    .slice(0, max);
}

export function lockStockForPendingPayment(order) {
  if (!order?.orderId || !Array.isArray(order.items) || order.items.length === 0) {
    return;
  }
  pendingPaymentLocks.set(order.orderId, {
    orderId: order.orderId,
    warehouseId: order.warehouseId,
    items: order.items,
    active: true
  });
}

export function releaseStockLock(orderId) {
  const lock = pendingPaymentLocks.get(orderId);
  if (!lock) {
    return;
  }
  lock.active = false;
  pendingPaymentLocks.delete(orderId);
}

function validateOrderExists(orderId) {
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

export function acceptDispatch(orderId, rider) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "PAID") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可接单`
    };
  }

  if (!rider?.riderId || !rider?.riderName) {
    return {
      ok: false,
      code: "INVALID_RIDER",
      message: "缺少骑手信息"
    };
  }
  const transition = ensureTransitionAllowed(order, "FULFILLING", "DISPATCH_ACCEPT");
  if (!transition.ok) {
    return transition;
  }

  order.riderId = String(rider.riderId);
  order.riderName = String(rider.riderName);
  order.dispatchStatus = "ACCEPTED";
  order.dispatchAcceptedAt = now();
  order.status = "FULFILLING";
  if (order.deliveryStage === "NONE") {
    order.deliveryStage = "PICKING";
    if (!order.pickingAt) {
      order.pickingAt = now();
    }
  }
  if (!order.fulfillingAt) {
    order.fulfillingAt = now();
  }
  orders.set(orderId, order);
  return { ok: true, order };
}

export function reassignDispatch(orderId, rider, reason = "MANUAL_REASSIGN") {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;

  if (order.status !== "PAID" && order.status !== "FULFILLING") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可改派`
    };
  }
  if (!rider?.riderId || !rider?.riderName) {
    return {
      ok: false,
      code: "INVALID_RIDER",
      message: "缺少骑手信息"
    };
  }
  if (order.status === "PAID") {
    const transition = ensureTransitionAllowed(order, "FULFILLING", "DISPATCH_REASSIGN");
    if (!transition.ok) {
      return transition;
    }
  }

  order.riderId = String(rider.riderId);
  order.riderName = String(rider.riderName);
  order.dispatchStatus = "REASSIGNED";
  order.dispatchReassignedAt = now();
  order.dispatchReassignReason = String(reason || "MANUAL_REASSIGN");
  if (order.status === "PAID") {
    order.status = "FULFILLING";
    if (!order.fulfillingAt) {
      order.fulfillingAt = now();
    }
  }
  orders.set(orderId, order);
  return { ok: true, order };
}

export function updateDeliveryStage(orderId, stage) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  const nextStage = String(stage || "").toUpperCase();
  const validStages = ["PICKING", "DELIVERING", "DELIVERED"];
  if (!validStages.includes(nextStage)) {
    return {
      ok: false,
      code: "INVALID_DELIVERY_STAGE",
      message: "deliveryStage 仅支持 PICKING / DELIVERING / DELIVERED"
    };
  }
  if (order.status !== "FULFILLING" && !(order.status === "PAID" && nextStage === "PICKING")) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可更新配送阶段`
    };
  }

  if (nextStage === "PICKING") {
    if (order.status === "PAID") {
      const transition = ensureTransitionAllowed(order, "FULFILLING", "STAGE_PICKING");
      if (!transition.ok) {
        return transition;
      }
    }
    order.deliveryStage = "PICKING";
    if (!order.pickingAt) {
      order.pickingAt = now();
    }
    if (order.status === "PAID") {
      order.status = "FULFILLING";
      if (!order.fulfillingAt) {
        order.fulfillingAt = now();
      }
    }
  }

  if (nextStage === "DELIVERING") {
    if (order.status === "PAID") {
      const transition = ensureTransitionAllowed(order, "FULFILLING", "STAGE_DELIVERING");
      if (!transition.ok) {
        return transition;
      }
    }
    order.deliveryStage = "DELIVERING";
    if (!order.pickingAt) {
      order.pickingAt = now();
    }
    if (!order.deliveringAt) {
      order.deliveringAt = now();
    }
    if (order.status === "PAID") {
      order.status = "FULFILLING";
      if (!order.fulfillingAt) {
        order.fulfillingAt = now();
      }
    }
  }

  if (nextStage === "DELIVERED") {
    const transition = ensureTransitionAllowed(order, "COMPLETED", "STAGE_DELIVERED");
    if (!transition.ok) {
      return transition;
    }
    order.deliveryStage = "DELIVERED";
    if (!order.deliveredAt) {
      order.deliveredAt = now();
    }
    order.status = "COMPLETED";
    if (!order.completedAt) {
      order.completedAt = now();
    }
  }

  orders.set(orderId, order);
  return { ok: true, order };
}

export function updateRiderLocation(orderId, location) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  const lat = Number(location?.lat);
  const lng = Number(location?.lng);
  const speedKmh = Number(location?.speedKmh || 0);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      ok: false,
      code: "INVALID_RIDER_LOCATION",
      message: "骑手坐标无效"
    };
  }
  if (order.status !== "FULFILLING" && order.status !== "PAID") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可上报轨迹`
    };
  }

  const point = {
    lat,
    lng,
    speedKmh: Number.isFinite(speedKmh) ? speedKmh : 0,
    ts: now()
  };
  order.riderLastLocation = point;
  order.riderTrack = Array.isArray(order.riderTrack) ? order.riderTrack : [];
  order.riderTrack.push(point);
  if (order.riderTrack.length > 100) {
    order.riderTrack = order.riderTrack.slice(order.riderTrack.length - 100);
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

export function markOrderStockRestored(orderId) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  order.stockRestored = true;
  orders.set(orderId, order);
  return { ok: true, order };
}

export function markOrderMemberRewardIssued(orderId, { userId = "", points = 0 } = {}) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  if (order.status !== "COMPLETED") {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可发放积分`
    };
  }
  if (order.memberRewardIssued) {
    return { ok: true, idempotent: true, order };
  }
  order.memberRewardIssued = true;
  order.memberRewardIssuedAt = now();
  order.memberRewardPoints = Math.max(0, Math.trunc(Number(points || 0)));
  order.memberRewardUserId = String(userId || order.customerId || "").trim();
  orders.set(orderId, order);
  return { ok: true, idempotent: false, order };
}

export function expirePendingPaymentOrders() {
  const expiredOrders = [];
  for (const order of orders.values()) {
    if (order.status !== "PENDING_PAYMENT") {
      continue;
    }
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

function canCreateAfterSale(order) {
  return ["PAID", "FULFILLING", "COMPLETED"].includes(String(order?.status || ""));
}

function toAmount(num) {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function normalizeAfterSaleType(type) {
  const value = String(type || "")
    .trim()
    .toUpperCase();
  const valid = ["REFUND", "RETURN", "RESEND", "TICKET"];
  return valid.includes(value) ? value : "";
}

function appendAfterSaleLog(ticket, action, remark = "", operator = "system") {
  ticket.logs = Array.isArray(ticket.logs) ? ticket.logs : [];
  ticket.logs.push({
    at: now(),
    action: String(action || ""),
    operator: String(operator || "system"),
    remark: String(remark || "")
  });
}

export function createAfterSaleTicket({
  orderId,
  type,
  reason,
  description = "",
  requestedAmount = 0,
  applicant = "customer"
}) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  if (!canCreateAfterSale(order)) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可发起售后`
    };
  }

  const normalizedType = normalizeAfterSaleType(type);
  if (!normalizedType) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "售后类型仅支持 REFUND / RETURN / RESEND / TICKET"
    };
  }
  const normalizedReason = String(reason || "").trim();
  if (!normalizedReason) {
    return {
      ok: false,
      code: "MISSING_AFTERSALE_REASON",
      message: "请填写售后原因"
    };
  }

  const activeStatuses = new Set(["APPLIED", "APPROVED", "PROCESSING"]);
  for (const ticket of afterSales.values()) {
    if (ticket.orderId !== orderId || ticket.type !== normalizedType) {
      continue;
    }
    if (activeStatuses.has(ticket.status)) {
      return {
        ok: false,
        code: "AFTERSALE_ALREADY_ACTIVE",
        message: `该订单已有进行中的 ${normalizedType} 售后单`
      };
    }
  }

  const maxAmount = toAmount(order?.summary?.totalAmount || 0);
  const ticket = {
    afterSaleId: `as_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    orderId,
    type: normalizedType,
    status: "APPLIED",
    reason: normalizedReason,
    description: String(description || "").trim(),
    requestedAmount: Math.min(toAmount(requestedAmount), maxAmount),
    approvedAmount: 0,
    refundStatus: "NONE",
    reverseStatus: "NONE",
    resendStatus: "NONE",
    logisticsNo: "",
    reverseWaybillNo: "",
    refundDoneAt: null,
    reversePickedAt: null,
    reverseReceivedAt: null,
    reverseRestockedAt: null,
    resendShippedAt: null,
    resendDeliveredAt: null,
    reviewRemark: "",
    completeRemark: "",
    createdAt: now(),
    updatedAt: now(),
    applicant: String(applicant || "customer"),
    reviewer: "",
    operator: "",
    logs: []
  };
  appendAfterSaleLog(ticket, "APPLIED", normalizedReason, applicant || "customer");
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function getAfterSaleTicket(afterSaleId) {
  return afterSales.get(afterSaleId) || null;
}

export function listAfterSaleTickets({ orderId = "", status = "", type = "", limit = 50 } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  const normalizedType = normalizeAfterSaleType(type);
  return Array.from(afterSales.values())
    .filter((ticket) => (!orderId ? true : ticket.orderId === orderId))
    .filter((ticket) => (!status ? true : ticket.status === status))
    .filter((ticket) => (!type ? true : ticket.type === normalizedType))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max);
}

export function listAfterSaleTicketsForAnalytics({ limit = 5000 } = {}) {
  const max = Math.max(1, Math.min(50000, Number(limit) || 5000));
  return Array.from(afterSales.values())
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

export function reviewAfterSaleTicket({
  afterSaleId,
  approve,
  reviewer = "ops",
  remark = "",
  approvedAmount
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPLIED") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可审核`
    };
  }

  ticket.status = approve ? "APPROVED" : "REJECTED";
  ticket.reviewer = String(reviewer || "ops");
  ticket.reviewRemark = String(remark || "");
  if (approve && ticket.type === "REFUND") {
    const order = getOrder(ticket.orderId);
    const maxAmount = toAmount(order?.summary?.totalAmount || 0);
    const fallback = ticket.requestedAmount > 0 ? ticket.requestedAmount : maxAmount;
    ticket.approvedAmount = Math.min(
      toAmount(approvedAmount || fallback),
      maxAmount
    );
  }
  ticket.updatedAt = now();
  appendAfterSaleLog(
    ticket,
    approve ? "APPROVED" : "REJECTED",
    ticket.reviewRemark,
    ticket.reviewer
  );
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function progressAfterSaleTicket({
  afterSaleId,
  action,
  operator = "ops",
  remark = "",
  logisticsNo = "",
  reverseWaybillNo = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPROVED" && ticket.status !== "PROCESSING") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可推进`
    };
  }

  const normalizedAction = String(action || "")
    .trim()
    .toUpperCase();

  if (ticket.type === "REFUND") {
    if (normalizedAction !== "REFUND_DONE") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "REFUND 类型仅支持 REFUND_DONE"
      };
    }
    ticket.status = "COMPLETED";
    ticket.refundStatus = "REFUNDED";
    ticket.refundDoneAt = now();
  } else if (ticket.type === "RETURN") {
    if (normalizedAction === "RETURN_PICKED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "PICKED";
      ticket.reversePickedAt = now();
      if (reverseWaybillNo) {
        ticket.reverseWaybillNo = String(reverseWaybillNo);
      }
    } else if (normalizedAction === "RETURN_RECEIVED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "RECEIVED";
      ticket.reverseReceivedAt = now();
    } else if (normalizedAction === "RETURN_RESTOCKED") {
      ticket.status = "COMPLETED";
      ticket.reverseStatus = "RESTOCKED";
      ticket.reverseRestockedAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RETURN 类型仅支持 RETURN_PICKED / RETURN_RECEIVED / RETURN_RESTOCKED"
      };
    }
  } else if (ticket.type === "RESEND") {
    if (normalizedAction === "RESEND_SHIPPED") {
      ticket.status = "PROCESSING";
      ticket.resendStatus = "SHIPPED";
      ticket.resendShippedAt = now();
      if (logisticsNo) {
        ticket.logisticsNo = String(logisticsNo);
      }
    } else if (normalizedAction === "RESEND_DELIVERED") {
      ticket.status = "COMPLETED";
      ticket.resendStatus = "DELIVERED";
      ticket.resendDeliveredAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RESEND 类型仅支持 RESEND_SHIPPED / RESEND_DELIVERED"
      };
    }
  } else {
    if (normalizedAction !== "TICKET_RESOLVED") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "TICKET 类型仅支持 TICKET_RESOLVED"
      };
    }
    ticket.status = "COMPLETED";
  }

  ticket.operator = String(operator || "ops");
  ticket.completeRemark = String(remark || ticket.completeRemark || "");
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, normalizedAction, ticket.completeRemark, ticket.operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function requestAfterSaleRefund({
  afterSaleId,
  refundId,
  amount,
  operator = "ops",
  reason = "AFTERSALE_REFUND"
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.type !== "REFUND") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "仅 REFUND 类型可发起退款"
    };
  }
  if (ticket.status !== "APPROVED" && !(ticket.status === "PROCESSING" && ticket.refundStatus === "FAILED")) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status}/${ticket.refundStatus} 不可发起退款`
    };
  }

  ticket.status = "PROCESSING";
  ticket.refundStatus = "PROCESSING";
  ticket.refundId = String(refundId || "");
  ticket.refundRequestedAmount = toAmount(amount || ticket.approvedAmount || ticket.requestedAmount);
  ticket.refundRequestedAt = now();
  ticket.refundFailReason = "";
  ticket.operator = String(operator || "ops");
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, "REFUND_REQUESTED", String(reason || "AFTERSALE_REFUND"), ticket.operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function markAfterSaleRefundCallback({
  afterSaleId,
  refundId,
  success,
  channelRefundNo = "",
  failReason = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.type !== "REFUND") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "仅 REFUND 类型可回调退款"
    };
  }
  if (!refundId || (ticket.refundId && ticket.refundId !== refundId)) {
    return {
      ok: false,
      code: "REFUND_ID_MISMATCH",
      message: "退款单号不匹配"
    };
  }

  if (success) {
    ticket.status = "COMPLETED";
    ticket.refundStatus = "REFUNDED";
    ticket.refundDoneAt = now();
    ticket.channelRefundNo = String(channelRefundNo || ticket.channelRefundNo || "");
    ticket.refundFailReason = "";
    appendAfterSaleLog(ticket, "REFUND_DONE", "微信退款回调成功", "wechat_callback");
  } else {
    ticket.status = "APPROVED";
    ticket.refundStatus = "FAILED";
    ticket.refundFailReason = String(failReason || "退款失败");
    appendAfterSaleLog(ticket, "REFUND_FAILED", ticket.refundFailReason, "wechat_callback");
  }
  ticket.updatedAt = now();
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function listRefundReconcileCandidates({ limit = 50, minAgeMs = 30 * 1000 } = {}) {
  const max = Math.max(1, Math.min(500, Number(limit) || 50));
  const nowTs = now();
  const items = [];
  for (const ticket of afterSales.values()) {
    if (ticket.type !== "REFUND") {
      continue;
    }
    if (ticket.status !== "PROCESSING" || ticket.refundStatus !== "PROCESSING") {
      continue;
    }
    if (!ticket.refundId) {
      continue;
    }
    const lastProbeAt = Number(ticket.refundLastProbeAt || 0);
    if (lastProbeAt > 0 && nowTs - lastProbeAt < Math.max(0, Number(minAgeMs) || 0)) {
      continue;
    }
    items.push(ticket);
    if (items.length >= max) {
      break;
    }
  }
  return items;
}

export function markAfterSaleRefundProbe({
  afterSaleId,
  providerStatus = "",
  providerMessage = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  ticket.refundLastProbeAt = now();
  ticket.refundProviderStatus = String(providerStatus || "");
  ticket.refundProviderMessage = String(providerMessage || "");
  ticket.updatedAt = now();
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function appendRefundReconcileRun({ mode = "MOCK", trigger = "manual", summary }) {
  const runId = `rr_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const run = {
    runId,
    mode: String(mode || "MOCK"),
    trigger: String(trigger || "manual"),
    runAt: now(),
    summary: summary || {
      scanned: 0,
      completed: 0,
      failed: 0,
      processing: 0,
      errors: 0,
      items: []
    }
  };
  refundReconcileRuns.set(runId, run);
  return run;
}

export function listRefundReconcileRuns({ from = 0, to = 0, limit = 100 } = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit) || 100));
  const fromTs = Number(from || 0);
  const toTs = Number(to || 0);
  return Array.from(refundReconcileRuns.values())
    .filter((run) => (fromTs > 0 ? run.runAt >= fromTs : true))
    .filter((run) => (toTs > 0 ? run.runAt <= toTs : true))
    .sort((a, b) => b.runAt - a.runAt)
    .slice(0, max);
}
