import { getStateDb, loadStateEntries } from "./state-store.js";

// permission_policy_config 表由 bootstrap/schema.js 建立（M1 Round 2）

function canUseLegacyFallback() {
  const value = process.env.MALL_ENABLE_LEGACY_STATE_FALLBACK;
  if (value === undefined) {
    return true;
  }
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

export function createPermissionPolicyRepository() {
  const db = getStateDb();

  return {
    loadConfig({ entryKey, legacyStateKey }) {
      const row = db
        .prepare("SELECT payload_json FROM permission_policy_config WHERE config_key = ? LIMIT 1")
        .get(String(entryKey || ""));
      if (row?.payload_json) {
        try {
          return JSON.parse(String(row.payload_json || "{}"));
        } catch (_err) {
          // ignore malformed payload
        }
      }
      if (!canUseLegacyFallback()) {
        return null;
      }
      const entries = loadStateEntries(String(legacyStateKey || ""));
      const map = new Map(entries);
      return map.get(String(entryKey || "")) || null;
    },
    saveConfig({ entryKey, updatedAt, config }) {
      db.prepare("DELETE FROM permission_policy_config").run();
      db.prepare(
        `
          INSERT INTO permission_policy_config (config_key, updated_at, payload_json)
          VALUES (?, ?, ?)
        `
      ).run(String(entryKey || ""), Number(updatedAt || Date.now()), JSON.stringify(config || {}));
    }
  };
}
