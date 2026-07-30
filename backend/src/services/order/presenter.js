// V2 重构 M3 Round A：order presenter（toOrderResponse + broadcastOrderUpdate）
// 来源：原 server.js 1061-1075（broadcastOrderUpdate）+ 1790-1906（toOrderResponse + computeDeliveryProgress）
// 设计：toOrderResponse 与 broadcastOrderUpdate 同位（broadcast 内部就是 toOrderResponse 的包装）

import { haversineKm } from "../../utils/lbs.js";
import { broadcastToOrderSubscribers } from "../../realtime/ws-server.js";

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

export function toOrderResponse(order) {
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
    actualPaidAmount: Number(order.actualPaidAmount ?? order.summary?.actualPaidAmount ?? order.summary?.totalAmount ?? 0),
    memberRewardIssued: Boolean(order.memberRewardIssued),
    memberRewardIssuedAt: Number(order.memberRewardIssuedAt || 0) || null,
    memberRewardPoints: Number(order.memberRewardPoints || 0),
    memberRewardUserId: String(order.memberRewardUserId || ""),
    summary: order.summary,
    items: order.items
  };
}

export function broadcastOrderUpdate(order, reason = "order_update") {
  const orderId = String(order?.orderId || "");
  if (!orderId) {
    return;
  }
  broadcastToOrderSubscribers(orderId, {
    type: "order_update",
    reason,
    order: toOrderResponse(order),
    ts: Date.now()
  });
}
