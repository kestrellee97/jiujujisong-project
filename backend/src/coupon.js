import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const coupons = new Map(loadStateEntries("coupons"));
const couponUsagesByOrderId = new Map(loadStateEntries("couponUsagesByOrderId"));
const couponClaimsByUserCode = new Map(loadStateEntries("couponClaimsByUserCode"));

let persistTimer = null;

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      coupons: Array.from(coupons.entries()),
      couponUsagesByOrderId: Array.from(couponUsagesByOrderId.entries()),
      couponClaimsByUserCode: Array.from(couponClaimsByUserCode.entries())
    });
  }, 120);
}

function now() {
  return Date.now();
}

function toAmount(num) {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function normalizeCouponCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase();
}

function normalizeStatus(status) {
  const value = String(status || "")
    .trim()
    .toUpperCase();
  return value === "INACTIVE" ? "INACTIVE" : "ACTIVE";
}

function safeTs(input, fallback) {
  const value = Number(input);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function countUsedByCoupon(couponCode) {
  let count = 0;
  for (const usage of couponUsagesByOrderId.values()) {
    if (usage.couponCode === couponCode && usage.status === "USED") {
      count += 1;
    }
  }
  return count;
}

function countUsedByCouponAndUser(couponCode, userId) {
  let count = 0;
  for (const usage of couponUsagesByOrderId.values()) {
    if (usage.couponCode === couponCode && usage.userId === userId && usage.status === "USED") {
      count += 1;
    }
  }
  return count;
}

function claimKey(userId, couponCode) {
  return `${String(userId || "").trim()}::${String(couponCode || "").trim().toUpperCase()}`;
}

function getClaimRecord(userId, couponCode) {
  return couponClaimsByUserCode.get(claimKey(userId, couponCode)) || null;
}

function buildCouponView(coupon) {
  const usedCount = countUsedByCoupon(coupon.couponCode);
  return {
    ...coupon,
    usedCount,
    availableCount:
      coupon.totalLimit > 0 ? Math.max(0, Number(coupon.totalLimit || 0) - usedCount) : -1
  };
}

export function listCoupons({ status = "", limit = 200 } = {}) {
  const normalizedStatus = String(status || "")
    .trim()
    .toUpperCase();
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(coupons.values())
    .filter((item) => (!normalizedStatus ? true : item.status === normalizedStatus))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max)
    .map(buildCouponView);
}

export function upsertCoupon(input = {}) {
  const couponCode = normalizeCouponCode(input.couponCode || input.code);
  if (!couponCode) {
    return {
      ok: false,
      code: "INVALID_COUPON_CODE",
      message: "couponCode 不能为空"
    };
  }
  const existing = coupons.get(couponCode);
  const currentTs = now();
  const validFrom = safeTs(input.validFrom, existing?.validFrom || currentTs);
  const validTo = safeTs(input.validTo, existing?.validTo || currentTs + 30 * 24 * 3600 * 1000);
  if (validTo <= validFrom) {
    return {
      ok: false,
      code: "INVALID_COUPON_TIME_RANGE",
      message: "validTo 必须晚于 validFrom"
    };
  }

  const next = {
    couponCode,
    name: String(input.name || existing?.name || couponCode).trim() || couponCode,
    status: normalizeStatus(input.status || existing?.status || "ACTIVE"),
    discountType: "FIXED",
    discountAmount: toAmount(input.discountAmount ?? existing?.discountAmount ?? 0),
    minSpendAmount: toAmount(input.minSpendAmount ?? existing?.minSpendAmount ?? 0),
    perUserLimit: Math.max(1, Number(input.perUserLimit ?? existing?.perUserLimit ?? 1)),
    claimRequired: Boolean(input.claimRequired ?? existing?.claimRequired ?? false),
    totalLimit: Math.max(0, Number(input.totalLimit ?? existing?.totalLimit ?? 0)),
    validFrom,
    validTo,
    updatedAt: currentTs,
    createdAt: Number(existing?.createdAt || currentTs),
    remark: String(input.remark || existing?.remark || "")
  };
  if (next.discountAmount <= 0) {
    return {
      ok: false,
      code: "INVALID_COUPON_DISCOUNT",
      message: "discountAmount 必须大于 0"
    };
  }

  coupons.set(couponCode, next);
  schedulePersist();
  return {
    ok: true,
    coupon: buildCouponView(next)
  };
}

