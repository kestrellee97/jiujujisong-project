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
import { DISPATCH_WAITING_TIMEOUT_MINUTES } from "../../config/constants.js";
import { logInfo } from "../../logger.js";
import { listDispatchTimeoutOrders } from "./order.service.js";
import { broadcastOrderUpdate } from "./presenter.js";
import { pickRiderForTimeoutDispatch } from "../dispatch/capacity.service.js";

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
