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

import { getStateDb } from "../../repositories/state-store.js";
import { MAX_DELIVERY_DISTANCE_KM, STOCK_DEDUCT_POLICY } from "../../config/constants.js";
import { estimateDeliveryFee, haversineKm } from "../../utils/lbs.js";
import { consumeCouponForOrder, quoteCouponDiscount, releaseCouponForOrder } from "../coupon/coupon.service.js";
import { getMemberBenefitsSnapshot, getMemberDispatchPriority } from "../member/member.service.js";
import { recordChannelEvent } from "../marketing/channel-attribution.service.js";
import { resolveSkuOrderLine } from "../catalog/catalog.service.js";;
import { getRouteEstimate } from "../../utils/route.js";
import { logWarn } from "../../utils/logger.js";
import { orders, getOrdersByWarehouseStatus } from "./order-store.js";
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
import { getStoreById } from "../store/store-admin.service.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function toLegacyWarehouseShape(store = {}) {
  return {
    id: String(store.id || ""),
    name: String(store.name || ""),
    city: String(store.city || ""),
    lat: Number(store.lat || 0),
    lng: Number(store.lng || 0),
    serviceRadiusKm: Number(store.serviceRadiusKm || 0),
    businessHours: String(store.businessHours || ""),
    serviceAreaPolygon: Array.isArray(store.serviceAreaPolygon) ? store.serviceAreaPolygon : []
  };
}

function findOrderWarehouseById(warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedWarehouseId) {
    return null;
  }
  const store = getStoreById(normalizedWarehouseId);
  if (store && normalizeStatus(store.status) === "ON") {
    return toLegacyWarehouseShape(store);
  }
  return null;
}

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Number(num.toFixed(2));
}

function toCents(value) {
  return Math.max(0, Math.round(Number(value || 0) * 100));
}

function fromCents(value) {
  return Number((Math.max(0, Math.trunc(Number(value || 0))) / 100).toFixed(2));
}

function allocateDiscountByUnit(items = [], discountAmount = 0) {
  const units = [];
  items.forEach((item, itemIndex) => {
    const qty = Math.max(0, Math.trunc(Number(item.qty || 0)));
    const unitPriceCents = toCents(
      Number.isFinite(Number(item.unitPrice))
        ? item.unitPrice
        : qty > 0
          ? Number(item.lineAmount || 0) / qty
          : 0
    );
    for (let unitIndex = 0; unitIndex < qty; unitIndex += 1) {
      units.push({ itemIndex, unitPriceCents, discountCents: 0 });
    }
  });
  const totalCapacity = units.reduce((sum, unit) => sum + unit.unitPriceCents, 0);
  let remainingDiscount = Math.min(toCents(discountAmount), totalCapacity);
  if (units.length === 0 || remainingDiscount <= 0) {
    return items.map(() => 0);
  }
  const baseDiscount = Math.floor(remainingDiscount / units.length);
  let remainder = remainingDiscount % units.length;
  for (const unit of units) {
    const wanted = baseDiscount + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    const applied = Math.min(wanted, unit.unitPriceCents);
    unit.discountCents = applied;
    remainingDiscount -= applied;
  }
  let guard = 0;
  while (remainingDiscount > 0 && guard < units.length * 100) {
    guard += 1;
    let changed = false;
    for (const unit of units) {
      if (remainingDiscount <= 0) break;
      if (unit.discountCents >= unit.unitPriceCents) continue;
      unit.discountCents += 1;
      remainingDiscount -= 1;
      changed = true;
    }
    if (!changed) break;
  }
  const itemDiscountCents = items.map(() => 0);
  for (const unit of units) {
    itemDiscountCents[unit.itemIndex] += unit.discountCents;
  }
  return itemDiscountCents.map(fromCents);
}

