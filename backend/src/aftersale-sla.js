import { createAfterSaleSlaRepository } from "./repositories/aftersale-sla-repository.js";

const {
  alertState,
  runs,
  persist: persistAfterSaleSlaStores
} = createAfterSaleSlaRepository();

let persistTimer = null;

persistAfterSaleSlaStores();

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistAfterSaleSlaStores();
  }, 120);
}

function now() {
  return Date.now();
}

export function shouldAlertAfterSale({ afterSaleId, code, cooldownMs = 4 * 3600 * 1000 }) {
  const id = String(afterSaleId || "");
  if (!id) {
    return false;
  }
  const previous = alertState.get(id);
  if (!previous) {
    return true;
  }
  if (String(previous.code || "") !== String(code || "")) {
    return true;
  }
  return now() - Number(previous.lastAlertAt || 0) >= Math.max(60 * 1000, Number(cooldownMs || 0));
}

export function markAfterSaleAlerted({ afterSaleId, code }) {
  const id = String(afterSaleId || "");
  if (!id) {
    return;
  }
  alertState.set(id, {
    afterSaleId: id,
    code: String(code || ""),
    lastAlertAt: now()
  });
  schedulePersist();
}

export function appendAfterSaleSlaRun({ trigger = "manual", summary }) {
  const runId = `sla_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const run = {
    runId,
    trigger: String(trigger || "manual"),
    runAt: now(),
    summary: summary || {
      scanned: 0,
      overdueReview: 0,
      overdueProcessing: 0,
      alertsSent: 0,
      alertsSkipped: 0,
      items: []
    }
  };
  runs.set(runId, run);
  schedulePersist();
  return run;
}

export function listAfterSaleSlaRuns({ from = 0, to = 0, limit = 100 } = {}) {
  const fromTs = Number(from || 0);
  const toTs = Number(to || 0);
  const max = Math.max(1, Math.min(500, Number(limit || 100)));
  return Array.from(runs.values())
    .filter((run) => (fromTs > 0 ? Number(run.runAt || 0) >= fromTs : true))
    .filter((run) => (toTs > 0 ? Number(run.runAt || 0) <= toTs : true))
    .sort((a, b) => Number(b.runAt || 0) - Number(a.runAt || 0))
    .slice(0, max);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistAfterSaleSlaStores();
});
