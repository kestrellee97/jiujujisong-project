import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

export function createAuditRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "auditLogs",
        table: "audit_logs",
        keyColumn: "id",
        legacyKey: "auditLogs",
        insertSql: `
          INSERT INTO audit_logs (
            id, at, operator, role, action, target_type, target_id, result, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (id, log) => [
          String(id || ""),
          Number(log?.at || Date.now()),
          String(log?.operator || "unknown"),
          String(log?.role || "unknown"),
          String(log?.action || ""),
          String(log?.targetType || ""),
          String(log?.targetId || ""),
          String(log?.result || "SUCCESS"),
          JSON.stringify(log || {})
        ]
      }
    ]
  });
  return {
    auditLogs: repository.maps.auditLogs,
    persist: repository.persist
  };
}