function applyActualPaymentAllocation(items = [], summary = {}) {
  const normalizedItems = (Array.isArray(items) ? items : []).map((item) => {
    const qty = Math.max(0, Math.trunc(Number(item.qty || 0)));
    const lineAmount = toMoney(item.lineAmount || 0);
    const unitPrice = toMoney(
      Number.isFinite(Number(item.unitPrice))
        ? item.unitPrice
        : qty > 0
          ? lineAmount / qty
          : 0
    );
    return {
      ...item,
      qty,
      unitPrice,
      lineAmount
    };
  });
  const goodsAmount = toMoney(
    summary.goodsAmount ||
      normalizedItems.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0)
  );
  const orderDiscountAmount = toMoney(summary.discountAmount || 0);
  const discountAllocatedToGoodsAmount = Math.min(orderDiscountAmount, goodsAmount);
  const itemDiscounts = allocateDiscountByUnit(normalizedItems, discountAllocatedToGoodsAmount);
  const allocatedItems = normalizedItems.map((item, index) => {
    const qty = Math.max(0, Number(item.qty || 0));
    const discountShareAmount = toMoney(itemDiscounts[index] || 0);
    const actualLinePaidAmount = toMoney(Math.max(0, Number(item.lineAmount || 0) - discountShareAmount));
    return {
      ...item,
      discountShareAmount,
      actualLinePaidAmount,
      actualUnitPaidAmount: qty > 0 ? toMoney(actualLinePaidAmount / qty) : 0
    };
  });
  const actualGoodsAmount = toMoney(
    allocatedItems.reduce((sum, item) => sum + Number(item.actualLinePaidAmount || 0), 0)
  );
  const nextSummary = {
    ...summary,
    goodsAmount,
    discountAmount: orderDiscountAmount,
    discountAllocatedToGoodsAmount,
    actualGoodsAmount,
    actualPaidAmount: toMoney(summary.totalAmount),
    discountAllocationMethod: "PER_ITEM_QUANTITY_AVERAGE"
  };
  return {
    items: allocatedItems,
    summary: nextSummary
  };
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

function hasServiceableStoreCandidates(selection = {}) {
  return (
    Array.isArray(selection.rawCandidates) &&
    selection.rawCandidates.length > 0 &&
    Array.isArray(selection.withinDistanceCandidates) &&
    selection.withinDistanceCandidates.length > 0
  );
}

function buildNoMatchingStoreError() {
  return {
    code: "NO_MATCHING_STORE",
    message: "该地址超出配送范围"
  };
}

function findDraftPricingWarehouseId(skuId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedSkuId) {
    return "";
  }
  const storeRow = db
    .prepare(
      `
      SELECT spi.store_main_info_id
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      INNER JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      WHERE ps.sku_id = ?
        AND sm.status = 'ON'
        AND pm.status = 'ON'
        AND ps.status = 'ON'
        AND spi.inventory_status = 'ON'
      ORDER BY spi.updated_at DESC, spi.store_main_info_id ASC
      LIMIT 1
    `
    )
    .get(normalizedSkuId);
  if (storeRow?.store_main_info_id) {
    return String(storeRow.store_main_info_id || "");
  }
  return "";
}

function quoteDraftOrderItems({ items = [], userId = "", couponCode = "" } = {}) {
  const normalizedItems = normalizeItems(items);
  if (normalizedItems.length === 0) {
    return {
      ok: false,
      code: "INVALID_ITEM",
      message: "下单商品无效"
    };
  }
  const pricedItems = [];
  for (const line of normalizedItems) {
    const pricingWarehouseId = findDraftPricingWarehouseId(line.skuId);
    if (!pricingWarehouseId) {
      return {
        ok: false,
        code: "INVALID_ITEM",
        message: `商品无效: ${line.skuId}`
      };
    }
    const resolvedLine = resolveSkuOrderLine({
      warehouseId: pricingWarehouseId,
      skuId: line.skuId,
      qty: line.qty,
      userId
    });
    if (!resolvedLine.ok) {
      return {
        ok: false,
        code: resolvedLine.code,
        message: resolvedLine.message
      };
    }
    pricedItems.push({
      ...resolvedLine.line,
      qty: line.qty,
      draftPricingWarehouseId: pricingWarehouseId
    });
  }
  const goodsAmount = toMoney(pricedItems.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0));
  const summary = {
    warehouseId: "",
    goodsAmount,
    deliveryFee: 0,
    originalTotalAmount: goodsAmount,
    discountAmount: 0,
    totalAmount: goodsAmount,
    actualPaidAmount: goodsAmount,
    pendingAddressRequired: true,
    coupon: String(couponCode || "").trim()
      ? {
          couponCode: String(couponCode || "").trim().toUpperCase(),
          discountAmount: 0,
          userId: String(userId || ""),
          pending: true
        }
      : null,
    etaMinutes: null,
    baseEtaMinutes: null,
    capacityStatus: "",
    capacityTip: "请选择收货地址后确认配送店铺",
    routeProvider: "",
    routeDistanceKm: null,
    linearDistanceKm: null
  };
  const settlement = applyActualPaymentAllocation(pricedItems, summary);
  return {
    ok: true,
    items: settlement.items,
    summary: settlement.summary
  };
}

