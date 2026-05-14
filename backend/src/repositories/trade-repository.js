import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createTradeRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "tradesByTradeNo",
        table: "trade_orders",
        keyColumn: "trade_no",
        legacyKey: "trade_orders",
        insertSql: `
          INSERT INTO trade_orders (trade_no, user_id, status, created_at, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (tradeNo, trade) => [
          String(tradeNo || ""),
          String(trade?.userId || ""),
          String(trade?.status || ""),
          Number(trade?.createdAt || now()),
          Number(trade?.updatedAt || now()),
          JSON.stringify(trade || {})
        ]
      }
    ]
  });
  return {
    tradesByTradeNo: repository.maps.tradesByTradeNo,
    persist: repository.persist
  };
}
