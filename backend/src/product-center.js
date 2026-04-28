import { catalogByWarehouse } from "./data.js";
import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const spus = new Map(loadStateEntries("pc_spus"));
const skuRules = new Map(loadStateEntries("pc_sku_rules"));
const inventoryBatchesByWhSku = new Map(loadStateEntries("pc_inventory_batches"));

let persistTimer = null;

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

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      pc_spus: Array.from(spus.entries()),
      pc_sku_rules: Array.from(skuRules.entries()),
      pc_inventory_batches: Array.from(inventoryBatchesByWhSku.entries())
    });
  }, 120);
}

function toAmount(input, fallback = 0) {
  const value = Number(input);
  if (!Number.isFinite(value) || value < 0) {
    return Number(fallback || 0);
  }
  return Number(value.toFixed(2));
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

function ensureSkuSeed() {
  let changed = false;
  const seedExpireAt = now() + 180 * 24 * 3600 * 1000;
  for (const [warehouseId, items] of Object.entries(catalogByWarehouse)) {
    for (const item of items || []) {
      const skuId = normalizeSkuId(item.skuId);
      if (!skuId) {
        continue;
      }
      const existingSku = skuRules.get(skuId);
      const fallbackSpuId = pickDefaultSpuId(skuId);
      if (!spus.has(fallbackSpuId)) {
        spus.set(fallbackSpuId, {
          spuId: fallbackSpuId,
          name: String(item.name || skuId),
          brand: "",
          category: "LIQUOR",
          status: "ON",
          skuIds: [skuId],
          createdAt: now(),
          updatedAt: now()
        });
        changed = true;
      } else {
        const spu = spus.get(fallbackSpuId);
        if (!Array.isArray(spu.skuIds)) {
          spu.skuIds = [];
        }
        if (!spu.skuIds.includes(skuId)) {
          spu.skuIds.push(skuId);
          spu.updatedAt = now();
          spus.set(fallbackSpuId, spu);
          changed = true;
        }
      }

      const normalizedRegional = {
        ...(existingSku?.regionalPrices || {})
      };
      if (!Number.isFinite(Number(normalizedRegional[warehouseId]))) {
        normalizedRegional[warehouseId] = toAmount(item.price, 0);
      }
      if (!existingSku) {
        skuRules.set(skuId, {
          skuId,
          spuId: fallbackSpuId,
          name: String(item.name || skuId),
          abv: String(item.abv || ""),
          status: "ON",
          basePrice: toAmount(item.price, 0),
          regionalPrices: normalizedRegional,
          perOrderLimit: 24,
          ladderPrices: [],
          activityPriceRules: [],
          giftRule: null,
          comboItems: [],
          addOnRules: [],
          specs: {},
          createdAt: now(),
          updatedAt: now()
        });
        changed = true;
      } else if (!Number.isFinite(Number(existingSku.regionalPrices?.[warehouseId]))) {
        existingSku.regionalPrices = normalizedRegional;
        existingSku.updatedAt = now();
        skuRules.set(skuId, existingSku);
        changed = true;
      }

      const key = normalizeWhSkuKey(warehouseId, skuId);
      if (!inventoryBatchesByWhSku.has(key)) {
        inventoryBatchesByWhSku.set(key, [
          {
            batchNo: `seed_${warehouseId}_${skuId}`,
            expireAt: seedExpireAt,
            qty: Number(item.stock || 0),
            updatedAt: now()
          }
        ]);
        changed = true;
      }
    }
  }
  if (changed) {
    schedulePersist();
  }
}

function getRawCatalogItem(warehouseId, skuId) {
  const items = catalogByWarehouse[String(warehouseId || "").trim()] || [];
  return items.find((item) => item.skuId === skuId) || null;
}

function parseRuleTs(ts, fallback) {
  const value = Number(ts);
  return Number.isFinite(value) && value > 0 ? value : fallback;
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
  let unitPrice = Number(rule?.regionalPrices?.[warehouseId]);
  if (!Number.isFinite(unitPrice)) {
    unitPrice = Number(rule?.basePrice);
  }
  if (!Number.isFinite(unitPrice)) {
    unitPrice = Number(rawItem?.price);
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

function refreshCatalogStockByBatches(warehouseId, skuId) {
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
  const warehouse = String(warehouseId || "").trim();
  const source =
    warehouse && Array.isArray(catalogByWarehouse[warehouse])
      ? catalogByWarehouse[warehouse].map((item) => item.skuId)
      : Array.from(skuRules.keys());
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
  const rawItems = catalogByWarehouse[String(warehouseId || "").trim()] || [];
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

ensureSkuSeed();

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    pc_spus: Array.from(spus.entries()),
    pc_sku_rules: Array.from(skuRules.entries()),
    pc_inventory_batches: Array.from(inventoryBatchesByWhSku.entries())
  });
});
