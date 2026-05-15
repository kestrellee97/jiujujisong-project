// V2 重构 M3 Round B.1：trade 域 service
// 来源：原 src/trade-center.js（88 行 → 逐字搬迁，仅改 import 路径与位置）

import { createTradeRepository } from "../../repositories/trade-repository.js";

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

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistTradeStores();
});
