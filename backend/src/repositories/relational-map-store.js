export function ensureStoreTable(db, sql) {
  db.exec(String(sql || ""));
}

export function loadStoreMap({ db, table, keyColumn, payloadColumn = "payload_json", fallbackEntries = [] }) {
  const rows = db
    .prepare(`SELECT ${keyColumn} AS map_key, ${payloadColumn} AS payload FROM ${table} ORDER BY rowid ASC`)
    .all();
  const loaded = new Map();
  for (const row of rows) {
    try {
      loaded.set(String(row.map_key || ""), JSON.parse(String(row.payload || "{}")));
    } catch (_err) {
      // ignore malformed rows
    }
  }
  if (loaded.size > 0) {
    return loaded;
  }
  return new Map(Array.isArray(fallbackEntries) ? fallbackEntries : []);
}

export function persistStoreGroup({ db, stores = [] }) {
  db.exec("BEGIN");
  try {
    for (const store of stores) {
      db.prepare(`DELETE FROM ${store.table}`).run();
      const insertStmt = db.prepare(store.insertSql);
      for (const [key, value] of store.map.entries()) {
        insertStmt.run(...store.toRow(key, value));
      }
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

