import { ensureStoreTable, loadStoreMap, persistStoreGroup } from "../relational-map-store.js";

function toBoolean(value, fallback = false) {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "yes") {
    return true;
  }
  if (normalized === "0" || normalized === "false" || normalized === "no") {
    return false;
  }
  return fallback;
}

function canUseLegacyFallback() {
  return toBoolean(process.env.MALL_ENABLE_LEGACY_STATE_FALLBACK, true);
}

function resolveFallbackEntries(loadLegacyEntries, legacyKey) {
  if (!legacyKey || !canUseLegacyFallback() || typeof loadLegacyEntries !== "function") {
    return [];
  }
  return loadLegacyEntries(legacyKey);
}

export function createMapStoreRepository({
  db,
  schemaSql = "",
  stores = [],
  loadLegacyEntries
}) {
  ensureStoreTable(db, schemaSql);

  const materializedStores = stores.map((store) => {
    const map = loadStoreMap({
      db,
      table: store.table,
      keyColumn: store.keyColumn,
      fallbackEntries: resolveFallbackEntries(loadLegacyEntries, store.legacyKey)
    });
    return {
      table: store.table,
      map,
      insertSql: store.insertSql,
      toRow: store.toRow
    };
  });

  const maps = {};
  for (let idx = 0; idx < stores.length; idx += 1) {
    maps[stores[idx].name] = materializedStores[idx].map;
  }

  return {
    maps,
    persist() {
      persistStoreGroup({
        db,
        stores: materializedStores
      });
    }
  };
}
