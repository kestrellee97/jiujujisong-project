import { randomUUID } from "node:crypto";

function nowIso() {
  return new Date().toISOString();
}

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch (_err) {
    return JSON.stringify({ invalid: true });
  }
}

function baseLog(level, event, fields = {}) {
  const record = {
    ts: nowIso(),
    level: String(level || "INFO").toUpperCase(),
    event: String(event || "app.event"),
    ...fields
  };
  // eslint-disable-next-line no-console
  console.log(safeJson(record));
}

export function createTraceId() {
  return randomUUID().replaceAll("-", "");
}

export function logInfo(event, fields = {}) {
  baseLog("INFO", event, fields);
}

export function logWarn(event, fields = {}) {
  baseLog("WARN", event, fields);
}

export function logError(event, fields = {}) {
  baseLog("ERROR", event, fields);
}

