// V2 重构 M3 Round C.2：order service（订单 CRUD/查询 + 下单预校验与定价）
// 来源：
//   - order.js L48-147（getOrder/findOrderByReservationToken/listOrders/listOrdersForAnalytics/
//                       countOrdersByCustomer/countActiveOrdersByWarehouse/countRiderActiveOrders/
//                       listDispatchTimeoutOrders）
//   - order.js L488-520（markOrderStockRestored / markOrderMemberRewardIssued）
//   - server.js L1014-1024（normalizeItems）—— 此前 server.js 私有 helper，本轮 export 出来
//   - server.js L1483-1717（validateAndPriceOrder）
// 行为：逐字搬迁，业务规则零变化。
//
// validateAndPriceOrder 的跨域 helper 来自占位 service（M3 Round C.2 同批建立）：
//   - services/dispatch/capacity.service.js  → selectWarehouseByRules / getWarehouseCapacityStatus / calcAdjustedEta
//   - services/risk/order-risk.service.js    → hitBlockedAddressKeyword / evaluateRiskForOrderRequest
//   - services/marketing/pricing.service.js  → applyMarketingDiscountToSummary
//
// 私有 helper：
//   - now()：本地 Date.now() 包装
//   - validateOrderExists：与 order.js 中的同名 helper 重复，给 markOrderStockRestored/MemberRewardIssued 用
//     （order.js 仍保留一份给 markOrderPaid/cancelOrder 等残留状态机函数）—— Round C 全部落地后视情况合并

import { catalogByWarehouse, warehouses } from "../../data.js";
import { MAX_DELIVERY_DISTANCE_KM } from "../../config/constants.js";
import { estimateDeliveryFee, haversineKm } from "../../lbs.js";
import { quoteCouponDiscount } from "../../coupon.js";
import { resolveSkuOrderLine } from "../../product-center.js";
import { orders } from "./order-store.js";
import { getAvailableStock } from "./reservation.service.js";
import {
  calcAdjustedEta,
  getWarehouseCapacityStatus,
  selectWarehouseByRules
} from "../dispatch/capacity.service.js";
import {
  evaluateRiskForOrderRequest,
  hitBlockedAddressKeyword
} from "../risk/order-risk.service.js";
import {
  applyMarketingDiscountToSummary,
  normalizeChannelCode
} from "../marketing/pricing.service.js";

function now() {
  return Date.now();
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

export function normalizeItems(items) {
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

export async function validateAndPriceOrder({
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
