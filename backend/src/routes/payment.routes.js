// V2 重构 M3 Round D.4：6 个 WeChat 回调路由实迁
// 从 server.js 搬入；handler / composer / parse-helper 体逐字复制，零行为变化。
//
// 6 条路由（按 server.js 出现顺序）：
//   POST /api/payment/wechat/refund/callback/mock   mock 路径（无验签）
//   POST /api/payment/wechat/refund/callback        V2 验签（verifyRefundCallbackSignature）
//   POST /api/payment/wechat/refund/callback/v3     V3 serial + V3 签名
//   POST /api/payment/wechat/callback               V2 验签（verifyCallbackSignature）
//   POST /api/payment/wechat/callback/v3            V3 serial + V3 签名
//   POST /api/payment/wechat/callback/mock          mock 路径（无验签）
//
// 同步迁移的 module-local helper：
//   4 个 parse/header helper（仅本文件 6 handler 使用）：
//     - parseWechatCallbackBody / parseWechatRefundCallbackBody
//     - getCallbackHeaders / getWechatPayV3Headers
//   2 个 composer helper（跨 4 域编排，仅本文件 6 handler 使用）：
//     - handleWechatRefundCallback
//     - handleWechatPaymentCallback
//
// Doc §三 B.1 偏离说明：
//   doc 设想新建 services/payment/wechat-callback.service.js 容纳 2 composer。
//   Round B.1 实际执行时 settled 在 payment.service.js + gateways/wechat-pay-gateway.js，
//   wechat-callback.service.js 从未创建。本轮维持现状：composer 作为本 route 文件的
//   module-local 私有函数 —— 因为它们跨 order/aftersale/inventory/payment 多域编排，
//   放在 services/payment/ 会构成反层 import（services/payment 反向依赖
//   services/order + services/aftersale + services/inventory），违反单向依赖原则。
//   M3-execution-log 阶段统一标注此偏离。

import { Router } from "express";

import { logInfo, logWarn } from "../utils/logger.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import {
  registerPaymentCallback,
  registerWechatRefundCallback,
  verifyCallbackSignature,
  verifyRefundCallbackSignature,
  verifyWechatPaySerial,
  verifyWechatPayV3Signature
} from "../services/payment/payment.service.js";
import {
  recordPaidChannelEvent,
  recordPaymentFinanceLedger
} from "../services/payment/payment-ledger.service.js";
import {
  ensureStockDeductedBeforePay,
  settleInventoryForCancelledOrder
} from "../services/inventory/stock-settle.service.js";
import { cancelOrder, markOrderPaid } from "../services/order/state-machine.service.js";
import { getOrder } from "../services/order/order.service.js";
import { broadcastOrderUpdate, toOrderResponse } from "../services/order/presenter.js";
import { markAfterSaleRefundCallback } from "../services/aftersale/refund.service.js";
import { recordRefundFinanceLedger } from "../services/aftersale/refund-ledger.service.js";
import { toAfterSaleResponse } from "../services/aftersale/presenter.js";

// === parse/header helpers (module-local) =====================================

function parseWechatCallbackBody(body) {
  return {
    orderId: String(body?.orderId || ""),
    transactionId: String(body?.transactionId || "")
  };
}

function parseWechatRefundCallbackBody(body) {
  const successRaw = body?.success;
  const success =
    successRaw === true || successRaw === 1 || String(successRaw || "").toLowerCase() === "true";
  return {
    afterSaleId: String(body?.afterSaleId || ""),
    refundId: String(body?.refundId || ""),
    success,
    channelRefundNo: String(body?.channelRefundNo || ""),
    failReason: String(body?.failReason || "")
  };
}

function getCallbackHeaders(req) {
  return {
    signature: String(req.headers["x-wechat-signature"] || ""),
    timestamp: String(req.headers["x-wechat-timestamp"] || ""),
    nonce: String(req.headers["x-wechat-nonce"] || "")
  };
}

function getWechatPayV3Headers(req) {
  return {
    signature: String(req.headers["wechatpay-signature"] || ""),
    timestamp: String(req.headers["wechatpay-timestamp"] || ""),
    nonce: String(req.headers["wechatpay-nonce"] || ""),
    serial: String(req.headers["wechatpay-serial"] || "")
  };
}

// === composer helpers (module-local, route-layer orchestration) ==============