export function quoteCouponDiscount({ couponCode, userId, amount }) {
  const normalizedCode = normalizeCouponCode(couponCode);
  if (!normalizedCode) {
    return { ok: true, applied: false, discountAmount: 0, reason: "NO_COUPON" };
  }
  const coupon = coupons.get(normalizedCode);
  if (!coupon) {
    return {
      ok: false,
      code: "COUPON_NOT_FOUND",
      message: "优惠券不存在"
    };
  }
  if (coupon.status !== "ACTIVE") {
    return {
      ok: false,
      code: "COUPON_INACTIVE",
      message: "优惠券已停用"
    };
  }
  const currentTs = now();
  if (currentTs < Number(coupon.validFrom || 0) || currentTs > Number(coupon.validTo || 0)) {
    return {
      ok: false,
      code: "COUPON_EXPIRED",
      message: "优惠券不在有效期内"
    };
  }
  const orderAmount = toAmount(amount);
  if (orderAmount < Number(coupon.minSpendAmount || 0)) {
    return {
      ok: false,
      code: "COUPON_MIN_SPEND_NOT_MET",
      message: `订单金额未达到满减门槛 ${coupon.minSpendAmount}`
    };
  }
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId) {
    return {
      ok: false,
      code: "COUPON_USER_REQUIRED",
      message: "缺少用户标识，无法使用优惠券"
    };
  }
  if (coupon.claimRequired) {
    const claim = getClaimRecord(normalizedUserId, normalizedCode);
    if (!claim || claim.status !== "CLAIMED") {
      return {
        ok: false,
        code: "COUPON_NOT_CLAIMED",
        message: "该优惠券需先领取后使用"
      };
    }
  }
  const userUsedCount = countUsedByCouponAndUser(normalizedCode, normalizedUserId);
  if (userUsedCount >= Number(coupon.perUserLimit || 1)) {
    return {
      ok: false,
      code: "COUPON_USER_LIMIT_REACHED",
      message: "该优惠券已达用户可用次数上限"
    };
  }
  if (Number(coupon.totalLimit || 0) > 0) {
    const usedCount = countUsedByCoupon(normalizedCode);
    if (usedCount >= Number(coupon.totalLimit || 0)) {
      return {
        ok: false,
        code: "COUPON_OUT_OF_STOCK",
        message: "优惠券已领完"
      };
    }
  }
  const discountAmount = Math.min(orderAmount, toAmount(coupon.discountAmount));
  return {
    ok: true,
    applied: discountAmount > 0,
    discountAmount,
    coupon: buildCouponView(coupon)
  };
}

export function claimCouponForUser({ couponCode, userId }) {
  const normalizedCode = normalizeCouponCode(couponCode);
  if (!normalizedCode) {
    return {
      ok: false,
      code: "INVALID_COUPON_CODE",
      message: "couponCode 不能为空"
    };
  }
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId) {
    return {
      ok: false,
      code: "COUPON_USER_REQUIRED",
      message: "缺少用户标识，无法领取优惠券"
    };
  }
  const coupon = coupons.get(normalizedCode);
  if (!coupon) {
    return {
      ok: false,
      code: "COUPON_NOT_FOUND",
      message: "优惠券不存在"
    };
  }
  if (coupon.status !== "ACTIVE") {
    return {
      ok: false,
      code: "COUPON_INACTIVE",
      message: "优惠券已停用"
    };
  }
  const currentTs = now();
  if (currentTs < Number(coupon.validFrom || 0) || currentTs > Number(coupon.validTo || 0)) {
    return {
      ok: false,
      code: "COUPON_EXPIRED",
      message: "优惠券不在有效期内"
    };
  }
  if (Number(coupon.totalLimit || 0) > 0) {
    const usedCount = countUsedByCoupon(normalizedCode);
    if (usedCount >= Number(coupon.totalLimit || 0)) {
      return {
        ok: false,
        code: "COUPON_OUT_OF_STOCK",
        message: "优惠券已领完"
      };
    }
  }
  const key = claimKey(normalizedUserId, normalizedCode);
  const existing = couponClaimsByUserCode.get(key);
  if (existing && existing.status === "CLAIMED") {
    return {
      ok: true,
      claimed: true,
      idempotent: true,
      claim: existing
    };
  }
  const claim = {
    userId: normalizedUserId,
    couponCode: normalizedCode,
    status: "CLAIMED",
    claimedAt: currentTs,
    updatedAt: currentTs
  };
  couponClaimsByUserCode.set(key, claim);
  schedulePersist();
  return {
    ok: true,
    claimed: true,
    idempotent: false,
    claim
  };
}

