// V2 重构 M2 Round A：微信开放平台安全配置自检
// 来源：原 server.js 595-662（decodeBase64Safe + analyzeWechatOpenApiSecurityStatus）
// 用途：/health 接口与启动日志展示 AES-256 / RSA 公钥配置就绪状态

import { existsSync, readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import {
  WECHAT_OPEN_API_AES_KEY,
  WECHAT_OPEN_API_AES_KEY_ID,
  WECHAT_OPEN_API_PUBLIC_KEY_PATH,
  WECHAT_OPEN_API_PUBLIC_KEY_PEM,
  WECHAT_OPEN_API_RSA_KEY_ID
} from "../config/constants.js";

function decodeBase64Safe(value = "") {
  try {
    const buf = Buffer.from(String(value || ""), "base64");
    if (!buf || buf.length === 0) {
      return { ok: false, bytes: 0 };
    }
    return { ok: true, bytes: buf.length };
  } catch (_err) {
    return { ok: false, bytes: 0 };
  }
}

export function analyzeWechatOpenApiSecurityStatus() {
  const aesDecoded = decodeBase64Safe(WECHAT_OPEN_API_AES_KEY);
  const aesPatternOk = /^[A-Za-z0-9+/=]+$/.test(WECHAT_OPEN_API_AES_KEY);
  const aesLengthOk = WECHAT_OPEN_API_AES_KEY.length === 44 && aesDecoded.bytes === 32;

  const resolvedPemPath = resolvePath(process.cwd(), WECHAT_OPEN_API_PUBLIC_KEY_PATH || "");
  const pemFromEnv = WECHAT_OPEN_API_PUBLIC_KEY_PEM;
  const pemExists = existsSync(resolvedPemPath);
  let pemText = pemFromEnv;
  if (!pemText && pemExists) {
    try {
      pemText = String(readFileSync(resolvedPemPath, "utf8") || "");
    } catch (_err) {
      pemText = "";
    }
  }
  // Support PEM passed as escaped one-line env var, e.g. "-----BEGIN...-----\n....\n-----END...-----"
  const normalizedPemText = String(pemText || "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .trim();
  const pemHasBegin = normalizedPemText.includes("-----BEGIN PUBLIC KEY-----");
  const pemHasEnd = normalizedPemText.includes("-----END PUBLIC KEY-----");
  const pemBody = normalizedPemText
    .replace("-----BEGIN PUBLIC KEY-----", "")
    .replace("-----END PUBLIC KEY-----", "")
    .replace(/\s+/g, "");
  const pemBodyPatternOk = pemBody.length > 0 && /^[A-Za-z0-9+/=]+$/.test(pemBody);
  const pemValid = pemHasBegin && pemHasEnd && pemBodyPatternOk;

  return {
    provider: "WECHAT_OPEN_API_SECURITY",
    aes256: {
      keyIdConfigured: WECHAT_OPEN_API_AES_KEY_ID.length > 0,
      configured: WECHAT_OPEN_API_AES_KEY.length > 0,
      patternOk: aesPatternOk,
      base64Decoded: aesDecoded.ok,
      decodedBytes: aesDecoded.bytes,
      lengthOk: aesLengthOk
    },
    rsaPublicKey: {
      keyIdConfigured: WECHAT_OPEN_API_RSA_KEY_ID.length > 0,
      pathConfigured: WECHAT_OPEN_API_PUBLIC_KEY_PATH.length > 0,
      providedBy: pemFromEnv ? "env" : "file",
      path: WECHAT_OPEN_API_PUBLIC_KEY_PATH,
      fileExists: pemExists,
      pemValid
    },
    ready:
      WECHAT_OPEN_API_AES_KEY_ID.length > 0 &&
      WECHAT_OPEN_API_RSA_KEY_ID.length > 0 &&
      aesLengthOk &&
      pemValid
  };
}
