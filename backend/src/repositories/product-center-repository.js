import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createProductCenterRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "spus",
        table: "pc_spus",
        keyColumn: "spu_id",
        legacyKey: "pc_spus",
        insertSql: `
          INSERT INTO pc_spus (spu_id, status, updated_at, payload_json)
          VALUES (?, ?, ?, ?)
        `,
        toRow: (spuId, spu) => [
          String(spuId || ""),
          String(spu?.status || "ON"),
          Number(spu?.updatedAt || now()),
          JSON.stringify(spu || {})
        ]
      },
      {
        name: "skuRules",
        table: "pc_sku_rules",
        keyColumn: "sku_id",
        legacyKey: "pc_sku_rules",
        insertSql: `
          INSERT INTO pc_sku_rules (sku_id, spu_id, status, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (skuId, rule) => [
          String(skuId || ""),
          String(rule?.spuId || ""),
          String(rule?.status || "ON"),
          Number(rule?.updatedAt || now()),
          JSON.stringify(rule || {})
        ]
      },
      {
        name: "inventoryBatchesByWhSku",
        table: "pc_inventory_batches",
        keyColumn: "wh_sku_key",
        legacyKey: "pc_inventory_batches",
        insertSql: `
          INSERT INTO pc_inventory_batches (wh_sku_key, warehouse_id, sku_id, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (whSkuKey, batches) => {
          const [warehouseId = "", skuId = ""] = String(whSkuKey || "").split("::");
          const maxUpdatedAt = Array.isArray(batches)
            ? batches.reduce((acc, item) => Math.max(acc, Number(item?.updatedAt || 0)), 0)
            : 0;
          return [
            String(whSkuKey || ""),
            String(warehouseId || ""),
            String(skuId || ""),
            Math.max(maxUpdatedAt, now()),
            JSON.stringify(Array.isArray(batches) ? batches : [])
          ];
        }
      }
    ]
  });

  return {
    spus: repository.maps.spus,
    skuRules: repository.maps.skuRules,
    inventoryBatchesByWhSku: repository.maps.inventoryBatchesByWhSku,
    persist: repository.persist
  };
}
