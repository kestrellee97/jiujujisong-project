// V2 重构 M3 Round C.2 / D.1：dispatch 域临时占位
// M3 把 server.js 中的 dispatch helper 物理放到 services/dispatch/ —— M4 在本 service 内深化，
// 不再从 server.js 抢救。本文件承担：
//   - C.2：validateAndPriceOrder / buildDispatchDecision / findBestWarehouse 共用的仓库选择与运力评估
//   - D.1：rider 池容量评估（getRiderMaxInFlight / buildRiderWorkload / listRiderWorkloads /
//          ensureRiderCapacityAvailable / pickRiderForTimeoutDispatch）+ rider 池 fixture
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L1039-1075 selectWarehouseByRules（C.2）
//   - server.js L1077-1101 getWarehouseCapacityStatus（C.2）
//   - server.js L1271-1278 calcAdjustedEta（C.2）
//   - server.js L293-297 riders fixture（D.1）
//   - server.js L742-811 5 个 rider 池 helper（D.1）

import { listStores } from "../store/store-admin.service.js";
import { isWithinServiceArea } from "../../utils/geo.js";
import { getRouteEstimate } from "../../utils/route.js";
import {
  MAX_DELIVERY_DISTANCE_KM,
  RIDER_MAX_ACTIVE_ORDERS,
  WAREHOUSE_BUSY_ORDER_THRESHOLD,
  WAREHOUSE_SATURATED_ORDER_THRESHOLD
} from "../../config/constants.js";
import { canFulfillAllItems } from "../order/reservation.service.js";
import { orders, getOrdersByWarehouseStatus } from "../order/order-store.js";

// post-v2 #5：rider 池从硬编码 fixture 迁到 repositories/riders-repository.js（SQL backed）。
// 保留 `riders` export 名以兼容 dispatch.routes.js 旧 import；底层来源 = riders 表。
import { riders, upsertRider, reloadRiders } from "../../repositories/riders-repository.js";
export { riders, upsertRider, reloadRiders };

// 本地副本：避免与 order.service.js#countActiveOrdersByWarehouse 形成 ESM 循环。
// M4 dispatch 域深化时合并 —— 逻辑与 order.service.js 同源（read-only 查询 orders 单例）。
function countActiveOrdersByWarehouseLocal(warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedWarehouseId) {
    return 0;
  }
  // post-v2 #6: use byWarehouseStatus index instead of full orders.values() scan
  return getOrdersByWarehouseStatus(normalizedWarehouseId, ["PAID", "FULFILLING"]).length;
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function listDispatchStores() {
  return listStores()
    .filter((store) => normalizeStatus(store.status) === "ON")
    .map((store) => ({
      id: String(store.id || ""),
      name: String(store.name || ""),
      city: String(store.city || ""),
      lat: Number(store.lat || 0),
      lng: Number(store.lng || 0),
      serviceRadiusKm: Number(store.serviceRadiusKm || 0),
      businessHours: String(store.businessHours || ""),
      serviceAreaPolygon: Array.isArray(store.serviceAreaPolygon) ? store.serviceAreaPolygon : []
    }));
}

export async function selectWarehouseByRules(lat, lng, normalizedItems = [], options = {}) {
  const rawCandidates = listDispatchStores().filter((wh) => isWithinServiceArea(wh, lat, lng));
  if (rawCandidates.length === 0) {
    return {
      rawCandidates,
      withinDistanceCandidates: [],
      stockMatchedCandidates: [],
      best: null
    };
  }

  const scored = await Promise.all(
    rawCandidates.map(async (warehouse) => {
      const route = await getRouteEstimate(warehouse, lat, lng);
      return { warehouse, route };
    })
  );

  const withinDistanceCandidates = scored.filter(
    (candidate) => Number(candidate.route.distanceKm) <= MAX_DELIVERY_DISTANCE_KM
  );
  withinDistanceCandidates.sort((a, b) => a.route.etaMinutes - b.route.etaMinutes);

  const stockMatchedCandidates =
    normalizedItems.length > 0
      ? withinDistanceCandidates.filter((candidate) =>
          canFulfillAllItems(candidate.warehouse.id, normalizedItems, options)
        )
      : withinDistanceCandidates;

  return {
    rawCandidates,
    withinDistanceCandidates,
    stockMatchedCandidates,
    best: stockMatchedCandidates[0] || null
  };
}

