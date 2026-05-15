// V2 重构 M3 Round B.2：微信支付 V3 协议层
// 来源：原 payment.js 中的 V3 签名/验签代码段
// 职责：纯协议细节（HTTP Authorization header 生成、平台公钥验签、平台证书序列号校验）
// 不持有任何业务状态，调用方（service 层）传入数据，gateway 负责签名计算

import { createSign, createVerify } from "node:crypto";

const CALLBACK_SIGN_WINDOW_SECONDS = Number(
  process.env.WECHAT_CALLBACK_SIGN_WINDOW_SECONDS || 300
);
const WECHATPAY_PLATFORM_PUBLIC_KEY_PEM =
  process.env.WECHATPAY_PLATFORM_PUBLIC_KEY_PEM || "";
const WECHATPAY_PLATFORM_SERIAL = process.env.WECHATPAY_PLATFORM_SERIAL || "";
const WECHATPAY_PLATFORM_SERIALS = String(process.env.WECHATPAY_PLATFORM_SERIALS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
const WECHATPAY_MCH_ID = process.env.WECHATPAY_MCH_ID || "";
const WECHATPAY_MCH_SERIAL = process.env.WECHATPAY_MCH_SERIAL || "";
const WECHATPAY_MCH_PRIVATE_KEY_PEM = process.env.WECHATPAY_MCH_PRIVATE_KEY_PEM || "";

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

// 商户调用微信 V3 接口时构造的 Authorization 头
export function buildWechatV3Authorization({ method, pathname, timestamp, nonce, body }) {
  const message = `${method}\n${pathname}\n${timestamp}\n${nonce}\n${body}\n`;
  const signer = createSign("RSA-SHA256");
  signer.update(message);
  signer.end();
  const signature = signer.sign(WECHATPAY_MCH_PRIVATE_KEY_PEM).toString("base64");
  return `WECHATPAY2-SHA256-RSA2048 mchid="${WECHATPAY_MCH_ID}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${WECHATPAY_MCH_SERIAL}"`;
}

// 微信回调用平台公钥验签
export function verifyWechatPayV3Signature({ timestamp, nonce, signature, rawBody }) {
  const ts = Number(timestamp);
  if (!nonce || !signature || !Number.isFinite(ts)) {
    return { ok: false, code: "INVALID_V3_SIGNATURE_HEADERS", message: "V3 签名头不完整" };
  }
  if (!WECHATPAY_PLATFORM_PUBLIC_KEY_PEM) {
    return {
      ok: false,
      code: "MISSING_PLATFORM_PUBLIC_KEY",
      message: "未配置 WECHATPAY_PLATFORM_PUBLIC_KEY_PEM"
    };
  }
  if (Math.abs(nowSeconds() - ts) > CALLBACK_SIGN_WINDOW_SECONDS) {
    return { ok: false, code: "SIGNATURE_EXPIRED", message: "支付回调签名已过期" };
  }

  try {
    const message = `${ts}\n${nonce}\n${rawBody}\n`;
    const verifier = createVerify("RSA-SHA256");
    verifier.update(message);
    verifier.end();
    const passed = verifier.verify(
      WECHATPAY_PLATFORM_PUBLIC_KEY_PEM,
      Buffer.from(String(signature), "base64")
    );
    if (!passed) {
      return { ok: false, code: "INVALID_V3_SIGNATURE", message: "V3 签名验签失败" };
    }
    return { ok: true };
  } catch (_err) {
    return { ok: false, code: "INVALID_V3_SIGNATURE", message: "V3 签名验签失败" };
  }
}

// 平台证书序列号校验（支持轮换：多序列号并存）
export function verifyWechatPaySerial(serial) {
  const acceptedSerials =
    WECHATPAY_PLATFORM_SERIALS.length > 0
      ? WECHATPAY_PLATFORM_SERIALS
      : WECHATPAY_PLATFORM_SERIAL
        ? [WECHATPAY_PLATFORM_SERIAL]
        : [];
  if (acceptedSerials.length === 0) {
    return { ok: true };
  }
  if (!serial) {
    return { ok: false, code: "MISSING_WECHATPAY_SERIAL", message: "缺少 Wechatpay-Serial" };
  }
  if (!acceptedSerials.includes(String(serial))) {
    return { ok: false, code: "INVALID_WECHATPAY_SERIAL", message: "平台证书序列号不匹配" };
  }
  return { ok: true };
}

// V3 退款请求所需配置是否完备（service 层在切到 V3 模式前调用）
export function getV3MerchantConfigStatus() {
  return {
    ok: Boolean(WECHATPAY_MCH_ID && WECHATPAY_MCH_SERIAL && WECHATPAY_MCH_PRIVATE_KEY_PEM)
  };
}
