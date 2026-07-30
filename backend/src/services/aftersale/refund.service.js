// V2 重构 M5.2：refund.service —— 售后退款执行 + 对账（reconcile）
// 拆自 services/aftersale/aftersale.service.js (M3 Round C.5 临时收纳)
// 职责：退款发起 / 退款回调 / 退款对账（候选 / 探测 / 历史 / sweeper）
// 共享 state：afterSales + refundReconcileRuns (order-store.js 单例)
// 跨 service 复用：
//   - payment.service.js: getWechatRefundMode + queryWechatRefundStatus (sweep 时探测渠道侧)
//   - refund-ledger.service.js: recordRefundFinanceLedger (薄包装 → finance)
//   - alerts.js: refund reconcile 告警

import { afterSales, refundReconcileRuns } from "../order/order-store.js";
import { logInfo, logWarn } from "../../utils/logger.js";
import {
  sendRefundReconcileAlert,
  shouldSendRefundReconcileAlert
} from "../../utils/alerts.js";
import {
  getWechatRefundMode,
  queryWechatRefundStatus
} from "../payment/payment.service.js";
import { recordRefundFinanceLedger } from "./refund-ledger.service.js";

function now() {
  return Date.now();
}

function toAmount(num) {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function appendAfterSaleLog(ticket, action, remark = "", operator = "system") {
  ticket.logs = Array.isArray(ticket.logs) ? ticket.logs : [];
  ticket.logs.push({
    at: now(),
    action: String(action || ""),
    operator: String(operator || "system"),
    remark: String(remark || "")
  });
}

export function requestAfterSaleRefund({
  afterSaleId,
  refundId,
  amount,
  operator = "ops",
  reason = "AFTERSALE_REFUND"
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (!["REFUND", "RETURN"].includes(ticket.type)) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "仅 REFUND 类型可发起退款"
    };
  }
  if (ticket.status !== "APPROVED" && !(ticket.status === "PROCESSING" && ticket.refundStatus === "FAILED")) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status}/${ticket.refundStatus} 不可发起退款`
    };
  }

  ticket.status = "PROCESSING";
  ticket.refundStatus = "PROCESSING";
  ticket.refundId = String(refundId || "");
  ticket.refundRequestedAmount = toAmount(amount || ticket.approvedAmount || ticket.requestedAmount);
  ticket.refundRequestedAt = now();
  ticket.refundFailReason = "";
  ticket.operator = String(operator || "ops");
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, "REFUND_REQUESTED", String(reason || "AFTERSALE_REFUND"), ticket.operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function markAfterSaleRefundCallback({
  afterSaleId,
  refundId,
  success,
  channelRefundNo = "",
  failReason = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (!["REFUND", "RETURN"].includes(ticket.type)) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "仅 REFUND 类型可回调退款"
    };
  }
  if (!refundId || (ticket.refundId && ticket.refundId !== refundId)) {
    return {
      ok: false,
      code: "REFUND_ID_MISMATCH",
      message: "退款单号不匹配"
    };
  }

  if (success) {
    ticket.status = "COMPLETED";
    ticket.refundStatus = "REFUNDED";
    ticket.refundDoneAt = now();
    ticket.channelRefundNo = String(channelRefundNo || ticket.channelRefundNo || "");
    ticket.refundFailReason = "";
    appendAfterSaleLog(ticket, "REFUND_DONE", "微信退款回调成功", "wechat_callback");
  } else {
    ticket.status = "APPROVED";
    ticket.refundStatus = "FAILED";
    ticket.refundFailReason = String(failReason || "退款失败");
    appendAfterSaleLog(ticket, "REFUND_FAILED", ticket.refundFailReason, "wechat_callback");
  }
  ticket.updatedAt = now();
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function listRefundReconcileCandidates({ limit = 50, minAgeMs = 30 * 1000 } = {}) {
  const max = Math.max(1, Math.min(500, Number(limit) || 50));
  const nowTs = now();
  const items = [];
  for (const ticket of afterSales.values()) {
    if (!["REFUND", "RETURN"].includes(ticket.type)) {
      continue;
    }
    if (ticket.status !== "PROCESSING" || ticket.refundStatus !== "PROCESSING") {
      continue;
    }
    if (!ticket.refundId) {
      continue;
    }
    const lastProbeAt = Number(ticket.refundLastProbeAt || 0);
    if (lastProbeAt > 0 && nowTs - lastProbeAt < Math.max(0, Number(minAgeMs) || 0)) {
      continue;
    }
    items.push(ticket);
    if (items.length >= max) {
      break;
    }
  }
  return items;
}

export function markAfterSaleRefundProbe({
  afterSaleId,
  providerStatus = "",
  providerMessage = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  ticket.refundLastProbeAt = now();
  ticket.refundProviderStatus = String(providerStatus || "");
  ticket.refundProviderMessage = String(providerMessage || "");
  ticket.updatedAt = now();
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function appendRefundReconcileRun({ mode = "MOCK", trigger = "manual", summary }) {
  const runId = `rr_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const run = {
    runId,
    mode: String(mode || "MOCK"),
    trigger: String(trigger || "manual"),
    runAt: now(),
    summary: summary || {
      scanned: 0,
      completed: 0,
      failed: 0,
      processing: 0,
      errors: 0,
      items: []
    }
  };
  refundReconcileRuns.set(runId, run);
  return run;
}

