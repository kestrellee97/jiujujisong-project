// V2 重构 M6.1：marketing 满减规则
// 拆自 backend/src/marketing.js (M6.1)
// State：fullReductionRules (via marketing-store.js)

import { fullReductionRules, schedulePersist } from "./marketing-store.js";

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

function toRuleView(rule) {
  return {
    ...rule,
    activeNow:
      rule.status === "ACTIVE" &&
      Number(rule.startAt || 0) <= now() &&
      Number(rule.endAt || 0) >= now()
  };
}

export function upsertFullReductionRule(input = {}) {
  const ruleId = String(input.ruleId || "")
    .trim();
  if (!ruleId) {
    return {
      ok: false,
      code: "INVALID_MARKETING_RULE_ID",
      message: "ruleId 不能为空"
    };
  }
  const existing = fullReductionRules.get(ruleId);
  const currentTs = now();
  const startAt = toTs(input.startAt, existing?.startAt || currentTs - 1000);
  const endAt = toTs(input.endAt, existing?.endAt || currentTs + 30 * 24 * 3600 * 1000);
  if (endAt <= startAt) {
    return {
      ok: false,
      code: "INVALID_MARKETING_RULE_TIME_RANGE",
      message: "endAt 必须大于 startAt"
    };
  }
  const minSpendAmount = toAmount(input.minSpendAmount ?? existing?.minSpendAmount);
  const discountAmount = toAmount(input.discountAmount ?? existing?.discountAmount);
  if (minSpendAmount <= 0 || discountAmount <= 0) {
    return {
      ok: false,
      code: "INVALID_MARKETING_RULE_AMOUNT",
      message: "minSpendAmount/discountAmount 必须大于 0"
    };
  }
  const next = {
    ruleId,
    name: String(input.name || existing?.name || ruleId).trim() || ruleId,
    status: normalizeCode(input.status || existing?.status || "ACTIVE") === "INACTIVE"
      ? "INACTIVE"
      : "ACTIVE",
    city: String(input.city || existing?.city || "").trim(),
    warehouseId: String(input.warehouseId || existing?.warehouseId || "").trim(),
    minSpendAmount,
    discountAmount,
    stackableWithCoupon: toBoolean(input.stackableWithCoupon, existing?.stackableWithCoupon ?? true),
    startAt,
    endAt,
    createdAt: Number(existing?.createdAt || currentTs),
    updatedAt: currentTs
  };
  fullReductionRules.set(ruleId, next);
  schedulePersist();
  return {
    ok: true,
    rule: toRuleView(next)
  };
}

export function listFullReductionRules({ status = "", city = "", warehouseId = "", limit = 200 } = {}) {
  const normalizedStatus = normalizeCode(status);
  const normalizedCity = String(city || "").trim();
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(fullReductionRules.values())
    .filter((rule) => (!normalizedStatus ? true : rule.status === normalizedStatus))
    .filter((rule) => (!normalizedCity ? true : rule.city === normalizedCity))
    .filter((rule) => (!normalizedWarehouseId ? true : rule.warehouseId === normalizedWarehouseId))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max)
    .map(toRuleView);
}

export function resolveBestFullReductionRule({
  amount = 0,
  city = "",
  warehouseId = "",
  at = 0
} = {}) {
  const total = toAmount(amount);
  if (total <= 0) {
    return null;
  }
  const nowTs = toTs(at, now());
  const normalizedCity = String(city || "").trim();
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const candidates = [];
  for (const rule of fullReductionRules.values()) {
    if (rule.status !== "ACTIVE") {
      continue;
    }
    if (Number(rule.startAt || 0) > nowTs || Number(rule.endAt || 0) < nowTs) {
      continue;
    }
    if (rule.city && rule.city !== normalizedCity) {
      continue;
    }
    if (rule.warehouseId && rule.warehouseId !== normalizedWarehouseId) {
      continue;
    }
    if (total < Number(rule.minSpendAmount || 0)) {
      continue;
    }
    candidates.push(rule);
  }
  if (candidates.length === 0) {
    return null;
  }
  candidates.sort((a, b) => {
    const discountDiff = Number(b.discountAmount || 0) - Number(a.discountAmount || 0);
    if (discountDiff !== 0) {
      return discountDiff;
    }
    const minSpendDiff = Number(a.minSpendAmount || 0) - Number(b.minSpendAmount || 0);
    if (minSpendDiff !== 0) {
      return minSpendDiff;
    }
    return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
  });
  return toRuleView(candidates[0]);
}

