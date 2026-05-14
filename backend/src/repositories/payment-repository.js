import { createMapStoreRepository } from "./map-store-repository.js";
import { getStateDb, loadStateEntries } from "./state-store.js";

export function createPaymentRepository({ defaultRefundMode = "MOCK" } = {}) {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "callbacksByTransactionId",
        table: "payment_callbacks",
        keyColumn: "transaction_id",
        legacyKey: "paymentCallbacks",
        insertSql: `
          INSERT INTO payment_callbacks (
            transaction_id, order_id, callback_at, payload_json
          ) VALUES (?, ?, ?, ?)
        `,
        toRow: (transactionId, record) => [
          String(transactionId || ""),
          String(record?.orderId || ""),
          Number(record?.callbackAt || Date.now()),
          JSON.stringify(record || {})
        ]
      },
      {
        name: "refundRequestsByRefundId",
        table: "payment_refund_requests",
        keyColumn: "refund_id",
        legacyKey: "refundRequests",
        insertSql: `
          INSERT INTO payment_refund_requests (
            refund_id, order_id, after_sale_id, mode, requested_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (refundId, record) => [
          String(refundId || ""),
          String(record?.orderId || ""),
          String(record?.afterSaleId || ""),
          String(record?.mode || defaultRefundMode),
          Number(record?.requestedAt || Date.now()),
          JSON.stringify(record || {})
        ]
      },
      {
        name: "refundCallbacksByRefundId",
        table: "payment_refund_callbacks",
        keyColumn: "refund_id",
        legacyKey: "refundCallbacks",
        insertSql: `
          INSERT INTO payment_refund_callbacks (
            refund_id, after_sale_id, success, callback_at, payload_json
          ) VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (refundId, record) => [
          String(refundId || ""),
          String(record?.afterSaleId || ""),
          record?.success ? 1 : 0,
          Number(record?.callbackAt || Date.now()),
          JSON.stringify(record || {})
        ]
      }
    ]
  });

  return {
    callbacksByTransactionId: repository.maps.callbacksByTransactionId,
    refundRequestsByRefundId: repository.maps.refundRequestsByRefundId,
    refundCallbacksByRefundId: repository.maps.refundCallbacksByRefundId,
    persist: repository.persist
  };
}
