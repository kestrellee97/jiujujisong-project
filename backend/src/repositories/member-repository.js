import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createMemberRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "members",
        table: "members",
        keyColumn: "user_id",
        legacyKey: "members",
        insertSql: `
          INSERT INTO members (
            user_id, level, points, total_spent_amount, total_order_count, last_order_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (userId, profile) => [
          String(userId || ""),
          String(profile?.level || "BRONZE"),
          Math.max(0, Math.trunc(Number(profile?.points || 0))),
          Number(profile?.totalSpentAmount || 0),
          Math.max(0, Math.trunc(Number(profile?.totalOrderCount || 0))),
          Number(profile?.lastOrderAt || 0),
          Number(profile?.updatedAt || now()),
          JSON.stringify(profile || {})
        ]
      },
      {
        name: "memberPointsLedger",
        table: "member_points_ledger",
        keyColumn: "ledger_id",
        legacyKey: "memberPointsLedger",
        insertSql: `
          INSERT INTO member_points_ledger (ledger_id, user_id, delta, created_at, payload_json)
          VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (ledgerId, entry) => [
          String(ledgerId || ""),
          String(entry?.userId || ""),
          Math.trunc(Number(entry?.delta || 0)),
          Number(entry?.createdAt || now()),
          JSON.stringify(entry || {})
        ]
      },
      {
        name: "memberOrderStatsByOrderId",
        table: "member_order_stats",
        keyColumn: "order_id",
        legacyKey: "memberOrderStatsByOrderId",
        insertSql: `
          INSERT INTO member_order_stats (order_id, user_id, completed_at, payload_json)
          VALUES (?, ?, ?, ?)
        `,
        toRow: (orderId, stat) => [
          String(orderId || ""),
          String(stat?.userId || ""),
          Number(stat?.completedAt || 0),
          JSON.stringify(stat || {})
        ]
      }
    ]
  });
  return {
    members: repository.maps.members,
    memberPointsLedger: repository.maps.memberPointsLedger,
    memberOrderStatsByOrderId: repository.maps.memberOrderStatsByOrderId,
    persist: repository.persist
  };
}
