import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const auditLogs = new Map(loadStateEntries("auditLogs"));
let persistTimer = null;

function persistNow() {
  saveStateSnapshot({
    auditLogs: Array.from(auditLogs.entries())
  });
}

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, 120);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistNow();
});

export function appendAuditLog({
  operator = "unknown",
  role = "unknown",
  action = "",
  targetType = "",
  targetId = "",
  result = "SUCCESS",
  message = "",
  before = null,
  after = null,
  meta = {}
}) {
  const id = `al_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const log = {
    id,
    at: Date.now(),
    operator: String(operator || "unknown"),
    role: String(role || "unknown"),
    action: String(action || ""),
    targetType: String(targetType || ""),
    targetId: String(targetId || ""),
    result: String(result || "SUCCESS"),
    message: String(message || ""),
    before,
    after,
    meta
  };
  auditLogs.set(id, log);
  schedulePersist();
  return log;
}

export function listAuditLogs({
  action = "",
  operator = "",
  result = "",
  targetType = "",
  targetId = "",
  from = 0,
  to = 0,
  limit = 100
} = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit) || 100));
  const fromTs = Number(from || 0);
  const toTs = Number(to || 0);
  const normalizedResult = String(result || "").toUpperCase();
  const normalizedTargetType = String(targetType || "").toLowerCase();
  const normalizedTargetId = String(targetId || "");
  return Array.from(auditLogs.values())
    .filter((log) => (!action ? true : log.action === action))
    .filter((log) => (!operator ? true : log.operator === operator))
    .filter((log) => (!normalizedResult ? true : String(log.result || "").toUpperCase() === normalizedResult))
    .filter((log) =>
      !normalizedTargetType ? true : String(log.targetType || "").toLowerCase() === normalizedTargetType
    )
    .filter((log) => (!normalizedTargetId ? true : String(log.targetId || "") === normalizedTargetId))
    .filter((log) => (fromTs > 0 ? log.at >= fromTs : true))
    .filter((log) => (toTs > 0 ? log.at <= toTs : true))
    .sort((a, b) => b.at - a.at)
    .slice(0, max);
}