export function createDraftOrder({ actor = {}, items = [], couponCode = "" } = {}) {
  const quoted = quoteDraftOrderItems({
    items,
    couponCode,
    userId: actor.operator
  });
  if (!quoted.ok) {
    return {
      ok: false,
      httpStatus: quoted.code === "INVALID_ITEM" ? 400 : 409,
      body: {
        code: quoted.code,
        message: quoted.message
      }
    };
  }
  const orderId = `ord_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdAt = now();
  const memberBenefits = getMemberBenefitsSnapshot(actor.operator);
  const dispatchPriority = getMemberDispatchPriority(actor.operator);
  const order = {
    orderId,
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
    customerId: String(actor.operator || ""),
    memberLevel: String(memberBenefits?.currentLevel || "BRONZE"),
    dispatchPriority,
    dispatchPriorityReason: String(memberBenefits?.benefits?.deliveryPriorityText || "标准出单"),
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
    reservationToken: "",
    warehouseId: "",
    items: quoted.items,
    summary: quoted.summary,
    actualPaidAmount: Number(quoted.summary?.actualPaidAmount ?? quoted.summary?.totalAmount ?? 0),
    position: null,
    selectedAddressText: "",
    stockDeductPolicy: STOCK_DEDUCT_POLICY,
    stockDeducted: false,
    stockDeductedAt: null
  };
  orders.set(orderId, order);
  broadcastOrderUpdate(order, "order_draft_created");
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

function buildStockAdjustmentsForWarehouse(order, warehouse, normalizedItems = []) {
  const adjustments = [];
  const adjustedItems = [];
  for (const line of normalizedItems) {
    const requestedQty = Math.max(0, Number(line.qty || 0));
    const availableQty = getAvailableStock(warehouse.id, line.skuId, null, "", order.orderId);
    const nextQty = Math.max(0, Math.min(requestedQty, availableQty));
    if (requestedQty > availableQty) {
      adjustments.push({
        skuId: line.skuId,
        name: String(
          order.items.find((item) => String(item.skuId || "") === String(line.skuId || ""))?.name || line.skuId
        ),
        requestedQty,
        availableQty,
        nextQty
      });
    }
    if (nextQty > 0) {
      adjustedItems.push({
        skuId: line.skuId,
        qty: nextQty
      });
    }
  }
  return { adjustments, adjustedItems };
}

export async function previewPendingOrderAddressUpdate({
  orderId = "",
  selectedAddressText = "",
  lat,
  lng
} = {}) {
  const existing = validateOrderExists(orderId);
  if (!existing.ok) {
    return existing;
  }
  const order = existing.order;
  const position = {
    lat: Number(lat),
    lng: Number(lng)
  };
  if (
    !String(selectedAddressText || "").trim() ||
    !Number.isFinite(position.lat) ||
    !Number.isFinite(position.lng)
  ) {
    return {
      ok: false,
      code: "INVALID_ORDER_ADDRESS",
      message: "收货地址和坐标不能为空",
      availabilityStatus: "INVALID"
    };
  }
  const normalizedItems = normalizeItems(order.items || []);
  const selection = await selectWarehouseByRules(position.lat, position.lng, normalizedItems, {
    excludeOrderId: order.orderId
  });
  if (!hasServiceableStoreCandidates(selection)) {
    return {
      ok: false,
      ...buildNoMatchingStoreError(),
      availabilityStatus: "OUT_OF_RANGE"
    };
  }
  if (selection.rawCandidates.length === 0 || selection.withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_RANGE",
      message: "当前地址超出配送范围",
      availabilityStatus: "OUT_OF_RANGE"
    };
  }
  if (!selection.best) {
    const nearest = selection.withinDistanceCandidates[0];
    const stock = buildStockAdjustmentsForWarehouse(order, nearest.warehouse, normalizedItems);
    const first = stock.adjustments[0];
    return {
      ok: false,
      code: "OUT_OF_STOCK",
      message: first
        ? `当前配送地址的${first.name}可售数量最多为${first.availableQty}`
        : "当前配送地址商品库存不足",
      availabilityStatus: "OUT_OF_STOCK",
      warehouse: nearest.warehouse,
      stockAdjustments: stock.adjustments,
      adjustedItems: stock.adjustedItems
    };
  }
  return {
    ok: true,
    availabilityStatus: "AVAILABLE",
    warehouse: selection.best.warehouse,
    route: selection.best.route,
    stockAdjustments: [],
    adjustedItems: normalizedItems
  };
}

export function getOrder(orderId) {
  return orders.get(orderId) || null;
}

export async function updatePendingOrderAddress({
  orderId = "",
  selectedAddressText = "",
  lat,
  lng
} = {}) {
  const existing = validateOrderExists(orderId);
  if (!existing.ok) {
    return existing;
  }
  const order = existing.order;
  if (String(order.status || "") !== "PENDING_PAYMENT") {
    return {
      ok: false,
      code: "ORDER_ADDRESS_LOCKED",
      message: "仅待支付订单可修改收货地址"
    };
  }
  const position = {
    lat: Number(lat),
    lng: Number(lng)
  };
  if (
    !String(selectedAddressText || "").trim() ||
    !Number.isFinite(position.lat) ||
    !Number.isFinite(position.lng)
  ) {
    return {
      ok: false,
      code: "INVALID_ORDER_ADDRESS",
      message: "收货地址和坐标不能为空"
    };
  }
  const previousOrderSummary = order.summary || {};
  const availability = await previewPendingOrderAddressUpdate({
    orderId,
    selectedAddressText,
    lat: position.lat,
    lng: position.lng
  });
  if (!availability.ok && availability.code === "NO_MATCHING_STORE") {
    return {
      ok: false,
      ...buildNoMatchingStoreError()
    };
  }
  if (!availability.ok && availability.availabilityStatus === "OUT_OF_RANGE") {
    return {
      ok: false,
      code: "OUT_OF_RANGE",
      message: "当前地址超出配送范围"
    };
  }
  if (!availability.ok && availability.availabilityStatus !== "OUT_OF_STOCK") {
    return {
      ok: false,
      code: availability.code || "ORDER_ADDRESS_UPDATE_FAILED",
      message: availability.message || "新地址无法匹配可履约仓库"
    };
  }
  const nextItems = availability.availabilityStatus === "OUT_OF_STOCK"
    ? availability.adjustedItems
    : normalizeItems(order.items || []);
  if (!Array.isArray(nextItems) || nextItems.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_STOCK",
      message: availability.message || "当前配送地址商品库存不足"
    };
  }
  const priced = await validateAndPriceOrder({
    warehouseId: String(order.warehouseId || ""),
    items: nextItems,
    userAgeConfirmed: true,
    realNameVerified: Boolean(previousOrderSummary.realNameVerified),
    deviceFingerprint: String(previousOrderSummary.deviceFingerprint || ""),
    position,
    selectedAddressText,
    couponCode: String(previousOrderSummary.coupon?.couponCode || ""),
    channelCode: String(previousOrderSummary.channelCode || ""),
    userId: String(order.customerId || previousOrderSummary.coupon?.userId || ""),
    excludeOrderId: order.orderId
  });
  if (!priced.ok) {
    return {
      ok: false,
      code: priced.error?.code || "ORDER_ADDRESS_UPDATE_FAILED",
      message: priced.error?.message || "新地址无法匹配可履约仓库"
    };
  }
  const { warehouse: matchedWarehouse, pricedItems, summary } = priced.payload;
  const updatedOrder = {
    ...order,
    selectedAddressText: String(selectedAddressText || "").trim(),
    warehouseId: matchedWarehouse.id,
    position,
    items: pricedItems,
    summary,
    actualPaidAmount: Number(summary.actualPaidAmount || summary.totalAmount || 0),
    updatedAt: now()
  };
  orders.set(updatedOrder.orderId, updatedOrder);
  lockStockForPendingPayment(updatedOrder);
  return {
    ok: true,
    order: updatedOrder,
    warehouseSwitched: String(order.warehouseId || "") !== String(matchedWarehouse.id || ""),
    stockAdjusted: availability.availabilityStatus === "OUT_OF_STOCK",
    stockAdjustments: availability.stockAdjustments || []
  };
  const warehouse = findOrderWarehouseById(order.warehouseId);
  if (!warehouse) {
    return {
      ok: false,
      code: "WAREHOUSE_NOT_FOUND",
      message: "订单前置仓不存在"
    };
  }
  const route = await getRouteEstimate(warehouse, position.lat, position.lng);
  const distanceKm = Number(route?.distanceKm || 0);
  if (!Number.isFinite(distanceKm) || distanceKm > MAX_DELIVERY_DISTANCE_KM) {
    return {
      ok: false,
      code: "OUT_OF_MAX_DISTANCE",
      message: `该地址距离前置仓超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
    };
  }
  const capacity = getWarehouseCapacityStatus(warehouse.id);
  const etaMinutes = calcAdjustedEta(Number(route.etaMinutes || 0), capacity.etaMultiplier);
  const previousSummary = order.summary || {};
  const goodsAmount = Number(
    previousSummary.goodsAmount ||
      (Array.isArray(order.items)
        ? order.items.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0)
        : 0)
  );
  const deliveryFee = estimateDeliveryFee(distanceKm);
  const couponDiscountAmount = Number(
    previousSummary.couponDiscountAmount ||
      previousSummary.coupon?.discountAmount ||
      0
  );
  const baseSummary = {
    ...previousSummary,
    goodsAmount: Number(goodsAmount.toFixed(2)),
    deliveryFee,
    originalTotalAmount: Number((goodsAmount + deliveryFee).toFixed(2)),
    discountAmount: couponDiscountAmount,
    etaMinutes,
    baseEtaMinutes: Number(route.etaMinutes || etaMinutes),
    capacityStatus: capacity.status,
    capacityTip: capacity.tip,
    activeOrderCount: capacity.activeOrderCount,
    routeProvider: route.provider,
    routeDistanceKm: Number(distanceKm.toFixed(2)),
    linearDistanceKm: Number(
      haversineKm(position.lat, position.lng, warehouse.lat, warehouse.lng).toFixed(2)
    )
  };
  const nextSummary = applyMarketingDiscountToSummary({
    summary: baseSummary,
    warehouse,
    userId: String(order.customerId || previousSummary.coupon?.userId || ""),
    hasCoupon: Boolean(previousSummary.coupon)
  });
  const settlement = applyActualPaymentAllocation(order.items || [], nextSummary);
  const nextOrder = {
    ...order,
    selectedAddressText: String(selectedAddressText || "").trim(),
    position,
    items: settlement.items,
    summary: settlement.summary,
    actualPaidAmount: Number(settlement.summary.actualPaidAmount || settlement.summary.totalAmount || 0),
    updatedAt: now()
  };
  orders.set(nextOrder.orderId, nextOrder);
  return {
    ok: true,
    order: nextOrder
  };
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