export function listUserCoupons({ userId = "" } = {}) {
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId) {
    return [];
  }
  const result = [];
  for (const claim of couponClaimsByUserCode.values()) {
    if (claim.userId !== normalizedUserId || claim.status !== "CLAIMED") {
      continue;
    }
    const coupon = coupons.get(claim.couponCode);
    if (!coupon) {
      continue;
    }
    const quote = quoteCouponDiscount({
      couponCode: claim.couponCode,
      userId: normalizedUserId,
      amount: Number(coupon.minSpendAmount || 0) + 0.01
    });
    result.push({
      claim,
      coupon: buildCouponView(coupon),
      currentlyUsable: Boolean(quote.ok)
    });
  }
  return result.sort((a, b) => Number(b.claim.claimedAt || 0) - Number(a.claim.claimedAt || 0));
}

export function consumeCouponForOrder({ couponCode, userId, orderId, amount }) {
  const normalizedOrderId = String(orderId || "").trim();
  if (!normalizedOrderId) {
    return {
      ok: false,
      code: "ORDER_ID_REQUIRED",
      message: "缺少 orderId"
    };
  }
  const existing = couponUsagesByOrderId.get(normalizedOrderId);
  if (existing && existing.status === "USED") {
    return {
      ok: true,
      applied: true,
      idempotent: true,
      usage: existing
    };
  }
  const quoted = quoteCouponDiscount({ couponCode, userId, amount });
  if (!quoted.ok) {
    return quoted;
  }
  if (!quoted.applied) {
    return {
      ok: true,
      applied: false,
      discountAmount: 0
    };
  }
  const usage = {
    orderId: normalizedOrderId,
    couponCode: normalizeCouponCode(couponCode),
    userId: String(userId || "").trim(),
    status: "USED",
    discountAmount: toAmount(quoted.discountAmount || 0),
    usedAt: now(),
    releasedAt: 0,
    releaseReason: ""
  };
  couponUsagesByOrderId.set(normalizedOrderId, usage);
  const claim = getClaimRecord(usage.userId, usage.couponCode);
  if (claim && claim.status === "CLAIMED") {
    claim.lastUsedAt = now();
    claim.updatedAt = now();
    couponClaimsByUserCode.set(claimKey(usage.userId, usage.couponCode), claim);
  }
  schedulePersist();
  return {
    ok: true,
    applied: true,
    idempotent: false,
    usage
  };
}

export function releaseCouponForOrder(orderId, reason = "ORDER_CANCELLED") {
  const normalizedOrderId = String(orderId || "").trim();
  if (!normalizedOrderId) {
    return { ok: false, code: "ORDER_ID_REQUIRED", message: "缺少 orderId" };
  }
  const usage = couponUsagesByOrderId.get(normalizedOrderId);
  if (!usage || usage.status !== "USED") {
    return { ok: true, released: false };
  }
  usage.status = "RELEASED";
  usage.releasedAt = now();
  usage.releaseReason = String(reason || "ORDER_CANCELLED");
  couponUsagesByOrderId.set(normalizedOrderId, usage);
  schedulePersist();
  return { ok: true, released: true, usage };
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    coupons: Array.from(coupons.entries()),
    couponUsagesByOrderId: Array.from(couponUsagesByOrderId.entries()),
    couponClaimsByUserCode: Array.from(couponClaimsByUserCode.entries())
  });
});
