import { getStateDb } from "./state-store.js";

function now() {
  return Date.now();
}

function toCents(value) {
  return Math.max(0, Math.round(Number(value || 0) * 100));
}

function fromCents(value) {
  return Number((Math.max(0, Math.trunc(Number(value || 0))) / 100).toFixed(2));
}

function loadPaymentCallbacks(db) {
  const rows = db
    .prepare(
      `
      SELECT opi.transaction_id, omi.order_no, opi.callback_at
      FROM order_payment_info opi
      INNER JOIN order_main_info omi ON omi.id = opi.order_main_info_id
      WHERE opi.transaction_id != ''
      ORDER BY opi.callback_at ASC
    `
    )
    .all();
  return new Map(
    rows.map((row) => [
      String(row.transaction_id || ""),
      {
        orderId: String(row.order_no || ""),
        transactionId: String(row.transaction_id || ""),
        callbackAt: Number(row.callback_at || 0)
      }
    ])
  );
}

function loadRefundRequests(db) {
  const rows = db.prepare("SELECT * FROM refund_info ORDER BY requested_at ASC").all();
  return new Map(
    rows.map((row) => [
      String(row.refund_no || ""),
      {
        refundId: String(row.refund_no || ""),
        afterSaleId: String(row.after_sale_main_info_id || ""),
        orderId: String(row.order_main_info_id || ""),
        amount: fromCents(row.refund_amount_scaled),
        totalAmount: fromCents(row.refund_amount_scaled),
        requestedAt: Number(row.requested_at || 0),
        mode: "MOCK",
        channel: "WECHAT_PAY",
        accepted: String(row.refund_status || "") !== "FAILED"
      }
    ])
  );
}

function persistPaymentState(db, callbacksByTransactionId, refundRequestsByRefundId, refundCallbacksByRefundId) {
  const callbackRows = Array.from(callbacksByTransactionId.values());
  const updatePayment = db.prepare(`
    UPDATE order_payment_info
    SET transaction_id = ?, callback_at = ?, updated_at = ?
    WHERE payment_no = ? OR order_main_info_id = ?
  `);
  for (const record of callbackRows) {
    const orderId = String(record.orderId || "");
    if (!orderId) continue;
    updatePayment.run(
      String(record.transactionId || ""),
      Number(record.callbackAt || now()),
      now(),
      `pay_${orderId}`,
      orderId
    );
  }

  const existingRefunds = new Set(
    db.prepare("SELECT refund_no FROM refund_info").all().map((row) => String(row.refund_no || ""))
  );
  const insertRefund = db.prepare(`
    INSERT INTO refund_info (
      id, after_sale_main_info_id, order_main_info_id, refund_no, third_refund_no, refund_status,
      refund_amount_scaled, requested_at, done_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateRefund = db.prepare(`
    UPDATE refund_info
    SET third_refund_no = ?, refund_status = ?, refund_amount_scaled = ?, done_at = ?, updated_at = ?
    WHERE refund_no = ?
  `);
  for (const [refundId, request] of refundRequestsByRefundId.entries()) {
    const callback = refundCallbacksByRefundId.get(refundId);
    const status = callback?.success ? "REFUNDED" : request?.accepted ? "PROCESSING" : "REQUESTED";
    const doneAt = callback?.success ? Number(callback.callbackAt || now()) : null;
    if (existingRefunds.has(String(refundId))) {
      updateRefund.run(
        String(request.providerRefundId || ""),
        status,
        toCents(request.amount),
        doneAt,
        now(),
        String(refundId)
      );
    } else {
      insertRefund.run(
        String(refundId),
        String(request.afterSaleId || ""),
        String(request.orderId || ""),
        String(refundId),
        String(request.providerRefundId || ""),
        status,
        toCents(request.amount),
        Number(request.requestedAt || now()),
        doneAt,
        Number(request.requestedAt || now()),
        now()
      );
    }
  }
}

export function createPaymentRepository() {
  const db = getStateDb();
  const callbacksByTransactionId = loadPaymentCallbacks(db);
  const refundRequestsByRefundId = loadRefundRequests(db);
  const refundCallbacksByRefundId = new Map();
  return {
    callbacksByTransactionId,
    refundRequestsByRefundId,
    refundCallbacksByRefundId,
    persist() {
      persistPaymentState(db, callbacksByTransactionId, refundRequestsByRefundId, refundCallbacksByRefundId);
    }
  };
}