function handleWechatRefundCallback({
  afterSaleId,
  refundId,
  success,
  channelRefundNo,
  failReason
}) {
  if (!afterSaleId || !refundId) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_REFUND_CALLBACK",
        message: "缺少 afterSaleId / refundId"
      }
    };
  }
  const callback = registerWechatRefundCallback({
    refundId,
    success,
    channelRefundNo,
    failReason
  });
  if (!callback.ok) {
    return {
      ok: false,
      httpStatus: callback.code === "REFUND_REQUEST_NOT_FOUND" ? 404 : 400,
      error: {
        code: callback.code,
        message: callback.message
      }
    };
  }
  const result = markAfterSaleRefundCallback({
    afterSaleId,
    refundId,
    success,
    channelRefundNo,
    failReason
  });
  if (!result.ok) {
    return {
      ok: false,
      httpStatus: result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400,
      error: {
        code: result.code,
        message: result.message
      }
    };
  }
  if (success) {
    const ledger = recordRefundFinanceLedger({
      ticket: result.ticket,
      source: "refund_callback",
      channel: "WECHAT_PAY",
      refundId,
      channelRefundNo
    });
    if (!ledger.ok) {
      logWarn("finance.refund_ledger_failed", {
        traceId: "refund_callback",
        afterSaleId,
        refundId,
        code: ledger.code
      });
    }
  }
  return {
    ok: true,
    payload: {
      duplicate: callback.duplicate,
      ticket: toAfterSaleResponse(result.ticket)
    }
  };
}

function handleWechatPaymentCallback({ orderId, transactionId }) {
  if (!orderId || !transactionId) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_PAYMENT_CALLBACK",
        message: "缺少 orderId 或 transactionId"
      }
    };
  }

  const order = getOrder(orderId);
  if (!order) {
    return {
      ok: false,
      httpStatus: 404,
      error: {
        code: "ORDER_NOT_FOUND",
        message: "订单不存在"
      }
    };
  }

  const registration = registerPaymentCallback({ orderId, transactionId });
  if (!registration.ok) {
    return {
      ok: false,
      httpStatus: 409,
      error: {
        code: registration.code,
        message: registration.message
      }
    };
  }

  if (registration.duplicate) {
    if (order.status === "PAID" || order.status === "FULFILLING" || order.status === "COMPLETED") {
      const ledger = recordPaymentFinanceLedger({
        order,
        transactionId,
        source: "payment_callback_duplicate"
      });
      if (!ledger.ok) {
        logWarn("finance.payment_ledger_failed", {
          traceId: "payment_callback_duplicate",
          orderId,
          transactionId,
          code: ledger.code
        });
      }
      recordPaidChannelEvent(order, {
        source: "payment_callback_duplicate",
        traceId: "payment_callback_duplicate",
        transactionId
      });
    }
    return {
      ok: true,
      payload: {
        idempotent: true,
        payment: {
          channel: "WECHAT_PAY",
          transactionId
        },
        order: toOrderResponse(order)
      }
    };
  }

  if (order.status === "PAID" || order.status === "FULFILLING" || order.status === "COMPLETED") {
    const ledger = recordPaymentFinanceLedger({
      order,
      transactionId,
      source: "payment_callback_idempotent"
    });
    if (!ledger.ok) {
      logWarn("finance.payment_ledger_failed", {
        traceId: "payment_callback_idempotent",
        orderId,
        transactionId,
        code: ledger.code
      });
    }
    recordPaidChannelEvent(order, {
      source: "payment_callback_idempotent",
      traceId: "payment_callback_idempotent",
      transactionId
    });
    return {
      ok: true,
      payload: {
        idempotent: true,
        payment: {
          channel: "WECHAT_PAY",
          transactionId
        },
        order: toOrderResponse(order)
      }
    };
  }

  const deductCheck = ensureStockDeductedBeforePay(orderId);
  if (!deductCheck.ok) {
    if (deductCheck.code === "PAYMENT_EXPIRED") {
      const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
      if (cancelResult.ok) {
        settleInventoryForCancelledOrder(cancelResult.order);
        broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
      }
    }
    return {
      ok: false,
      httpStatus: deductCheck.httpStatus,
      error: {
        code: deductCheck.code,
        message: deductCheck.message
      }
    };
  }

  const payResult = markOrderPaid(orderId);
  if (!payResult.ok) {
    if (payResult.code === "PAYMENT_EXPIRED") {
      const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
      if (cancelResult.ok) {
        settleInventoryForCancelledOrder(cancelResult.order);
        broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
      }
    }
    return {
      ok: false,
      httpStatus: payResult.code === "ORDER_NOT_FOUND" ? 404 : 400,
      error: {
        code: payResult.code,
        message: payResult.message
      }
    };
  }

  const ledger = recordPaymentFinanceLedger({
    order: payResult.order,
    transactionId,
    source: "payment_callback"
  });
  if (!ledger.ok) {
    logWarn("finance.payment_ledger_failed", {
      traceId: "payment_callback",
      orderId,
      transactionId,
      code: ledger.code
    });
  }
  recordPaidChannelEvent(payResult.order, {
    source: "payment_callback",
    traceId: "payment_callback",
    transactionId
  });

  broadcastOrderUpdate(payResult.order, "order_paid");
  return {
    ok: true,
    payload: {
      idempotent: false,
      payment: {
        channel: "WECHAT_PAY",
        transactionId
      },
      order: toOrderResponse(payResult.order)
    }
  };
}

