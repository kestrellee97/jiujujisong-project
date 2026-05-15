// V2 重构 M3 Round B.2：payment service（编排层）
// 来源：原 payment.js（V3 协议细节已抽至 gateways/wechat-pay-gateway.js）
// 双轨保留：根据 WECHAT_REFUND_MODE 自动选 V2/V3/MOCK，对外接口不变（M0 拍板）

import { createHmac, randomUUID } from "node:crypto";
import { createPaymentRepository } from "../../repositories/payment-repository.js";
import {
  buildWechatV3Authorization,
  getV3MerchantConfigStatus,
  verifyWechatPaySerial,
  verifyWechatPayV3Signature
} from "./gateways/wechat-pay-gateway.js";

const CALLBACK_SIGN_SECRET =
  process.env.WECHAT_CALLBACK_SIGN_SECRET || "dev_wechat_callback_secret";
const CALLBACK_SIGN_WINDOW_SECONDS = Number(
  process.env.WECHAT_CALLBACK_SIGN_WINDOW_SECONDS || 300
);
const WECHAT_REFUND_MODE = String(process.env.WECHAT_REFUND_MODE || "MOCK").toUpperCase();
const WECHATPAY_API_BASE = String(
  process.env.WECHATPAY_API_BASE || "https://api.mch.weixin.qq.com"
);
const WECHATPAY_REFUND_NOTIFY_URL = process.env.WECHATPAY_REFUND_NOTIFY_URL || "";

const {
  callbacksByTransactionId,
  refundRequestsByRefundId,
  refundCallbacksByRefundId,
  persist: persistPaymentStores
} = createPaymentRepository({ defaultRefundMode: WECHAT_REFUND_MODE });
let persistTimer = null;

function persistPaymentStateNow() {
  persistPaymentStores();
}

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistPaymentStateNow();
  }, 120);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistPaymentStateNow();
});

persistPaymentStateNow();

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function stablePayload(orderId, transactionId, timestamp, nonce) {
  return `${orderId}|${transactionId}|${timestamp}|${nonce}`;
}

function stableRefundPayload(afterSaleId, refundId, success, timestamp, nonce) {
  return `${afterSaleId}|${refundId}|${success ? "1" : "0"}|${timestamp}|${nonce}`;
}

export function computeCallbackSignature({ orderId, transactionId, timestamp, nonce }) {
  const payload = stablePayload(orderId, transactionId, timestamp, nonce);
  return createHmac("sha256", CALLBACK_SIGN_SECRET).update(payload).digest("hex");
}

export function computeRefundCallbackSignature({
  afterSaleId,
  refundId,
  success,
  timestamp,
  nonce
}) {
  const payload = stableRefundPayload(afterSaleId, refundId, Boolean(success), timestamp, nonce);
  return createHmac("sha256", CALLBACK_SIGN_SECRET).update(payload).digest("hex");
}

export function verifyCallbackSignature({ orderId, transactionId, timestamp, nonce, signature }) {
  const ts = Number(timestamp);
  if (!orderId || !transactionId || !nonce || !signature || !Number.isFinite(ts)) {
    return { ok: false, code: "INVALID_SIGNATURE_HEADERS", message: "支付回调签名参数不完整" };
  }

  if (Math.abs(nowSeconds() - ts) > CALLBACK_SIGN_WINDOW_SECONDS) {
    return { ok: false, code: "SIGNATURE_EXPIRED", message: "支付回调签名已过期" };
  }

  const expected = computeCallbackSignature({
    orderId,
    transactionId,
    timestamp: ts,
    nonce
  });
  if (expected !== String(signature).toLowerCase()) {
    return { ok: false, code: "INVALID_SIGNATURE", message: "支付回调签名校验失败" };
  }

  return { ok: true };
}

export function verifyRefundCallbackSignature({
  afterSaleId,
  refundId,
  success,
  timestamp,
  nonce,
  signature
}) {
  const ts = Number(timestamp);
  if (!afterSaleId || !refundId || !nonce || !signature || !Number.isFinite(ts)) {
    return { ok: false, code: "INVALID_SIGNATURE_HEADERS", message: "退款回调签名参数不完整" };
  }

  if (Math.abs(nowSeconds() - ts) > CALLBACK_SIGN_WINDOW_SECONDS) {
    return { ok: false, code: "SIGNATURE_EXPIRED", message: "退款回调签名已过期" };
  }

  const expected = computeRefundCallbackSignature({
    afterSaleId,
    refundId,
    success,
    timestamp: ts,
    nonce
  });
  if (expected !== String(signature).toLowerCase()) {
    return { ok: false, code: "INVALID_SIGNATURE", message: "退款回调签名校验失败" };
  }
  return { ok: true };
}

