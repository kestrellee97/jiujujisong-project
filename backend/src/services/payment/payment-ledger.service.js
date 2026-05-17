// V2 重构 M3 Round D.3a：payment 域 ledger 占位（与 D.1 services/aftersale/refund-ledger.service.js 对称）
// 用途：订单支付成功后的 finance ledger 出账 + 渠道转化事件记录。
// 调用方：/api/order/pay（D.3a-2 搬到 routes/order.routes.js）+ wechat 支付回调 handler（D.4）。
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L756-777 recordPaymentFinanceLedger
//   - server.js L779-818 recordPaidChannelEvent

import { recordPaymentLedger } from "../finance/finance.service.js";
import { recordAbOrderPaidConversion } from "../marketing/ab-experiment.service.js";
import { recordChannelEvent } from "../marketing/channel-attribution.service.js";
import { logWarn } from "../../utils/logger.js";
import { normalizeChannelCode } from "../marketing/pricing.service.js";

export function recordPaymentFinanceLedger({ order, transactionId, source = "payment_callback" }) {
  if (!order?.orderId || !transactionId) {
    return { ok: false, code: "INVALID_PAYMENT_LEDGER_REQUEST" };
  }
  const amount = Number(order?.summary?.totalAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: "INVALID_FINANCE_AMOUNT" };
  }
  return recordPaymentLedger({
    eventKey: `payment:${order.orderId}`,
    orderId: order.orderId,
    transactionId,
    amount,
    channel: "WECHAT_PAY",
    occurredAt: Number(order.paidAt || Date.now()),
    operator: source,
    note: "订单支付入账",
    meta: {
      orderStatus: String(order.status || "")
    }
  });
}

export function recordPaidChannelEvent(order, { source = "payment", traceId = "", transactionId = "" } = {}) {
  if (!order?.orderId) {
    return { ok: false, code: "INVALID_ORDER_ID" };
  }
  const channelCode = normalizeChannelCode(order?.summary?.channelCode || "DIRECT");
  const event = recordChannelEvent({
    eventKey: `channel:order_paid:${order.orderId}`,
    channelCode,
    userId: String(order.customerId || "").trim(),
    orderId: order.orderId,
    eventType: "ORDER_PAID",
    amount: Number(order?.summary?.totalAmount || 0),
    ts: Number(order.paidAt || Date.now())
  });
  if (!event.ok) {
    logWarn("marketing.channel_event_failed", {
      traceId,
      source,
      orderId: order.orderId,
      eventType: "ORDER_PAID",
      transactionId: String(transactionId || ""),
      code: event.code
    });
  }
  const abConversion = recordAbOrderPaidConversion({
    userId: String(order.customerId || "").trim(),
    orderId: order.orderId,
    amount: Number(order?.summary?.totalAmount || 0),
    ts: Number(order.paidAt || Date.now())
  });
  if (!abConversion.ok) {
    logWarn("marketing.ab_conversion_record_failed", {
      traceId,
      source,
      orderId: order.orderId,
      code: abConversion.code
    });
  }
  return event;
}
