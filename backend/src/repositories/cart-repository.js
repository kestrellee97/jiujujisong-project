import { getStateDb } from "./state-store.js";

const CART_KEY_PREFIX = "cart:";

function now() {
  return Date.now();
}

function parseJson(raw, fallback = {}) {
  try {
    const parsed = JSON.parse(String(raw || ""));
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (_err) {
    return fallback;
  }
}

function loadCarts(db) {
  const rows = db
    .prepare("SELECT key, value FROM state_kv WHERE key LIKE ? ORDER BY updated_at ASC")
    .all(`${CART_KEY_PREFIX}%`);
  return new Map(
    rows.map((row) => {
      const userId = String(row.key || "").slice(CART_KEY_PREFIX.length);
      return [userId, parseJson(row.value, { userId, items: [] })];
    })
  );
}

function persistCarts(db, cartsByUserId) {
  const existingKeys = db
    .prepare("SELECT key FROM state_kv WHERE key LIKE ?")
    .all(`${CART_KEY_PREFIX}%`)
    .map((row) => String(row.key || ""));
  const nextKeys = new Set(Array.from(cartsByUserId.keys()).map((userId) => `${CART_KEY_PREFIX}${userId}`));
  const deleteStmt = db.prepare("DELETE FROM state_kv WHERE key = ?");
  const upsertStmt = db.prepare(`
    INSERT INTO state_kv (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  db.exec("BEGIN");
  try {
    for (const key of existingKeys) {
      if (!nextKeys.has(key)) {
        deleteStmt.run(key);
      }
    }
    for (const [userId, cart] of cartsByUserId.entries()) {
      upsertStmt.run(`${CART_KEY_PREFIX}${userId}`, JSON.stringify(cart || {}), now());
    }
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_rollbackErr) {
      // ignore rollback failure
    }
    throw err;
  }
}

export function createCartRepository() {
  const db = getStateDb();
  const cartsByUserId = loadCarts(db);
  return {
    cartsByUserId,
    persist() {
      persistCarts(db, cartsByUserId);
    }
  };
}
