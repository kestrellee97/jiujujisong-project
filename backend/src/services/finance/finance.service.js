// V2 重构 M5.1：finance 域抽出
// 来源：backend/src/finance.js 整体搬迁（431 行，5 export，业务行为零变化）
// 内部：finance ledger (payment / refund) + daily/monthly report
// 调用方：
//   - services/aftersale/refund-ledger.service.js#recordRefundFinanceLedger (薄包装 recordRefundLedger)
//   - services/payment/payment-ledger.service.js#recordPaymentFinanceLedger (薄包装 recordPaymentLedger)
//   - server.js 中 3 个 finance route handler（M5.3 实迁到 routes/finance.routes.js）

import { createFinanceRepository } from "../../repositories/finance-repository.js";

const {
  financeLedgerEntries,
  financeLedgerEventIndex,
  persist: persistFinanceStores
} = createFinanceRepository();

let persistTimer = null;

function now() {
  return Date.now();
}

persistFinanceStores();

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistFinanceStores();
  }, 120);
}

function nextLedgerId() {
  return `fl_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function toAmount(amount) {
  const value = Number(amount || 0);
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function toTimestamp(value) {
  const ts = Number(value || 0);
  if (!Number.isFinite(ts) || ts <= 0) {
    return now();
  }
  return Math.trunc(ts);
}

function normalizeCurrency(value) {
  const normalized = String(value || "CNY")
    .trim()
    .toUpperCase();
  return normalized || "CNY";
}

function buildPaymentAccountingEntries(amount, channel) {
  return [
    {
      accountCode: "1002",
      accountName: `${String(channel || "PAYMENT").toUpperCase()}待结算`,
      direction: "DEBIT",
      amount
    },
    {
      accountCode: "600101",
      accountName: "主营业务收入-酒类",
      direction: "CREDIT",
      amount
    }
  ];
}

function buildRefundAccountingEntries(amount, channel) {
  return [
    {
      accountCode: "640101",
      accountName: "售后退款损失",
      direction: "DEBIT",
      amount
    },
    {
      accountCode: "1002",
      accountName: `${String(channel || "PAYMENT").toUpperCase()}待结算`,
      direction: "CREDIT",
      amount
    }
  ];
}

function upsertLedgerEntry({
  eventKey,
  type,
  bizType,
  bizId,
  orderId = "",
  afterSaleId = "",
  transactionId = "",
  refundId = "",
  channel = "",
  amount,
  currency = "CNY",
  occurredAt,
  operator = "system",
  note = "",
  accountingEntries = [],
  meta = {}
}) {
  const normalizedEventKey = String(eventKey || "").trim();
  if (!normalizedEventKey) {
    return {
      ok: false,
      code: "FINANCE_EVENT_KEY_REQUIRED",
      message: "缺少 finance eventKey"
    };
  }

  const normalizedType = String(type || "")
    .trim()
    .toUpperCase();
  if (!normalizedType) {
    return {
      ok: false,
      code: "FINANCE_LEDGER_TYPE_REQUIRED",
      message: "缺少 finance ledger type"
    };
  }

  const normalizedAmount = toAmount(amount);
  if (normalizedAmount <= 0) {
    return {
      ok: false,
      code: "INVALID_FINANCE_AMOUNT",
      message: "finance amount 必须大于 0"
    };
  }

  const existingLedgerId = financeLedgerEventIndex.get(normalizedEventKey);
  if (existingLedgerId) {
    const existingEntry = financeLedgerEntries.get(existingLedgerId) || null;
    return {
      ok: true,
      idempotent: true,
      entry: existingEntry
    };
  }

  const ledgerId = nextLedgerId();
  const entry = {
    ledgerId,
    eventKey: normalizedEventKey,
    type: normalizedType,
    bizType: String(bizType || "").trim() || "UNKNOWN",
    bizId: String(bizId || "").trim() || "",
    orderId: String(orderId || "").trim(),
    afterSaleId: String(afterSaleId || "").trim(),
    transactionId: String(transactionId || "").trim(),
    refundId: String(refundId || "").trim(),
    channel: String(channel || "").trim().toUpperCase(),
    amount: normalizedAmount,
    currency: normalizeCurrency(currency),
    occurredAt: toTimestamp(occurredAt),
    createdAt: now(),
    operator: String(operator || "system").trim() || "system",
    note: String(note || "").trim(),
    accountingEntries: Array.isArray(accountingEntries) ? accountingEntries : [],
    meta: meta && typeof meta === "object" ? meta : {}
  };

  financeLedgerEntries.set(ledgerId, entry);
  financeLedgerEventIndex.set(normalizedEventKey, ledgerId);
  schedulePersist();
  return {
    ok: true,
    idempotent: false,
    entry
  };
}

export function recordPaymentLedger({
  eventKey = "",
  orderId,
  transactionId,
  amount,
  channel = "WECHAT_PAY",
  occurredAt = 0,
  operator = "system",
  note = "",
  meta = {}
}) {
  const normalizedOrderId = String(orderId || "").trim();
  const normalizedTransactionId = String(transactionId || "").trim();
  if (!normalizedOrderId || !normalizedTransactionId) {
    return {
      ok: false,
      code: "INVALID_PAYMENT_LEDGER_REQUEST",
      message: "缺少 orderId 或 transactionId"
    };
  }
  const normalizedAmount = toAmount(amount);
  const finalEventKey = String(eventKey || "").trim() || `payment:${normalizedOrderId}:${normalizedTransactionId}`;
  return upsertLedgerEntry({
    eventKey: finalEventKey,
    type: "PAYMENT_IN",
    bizType: "ORDER_PAYMENT",
    bizId: normalizedOrderId,
    orderId: normalizedOrderId,
    transactionId: normalizedTransactionId,
    channel,
    amount: normalizedAmount,
    occurredAt,
    operator,
    note,
    accountingEntries: buildPaymentAccountingEntries(normalizedAmount, channel),
    meta
  });
}

export function recordRefundLedger({
  eventKey = "",
  orderId = "",
  afterSaleId = "",
  refundId = "",
  amount,
  channel = "WECHAT_PAY",
  occurredAt = 0,
  operator = "system",
  note = "",
  meta = {}
}) {
  const normalizedAfterSaleId = String(afterSaleId || "").trim();
  const normalizedOrderId = String(orderId || "").trim();
  if (!normalizedAfterSaleId && !normalizedOrderId) {
    return {
      ok: false,
      code: "INVALID_REFUND_LEDGER_REQUEST",
      message: "缺少 afterSaleId 或 orderId"
    };
  }
  const normalizedRefundId = String(refundId || "").trim();
  const normalizedAmount = toAmount(amount);
  const finalEventKey =
    String(eventKey || "").trim() ||
    `refund:${normalizedAfterSaleId || normalizedOrderId}:${normalizedRefundId || "MANUAL"}`;
  return upsertLedgerEntry({
    eventKey: finalEventKey,
    type: "REFUND_OUT",
    bizType: "AFTERSALE_REFUND",
    bizId: normalizedAfterSaleId || normalizedOrderId,
    orderId: normalizedOrderId,
    afterSaleId: normalizedAfterSaleId,
    refundId: normalizedRefundId,
    channel,
    amount: normalizedAmount,
    occurredAt,
    operator,
    note,
    accountingEntries: buildRefundAccountingEntries(normalizedAmount, channel),
    meta
  });
}

export function listFinanceLedger({
  from = 0,
  to = 0,
  type = "",
  channel = "",
  orderId = "",
  afterSaleId = "",
  refundId = "",
  limit = 100
} = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit || 100)));
  const fromTs = Number(from || 0);
  const toTs = Number(to || 0);
  const normalizedType = String(type || "")
    .trim()
    .toUpperCase();
  const normalizedChannel = String(channel || "")
    .trim()
    .toUpperCase();
  const normalizedOrderId = String(orderId || "").trim();
  const normalizedAfterSaleId = String(afterSaleId || "").trim();
  const normalizedRefundId = String(refundId || "").trim();

  return Array.from(financeLedgerEntries.values())
    .filter((item) => (fromTs > 0 ? Number(item.occurredAt || 0) >= fromTs : true))
    .filter((item) => (toTs > 0 ? Number(item.occurredAt || 0) <= toTs : true))
    .filter((item) => (!normalizedType ? true : item.type === normalizedType))
    .filter((item) => (!normalizedChannel ? true : item.channel === normalizedChannel))
    .filter((item) => (!normalizedOrderId ? true : item.orderId === normalizedOrderId))
    .filter((item) => (!normalizedAfterSaleId ? true : item.afterSaleId === normalizedAfterSaleId))
    .filter((item) => (!normalizedRefundId ? true : item.refundId === normalizedRefundId))
    .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0))
    .slice(0, max);
}

function parseDayRange(date) {
  const raw = String(date || "").trim();
  const matched = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) {
    return null;
  }
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const start = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
  const end = start + 24 * 3600 * 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }
  return {
    key: `${matched[1]}-${matched[2]}-${matched[3]}`,
    from: start,
    to: end
  };
}

function parseMonthRange(month) {
  const raw = String(month || "").trim();
  const matched = raw.match(/^(\d{4})-(\d{2})$/);
  if (!matched) {
    return null;
  }
  const year = Number(matched[1]);
  const monthNum = Number(matched[2]);
  if (!Number.isInteger(year) || !Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
    return null;
  }
  const start = new Date(year, monthNum - 1, 1, 0, 0, 0, 0).getTime();
  const end = new Date(year, monthNum, 1, 0, 0, 0, 0).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }
  return {
    key: `${matched[1]}-${matched[2]}`,
    from: start,
    to: end
  };
}

function buildFinanceReport(range) {
  const from = Number(range?.from || 0);
  const to = Number(range?.to || 0);
  const entries = listFinanceLedger({ from, to: to - 1, limit: 5000 });
  const report = {
    key: String(range?.key || ""),
    from,
    to,
    ledgerCount: entries.length,
    paymentCount: 0,
    paymentAmount: 0,
    refundCount: 0,
    refundAmount: 0,
    netInflowAmount: 0,
    byChannel: {}
  };

  for (const item of entries) {
    const amount = toAmount(item.amount);
    if (!report.byChannel[item.channel]) {
      report.byChannel[item.channel] = {
        paymentAmount: 0,
        refundAmount: 0,
        netInflowAmount: 0
      };
    }
    if (item.type === "PAYMENT_IN") {
      report.paymentCount += 1;
      report.paymentAmount = Number((report.paymentAmount + amount).toFixed(2));
      report.byChannel[item.channel].paymentAmount = Number(
        (report.byChannel[item.channel].paymentAmount + amount).toFixed(2)
      );
    } else if (item.type === "REFUND_OUT") {
      report.refundCount += 1;
      report.refundAmount = Number((report.refundAmount + amount).toFixed(2));
      report.byChannel[item.channel].refundAmount = Number(
        (report.byChannel[item.channel].refundAmount + amount).toFixed(2)
      );
    }
  }
  report.netInflowAmount = Number((report.paymentAmount - report.refundAmount).toFixed(2));

  for (const channel of Object.keys(report.byChannel)) {
    const line = report.byChannel[channel];
    line.netInflowAmount = Number((line.paymentAmount - line.refundAmount).toFixed(2));
  }

  return {
    report,
    entries
  };
}

export function getFinanceDailyReport({ date = "" } = {}) {
  const fallback = new Date();
  const day =
    parseDayRange(date) ||
    parseDayRange(
      `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, "0")}-${String(
        fallback.getDate()
      ).padStart(2, "0")}`
    );
  return buildFinanceReport(day);
}

export function getFinanceMonthlyReport({ month = "" } = {}) {
  const fallback = new Date();
  const target =
    parseMonthRange(month) ||
    parseMonthRange(
      `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, "0")}`
    );
  return buildFinanceReport(target);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistFinanceStores();
});
