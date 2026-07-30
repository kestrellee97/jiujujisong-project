// V2 重构 M8.6：catalog 域抽出（SPU/SKU + 商品展示组装）
// 拆自 backend/src/product-center.js（M8.6）

import { getStateDb } from "../../repositories/state-store.js";
import {
  inventoryBatchesByWhSku,
  schedulePersist,
  skuRules,
  spus
} from "./catalog-store.js";

const db = getStateDb();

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
function normalizeStatus(status) {
  const value = String(status || "")
    .trim()
    .toUpperCase();
  return value === "OFF" ? "OFF" : "ON";
}

function pickDefaultSpuId(skuId) {
  return `spu_${String(skuId || "").replaceAll("-", "_")}`;
}

function getRawCatalogItem(warehouseId, skuId) {
  const row = db
    .prepare(
      `
      SELECT
        ps.sku_id,
        pm.product_name,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        spi.stock_qty,
        spi.reserved_qty,
        pm.abv
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      INNER JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      WHERE spi.store_main_info_id = ?
        AND ps.sku_id = ?
        AND sm.status = 'ON'
        AND pm.status = 'ON'
        AND ps.status = 'ON'
        AND spi.inventory_status = 'ON'
      LIMIT 1
    `
    )
    .get(String(warehouseId || "").trim(), String(skuId || "").trim());
  if (!row) {
    return null;
  }
  return {
    skuId: String(row.sku_id || ""),
    name: String(row.product_name || row.sku_id || ""),
    price: toAmount(Number(row.sale_price_scaled || 0) / 100, 0),
    salePrice: toAmount(Number(row.sale_price_scaled || 0) / 100, 0),
    originalPrice: toAmount(Number(row.original_price_scaled || 0) / 100, 0),
    stock: Math.max(0, Number(row.stock_qty || 0) - Number(row.reserved_qty || 0)),
    abv: String(row.abv || ""),
    status: "ON"
  };
}

function listNewStoreCatalogItems(warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedWarehouseId) {
    return [];
  }
  const rows = db
    .prepare(
      `
      SELECT
        ps.sku_id,
        pm.product_name,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        spi.stock_qty,
        spi.reserved_qty,
        pm.abv,
        pm.merchant_code,
        pm.is_flash_sale,
        spi.inventory_status,
        pm.status AS product_status,
        ps.status AS spec_status
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      INNER JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      WHERE spi.store_main_info_id = ?
        AND sm.status = 'ON'
      ORDER BY ps.sku_id ASC
    `
    )
    .all(normalizedWarehouseId);
  return rows.map((row) => ({
    skuId: String(row.sku_id || ""),
    name: String(row.product_name || row.sku_id || ""),
    price: toAmount(Number(row.sale_price_scaled || 0) / 100, 0),
    salePrice: toAmount(Number(row.sale_price_scaled || 0) / 100, 0),
    originalPrice: toAmount(Number(row.original_price_scaled || 0) / 100, 0),
    isFlashSale: Number(row.is_flash_sale || 0) === 1,
    stock: Math.max(0, Number(row.stock_qty || 0) - Number(row.reserved_qty || 0)),
    abv: String(row.abv || ""),
    merchantCode: String(row.merchant_code || ""),
    status:
      normalizeStatus(row.inventory_status) === "OFF" ||
      normalizeStatus(row.product_status) === "OFF" ||
      normalizeStatus(row.spec_status) === "OFF"
        ? "OFF"
        : "ON"
  }));
}

function normalizeLadderPrices(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => ({
      minQty: Math.max(1, Math.floor(Number(item?.minQty || 0))),
      unitPrice: toAmount(item?.unitPrice, -1)
    }))
    .filter((item) => item.minQty > 0 && item.unitPrice >= 0)
    .sort((a, b) => b.minQty - a.minQty);
}