// === routes ==================================================================

const router = Router();

router.post("/api/payment/wechat/refund/callback/mock", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_mock_failed", {
      traceId: String(req.traceId || ""),
      code: handled.error?.code,
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback_mock",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK_MOCK",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback_mock", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload, mock: true });
});

router.post("/api/payment/wechat/refund/callback", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const headers = getCallbackHeaders(req);
  const signatureResult = verifyRefundCallbackSignature({
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    success: payload.success,
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature
  });
  if (!signatureResult.ok) {
    logWarn("refund.callback_sign_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: signatureResult.code
    });
    return res.status(401).json({
      code: signatureResult.code,
      message: signatureResult.message
    });
  }
  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_handle_failed", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload });
});

router.post("/api/payment/wechat/refund/callback/v3", (req, res) => {
  const payload = parseWechatRefundCallbackBody(req.body);
  const headers = getWechatPayV3Headers(req);
  const serialCheck = verifyWechatPaySerial(headers.serial);
  if (!serialCheck.ok) {
    logWarn("refund.callback_v3_serial_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: serialCheck.code
    });
    return res.status(401).json({
      code: serialCheck.code,
      message: serialCheck.message
    });
  }

  const signatureCheck = verifyWechatPayV3Signature({
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature,
    rawBody: req.rawBody || ""
  });
  if (!signatureCheck.ok) {
    logWarn("refund.callback_v3_sign_invalid", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: signatureCheck.code
    });
    return res.status(401).json({
      code: signatureCheck.code,
      message: signatureCheck.message
    });
  }

  const handled = handleWechatRefundCallback(payload);
  if (!handled.ok) {
    logWarn("refund.callback_v3_handle_failed", {
      traceId: String(req.traceId || ""),
      afterSaleId: payload.afterSaleId,
      refundId: payload.refundId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  appendAuditLog({
    operator: "wechat_callback_v3",
    role: "system",
    action: "WECHAT_REFUND_CALLBACK_V3",
    targetType: "afterSale",
    targetId: payload.afterSaleId,
    result: "SUCCESS",
    meta: { refundId: payload.refundId, success: payload.success }
  });
  logInfo("refund.callback_v3", {
    traceId: String(req.traceId || ""),
    afterSaleId: payload.afterSaleId,
    refundId: payload.refundId,
    duplicate: handled.payload?.duplicate === true
  });
  return res.json({ ok: true, ...handled.payload, mode: "v3" });
});

router.post("/api/payment/wechat/callback", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const headers = getCallbackHeaders(req);
  const signatureResult = verifyCallbackSignature({
    orderId,
    transactionId,
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature
  });
  if (!signatureResult.ok) {
    logWarn("payment.callback_sign_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: signatureResult.code
    });
    return res.status(401).json({
      code: signatureResult.code,
      message: signatureResult.message
    });
  }

  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_handle_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload });
});

router.post("/api/payment/wechat/callback/v3", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const headers = getWechatPayV3Headers(req);
  const serialCheck = verifyWechatPaySerial(headers.serial);
  if (!serialCheck.ok) {
    logWarn("payment.callback_v3_serial_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: serialCheck.code
    });
    return res.status(401).json({
      code: serialCheck.code,
      message: serialCheck.message
    });
  }

  const signatureCheck = verifyWechatPayV3Signature({
    timestamp: headers.timestamp,
    nonce: headers.nonce,
    signature: headers.signature,
    rawBody: req.rawBody || ""
  });
  if (!signatureCheck.ok) {
    logWarn("payment.callback_v3_sign_invalid", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: signatureCheck.code
    });
    return res.status(401).json({
      code: signatureCheck.code,
      message: signatureCheck.message
    });
  }

  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_v3_handle_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback_v3", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload, mode: "v3" });
});

router.post("/api/payment/wechat/callback/mock", (req, res) => {
  const { orderId, transactionId } = parseWechatCallbackBody(req.body);
  const handled = handleWechatPaymentCallback({ orderId, transactionId });
  if (!handled.ok) {
    logWarn("payment.callback_mock_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      transactionId,
      code: handled.error?.code
    });
    return res.status(handled.httpStatus).json(handled.error);
  }
  logInfo("payment.callback_mock", {
    traceId: String(req.traceId || ""),
    orderId,
    transactionId,
    idempotent: handled.payload?.idempotent === true
  });
  return res.json({ ok: true, ...handled.payload, mock: true });
});

export default router;
