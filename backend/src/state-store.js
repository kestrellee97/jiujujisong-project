import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const DB_PATH = process.env.MALL_DB_PATH || join(process.cwd(), "data", "mall.db");
mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS state_kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

const selectStmt = db.prepare("SELECT value FROM state_kv WHERE key = ?");
const upsertStmt = db.prepare(`
  INSERT INTO state_kv (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET
    value = excluded.value,
    updated_at = excluded.updated_at
`);

export function loadStateEntries(key) {
  try {
    const row = selectStmt.get(String(key));
    if (!row?.value) {
      return [];
    }
    const parsed = JSON.parse(String(row.value));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

export function saveStateSnapshot(snapshot) {
  const now = Date.now();
  try {
    db.exec("BEGIN");
    for (const [key, entries] of Object.entries(snapshot)) {
      upsertStmt.run(String(key), JSON.stringify(entries), now);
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

export function getStateStoreMeta() {
  return {
    dbPath: DB_PATH
  };
}
