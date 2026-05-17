// V2 重构 M5.2：sla.service —— 售后 SLA 检测 + 告警状态 + 运行历史
// 拆自 services/aftersale/aftersale.service.js (runAfterSaleSlaSweep)
//   + 吸收 backend/src/aftersale-sla.js (shouldAlertAfterSale / markAfterSaleAlerted /
//     appendAfterSaleSlaRun / listAfterSaleSlaRuns)
// 共享 state：
//   - afterSales (order-store.js)
//   - alertState + runs (repositories/aftersale-sla-repository.js)

import { afterSales } from "../order/order-store.js";
import { listAfterSaleTickets } from "./review.service.js";
import {
  AFTERSALE_PROCESS_SLA_HOURS,
  AFTERSALE_REVIEW_SLA_HOURS,
  AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES
} from "../../config/constants.js";
import { logInfo, logWarn } from "../../utils/logger.js";
import { sendAfterSaleSlaAlert } from "../../utils/alerts.js";
import { createAfterSaleSlaRepository } from "../../repositories/aftersale-sla-repository.js";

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

export async function runAfterSaleSlaSweep({ trigger = "manual", limit = 300 } = {}) {
  const allTickets = listAfterSaleTickets({ limit: Math.max(1, Math.min(1000, Number(limit || 300))) });
  const nowTs = Date.now();
  const reviewSlaMs = AFTERSALE_REVIEW_SLA_HOURS * 3600 * 1000;
  const processSlaMs = AFTERSALE_PROCESS_SLA_HOURS * 3600 * 1000;
  const cooldownMs = AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES * 60 * 1000;
  const summary = {
    scanned: allTickets.length,
    overdueReview: 0,
    overdueProcessing: 0,
    alertsSent: 0,
    alertsSkipped: 0,
    items: []
  };

  for (const ticket of allTickets) {
    const status = String(ticket?.status || "");
    let code = "";
    let overdueMinutes = 0;
    if (status === "APPLIED") {
      const ageMs = nowTs - Number(ticket.createdAt || nowTs);
      if (ageMs > reviewSlaMs) {
        code = "REVIEW_OVERDUE";
        overdueMinutes = Math.floor((ageMs - reviewSlaMs) / 60000);
        summary.overdueReview += 1;
      }
    } else if (status === "APPROVED" || status === "PROCESSING") {
      const ageMs = nowTs - Number(ticket.updatedAt || ticket.createdAt || nowTs);
      if (ageMs > processSlaMs) {
        code = "PROCESS_OVERDUE";
        overdueMinutes = Math.floor((ageMs - processSlaMs) / 60000);
        summary.overdueProcessing += 1;
      }
    }
    if (!code) {
      continue;
    }
    const item = {
      afterSaleId: ticket.afterSaleId,
      orderId: ticket.orderId,
      type: ticket.type,
      status,
      code,
      overdueMinutes
    };
    summary.items.push(item);
    if (
      shouldAlertAfterSale({
        afterSaleId: ticket.afterSaleId,
        code,
        cooldownMs
      })
    ) {
      summary.alertsSent += 1;
      markAfterSaleAlerted({
        afterSaleId: ticket.afterSaleId,
        code
      });
    } else {
      summary.alertsSkipped += 1;
    }
  }

  const run = appendAfterSaleSlaRun({ trigger, summary });
  let alert = { ok: false, skipped: true, reason: "no_overdue" };
  if (summary.alertsSent > 0) {
    alert = await sendAfterSaleSlaAlert({ trigger, summary });
  }
  logInfo("aftersale.sla_sweep", {
    trigger,
    runId: run.runId,
    scanned: summary.scanned,
    overdueReview: summary.overdueReview,
    overdueProcessing: summary.overdueProcessing,
    alertsSent: summary.alertsSent,
    alertsSkipped: summary.alertsSkipped,
    alert: alert?.ok === true ? "sent" : "skipped"
  });
  return {
    runId: run.runId,
    runAt: run.runAt,
    trigger,
    summary,
    alert
  };
}

