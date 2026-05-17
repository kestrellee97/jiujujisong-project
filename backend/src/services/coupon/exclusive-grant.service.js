// V2 重构 M3 Round D.3a：coupon 域临时占位
// M3 把 server.js 中 issueMemberReward / 会员调点链路里"按等级发放专属券"逻辑抽出。
// doc §九 字面禁"动 coupon"，本占位等同 C.2 risk/marketing/dispatch 占位的"物理迁移而非业务改动"惯例。
// M5/M6 coupon 域深化时在本 service 内重组（或合并到 coupon.js）。
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L285-306 EXCLUSIVE_COUPON_DEFS（私有 const）
//   - server.js L826-848 ensureCouponTemplate（私有，仅 grantExclusiveCouponsForUser 调用）
//   - server.js L850-885 grantExclusiveCouponsForUser

import { claimCouponForUser, upsertCoupon } from "./coupon.service.js";
import { DELIVERY_DELAY_COMPENSATION_COUPON_CODE } from "../../config/constants.js";

const EXCLUSIVE_COUPON_DEFS = {
  SILVER5: {
    name: "白银会员立减券",
    discountAmount: 5,
    minSpendAmount: 39
  },
  GOLD10: {
    name: "黄金会员立减券",
    discountAmount: 10,
    minSpendAmount: 69
  },
  PLAT20: {
    name: "铂金会员立减券",
    discountAmount: 20,
    minSpendAmount: 109
  },
  [DELIVERY_DELAY_COMPENSATION_COUPON_CODE]: {
    name: "延迟送达补偿券",
    discountAmount: 8,
    minSpendAmount: 49
  }
};

function ensureCouponTemplate(couponCode) {
  const normalizedCode = String(couponCode || "")
    .trim()
    .toUpperCase();
  const def = EXCLUSIVE_COUPON_DEFS[normalizedCode];
  if (!normalizedCode || !def) {
    return { ok: false, code: "COUPON_TEMPLATE_NOT_FOUND" };
  }
  const nowTs = Date.now();
  return upsertCoupon({
    couponCode: normalizedCode,
    name: def.name,
    discountAmount: Number(def.discountAmount || 0),
    minSpendAmount: Number(def.minSpendAmount || 0),
    perUserLimit: 1,
    totalLimit: 0,
    claimRequired: true,
    validFrom: nowTs - 3600 * 1000,
    validTo: nowTs + 180 * 24 * 3600 * 1000,
    status: "ACTIVE",
    remark: "SYSTEM_AUTO_TEMPLATE"
  });
}

export function grantExclusiveCouponsForUser(userId, couponCodes = []) {
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId || !Array.isArray(couponCodes) || couponCodes.length === 0) {
    return [];
  }
  const granted = [];
  const uniqueCodes = Array.from(
    new Set(
      couponCodes
        .map((code) =>
          String(code || "")
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    )
  );
  for (const code of uniqueCodes) {
    const template = ensureCouponTemplate(code);
    if (!template.ok) {
      continue;
    }
    const claim = claimCouponForUser({
      couponCode: code,
      userId: normalizedUserId
    });
    if (!claim.ok) {
      continue;
    }
    granted.push({
      couponCode: code,
      idempotent: Boolean(claim.idempotent)
    });
  }
  return granted;
}
