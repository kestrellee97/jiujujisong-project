// V2 重构 M6.1：marketing 新人礼
// 拆自 backend/src/marketing.js (M6.1)
// State：newUserGiftConfigMap + newUserGiftClaims (via marketing-store.js)

import {
  newUserGiftClaims,
  newUserGiftConfigMap,
  schedulePersist
} from "./marketing-store.js";

function now() {
  return Date.now();
}

function normalizeCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function toAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Number(num.toFixed(2));
}

function toBoolean(value, fallback = false) {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "yes") {
    return true;
  }
  if (normalized === "0" || normalized === "false" || normalized === "no") {
    return false;
  }
  return fallback;
}

function toTs(value, fallback) {
  const ts = Number(value);
  return Number.isFinite(ts) && ts > 0 ? Math.trunc(ts) : fallback;
}

const DEFAULT_NEW_USER_GIFT_CONFIG = {
  campaignId: "NEW_USER_GIFT_V1",
  enabled: true,
  couponCode: "NEW8",
  couponName: "新人立减券",
  discountAmount: 8,
  minSpendAmount: 39,
  validDays: 30,
  pointsReward: 0
};

export function getNewUserGiftConfig() {
  const current = newUserGiftConfigMap.get("default");
  return {
    ...DEFAULT_NEW_USER_GIFT_CONFIG,
    ...(current || {})
  };
}

export function updateNewUserGiftConfig(input = {}) {
  const existing = getNewUserGiftConfig();
  const next = {
    ...existing,
    campaignId: String(input.campaignId || existing.campaignId || "NEW_USER_GIFT_V1").trim() || "NEW_USER_GIFT_V1",
    enabled: toBoolean(input.enabled, existing.enabled),
    couponCode: normalizeCode(input.couponCode || existing.couponCode || "NEW8"),
    couponName: String(input.couponName || existing.couponName || "新人立减券").trim() || "新人立减券",
    discountAmount: toAmount(input.discountAmount ?? existing.discountAmount ?? 8),
    minSpendAmount: toAmount(input.minSpendAmount ?? existing.minSpendAmount ?? 39),
    validDays: Math.max(1, Math.min(365, Number(input.validDays ?? existing.validDays ?? 30))),
    pointsReward: Math.max(0, Math.trunc(Number(input.pointsReward ?? existing.pointsReward ?? 0))),
    updatedAt: now()
  };
  if (!next.couponCode || next.discountAmount <= 0) {
    return {
      ok: false,
      code: "INVALID_NEW_USER_GIFT_CONFIG",
      message: "新人礼配置不合法"
    };
  }
  newUserGiftConfigMap.set("default", next);
  schedulePersist();
  return {
    ok: true,
    config: next
  };
}

export function claimNewUserGift({
  userId,
  campaignId = ""
}) {
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId) {
    return {
      ok: false,
      code: "USER_REQUIRED",
      message: "缺少 userId"
    };
  }
  const config = getNewUserGiftConfig();
  if (!config.enabled) {
    return {
      ok: false,
      code: "NEW_USER_GIFT_DISABLED",
      message: "新人礼活动未开启"
    };
  }
  const resolvedCampaignId = String(campaignId || config.campaignId || "").trim() || config.campaignId;
  const key = `${normalizedUserId}::${resolvedCampaignId}`;
  const existing = newUserGiftClaims.get(key);
  if (existing) {
    return {
      ok: true,
      idempotent: true,
      claim: existing,
      config
    };
  }
  const claim = {
    claimId: `nug_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    campaignId: resolvedCampaignId,
    userId: normalizedUserId,
    claimedAt: now()
  };
  newUserGiftClaims.set(key, claim);
  schedulePersist();
  return {
    ok: true,
    idempotent: false,
    claim,
    config
  };
}

