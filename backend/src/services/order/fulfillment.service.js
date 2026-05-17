// V2 重构 M3 Round C.4：order fulfillment service（履约 / 调度 / 配送阶段）
// 来源（逐字搬迁，业务规则零变化）：
//   - order.js L37-80  acceptDispatch
//   - order.js L82-123 reassignDispatch
//   - order.js L125-206 updateDeliveryStage
//   - order.js L208-246 updateRiderLocation
//
// 共享 state：orders map（order-store.js 单例）
// 复用 state-machine.service.js export：validateOrderExists + ensureTransitionAllowed
//   —— 保证 statusTransitionGuard 与 C.3 同源
//
// 本轮不含（按 doc 与本轮范围拍板）：
//   - issueMemberRewardForCompletedOrder：推迟 Round D 路由迁 / M5-M6 集成
//     （依赖 coupon 域 grantExclusiveCouponsForUser，跨域）
//   - runDispatchTimeoutReassignSweep：推迟 Round D.1 sweeper 批
//     （依赖 rider 池 helper，dispatch M4 域）
//   - ensureRiderCapacityAvailable / pickRiderForTimeoutDispatch / listRiderWorkloads /
//     buildRiderWorkload / getRiderMaxInFlight：推迟 M4 dispatch 域

import { orders } from "./order-store.js";
import {
  ensureTransitionAllowed,
  validateOrderExists
} from "./state-machine.service.js";
// D.1 commit 3：runDispatchTimeoutReassignSweep 搬入；依赖跨服务 helper
// D.3a：issueMemberRewardForCompletedOrder 搬入（doc 写"私有 helper" 但实际 2 调用方跨 D.3/M4，必须 export）
import {
  DELIVERY_DELAY_COMPENSATION_COUPON_CODE,
  DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES,
  DISPATCH_WAITING_TIMEOUT_MINUTES,
  MEMBER_POINTS_PER_CNY
} from "../../config/constants.js";
import { logInfo } from "../../utils/logger.js";
import {
  adjustMemberPoints,
  getMemberBenefitsSnapshot,
  recordMemberOrderCompletion
} from "../member/member.service.js";
import {
  listDispatchTimeoutOrders,
  markOrderMemberRewardIssued
} from "./order.service.js";
import { broadcastOrderUpdate } from "./presenter.js";
import { pickRiderForTimeoutDispatch } from "../dispatch/capacity.service.js";
import { grantExclusiveCouponsForUser } from "../coupon/exclusive-grant.service.js";

function now() {
  return Date.now();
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

// V2 重构 M3 Round D.1 commit 3：sweeper runFn 迁入
// 来源：server.js L1590-1674 runDispatchTimeoutReassignSweep（逐字搬迁）
// 注：doc 说 dispatch 域 M4 才拆，本轮 M3 临时放 fulfillment（与 reassignDispatch 同位）
export function runDispatchTimeoutReassignSweep({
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

// V2 重构 M3 Round D.3a：completed-order 会员积分 + 等级专属券发放
// 来源：server.js L930-936 calculateMemberRewardPoints / L938-950 shouldIssueDelayCompensationCoupon /
//       L952-1014 issueMemberRewardForCompletedOrder（逐字搬迁）
// 调用方：/api/order/fulfill/complete（D.3a-2 搬走）+ /api/dispatch/stage 的 DELIVERED 分支（D.4/M4 territory）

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

export function issueMemberRewardForCompletedOrder(order, operator = "system") {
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
