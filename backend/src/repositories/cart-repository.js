import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createCartRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "cartsByUserId",
        table: "trade_carts",
        keyColumn: "user_id",
        legacyKey: "trade_carts",
        insertSql: `
          INSERT INTO trade_carts (user_id, updated_at, payload_json)
          VALUES (?, ?, ?)
        `,
        toRow: (userId, cart) => [
          String(userId || ""),
          Number(cart?.updatedAt || now()),
          JSON.stringify(cart || {})
        ]
      }
    ]
  });
  return {
    cartsByUserId: repository.maps.cartsByUserId,
    persist: repository.persist
  };
}
