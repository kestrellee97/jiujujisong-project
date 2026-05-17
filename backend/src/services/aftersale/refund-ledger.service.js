// V2 重构 M3 Round D.1：refund-ledger 占位（aftersale 域内的薄包装）
// 用途：把 server.js 中"售后退款 → finance ledger 出账"的薄包装抽出，供 D.1 sweep 3
// runRefundReconcileSweep（commit 4 才搬入 aftersale.service.js）+ 2 个 server.js route
// handler 共用一份单一来源。
//
// 来源（逐字搬迁，业务规则零变化）：
//   - server.js L876-908 recordRefundFinanceLedger
//
// 调用方（commit 1 完后）：
//   - server.js L2015 / L4026（2 个 ops 路由 handler，等 Round D.3 路由实迁时一并搬走）
//   - services/aftersale/aftersale.service.js#runRefundReconcileSweep（commit 4 搬入）
//
// doc-aligned：§三 Round A 表把 recordRefundFinanceLedger 标到这里
// M5 aftersale 深化时再视情况是否合进 refund.service.js。

import { recordRefundLedger } from "../finance/finance.service.js";

export function recordRefundFinanceLedger({
  ticket,
  source = "refund_callback",
  channel = "WECHAT_PAY",
  refundId = "",
  channelRefundNo = ""
}) {
  if (!ticket?.afterSaleId) {
    return { ok: false, code: "INVALID_REFUND_LEDGER_REQUEST" };
  }
  const amount = Number(ticket.refundRequestedAmount || ticket.approvedAmount || ticket.requestedAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: "INVALID_FINANCE_AMOUNT" };
  }
  const normalizedRefundId = String(refundId || ticket.refundId || "").trim();
  const eventKey = `refund:${ticket.afterSaleId}:${normalizedRefundId || "MANUAL"}`;
  return recordRefundLedger({
    eventKey,
    orderId: ticket.orderId,
    afterSaleId: ticket.afterSaleId,
    refundId: normalizedRefundId,
    amount,
    channel,
    occurredAt: Number(ticket.refundDoneAt || Date.now()),
    operator: source,
    note: "售后退款出账",
    meta: {
      channelRefundNo: String(channelRefundNo || ticket.channelRefundNo || ""),
      refundStatus: String(ticket.refundStatus || "")
    }
  });
}
