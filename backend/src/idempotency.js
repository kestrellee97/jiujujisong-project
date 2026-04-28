import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const DEFAULT_TTL_SECONDS = Math.max(60, Number(process.env.IDEMPOTENCY_TTL_SECONDS || 24 * 3600));

const records = new Map(loadStateEntries("idempotencyRecords"));

let persistTimer = null;

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      idempotencyRecords: Array.from(records.entries())
    });
  }, 120);
}

function pruneExpired() {
  const now = Date.now();
  let changed = false;
  for (const [key, record] of records.entries()) {
    if (Number(record?.expiresAt || 0) <= now) {
      records.delete(key);
      changed = true;
    }
  }
  if (changed) {
    schedulePersist();
  }
}

function stableStringify(input) {
  if (input === null || typeof input !== "object") {
    return JSON.stringify(input);
  }
  if (Array.isArray(input)) {
    return `[${input.map((item) => stableStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(input).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(input[key])}`)
    .join(",")}}`;
}

function cloneJson(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_err) {
    return {};
  }
}

export function buildIdempotencyFingerprint({ method = "POST", path = "", body = {} } = {}) {
  return stableStringify({
    method: String(method || "POST").toUpperCase(),
    path: String(path || ""),
    body: body || {}
  });
}

export function claimIdempotency({ scope = "default", key = "", fingerprint = "" } = {}) {
  const normalizedKey = String(key || "").trim();
  if (!normalizedKey) {
    return { ok: true, enabled: false };
  }
  pruneExpired();
  const now = Date.now();
  const cacheKey = `${String(scope || "default")}:${normalizedKey}`;
  const normalizedFingerprint = String(fingerprint || "");
  const existing = records.get(cacheKey);
  if (existing) {
    if (existing.fingerprint !== normalizedFingerprint) {
      return {
        ok: false,
        code: "IDEMPOTENCY_KEY_REUSED",
        message: "同一个幂等键不能用于不同请求参数"
      };
    }
    if (existing.state === "DONE") {
      return { ok: true, enabled: true, replay: true, record: existing };
    }
    return {
      ok: false,
      code: "REQUEST_IN_PROGRESS",
      message: "相同幂等请求正在处理中，请稍后重试"
    };
  }

  const record = {
    scope: String(scope || "default"),
    key: normalizedKey,
    fingerprint: normalizedFingerprint,
    state: "PENDING",
    createdAt: now,
    updatedAt: now,
    expiresAt: now + DEFAULT_TTL_SECONDS * 1000,
    statusCode: 0,
    response: {}
  };
  records.set(cacheKey, record);
  schedulePersist();
  return {
    ok: true,
    enabled: true,
    replay: false,
    claimKey: cacheKey
  };
}

export function completeIdempotency({ claimKey = "", statusCode = 200, response = {} } = {}) {
  const key = String(claimKey || "");
  if (!key) {
    return;
  }
  const record = records.get(key);
  if (!record) {
    return;
  }
  record.state = "DONE";
  record.statusCode = Number(statusCode) || 200;
  record.response = cloneJson(response);
  record.updatedAt = Date.now();
  records.set(key, record);
  schedulePersist();
}

export function releaseIdempotency({ claimKey = "" } = {}) {
  const key = String(claimKey || "");
  if (!key) {
    return;
  }
  const record = records.get(key);
  if (!record) {
    return;
  }
  if (record.state === "PENDING") {
    records.delete(key);
    schedulePersist();
  }
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    idempotencyRecords: Array.from(records.entries())
  });
});

