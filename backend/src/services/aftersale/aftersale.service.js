// V2 重构 M3 Round C.5：aftersale service（M3 临时收纳，M5 再深化拆 review/refund/sla 子 service）
// 来源（逐字搬迁，业务规则零变化）：
//   - order.js L68-153   createAfterSaleTicket
//   - order.js L155-157  getAfterSaleTicket
//   - order.js L159-168  listAfterSaleTickets
//   - order.js L170-175  listAfterSaleTicketsForAnalytics
//   - order.js L177-221  reviewAfterSaleTicket
//   - order.js L223-321  progressAfterSaleTicket
//   - order.js L323-364  requestAfterSaleRefund
//   - order.js L366-412  markAfterSaleRefundCallback
//   - order.js L414-438  listRefundReconcileCandidates
//   - order.js L440-459  markAfterSaleRefundProbe
//   - order.js L461-479  appendRefundReconcileRun
//   - order.js L481-490  listRefundReconcileRuns
//
// 私有 helper（仅 aftersale 内部使用，全部跟随搬迁）：
//   - now()、canCreateAfterSale、toAmount、normalizeAfterSaleType、appendAfterSaleLog
//
// 共享 state：afterSales + refundReconcileRuns（order-store.js 单例）
// 跨 service 复用：
//   - getOrder from services/order/order.service.js（reviewAfterSaleTicket 计算退款上限用）
//   - validateOrderExists from services/order/state-machine.service.js（createAfterSaleTicket 用）
//
// 本轮不含（doc + 本轮范围拍板）：
//   - recordRefundFinanceLedger（server.js）：Round D 路由实迁时一起搬到 services/aftersale/refund-ledger.service.js
//   - runRefundReconcileSweep / runAfterSaleSlaSweep：Round D.1 sweeper 批 / M5 深化

import { afterSales, refundReconcileRuns } from "../order/order-store.js";
import { getOrder } from "../order/order.service.js";
import { validateOrderExists } from "../order/state-machine.service.js";
// D.1 commit 4：runRefundReconcileSweep + runAfterSaleSlaSweep 搬入
// 注：doc §三 标的最终目标分别是 refund.service.js / sla.service.js，
//     M3 临时收纳进本 service（与 C.5 决策一致），M5 再视情况拆 review/refund/sla 三个子文件
import {
  AFTERSALE_PROCESS_SLA_HOURS,
  AFTERSALE_REVIEW_SLA_HOURS,
  AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES
} from "../../config/constants.js";
import { logInfo, logWarn } from "../../logger.js";
import {
  sendAfterSaleSlaAlert,
  sendRefundReconcileAlert,
  shouldSendRefundReconcileAlert
} from "../../alerts.js";
import {
  appendAfterSaleSlaRun,
  markAfterSaleAlerted,
  shouldAlertAfterSale
} from "../../aftersale-sla.js";
import {
  getWechatRefundMode,
  queryWechatRefundStatus
} from "../payment/payment.service.js";
import { recordRefundFinanceLedger } from "./refund-ledger.service.js";

function now() {
  return Date.now();
}

function canCreateAfterSale(order) {
  return ["PAID", "FULFILLING", "COMPLETED"].includes(String(order?.status || ""));
}

function toAmount(num) {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function normalizeAfterSaleType(type) {
  const value = String(type || "")
    .trim()
    .toUpperCase();
  const valid = ["REFUND", "RETURN", "RESEND", "TICKET"];
  return valid.includes(value) ? value : "";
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

export function createAfterSaleTicket({
  orderId,
  type,
  reason,
  description = "",
  requestedAmount = 0,
  applicant = "customer"
}) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  if (!canCreateAfterSale(order)) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可发起售后`
    };
  }

  const normalizedType = normalizeAfterSaleType(type);
  if (!normalizedType) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "售后类型仅支持 REFUND / RETURN / RESEND / TICKET"
    };
  }
  const normalizedReason = String(reason || "").trim();
  if (!normalizedReason) {
    return {
      ok: false,
      code: "MISSING_AFTERSALE_REASON",
      message: "请填写售后原因"
    };
  }

  const activeStatuses = new Set(["APPLIED", "APPROVED", "PROCESSING"]);
  for (const ticket of afterSales.values()) {
    if (ticket.orderId !== orderId || ticket.type !== normalizedType) {
      continue;
    }
    if (activeStatuses.has(ticket.status)) {
      return {
        ok: false,
        code: "AFTERSALE_ALREADY_ACTIVE",
        message: `该订单已有进行中的 ${normalizedType} 售后单`
      };
    }
  }

  const maxAmount = toAmount(order?.summary?.totalAmount || 0);
  const ticket = {
    afterSaleId: `as_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    orderId,
    type: normalizedType,
    status: "APPLIED",
    reason: normalizedReason,
    description: String(description || "").trim(),
    requestedAmount: Math.min(toAmount(requestedAmount), maxAmount),
    approvedAmount: 0,
    refundStatus: "NONE",
    reverseStatus: "NONE",
    resendStatus: "NONE",
    logisticsNo: "",
    reverseWaybillNo: "",
    refundDoneAt: null,
    reversePickedAt: null,
    reverseReceivedAt: null,
    reverseRestockedAt: null,
    resendShippedAt: null,
    resendDeliveredAt: null,
    reviewRemark: "",
    completeRemark: "",
    createdAt: now(),
    updatedAt: now(),
    applicant: String(applicant || "customer"),
    reviewer: "",
    operator: "",
    logs: []
  };
  appendAfterSaleLog(ticket, "APPLIED", normalizedReason, applicant || "customer");
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function getAfterSaleTicket(afterSaleId) {
  return afterSales.get(afterSaleId) || null;
}

export function listAfterSaleTickets({ orderId = "", status = "", type = "", limit = 50 } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  const normalizedType = normalizeAfterSaleType(type);
  return Array.from(afterSales.values())
    .filter((ticket) => (!orderId ? true : ticket.orderId === orderId))
    .filter((ticket) => (!status ? true : ticket.status === status))
    .filter((ticket) => (!type ? true : ticket.type === normalizedType))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max);
}

