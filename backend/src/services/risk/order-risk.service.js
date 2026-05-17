// V2 重构 M3 Round C.2：risk 域临时占位
// M3 把 server.js 中下单链路的 risk helper 物理放到 services/risk/ —— M5/M7 在本 service 内深化，
// 不再从 server.js 抢救。
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L1280-1286 hitBlockedAddressKeyword
//   - server.js L1339-1381 evaluateRiskForOrderRequest

import { ADDRESS_BLOCKED_KEYWORDS } from "../../config/constants.js";
import { evaluateOrderRisk } from "./risk-control.service.js";

export function hitBlockedAddressKeyword(addressText = "") {
  const text = String(addressText || "").trim();
  if (!text) {
    return "";
  }
  return ADDRESS_BLOCKED_KEYWORDS.find((kw) => text.includes(kw)) || "";
}

export function evaluateRiskForOrderRequest({
  userId,
  warehouse,
  userAgeConfirmed,
  userAge = 0,
  realNameVerified = false,
  deviceFingerprint = ""
}) {
  if (!userAgeConfirmed) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "AGE_CONFIRM_REQUIRED",
        message: "请先确认已满 18 周岁"
      }
    };
  }
  const risk = evaluateOrderRisk({
    userId,
    deviceFingerprint,
    realNameVerified,
    userAge,
    city: warehouse?.city || "",
    currentHour: new Date().getHours()
  });
  if (!risk.allowed) {
    return {
      ok: false,
      httpStatus: 403,
      error: {
        code: risk.code || "RISK_BLOCKED",
        message: risk.message || "订单触发风控限制",
        riskScore: risk.riskScore,
        riskTags: risk.tags || []
      }
    };
  }
  return {
    ok: true,
    risk
  };
}
