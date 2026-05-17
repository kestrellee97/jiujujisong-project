// V2 重构 M4.3：11 个 dispatch 路由实迁
// 从 server.js 搬入；handler 体逐字复制，零行为变化。
// 11 条路由按 server.js 出现顺序：
//   GET  /api/dispatch/capacity/status         查仓库容量状态
//   POST /api/dispatch/match                   按 lat/lng 决策最优仓
//   GET  /api/riders                           骑手列表 + workload
//   GET  /api/dispatch/riders/workload         （需要 ops/warehouse/admin）骑手负载
//   GET  /api/dispatch/board                   派单看板
//   POST /api/dispatch/accept                  ops 接单
//   POST /api/dispatch/reassign                ops 改派
//   POST /api/dispatch/timeout/reassign/run    超时改派批处理（手动触发）
//   POST /api/dispatch/stage                   推进配送阶段（含完成时积分）
//   POST /api/dispatch/rider/location          上报骑手定位
//   GET  /api/dispatch/track/:orderId          客户端轨迹查询

import { Router } from "express";

import { parseLatLng } from "../utils/lbs.js";
import { logWarn } from "../utils/logger.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { DISPATCH_WAITING_TIMEOUT_MINUTES } from "../config/constants.js";
import { warehouses } from "../services/warehouse/data.service.js";
import { buildDispatchDecision } from "../services/warehouse/warehouse.service.js";
import {
  ensureRiderCapacityAvailable,
  getWarehouseCapacityStatus,
  listRiderWorkloads,
  riders
} from "../services/dispatch/capacity.service.js";
import { getOrder, listOrders } from "../services/order/order.service.js";
import {
  acceptDispatch,
  issueMemberRewardForCompletedOrder,
  reassignDispatch,
  runDispatchTimeoutReassignSweep,
  updateDeliveryStage,
  updateRiderLocation
} from "../services/order/fulfillment.service.js";
import { broadcastOrderUpdate, toOrderResponse } from "../services/order/presenter.js";

const router = Router();

router.get("/api/dispatch/capacity/status", (req, res) => {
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

router.post("/api/dispatch/match", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const decision = await buildDispatchDecision(position.lat, position.lng);
  return res.json(decision);
});

router.get("/api/riders", (_req, res) => {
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

router.get("/api/dispatch/riders/workload", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const includeInactive = String(req.query.includeInactive || "") === "1";
  const items = listRiderWorkloads({ includeInactive });
  return res.json({
    ok: true,
    count: items.length,
    riders: items
  });
});

router.get("/api/dispatch/board", (_req, res) => {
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

router.post("/api/dispatch/accept", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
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

router.post("/api/dispatch/reassign", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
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

router.post("/api/dispatch/timeout/reassign/run", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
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

router.post("/api/dispatch/stage", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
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

router.post("/api/dispatch/rider/location", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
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

router.get("/api/dispatch/track/:orderId", (req, res) => {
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

export default router;