function normalizeActivityPriceRules(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => ({
      ruleId: String(item?.ruleId || `apr_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
      warehouseId: String(item?.warehouseId || "*").trim() || "*",
      startAt: parseRuleTs(item?.startAt, now() - 3600 * 1000),
      endAt: parseRuleTs(item?.endAt, now() + 24 * 3600 * 1000),
      unitPrice: toAmount(item?.unitPrice, -1),
      status: String(item?.status || "ACTIVE")
        .trim()
        .toUpperCase()
    }))
    .filter((item) => item.unitPrice >= 0 && item.endAt > item.startAt);
}

function normalizeAddOnRules(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => ({
      skuId: normalizeSkuId(item?.skuId),
      minQty: Math.max(1, Math.floor(Number(item?.minQty || 1))),
      unitPrice: toAmount(item?.unitPrice, -1),
      title: String(item?.title || "").trim()
    }))
    .filter((item) => item.skuId && item.unitPrice >= 0);
}

function normalizeComboItems(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => ({
      skuId: normalizeSkuId(item?.skuId),
      qty: Math.max(1, Math.floor(Number(item?.qty || 1)))
    }))
    .filter((item) => item.skuId);
}

function pickEffectivePrice({ rule, rawItem, warehouseId, qty, ts }) {
  let unitPrice = Number(rawItem?.salePrice ?? rawItem?.price);
  if (!Number.isFinite(unitPrice)) {
    unitPrice = Number(rule?.regionalPrices?.[warehouseId]);
  }
  if (!Number.isFinite(unitPrice)) {
    unitPrice = Number(rule?.basePrice);
  }
  unitPrice = toAmount(unitPrice, 0);
  const priceTags = [];

  const activityRules = Array.isArray(rule?.activityPriceRules) ? rule.activityPriceRules : [];
  const currentTs = Number(ts || now());
  const activeCandidates = activityRules
    .filter((item) => item.status === "ACTIVE")
    .filter((item) => item.startAt <= currentTs && currentTs <= item.endAt)
    .filter((item) => item.warehouseId === "*" || item.warehouseId === String(warehouseId || ""))
    .sort((a, b) => a.unitPrice - b.unitPrice);
  if (activeCandidates.length > 0) {
    const best = activeCandidates[0];
    if (best.unitPrice < unitPrice) {
      unitPrice = best.unitPrice;
      priceTags.push({
        type: "ACTIVITY_PRICE",
        ruleId: best.ruleId,
        unitPrice
      });
    }
  }

  const ladderPrices = Array.isArray(rule?.ladderPrices) ? rule.ladderPrices : [];
  const ladder = ladderPrices.find((item) => Number(qty || 0) >= Number(item.minQty || 0));
  if (ladder && Number(ladder.unitPrice) < unitPrice) {
    unitPrice = Number(ladder.unitPrice);
    priceTags.push({
      type: "LADDER_PRICE",
      minQty: ladder.minQty,
      unitPrice
    });
  }

  return {
    unitPrice: toAmount(unitPrice, 0),
    priceTags
  };
}

function getSkuRule(skuId) {
  const normalizedSkuId = normalizeSkuId(skuId);
  if (!normalizedSkuId) {
    return null;
  }
  return skuRules.get(normalizedSkuId) || null;
}

function getSkuBatchSummary(warehouseId, skuId) {
  const key = normalizeWhSkuKey(warehouseId, skuId);
  const batches = inventoryBatchesByWhSku.get(key) || [];
  const currentTs = now();
  const valid = batches.filter((item) => Number(item.expireAt || 0) > currentTs);
  const totalQty = valid.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const nearestExpireAt =
    valid.length > 0
      ? Math.min(...valid.map((item) => Number(item.expireAt || Number.MAX_SAFE_INTEGER)))
      : 0;
  return {
    totalQty,
    nearestExpireAt: nearestExpireAt > 0 ? nearestExpireAt : null,
    batchCount: valid.length
  };
}


export function refreshCatalogStockByBatches(warehouseId, skuId) {
  const raw = getRawCatalogItem(warehouseId, skuId);
  if (!raw) {
    return;
  }
  const summary = getSkuBatchSummary(warehouseId, skuId);
  raw.stock = Number(summary.totalQty || 0);
}

export function listSpuCatalog({ status = "", limit = 500 } = {}) {
  const normalizedStatus = String(status || "")
    .trim()
    .toUpperCase();
  const max = Math.max(1, Math.min(2000, Number(limit || 500)));
  return Array.from(spus.values())
    .filter((item) => (!normalizedStatus ? true : String(item.status || "").toUpperCase() === normalizedStatus))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

export function listSkuCatalog({ warehouseId = "", status = "", limit = 500 } = {}) {
  const normalizedStatus = String(status || "")
    .trim()
    .toUpperCase();
  const max = Math.max(1, Math.min(2000, Number(limit || 500)));
  const source = Array.from(skuRules.keys());
  const list = [];
  const seen = new Set();
  for (const skuId of source) {
    if (seen.has(skuId)) {
      continue;
    }
    seen.add(skuId);
    const rule = getSkuRule(skuId);
    if (!rule) {
      continue;
    }
    if (!normalizedStatus || String(rule.status || "").toUpperCase() === normalizedStatus) {
      list.push(rule);
    }
  }
  return list
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

export function upsertSpu(input = {}) {
  const spuId = normalizeSpuId(input.spuId);
  if (!spuId) {
    return {
      ok: false,
      code: "INVALID_SPU_ID",
      message: "spuId 不能为空"
    };
  }
  const existing = spus.get(spuId);
  const next = {
    spuId,
    name: String(input.name || existing?.name || spuId).trim(),
    brand: String(input.brand || existing?.brand || "").trim(),
    category: String(input.category || existing?.category || "LIQUOR")
      .trim()
      .toUpperCase(),
    status: normalizeStatus(input.status || existing?.status || "ON"),
    skuIds: Array.isArray(input.skuIds)
      ? Array.from(
          new Set(
            input.skuIds
              .map((item) => normalizeSkuId(item))
              .filter(Boolean)
          )
        )
      : Array.isArray(existing?.skuIds)
      ? existing.skuIds
      : [],
    updatedAt: now(),
    createdAt: Number(existing?.createdAt || now())
  };
  spus.set(spuId, next);
  schedulePersist();
  return {
    ok: true,
    spu: next
  };
}

export function upsertSkuRule(input = {}) {
  const skuId = normalizeSkuId(input.skuId);
  if (!skuId) {
    return {
      ok: false,
      code: "INVALID_SKU_ID",
      message: "skuId 不能为空"
    };
  }
  const existing = skuRules.get(skuId);
  const currentTs = now();
  const next = {
    skuId,
    spuId: normalizeSpuId(input.spuId || existing?.spuId || pickDefaultSpuId(skuId)),
    name: String(input.name || existing?.name || skuId).trim(),
    abv: String(input.abv || existing?.abv || "").trim(),
    status: normalizeStatus(input.status || existing?.status || "ON"),
    basePrice: toAmount(input.basePrice ?? existing?.basePrice, 0),
    regionalPrices:
      typeof input.regionalPrices === "object" && input.regionalPrices
        ? Object.fromEntries(
            Object.entries(input.regionalPrices).map(([warehouseId, price]) => [
              String(warehouseId || "").trim(),
              toAmount(price, 0)
            ])
          )
        : existing?.regionalPrices || {},
    perOrderLimit: Math.max(1, Number(input.perOrderLimit ?? existing?.perOrderLimit ?? 24)),
    ladderPrices:
      input.ladderPrices !== undefined
        ? normalizeLadderPrices(input.ladderPrices)
        : Array.isArray(existing?.ladderPrices)
        ? existing.ladderPrices
        : [],
    activityPriceRules:
      input.activityPriceRules !== undefined
        ? normalizeActivityPriceRules(input.activityPriceRules)
        : Array.isArray(existing?.activityPriceRules)
        ? existing.activityPriceRules
        : [],
    giftRule:
      input.giftRule !== undefined
        ? input.giftRule && input.giftRule.giftSkuId
          ? {
              enabled: Boolean(input.giftRule.enabled ?? true),
              buyQtyThreshold: Math.max(1, Number(input.giftRule.buyQtyThreshold || 1)),
              giftSkuId: normalizeSkuId(input.giftRule.giftSkuId),
              giftQty: Math.max(1, Number(input.giftRule.giftQty || 1))
            }
          : null
        : existing?.giftRule || null,
    comboItems:
      input.comboItems !== undefined
        ? normalizeComboItems(input.comboItems)
        : Array.isArray(existing?.comboItems)
        ? existing.comboItems
        : [],
    addOnRules:
      input.addOnRules !== undefined
        ? normalizeAddOnRules(input.addOnRules)
        : Array.isArray(existing?.addOnRules)
        ? existing.addOnRules
        : [],
    specs:
      typeof input.specs === "object" && input.specs ? input.specs : existing?.specs || {},
    updatedAt: currentTs,
    createdAt: Number(existing?.createdAt || currentTs)
  };
  skuRules.set(skuId, next);
  const targetSpu = spus.get(next.spuId) || {
    spuId: next.spuId,
    name: next.name,
    brand: "",
    category: "LIQUOR",
    status: "ON",
    skuIds: [],
    createdAt: currentTs,
    updatedAt: currentTs
  };
  if (!Array.isArray(targetSpu.skuIds)) {
    targetSpu.skuIds = [];
  }
  if (!targetSpu.skuIds.includes(skuId)) {
    targetSpu.skuIds.push(skuId);
    targetSpu.updatedAt = currentTs;
    spus.set(next.spuId, targetSpu);
  }
  schedulePersist();
  return {
    ok: true,
    sku: next
  };
}

export function getWarehouseCatalogItems(warehouseId, { includeOffShelf = false, at = now() } = {}) {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const rawItems = listNewStoreCatalogItems(normalizedWarehouseId);
  return rawItems
    .map((rawItem) => {
      const rule = getSkuRule(rawItem.skuId);
      const pricing = pickEffectivePrice({
        rule,
        rawItem,
        warehouseId,
        qty: 1,
        ts: at
      });
      const batchSummary = getSkuBatchSummary(warehouseId, rawItem.skuId);
      return {
        ...rawItem,
        spuId: String(rule?.spuId || pickDefaultSpuId(rawItem.skuId)),
        status: String(rule?.status || "ON"),
        perOrderLimit: Number(rule?.perOrderLimit || 24),
        specs: rule?.specs || {},
        comboItems: Array.isArray(rule?.comboItems) ? rule.comboItems : [],
        giftRule: rule?.giftRule || null,
        addOnRules: Array.isArray(rule?.addOnRules) ? rule.addOnRules : [],
        effectivePrice: pricing.unitPrice,
        salePrice: toAmount(rawItem.salePrice ?? pricing.unitPrice, pricing.unitPrice),
        originalPrice: toAmount(rawItem.originalPrice ?? rawItem.price ?? pricing.unitPrice, pricing.unitPrice),
        isFlashSale: Boolean(rawItem.isFlashSale),
        priceTags: pricing.priceTags,
        batchCount: batchSummary.batchCount,
        nearestExpireAt: batchSummary.nearestExpireAt
      };
    })
    .filter((item) => (includeOffShelf ? true : item.status === "ON"));
}

export function resolveSkuOrderLine({
  warehouseId,
  skuId,
  qty,
  userId = "",
  at = now()
}) {
  const normalizedSkuId = normalizeSkuId(skuId);
  const normalizedQty = Math.max(1, Math.floor(Number(qty || 0)));
  const rawItem = getRawCatalogItem(warehouseId, normalizedSkuId);
  if (!rawItem) {
    return {
      ok: false,
      code: "INVALID_ITEM",
      message: `商品无效: ${normalizedSkuId}`
    };
  }
  const rule = getSkuRule(normalizedSkuId);
  const status = String(rule?.status || "ON");
  if (status !== "ON") {
    return {
      ok: false,
      code: "SKU_OFF_SHELF",
      message: `${rawItem.name} 已下架`
    };
  }
  const perOrderLimit = Math.max(1, Number(rule?.perOrderLimit || 24));
  if (normalizedQty > perOrderLimit) {
    return {
      ok: false,
      code: "SKU_LIMIT_EXCEEDED",
      message: `${rawItem.name} 单笔限购 ${perOrderLimit}`
    };
  }

  const pricing = pickEffectivePrice({
    rule,
    rawItem,
    warehouseId,
    qty: normalizedQty,
    ts: at
  });
  const line = {
    skuId: normalizedSkuId,
    spuId: String(rule?.spuId || pickDefaultSpuId(normalizedSkuId)),
    name: String(rule?.name || rawItem.name || normalizedSkuId),
    qty: normalizedQty,
    unitPrice: pricing.unitPrice,
    lineAmount: Number((pricing.unitPrice * normalizedQty).toFixed(2)),
    specs: rule?.specs || {}
  };
  const gifts =
    rule?.giftRule?.enabled && normalizedQty >= Number(rule?.giftRule?.buyQtyThreshold || 1)
      ? [
          {
            skuId: normalizeSkuId(rule.giftRule.giftSkuId),
            qty: Math.max(1, Number(rule.giftRule.giftQty || 1)),
            reason: "SKU_GIFT"
          }
        ]
      : [];
  const addOnOptions = Array.isArray(rule?.addOnRules)
    ? rule.addOnRules
        .filter((item) => normalizedQty >= Number(item.minQty || 1))
        .map((item) => ({
          skuId: item.skuId,
          unitPrice: item.unitPrice,
          title: item.title
        }))
    : [];

  return {
    ok: true,
    line,
    extension: {
      priceTags: pricing.priceTags,
      gifts,
      addOnOptions,
      userId: String(userId || "")
    }
  };
}
