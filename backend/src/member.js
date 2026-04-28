import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const members = new Map(loadStateEntries("members"));
const memberPointsLedger = new Map(loadStateEntries("memberPointsLedger"));
const memberOrderStatsByOrderId = new Map(loadStateEntries("memberOrderStatsByOrderId"));
const MEMBER_LEVELS = [
  {
    code: "BRONZE",
    thresholdPoints: 0,
    benefits: {
      deliveryPriority: 0,
      deliveryPriorityText: "标准出单",
      exclusiveCouponCodes: []
    }
  },
  {
    code: "SILVER",
    thresholdPoints: 800,
    benefits: {
      deliveryPriority: 1,
      deliveryPriorityText: "高峰期优先出单",
      exclusiveCouponCodes: ["SILVER5"]
    }
  },
  {
    code: "GOLD",
    thresholdPoints: 2000,
    benefits: {
      deliveryPriority: 2,
      deliveryPriorityText: "骑手派单优先",
      exclusiveCouponCodes: ["GOLD10", "SILVER5"]
    }
  },
  {
    code: "PLATINUM",
    thresholdPoints: 5000,
    benefits: {
      deliveryPriority: 3,
      deliveryPriorityText: "最高优先级出单",
      exclusiveCouponCodes: ["PLAT20", "GOLD10", "SILVER5"]
    }
  }
];

let persistTimer = null;

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      members: Array.from(members.entries()),
      memberPointsLedger: Array.from(memberPointsLedger.entries()),
      memberOrderStatsByOrderId: Array.from(memberOrderStatsByOrderId.entries())
    });
  }, 120);
}

function now() {
  return Date.now();
}

function normalizeUserId(userId) {
  return String(userId || "").trim();
}

function toAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Number(num.toFixed(2));
}

function buildMemberLevel(points) {
  const score = Number(points || 0);
  if (score >= 5000) {
    return "PLATINUM";
  }
  if (score >= 2000) {
    return "GOLD";
  }
  if (score >= 800) {
    return "SILVER";
  }
  return "BRONZE";
}

function getLevelRule(levelCode) {
  const normalized = String(levelCode || "").trim().toUpperCase();
  return MEMBER_LEVELS.find((item) => item.code === normalized) || MEMBER_LEVELS[0];
}

function getNextLevelRule(points) {
  const score = Math.max(0, Number(points || 0));
  for (const rule of MEMBER_LEVELS) {
    if (rule.thresholdPoints > score) {
      return rule;
    }
  }
  return null;
}

function ensureMember(userId) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return null;
  }
  const existing = members.get(normalizedUserId);
  if (existing) {
    return existing;
  }
  const createdAt = now();
  const profile = {
    userId: normalizedUserId,
    level: "BRONZE",
    points: 0,
    totalEarnedPoints: 0,
    totalSpentAmount: 0,
    totalOrderCount: 0,
    lastOrderAt: 0,
    createdAt,
    updatedAt: createdAt
  };
  members.set(normalizedUserId, profile);
  schedulePersist();
  return profile;
}