export function listAfterSaleTicketsForAnalytics({ limit = 5000 } = {}) {
  const max = Math.max(1, Math.min(50000, Number(limit) || 5000));
  return Array.from(afterSales.values())
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

export function reviewAfterSaleTicket({
  afterSaleId,
  approve,
  reviewer = "ops",
  remark = "",
  approvedAmount
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPLIED") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可审核`
    };
  }

  ticket.status = approve ? "APPROVED" : "REJECTED";
  ticket.reviewer = String(reviewer || "ops");
  ticket.reviewRemark = String(remark || "");
  if (approve && ticket.type === "REFUND") {
    const order = getOrder(ticket.orderId);
    const maxAmount = toAmount(order?.summary?.totalAmount || 0);
    const fallback = ticket.requestedAmount > 0 ? ticket.requestedAmount : maxAmount;
    ticket.approvedAmount = Math.min(
      toAmount(approvedAmount || fallback),
      maxAmount
    );
  }
  ticket.updatedAt = now();
  appendAfterSaleLog(
    ticket,
    approve ? "APPROVED" : "REJECTED",
    ticket.reviewRemark,
    ticket.reviewer
  );
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function progressAfterSaleTicket({
  afterSaleId,
  action,
  operator = "ops",
  remark = "",
  logisticsNo = "",
  reverseWaybillNo = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPROVED" && ticket.status !== "PROCESSING") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可推进`
    };
  }

  const normalizedAction = String(action || "")
    .trim()
    .toUpperCase();

  if (ticket.type === "REFUND") {
    if (normalizedAction !== "REFUND_DONE") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "REFUND 类型仅支持 REFUND_DONE"
      };
    }
    ticket.status = "COMPLETED";
    ticket.refundStatus = "REFUNDED";
    ticket.refundDoneAt = now();
  } else if (ticket.type === "RETURN") {
    if (normalizedAction === "RETURN_PICKED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "PICKED";
      ticket.reversePickedAt = now();
      if (reverseWaybillNo) {
        ticket.reverseWaybillNo = String(reverseWaybillNo);
      }
    } else if (normalizedAction === "RETURN_RECEIVED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "RECEIVED";
      ticket.reverseReceivedAt = now();
    } else if (normalizedAction === "RETURN_RESTOCKED") {
      ticket.status = "COMPLETED";
      ticket.reverseStatus = "RESTOCKED";
      ticket.reverseRestockedAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RETURN 类型仅支持 RETURN_PICKED / RETURN_RECEIVED / RETURN_RESTOCKED"
      };
    }
  } else if (ticket.type === "RESEND") {
    if (normalizedAction === "RESEND_SHIPPED") {
      ticket.status = "PROCESSING";
      ticket.resendStatus = "SHIPPED";
      ticket.resendShippedAt = now();
      if (logisticsNo) {
        ticket.logisticsNo = String(logisticsNo);
      }
    } else if (normalizedAction === "RESEND_DELIVERED") {
      ticket.status = "COMPLETED";
      ticket.resendStatus = "DELIVERED";
      ticket.resendDeliveredAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RESEND 类型仅支持 RESEND_SHIPPED / RESEND_DELIVERED"
      };
    }
  } else {
    if (normalizedAction !== "TICKET_RESOLVED") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "TICKET 类型仅支持 TICKET_RESOLVED"
      };
    }
    ticket.status = "COMPLETED";
  }

  ticket.operator = String(operator || "ops");
  ticket.completeRemark = String(remark || ticket.completeRemark || "");
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, normalizedAction, ticket.completeRemark, ticket.operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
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
  if (ticket.type !== "REFUND") {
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
  if (ticket.type !== "REFUND") {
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
    if (ticket.type !== "REFUND") {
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

// V2 重构 M3 Round D.1 commit 4：sweeper runFn 迁入
// 来源：server.js L1463-1588 runRefundReconcileSweep（async，逐字搬迁）
//       server.js L1590-1675 runAfterSaleSlaSweep（async，逐字搬迁）
// doc 目标：refund.service.js / sla.service.js（M5 拆分），M3 临时收纳本文件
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