export function getWarehouseCapacityStatus(warehouseId = "") {
  const activeOrderCount = countActiveOrdersByWarehouseLocal(warehouseId);
  if (activeOrderCount >= WAREHOUSE_SATURATED_ORDER_THRESHOLD) {
    return {
      status: "SATURATED",
      activeOrderCount,
      etaMultiplier: 1.5,
      tip: "当前运力紧张，送达时效会有明显波动"
    };
  }
  if (activeOrderCount >= WAREHOUSE_BUSY_ORDER_THRESHOLD) {
    return {
      status: "BUSY",
      activeOrderCount,
      etaMultiplier: 1.25,
      tip: "当前仓配送繁忙，预计送达会稍有延迟"
    };
  }
  return {
    status: "NORMAL",
    activeOrderCount,
    etaMultiplier: 1,
    tip: "当前运力充足"
  };
}

export function calcAdjustedEta(baseEtaMinutes, etaMultiplier = 1) {
  const eta = Number(baseEtaMinutes || 0);
  const multiplier = Number(etaMultiplier || 1);
  if (!Number.isFinite(eta) || eta <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(eta * Math.max(1, multiplier)));
}

// 本地副本：避免与 order.service.js#countRiderActiveOrders 形成 ESM 循环
// （order.service.js 已 import capacity.service.js 的 selectWarehouseByRules 等做 validateAndPriceOrder）。
// M4 dispatch 域深化时合并 —— 逻辑与 order.service.js 同源。
function countRiderActiveOrdersLocal(riderId = "", { excludeOrderId = "" } = {}) {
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

function getRiderMaxInFlight(rider) {
  const configured = Number(rider?.maxInFlight || RIDER_MAX_ACTIVE_ORDERS);
  return Math.max(1, Number.isFinite(configured) ? configured : RIDER_MAX_ACTIVE_ORDERS);
}

export function buildRiderWorkload(rider, { excludeOrderId = "" } = {}) {
  const activeOrderCount = countRiderActiveOrdersLocal(String(rider?.riderId || ""), { excludeOrderId });
  const maxInFlight = getRiderMaxInFlight(rider);
  return {
    riderId: String(rider?.riderId || ""),
    riderName: String(rider?.riderName || ""),
    active: Boolean(rider?.active),
    maxInFlight,
    activeOrderCount,
    availableSlots: Math.max(0, maxInFlight - activeOrderCount)
  };
}

export function listRiderWorkloads({ excludeOrderId = "", includeInactive = false } = {}) {
  return riders
    .filter((rider) => (includeInactive ? true : rider.active !== false))
    .map((rider) => buildRiderWorkload(rider, { excludeOrderId }))
    .sort((a, b) => {
      const activeDiff = Number(a.activeOrderCount || 0) - Number(b.activeOrderCount || 0);
      if (activeDiff !== 0) {
        return activeDiff;
      }
      return String(a.riderId || "").localeCompare(String(b.riderId || ""));
    });
}

export function ensureRiderCapacityAvailable({ riderId, orderId = "" }) {
  const normalizedRiderId = String(riderId || "").trim();
  if (!normalizedRiderId) {
    return {
      ok: false,
      code: "INVALID_RIDER",
      message: "缺少骑手信息"
    };
  }
  const rider = riders.find((item) => item.riderId === normalizedRiderId);
  if (!rider || rider.active === false) {
    return {
      ok: false,
      code: "RIDER_NOT_AVAILABLE",
      message: "骑手不存在或不可用"
    };
  }
  const workload = buildRiderWorkload(rider, { excludeOrderId: orderId });
  if (workload.activeOrderCount >= workload.maxInFlight) {
    return {
      ok: false,
      code: "RIDER_CAPACITY_EXCEEDED",
      message: `骑手在途单已达上限(${workload.maxInFlight})`,
      workload
    };
  }
  return {
    ok: true,
    rider,
    workload
  };
}

export function pickRiderForTimeoutDispatch({ orderId = "" } = {}) {
  const workloads = listRiderWorkloads({ excludeOrderId: orderId, includeInactive: false }).filter(
    (item) => item.availableSlots > 0
  );
  return workloads[0] || null;
}
