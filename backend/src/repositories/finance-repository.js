import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createFinanceRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "financeLedgerEntries",
        table: "finance_ledger_entries",
        keyColumn: "ledger_id",
        legacyKey: "financeLedgerEntries",
        insertSql: `
          INSERT INTO finance_ledger_entries (
            ledger_id, event_key, type, order_id, after_sale_id, amount, currency, occurred_at, created_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (ledgerId, entry) => [
          String(ledgerId || ""),
          String(entry?.eventKey || ""),
          String(entry?.type || ""),
          String(entry?.orderId || ""),
          String(entry?.afterSaleId || ""),
          Number(entry?.amount || 0),
          String(entry?.currency || "CNY"),
          Number(entry?.occurredAt || now()),
          Number(entry?.createdAt || now()),
          JSON.stringify(entry || {})
        ]
      },
      {
        name: "financeLedgerEventIndex",
        table: "finance_ledger_event_index",
        keyColumn: "event_key",
        legacyKey: "financeLedgerEventIndex",
        insertSql: `
          INSERT INTO finance_ledger_event_index (event_key, ledger_id, payload_json)
          VALUES (?, ?, ?)
        `,
        toRow: (eventKey, ledgerId) => [
          String(eventKey || ""),
          String(ledgerId || ""),
          JSON.stringify({ eventKey: String(eventKey || ""), ledgerId: String(ledgerId || "") })
        ]
      }
    ]
  });
  return {
    financeLedgerEntries: repository.maps.financeLedgerEntries,
    financeLedgerEventIndex: repository.maps.financeLedgerEventIndex,
    persist: repository.persist
  };
}
