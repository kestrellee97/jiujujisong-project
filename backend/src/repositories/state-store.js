// V2 重构 M1 Round 2：state-store 移自 src/state-store.js
// 改动：
//   - 不再在 module load 时建表（CREATE TABLE state_kv 移至 bootstrap/schema.js#baseline migration）
//   - 不再调用 runMigrations（已并入 bootstrap/schema.js#applySchema）
//   - 模块级仍创建 db 连接（保持 data.js / c-end-shop.js 等顶层调用 getStateDb 的兼容）
//   - selectStmt / upsertStmt 改为函数内 lazy prepare，避免 state_kv 表尚未创建时 prepare 报错

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
// V2 重构 M2 Round B 修：DB_PATH 抽至 utils/storage-meta.js（routes/health 需直接读 dbPath，
// 走 utils 才不违反"routes 不可 import repositories"的跨层规则）
import { getDbPath } from "../utils/storage-meta.js";

const DB_PATH = getDbPath();
mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

export function loadStateEntries(key) {
  try {
    const row = db.prepare("SELECT value FROM state_kv WHERE key = ?").get(String(key));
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
  const upsertStmt = db.prepare(`
    INSERT INTO state_kv (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `);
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

// getStateStoreMeta 已移至 utils/storage-meta.js（M2 Round B 修）

export function getStateDb() {
  return db;
}