function nextLedgerId() {
  return `mp_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

export function getMemberProfile(userId) {
  const profile = ensureMember(userId);
  if (!profile) {
    return null;
  }
  return { ...profile };
}

export function getMemberBenefitsSnapshot(userId) {
  const profile = getMemberProfile(userId);
  if (!profile) {
    return null;
  }
  const currentRule = getLevelRule(profile.level);
  const nextRule = getNextLevelRule(profile.points);
  const pointsToNextLevel = nextRule
    ? Math.max(0, Number(nextRule.thresholdPoints || 0) - Number(profile.points || 0))
    : 0;
  return {
    profile,
    currentLevel: currentRule.code,
    benefits: {
      ...currentRule.benefits
    },
    nextLevel: nextRule
      ? {
          level: nextRule.code,
          thresholdPoints: nextRule.thresholdPoints,
          pointsToNextLevel
        }
      : null
  };
}

export function getMemberDispatchPriority(userId) {
  const profile = getMemberProfile(userId);
  if (!profile) {
    return 0;
  }
  const rule = getLevelRule(profile.level);
  return Math.max(0, Number(rule?.benefits?.deliveryPriority || 0));
}

export function listMemberPointsLedger({ userId, limit = 20 } = {}) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return [];
  }
  const max = Math.max(1, Math.min(200, Number(limit || 20)));
  return Array.from(memberPointsLedger.values())
    .filter((item) => item.userId === normalizedUserId)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

export function adjustMemberPoints({
  userId,
  delta = 0,
  reason = "",
  sourceType = "",
  sourceId = "",
  operator = "system",
  allowNegative = false
}) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return {
      ok: false,
      code: "MEMBER_USER_REQUIRED",
      message: "缺少 userId"
    };
  }
  const pointsDelta = Math.trunc(Number(delta || 0));
  if (!Number.isFinite(pointsDelta) || pointsDelta === 0) {
    return {
      ok: false,
      code: "INVALID_POINTS_DELTA",
      message: "积分变更值必须为非 0 整数"
    };
  }
  const profile = ensureMember(normalizedUserId);
  const before = Number(profile.points || 0);
  const after = before + pointsDelta;
  if (!allowNegative && after < 0) {
    return {
      ok: false,
      code: "MEMBER_POINTS_NOT_ENOUGH",
      message: "会员积分不足"
    };
  }

  profile.points = Math.max(0, after);
  if (pointsDelta > 0) {
    profile.totalEarnedPoints = Number(profile.totalEarnedPoints || 0) + pointsDelta;
  }
  profile.level = buildMemberLevel(profile.points);
  profile.updatedAt = now();
  members.set(normalizedUserId, profile);

  const entry = {
    ledgerId: nextLedgerId(),
    userId: normalizedUserId,
    delta: pointsDelta,
    balanceBefore: before,
    balanceAfter: profile.points,
    reason: String(reason || "").trim() || "POINTS_ADJUST",
    sourceType: String(sourceType || "").trim(),
    sourceId: String(sourceId || "").trim(),
    operator: String(operator || "system").trim() || "system",
    createdAt: now()
  };
  memberPointsLedger.set(entry.ledgerId, entry);
  schedulePersist();

  return {
    ok: true,
    profile: { ...profile },
    ledger: entry
  };
}

export function recordMemberOrderCompletion({
  userId,
  orderId,
  amount = 0,
  completedAt = 0
}) {
  const normalizedUserId = normalizeUserId(userId);
  const normalizedOrderId = String(orderId || "").trim();
  if (!normalizedUserId || !normalizedOrderId) {
    return {
      ok: false,
      code: "INVALID_MEMBER_ORDER_RECORD",
      message: "缺少 userId 或 orderId"
    };
  }
  const existing = memberOrderStatsByOrderId.get(normalizedOrderId);
  if (existing) {
    return {
      ok: true,
      idempotent: true,
      profile: getMemberProfile(normalizedUserId)
    };
  }

  const profile = ensureMember(normalizedUserId);
  profile.totalOrderCount = Number(profile.totalOrderCount || 0) + 1;
  profile.totalSpentAmount = Number((Number(profile.totalSpentAmount || 0) + toAmount(amount)).toFixed(2));
  profile.lastOrderAt = Number(completedAt || now());
  profile.updatedAt = now();
  profile.level = buildMemberLevel(profile.points);
  members.set(normalizedUserId, profile);

  memberOrderStatsByOrderId.set(normalizedOrderId, {
    orderId: normalizedOrderId,
    userId: normalizedUserId,
    amount: toAmount(amount),
    completedAt: profile.lastOrderAt
  });
  schedulePersist();

  return {
    ok: true,
    idempotent: false,
    profile: { ...profile }
  };
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    members: Array.from(members.entries()),
    memberPointsLedger: Array.from(memberPointsLedger.entries()),
    memberOrderStatsByOrderId: Array.from(memberOrderStatsByOrderId.entries())
  });
});
