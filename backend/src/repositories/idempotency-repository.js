import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

export function createIdempotencyRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "records",
        table: "idempotency_records",
        keyColumn: "record_key",
        legacyKey: "idempotencyRecords",
        insertSql: `
          INSERT INTO idempotency_records (record_key, scope, state, expires_at, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (recordKey, record) => [
          String(recordKey || ""),
          String(record?.scope || "default"),
          String(record?.state || "PENDING"),
          Number(record?.expiresAt || 0),
          Number(record?.updatedAt || Date.now()),
          JSON.stringify(record || {})
        ]
      }
    ]
  });
  return {
    records: repository.maps.records,
    persist: repository.persist
  };
}
