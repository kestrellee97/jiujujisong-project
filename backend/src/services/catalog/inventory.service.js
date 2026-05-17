// V2 重构 M8.6：inventory 域抽出（仓库批次）
// 拆自 backend/src/product-center.js（M8.6）
// 依赖：catalog.service refreshCatalogStockByBatches（inventory → catalog 单向 forward）

import {
  inventoryBatchesByWhSku,
  schedulePersist
} from "./catalog-store.js";
import { refreshCatalogStockByBatches } from "./catalog.service.js";

function now() {
  return Date.now();
}

function normalizeSkuId(skuId) {
  return String(skuId || "").trim();
}

function normalizeSpuId(spuId) {
  return String(spuId || "").trim();
}

function normalizeWhSkuKey(warehouseId, skuId) {
  return `${String(warehouseId || "").trim()}::${String(skuId || "").trim()}`;
}

function toAmount(input, fallback = 0) {
  const value = Number(input);
  if (!Number.isFinite(value) || value < 0) {
    return Number(fallback || 0);
  }
  return Number(value.toFixed(2));
}

function parseRuleTs(value, fallback) {
  const ts = Number(value);
  return Number.isFinite(ts) && ts > 0 ? Math.trunc(ts) : fallback;
}
export function listInventoryBatches({ warehouseId = "", skuId = "" } = {}) {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedWarehouseId || !normalizedSkuId) {
    return [];
  }
  const key = normalizeWhSkuKey(normalizedWarehouseId, normalizedSkuId);
  return (inventoryBatchesByWhSku.get(key) || []).sort(
    (a, b) => Number(a.expireAt || 0) - Number(b.expireAt || 0)
  );
}

export function upsertInventoryBatch(input = {}) {
  const warehouseId = String(input.warehouseId || "").trim();
  const skuId = normalizeSkuId(input.skuId);
  const batchNo = String(input.batchNo || "").trim();
  const expireAt = parseRuleTs(input.expireAt, now() + 30 * 24 * 3600 * 1000);
  const qty = Math.max(0, Math.floor(Number(input.qty || 0)));
  if (!warehouseId || !skuId || !batchNo) {
    return {
      ok: false,
      code: "INVALID_BATCH_INPUT",
      message: "warehouseId、skuId、batchNo 不能为空"
    };
  }
  const key = normalizeWhSkuKey(warehouseId, skuId);
  const existing = inventoryBatchesByWhSku.get(key) || [];
  const next = existing.filter((item) => String(item.batchNo || "").trim() !== batchNo);
  next.push({
    batchNo,
    expireAt,
    qty,
    updatedAt: now()
  });
  inventoryBatchesByWhSku.set(key, next);
  refreshCatalogStockByBatches(warehouseId, skuId);
  schedulePersist();
  return {
    ok: true,
    warehouseId,
    skuId,
    batches: listInventoryBatches({ warehouseId, skuId })
  };
}

