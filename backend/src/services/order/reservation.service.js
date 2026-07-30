// V2 重构 M3 Round C.1：reservation service（库存预占与可用量计算）
// 来源：
//   - order.js L56-167（cleanup/getReserved/getPaymentLocked/getAvailableStock/createReservation/inspect/markUsed/consume）
//   - order.js L169-218（createOrderFromReservation）
//   - order.js L321-340（lockStockForPendingPayment / releaseStockLock）
//   - server.js L1033-1046（canFulfillAllItems）
// 行为：逐字搬迁，业务规则零变化。

import { randomUUID } from "node:crypto";
import { getStateDb } from "../../repositories/state-store.js";
import {
  reservations,
  orders,
  pendingPaymentLocks
} from "./order-store.js";

const DEFAULT_RESERVATION_TTL_SECONDS = 300;
const db = getStateDb();

function now() {
  return Date.now();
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

export function getPaymentLockedQty(warehouseId, skuId, excludeOrderId = "") {
  const normalizedExcludeOrderId = String(excludeOrderId || "").trim();
  let qty = 0;
  for (const lock of pendingPaymentLocks.values()) {
    if (normalizedExcludeOrderId && String(lock.orderId || "") === normalizedExcludeOrderId) {
      continue;
    }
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

export function getAvailableStock(warehouseId, skuId, stock, excludeToken = "", excludeOrderId = "") {
  const reservedQty = getReservedQty(warehouseId, skuId, excludeToken);
  const paymentLockedQty = getPaymentLockedQty(warehouseId, skuId, excludeOrderId);
  const baseStock = getBaseStock(warehouseId, skuId, stock);
  return Math.max(0, baseStock - reservedQty - paymentLockedQty);
}

export function canFulfillAllItems(warehouseId, normalizedItems, { excludeOrderId = "" } = {}) {
  for (const line of normalizedItems) {
    const availableStock = getAvailableStock(warehouseId, line.skuId, null, "", excludeOrderId);
    if (line.qty > availableStock) {
      return false;
    }
  }
  return true;
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function getBaseStockFromNewStoreInventory(warehouseId = "", skuId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedWarehouseId || !normalizedSkuId) {
    return null;
  }
  const row = db
    .prepare(
      `
      SELECT
        spi.stock_qty,
        spi.reserved_qty,
        spi.inventory_status,
        sm.status AS store_status,
        pm.status AS product_status,
        ps.status AS spec_status
      FROM store_product_inventory spi
      INNER JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      WHERE spi.store_main_info_id = ?
        AND ps.sku_id = ?
      LIMIT 1
    `
    )
    .get(normalizedWarehouseId, normalizedSkuId);
  if (!row) {
    return null;
  }
  if (
    normalizeStatus(row.inventory_status) === "OFF" ||
    normalizeStatus(row.store_status) === "OFF" ||
    normalizeStatus(row.product_status) === "OFF" ||
    normalizeStatus(row.spec_status) === "OFF"
  ) {
    return 0;
  }
  return Math.max(0, Number(row.stock_qty || 0) - Number(row.reserved_qty || 0));
}

function getBaseStock(warehouseId, skuId, fallbackStock) {
  const newStoreStock = getBaseStockFromNewStoreInventory(warehouseId, skuId);
  if (newStoreStock !== null) {
    return newStoreStock;
  }
  const normalizedFallbackStock = Number(fallbackStock);
  return Number.isFinite(normalizedFallbackStock) ? Math.max(0, normalizedFallbackStock) : 0;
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
    actualPaidAmount: Number(reservation.summary?.actualPaidAmount ?? reservation.summary?.totalAmount ?? 0),
    position: reservation.position,
    selectedAddressText: reservation.selectedAddressText,
    ...orderExt
  };
  const finalOrderId = String(order.orderId || generatedOrderId);
  order.orderId = finalOrderId;
  orders.set(finalOrderId, order);
  return order;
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