export function registerPaymentCallback({ orderId, transactionId }) {
  const existing = callbacksByTransactionId.get(transactionId);
  if (existing) {
    if (existing.orderId !== orderId) {
      return {
        ok: false,
        code: "TRANSACTION_REUSED",
        message: "transactionId 已绑定其他订单",
        duplicate: true
      };
    }
    return {
      ok: true,
      duplicate: true,
      existing
    };
  }

  const record = {
    orderId,
    transactionId,
    callbackAt: Date.now()
  };
  callbacksByTransactionId.set(transactionId, record);
  schedulePersist();
  return {
    ok: true,
    duplicate: false,
    record
  };
}

export function requestWechatRefund({
  afterSaleId,
  orderId,
  amount,
  totalAmount,
  reason = "AFTERSALE_REFUND",
  operator = "ops"
}) {
  const refundId = `rf_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const request = {
    refundId,
    afterSaleId: String(afterSaleId || ""),
    orderId: String(orderId || ""),
    amount: Number(amount || 0),
    totalAmount: Number(totalAmount || 0),
    reason: String(reason || "AFTERSALE_REFUND"),
    operator: String(operator || "ops"),
    requestedAt: Date.now(),
    channel: "WECHAT_PAY",
    mode: WECHAT_REFUND_MODE
  };

  if (WECHAT_REFUND_MODE === "V3") {
    if (!getV3MerchantConfigStatus().ok) {
      return {
        ok: false,
        code: "MISSING_WECHATPAY_MCH_CONFIG",
        message: "未配置微信商户号/商户证书序列号/商户私钥，无法发起真实退款"
      };
    }
  }

  refundRequestsByRefundId.set(refundId, request);
  schedulePersist();
  return {
    ok: true,
    request
  };
}

function toFen(amountYuan) {
  const value = Number(amountYuan || 0);
  return Math.max(0, Math.round(value * 100));
}

export async function submitWechatRefund(request) {
  if (!request?.refundId) {
    return { ok: false, code: "INVALID_REFUND_REQUEST", message: "退款请求无效" };
  }

  if (WECHAT_REFUND_MODE !== "V3") {
    const accepted = {
      ...request,
      accepted: true,
      provider: "MOCK",
      providerResponse: {
        refund_id: request.refundId,
        status: "PROCESSING"
      }
    };
    refundRequestsByRefundId.set(request.refundId, accepted);
    schedulePersist();
    return { ok: true, request: accepted };
  }

  const pathname = "/v3/refund/domestic/refunds";
  const url = `${WECHATPAY_API_BASE}${pathname}`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomUUID().replaceAll("-", "");
  const payload = {
    out_refund_no: request.refundId,
    out_trade_no: request.orderId,
    reason: request.reason,
    amount: {
      refund: toFen(request.amount),
      total: toFen(request.totalAmount || request.amount),
      currency: "CNY"
    }
  };
  if (WECHATPAY_REFUND_NOTIFY_URL) {
    payload.notify_url = WECHATPAY_REFUND_NOTIFY_URL;
  }
  const rawBody = JSON.stringify(payload);
  const authorization = buildWechatV3Authorization({
    method: "POST",
    pathname,
    timestamp,
    nonce,
    body: rawBody
  });

  try {
    const httpResponse = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authorization,
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "wechat-liquor-backend/1.0"
      },
      body: rawBody
    });
    const data = await httpResponse.json().catch(() => ({}));
    if (!httpResponse.ok) {
      return {
        ok: false,
        code: "WECHAT_REFUND_REQUEST_FAILED",
        message: `微信退款请求失败(${httpResponse.status})`,
        providerStatus: httpResponse.status,
        providerResponse: data
      };
    }
    const accepted = {
      ...request,
      accepted: true,
      provider: "WECHAT_V3",
      providerResponse: data
    };
    refundRequestsByRefundId.set(request.refundId, accepted);
    schedulePersist();
    return { ok: true, request: accepted };
  } catch (_err) {
    return {
      ok: false,
      code: "WECHAT_REFUND_NETWORK_ERROR",
      message: "微信退款请求网络异常"
    };
  }
}

function mapRefundProviderStatus(statusRaw) {
  const status = String(statusRaw || "").toUpperCase();
  if (status === "SUCCESS") {
    return { final: true, success: true, status };
  }
  if (status === "CLOSED" || status === "ABNORMAL") {
    return { final: true, success: false, status };
  }
  return { final: false, success: null, status: status || "PROCESSING" };
}

export async function queryWechatRefundStatus(refundId) {
  const request = refundRequestsByRefundId.get(String(refundId || "")) || {
    refundId: String(refundId || ""),
    mode: WECHAT_REFUND_MODE
  };
  if (!request.refundId) {
    return { ok: false, code: "REFUND_REQUEST_NOT_FOUND", message: "退款请求不存在" };
  }

  const callback = refundCallbacksByRefundId.get(request.refundId);
  if (WECHAT_REFUND_MODE !== "V3") {
    if (callback) {
      return {
        ok: true,
        request,
        providerStatus: callback.success ? "SUCCESS" : "CLOSED",
        final: true,
        success: callback.success,
        channelRefundNo: callback.channelRefundNo,
        failReason: callback.failReason
      };
    }
    return {
      ok: true,
      request,
      providerStatus: "PROCESSING",
      final: false,
      success: null,
      channelRefundNo: "",
      failReason: ""
    };
  }

  const pathname = `/v3/refund/domestic/refunds/${encodeURIComponent(request.refundId)}`;
  const url = `${WECHATPAY_API_BASE}${pathname}`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomUUID().replaceAll("-", "");
  const authorization = buildWechatV3Authorization({
    method: "GET",
    pathname,
    timestamp,
    nonce,
    body: ""
  });
  try {
    const httpResponse = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: authorization,
        Accept: "application/json",
        "User-Agent": "wechat-liquor-backend/1.0"
      }
    });
    const data = await httpResponse.json().catch(() => ({}));
    if (!httpResponse.ok) {
      return {
        ok: false,
        code: "WECHAT_REFUND_QUERY_FAILED",
        message: `微信退款查询失败(${httpResponse.status})`,
        providerStatus: httpResponse.status,
        providerResponse: data
      };
    }
    const mapped = mapRefundProviderStatus(data?.status);
    return {
      ok: true,
      request,
      providerStatus: mapped.status,
      final: mapped.final,
      success: mapped.success,
      channelRefundNo: String(data?.refund_id || ""),
      failReason: String(data?.user_received_account || data?.fail_reason || ""),
      providerResponse: data
    };
  } catch (_err) {
    return {
      ok: false,
      code: "WECHAT_REFUND_QUERY_NETWORK_ERROR",
      message: "微信退款查询网络异常"
    };
  }
}

export function registerWechatRefundCallback({
  refundId,
  success,
  channelRefundNo = "",
  failReason = ""
}) {
  const request = refundRequestsByRefundId.get(refundId);
  if (!request) {
    return {
      ok: false,
      code: "REFUND_REQUEST_NOT_FOUND",
      message: "退款请求不存在"
    };
  }
  const normalizedSuccess = Boolean(success);
  const existing = refundCallbacksByRefundId.get(refundId);
  if (existing) {
    if (existing.success !== normalizedSuccess) {
      return {
        ok: false,
        code: "REFUND_CALLBACK_CONFLICT",
        message: "退款回调结果冲突"
      };
    }
    return {
      ok: true,
      duplicate: true,
      request,
      callback: existing
    };
  }

  const callback = {
    refundId,
    success: normalizedSuccess,
    channelRefundNo: String(channelRefundNo || ""),
    failReason: String(failReason || ""),
    callbackAt: Date.now()
  };
  refundCallbacksByRefundId.set(refundId, callback);
  schedulePersist();
  return {
    ok: true,
    duplicate: false,
    request,
    callback
  };
}

// V3 验签（gateway 暴露的薄包装，让 service 是统一入口）
export { verifyWechatPayV3Signature, verifyWechatPaySerial };

export function getWechatRefundMode() {
  return WECHAT_REFUND_MODE;
}