export function listRefundReconcileRuns({ from = 0, to = 0, limit = 100 } = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit) || 100));
  const fromTs = Number(from || 0);
  const toTs = Number(to || 0);
  return Array.from(refundReconcileRuns.values())
    .filter((run) => (fromTs > 0 ? run.runAt >= fromTs : true))
    .filter((run) => (toTs > 0 ? run.runAt <= toTs : true))
    .sort((a, b) => b.runAt - a.runAt)
    .slice(0, max);
}

export async function runRefundReconcileSweep({
  limit = 50,
  minAgeMs = 30 * 1000,
  trigger = "manual"
} = {}) {
  const candidates = listRefundReconcileCandidates({ limit, minAgeMs });
  const mode = getWechatRefundMode();
  const summary = {
    scanned: candidates.length,
    completed: 0,
    failed: 0,
    processing: 0,
    errors: 0,
    items: []
  };

  for (const ticket of candidates) {
    const probe = await queryWechatRefundStatus(ticket.refundId);
    if (!probe.ok) {
      summary.errors += 1;
      summary.items.push({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        result: "error",
        code: probe.code,
        message: probe.message
      });
      markAfterSaleRefundProbe({
        afterSaleId: ticket.afterSaleId,
        providerStatus: "QUERY_ERROR",
        providerMessage: probe.message
      });
      continue;
    }

    if (probe.final === true) {
      const settled = markAfterSaleRefundCallback({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        success: Boolean(probe.success),
        channelRefundNo: probe.channelRefundNo,
        failReason: probe.failReason
      });
      if (!settled.ok) {
        summary.errors += 1;
        summary.items.push({
          afterSaleId: ticket.afterSaleId,
          refundId: ticket.refundId,
          result: "error",
          code: settled.code,
          message: settled.message
        });
        continue;
      }
      if (probe.success) {
        summary.completed += 1;
        const ledger = recordRefundFinanceLedger({
          ticket: settled.ticket,
          source: "refund_reconcile",
          channel: "WECHAT_PAY",
          refundId: ticket.refundId,
          channelRefundNo: probe.channelRefundNo
        });
        if (!ledger.ok) {
          logWarn("finance.refund_ledger_failed", {
            traceId: "refund_reconcile",
            afterSaleId: ticket.afterSaleId,
            refundId: ticket.refundId,
            code: ledger.code
          });
        }
      } else {
        summary.failed += 1;
      }
      summary.items.push({
        afterSaleId: ticket.afterSaleId,
        refundId: ticket.refundId,
        result: probe.success ? "refunded" : "failed",
        providerStatus: probe.providerStatus
      });
      continue;
    }

    summary.processing += 1;
    markAfterSaleRefundProbe({
      afterSaleId: ticket.afterSaleId,
      providerStatus: probe.providerStatus || "PROCESSING",
      providerMessage: ""
    });
    summary.items.push({
      afterSaleId: ticket.afterSaleId,
      refundId: ticket.refundId,
      result: "processing",
      providerStatus: probe.providerStatus
    });
  }

  const run = appendRefundReconcileRun({
    mode,
    trigger,
    summary
  });
  let alert = { ok: false, skipped: true, reason: "no_alert" };
  if (shouldSendRefundReconcileAlert(summary)) {
    alert = await sendRefundReconcileAlert({ mode, trigger, summary });
  }
  logInfo("refund.reconcile_sweep", {
    mode,
    trigger,
    scanned: summary.scanned,
    completed: summary.completed,
    failed: summary.failed,
    processing: summary.processing,
    errors: summary.errors,
    alert: alert?.ok === true ? "sent" : "skipped"
  });

  return {
    mode,
    trigger,
    runId: run.runId,
    runAt: run.runAt,
    summary,
    alert
  };
}
