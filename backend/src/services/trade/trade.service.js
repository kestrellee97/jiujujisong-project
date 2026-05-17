// V2 重构 M3 Round B.1 / D.2：trade 域 service
// B.1：trade 记录 CRUD（来源 src/trade-center.js）
// D.2：trade-create-from-cart 多仓拆单逻辑（来源 server.js L1047-1049 nextTradeNo + L1195-1252 splitCartItemsByWarehouse）

import { createTradeRepository } from "../../repositories/trade-repository.js";
import { warehouses } from "../warehouse/data.service.js";
import { getRouteEstimate } from "../../utils/route.js";
import { MAX_DELIVERY_DISTANCE_KM } from "../../config/constants.js";
import { normalizeItems } from "../order/order.service.js";
import { canFulfillAllItems } from "../order/reservation.service.js";

const { tradesByTradeNo, persist: persistTradeStores } = createTradeRepository();
persistTradeStores();

let persistTimer = null;

function now() {
  return Date.now();
}

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistTradeStores();
  }, 120);
}

export function createTradeRecord(input = {}) {
  const tradeNo = String(input.tradeNo || "").trim();
  if (!tradeNo) {
    return {
      ok: false,
      code: "INVALID_TRADE_NO",
      message: "tradeNo 不能为空"
    };
  }
  const existing = tradesByTradeNo.get(tradeNo);
  if (existing) {
    return {
      ok: true,
      idempotent: true,
      trade: existing
    };
  }
  const trade = {
    tradeNo,
    userId: String(input.userId || "").trim(),
    status: String(input.status || "CREATED").trim().toUpperCase(),
    splitType: String(input.splitType || "SINGLE").trim().toUpperCase(),
    selectedAddressText: String(input.selectedAddressText || "").trim(),
    position:
      input.position &&
      Number.isFinite(Number(input.position.lat)) &&
      Number.isFinite(Number(input.position.lng))
        ? {
            lat: Number(input.position.lat),
            lng: Number(input.position.lng)
          }
        : null,
    items: Array.isArray(input.items) ? input.items : [],
    childOrderIds: Array.isArray(input.childOrderIds) ? input.childOrderIds : [],
    summary: input.summary || {},
    createdAt: now(),
    updatedAt: now()
  };
  tradesByTradeNo.set(tradeNo, trade);
  schedulePersist();
  return {
    ok: true,
    idempotent: false,
    trade
  };
}

export function getTradeRecord(tradeNo) {
  return tradesByTradeNo.get(String(tradeNo || "").trim()) || null;
}

export function listTradeRecords({ userId = "", limit = 50 } = {}) {
  const normalizedUserId = String(userId || "").trim();
  const max = Math.max(1, Math.min(200, Number(limit || 50)));
  return Array.from(tradesByTradeNo.values())
    .filter((item) => (!normalizedUserId ? true : item.userId === normalizedUserId))
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

// V2 重构 M3 Round D.2：trade-create-from-cart 多仓拆单逻辑
export function nextTradeNo() {
  return `trd_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

export async function splitCartItemsByWarehouse({ items, position }) {
  const normalizedItems = normalizeItems(items);
  if (!position || normalizedItems.length === 0) {
    return {
      ok: false,
      code: "INVALID_TRADE_SPLIT_REQUEST",
      message: "拆单参数无效"
    };
  }
  const scored = await Promise.all(
    warehouses.map(async (warehouse) => ({
      warehouse,
      route: await getRouteEstimate(warehouse, position.lat, position.lng)
    }))
  );
  const withinDistanceCandidates = scored
    .filter((item) => Number(item.route.distanceKm) <= MAX_DELIVERY_DISTANCE_KM)
    .sort((a, b) => Number(a.route.etaMinutes || 0) - Number(b.route.etaMinutes || 0));
  if (scored.length > 0 && withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_MAX_DISTANCE",
      message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
    };
  }
  if (withinDistanceCandidates.length === 0) {
    return {
      ok: false,
      code: "OUT_OF_ZONE",
      message: "当前位置暂无可配送前置仓"
    };
  }
  const groups = new Map();
  for (const line of normalizedItems) {
    const matched = withinDistanceCandidates.find((candidate) =>
      canFulfillAllItems(candidate.warehouse.id, [line])
    );
    if (!matched) {
      return {
        ok: false,
        code: "OUT_OF_STOCK",
        message: `商品 ${line.skuId} 在附近前置仓库存不足`
      };
    }
    const warehouseId = matched.warehouse.id;
    if (!groups.has(warehouseId)) {
      groups.set(warehouseId, []);
    }
    groups.get(warehouseId).push(line);
  }
  return {
    ok: true,
    groups: Array.from(groups.entries()).map(([warehouseId, groupedItems]) => ({
      warehouseId,
      items: groupedItems
    }))
  };
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistTradeStores();
});
