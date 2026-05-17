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

import { catalogByWarehouse, warehouses } from "../warehouse/data.service.js";
import { MAX_DELIVERY_DISTANCE_KM, STOCK_DEDUCT_POLICY } from "../../config/constants.js";
import { estimateDeliveryFee, haversineKm } from "../../utils/lbs.js";
import { consumeCouponForOrder, quoteCouponDiscount, releaseCouponForOrder } from "../coupon/coupon.service.js";
import { getMemberBenefitsSnapshot, getMemberDispatchPriority } from "../member/member.service.js";
import { recordChannelEvent } from "../marketing/channel-attribution.service.js";
import { resolveSkuOrderLine } from "../catalog/catalog.service.js";;
import { getRouteEstimate } from "../../utils/route.js";
import { logWarn } from "../../utils/logger.js";
import { orders } from "./order-store.js";
import {
  createOrderFromReservation,
  getAvailableStock,
  inspectReservation,
  lockStockForPendingPayment,
  markReservationUsed
} from "./reservation.service.js";
import { broadcastOrderUpdate, toOrderResponse } from "./presenter.js";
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
import {
  deductStockForOrder,
  restoreStockForDraft
} from "../inventory/stock-settle.service.js";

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

// V2 重构 M3 Round D.2：trade-create-from-cart 多仓拆单后的"按已指定仓库定价"分支
// 来源：server.js L1254-1429 quoteOrderForAssignedWarehouse（逐字搬迁）
// 与 validateAndPriceOrder 的差别：跳过 selectWarehouseByRules（caller 已通过 splitCartItemsByWarehouse 指定仓库）
export async function quoteOrderForAssignedWarehouse({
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
        message: `该地址命中禁配规则(${blockedKeyword})，暂不支持酒类配送`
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

// V2 重构 M3 Round D.2：订单创建编排器（消费 reservation → 落 order）
// 来源：server.js L1051-1193 createOrderByReservationToken（async，逐字搬迁）
// 调用方：trade-create-from-cart（D.2 已搬到 routes/trade.routes.js）+ /api/order/create（D.3 还在 server.js）
export async function createOrderByReservationToken({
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
