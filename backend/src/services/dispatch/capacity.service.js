// V2 重构 M3 Round C.2：dispatch 域临时占位
// M3 把 server.js 中的 dispatch helper 物理放到 services/dispatch/ —— M4 在本 service 内深化，
// 不再从 server.js 抢救。本文件只承担 validateAndPriceOrder / buildDispatchDecision / findBestWarehouse
// 等多调用方共同需要的仓库选择与运力评估能力。
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L1039-1075 selectWarehouseByRules
//   - server.js L1077-1101 getWarehouseCapacityStatus
//   - server.js L1271-1278 calcAdjustedEta

import { warehouses } from "../../data.js";
import { isWithinServiceArea } from "../../geo.js";
import { getRouteEstimate } from "../../route.js";
import {
  MAX_DELIVERY_DISTANCE_KM,
  WAREHOUSE_BUSY_ORDER_THRESHOLD,
  WAREHOUSE_SATURATED_ORDER_THRESHOLD
} from "../../config/constants.js";
import { canFulfillAllItems } from "../order/reservation.service.js";
import { orders } from "../order/order-store.js";

// 本地副本：避免与 order.service.js#countActiveOrdersByWarehouse 形成 ESM 循环。
// M4 dispatch 域深化时合并 —— 逻辑与 order.service.js 同源（read-only 查询 orders 单例）。
function countActiveOrdersByWarehouseLocal(warehouseId = "") {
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

export async function selectWarehouseByRules(lat, lng, normalizedItems = []) {
  const rawCandidates = warehouses.filter((wh) => isWithinServiceArea(wh, lat, lng));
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
          canFulfillAllItems(candidate.warehouse.id, normalizedItems)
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
