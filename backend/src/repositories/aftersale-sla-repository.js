import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

export function createAfterSaleSlaRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "alertState",
        table: "aftersale_sla_alert_state",
        keyColumn: "after_sale_id",
        legacyKey: "afterSaleSlaAlertState",
        insertSql: `
          INSERT INTO aftersale_sla_alert_state (after_sale_id, code, last_alert_at, payload_json)
          VALUES (?, ?, ?, ?)
        `,
        toRow: (afterSaleId, item) => [
          String(afterSaleId || ""),
          String(item?.code || ""),
          Number(item?.lastAlertAt || Date.now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "runs",
        table: "aftersale_sla_runs",
        keyColumn: "run_id",
        legacyKey: "afterSaleSlaRuns",
        insertSql: `
          INSERT INTO aftersale_sla_runs (run_id, trigger, run_at, payload_json)
          VALUES (?, ?, ?, ?)
        `,
        toRow: (runId, run) => [
          String(runId || ""),
          String(run?.trigger || "manual"),
          Number(run?.runAt || Date.now()),
          JSON.stringify(run || {})
        ]
      }
    ]
  });
  return {
    alertState: repository.maps.alertState,
    runs: repository.maps.runs,
    persist: repository.persist
  };
}