export function listOrders({ status = "", limit = 50, customerId = "" } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  const normalizedCustomerId = String(customerId || "").trim();
  const all = Array.from(orders.values())
    .filter((order) => (!status ? true : order.status === status))
    .filter((order) => (!normalizedCustomerId ? true : String(order.customerId || "").trim() === normalizedCustomerId))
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
  // post-v2 #6: use byWarehouseStatus index instead of full orders.values() scan
  return getOrdersByWarehouseStatus(normalizedWarehouseId, ["PAID", "FULFILLING"]).length;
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
  userId = "",
  excludeOrderId = ""
}) {
  if (!Array.isArray(items) || items.length === 0 || !position) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_ORDER_REQUEST",
        message: "items、lat、lng 必填"
      }
    };
  }

  const normalizedWarehouseId = String(warehouseId || "").trim();
  const requestedWarehouse = normalizedWarehouseId
    ? findOrderWarehouseById(normalizedWarehouseId)
    : null;
  if (normalizedWarehouseId && !requestedWarehouse) {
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

  const selection = await selectWarehouseByRules(position.lat, position.lng, normalizedItems, { excludeOrderId });
  if (!hasServiceableStoreCandidates(selection)) {
    return {
      ok: false,
      httpStatus: 400,
      error: buildNoMatchingStoreError()
    };
  }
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
  let goodsAmount = 0;
  const pricedItems = [];
  const giftItems = [];
  const addOnOptions = [];
  const pricingTags = [];

  for (const line of normalizedItems) {
    const sku = { name: line.skuId, skuId: line.skuId, stock: null };
    if (false && !sku) {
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

    const availableStock = getAvailableStock(warehouse.id, line.skuId, null, "", excludeOrderId);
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
  const warehouseSwitched = !requestedWarehouse || warehouse.id !== requestedWarehouse.id;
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
  const settlement = applyActualPaymentAllocation(pricedItems, summary);

  return {
    ok: true,
    payload: {
      warehouse,
      warehouseSwitched,
      requestedWarehouseId: requestedWarehouse?.id || "",
      pricedItems: settlement.items,
      summary: settlement.summary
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
  const warehouse = findOrderWarehouseById(warehouseId);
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
  const pricedItems = [];
  const giftItems = [];
  const addOnOptions = [];
  const pricingTags = [];
  let goodsAmount = 0;

  for (const line of normalizedItems) {
    const sku = { name: line.skuId, skuId: line.skuId, stock: null };
    if (false && !sku) {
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
    const availableStock = getAvailableStock(warehouse.id, line.skuId, null);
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
  const settlement = applyActualPaymentAllocation(pricedItems, summary);
  return {
    ok: true,
    payload: {
      warehouse,
      pricedItems: settlement.items,
      summary: settlement.summary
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
  const reservationSettlement = applyActualPaymentAllocation(
    marked.reservation.items || [],
    marked.reservation.summary || {}
  );
  marked.reservation.items = reservationSettlement.items;
  marked.reservation.summary = reservationSettlement.summary;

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
