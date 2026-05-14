// 移自 src/monitoring.js（M1 Round 1）
// 原文逐字保留，未做任何业务行为修改

const MAX_REQUEST_EVENTS = 5000;

const requestEvents = [];
let lastOpsAlertAt = 0;

function now() {
  return Date.now();
}

export function recordHttpMetric({
  ts = Date.now(),
  statusCode = 0,
  elapsedMs = 0,
  method = "",
  path = ""
} = {}) {
  requestEvents.push({
    ts: Number(ts || now()),
    statusCode: Number(statusCode || 0),
    elapsedMs: Math.max(0, Number(elapsedMs || 0)),
    method: String(method || ""),
    path: String(path || "")
  });
  if (requestEvents.length > MAX_REQUEST_EVENTS) {
    requestEvents.splice(0, requestEvents.length - MAX_REQUEST_EVENTS);
  }
}

function withinWindow(ts, windowMs) {
  return now() - Number(ts || 0) <= windowMs;
}

export function getOpsMetricsSummary({ windowMinutes = 5 } = {}) {
  const windowMs = Math.max(60 * 1000, Number(windowMinutes || 5) * 60 * 1000);
  const recent = requestEvents.filter((item) => withinWindow(item.ts, windowMs));

  const summary = {
    windowMinutes: Math.round(windowMs / 60000),
    total: recent.length,
    success2xx: 0,
    client4xx: 0,
    forbidden403: 0,
    server5xx: 0,
    avgElapsedMs: 0,
    p95ElapsedMs: 0
  };
  const elapsedList = [];
  for (const item of recent) {
    const status = Number(item.statusCode || 0);
    if (status >= 200 && status < 300) {
      summary.success2xx += 1;
    } else if (status >= 400 && status < 500) {
      summary.client4xx += 1;
      if (status === 403) {
        summary.forbidden403 += 1;
      }
    } else if (status >= 500) {
      summary.server5xx += 1;
    }
    elapsedList.push(Math.max(0, Number(item.elapsedMs || 0)));
  }
  if (elapsedList.length > 0) {
    const totalElapsed = elapsedList.reduce((acc, val) => acc + val, 0);
    summary.avgElapsedMs = Number((totalElapsed / elapsedList.length).toFixed(2));
    const sorted = elapsedList.slice().sort((a, b) => a - b);
    const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    summary.p95ElapsedMs = Number(sorted[p95Index].toFixed(2));
  }
  return summary;
}

export function shouldSendOpsHealthAlert({
  summary,
  errorRateThreshold = 0.1,
  forbiddenThreshold = 30,
  serverErrorThreshold = 10
} = {}) {
  const total = Number(summary?.total || 0);
  if (total <= 0) {
    return false;
  }
  const server5xx = Number(summary?.server5xx || 0);
  const forbidden403 = Number(summary?.forbidden403 || 0);
  const errorRate = server5xx / total;
  return (
    errorRate >= Math.max(0.01, Number(errorRateThreshold || 0.1)) ||
    forbidden403 >= Math.max(1, Number(forbiddenThreshold || 30)) ||
    server5xx >= Math.max(1, Number(serverErrorThreshold || 10))
  );
}

export function canTriggerOpsAlert({ cooldownMs = 10 * 60 * 1000 } = {}) {
  const cool = Math.max(60 * 1000, Number(cooldownMs || 0));
  return now() - lastOpsAlertAt >= cool;
}

export function markOpsAlertTriggered() {
  lastOpsAlertAt = now();
}
