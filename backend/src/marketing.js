import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const fullReductionRules = new Map(loadStateEntries("marketingFullReductionRules"));
const abExperiments = new Map(loadStateEntries("marketingAbExperiments"));
const abAssignments = new Map(loadStateEntries("marketingAbAssignments"));
const abExperimentStats = new Map(loadStateEntries("marketingAbExperimentStats"));
const abExposureEventIndex = new Map(loadStateEntries("marketingAbExposureEventIndex"));
const abConversionEventIndex = new Map(loadStateEntries("marketingAbConversionEventIndex"));
const channelStats = new Map(loadStateEntries("marketingChannelStats"));
const channelEventIndex = new Map(loadStateEntries("marketingChannelEventIndex"));
const newUserGiftConfigMap = new Map(loadStateEntries("marketingNewUserGiftConfig"));
const newUserGiftClaims = new Map(loadStateEntries("marketingNewUserGiftClaims"));

let persistTimer = null;

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      marketingFullReductionRules: Array.from(fullReductionRules.entries()),
      marketingAbExperiments: Array.from(abExperiments.entries()),
      marketingAbAssignments: Array.from(abAssignments.entries()),
      marketingAbExperimentStats: Array.from(abExperimentStats.entries()),
      marketingAbExposureEventIndex: Array.from(abExposureEventIndex.entries()),
      marketingAbConversionEventIndex: Array.from(abConversionEventIndex.entries()),
      marketingChannelStats: Array.from(channelStats.entries()),
      marketingChannelEventIndex: Array.from(channelEventIndex.entries()),
      marketingNewUserGiftConfig: Array.from(newUserGiftConfigMap.entries()),
      marketingNewUserGiftClaims: Array.from(newUserGiftClaims.entries())
    });
  }, 120);
}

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

function normalizeVariants(variants = []) {
  const parsed = Array.isArray(variants)
    ? variants
        .map((item) => ({
          name: String(item?.name || "").trim(),
          weight: Math.max(1, Number(item?.weight || 0))
        }))
        .filter((item) => item.name)
    : [];
  return parsed.length > 0
    ? parsed
    : [
        { name: "A", weight: 50 },
        { name: "B", weight: 50 }
      ];
}

function hashString(input) {
  const str = String(input || "");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function selectVariant(variants, stableSeed) {
  const totalWeight = variants.reduce((acc, item) => acc + Number(item.weight || 0), 0);
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return variants[0]?.name || "A";
  }
  const hashed = hashString(stableSeed) % totalWeight;
  let cursor = 0;
  for (const variant of variants) {
    cursor += Number(variant.weight || 0);
    if (hashed < cursor) {
      return variant.name;
    }
  }
  return variants[variants.length - 1]?.name || "A";
}

export function upsertAbExperiment(input = {}) {
  const experimentId = String(input.experimentId || "")
    .trim();
  if (!experimentId) {
    return {
      ok: false,
      code: "INVALID_EXPERIMENT_ID",
      message: "experimentId 不能为空"
    };
  }
  const existing = abExperiments.get(experimentId);
  const currentTs = now();
  const next = {
    experimentId,
    name: String(input.name || existing?.name || experimentId).trim() || experimentId,
    status: normalizeCode(input.status || existing?.status || "ACTIVE") === "INACTIVE"
      ? "INACTIVE"
      : "ACTIVE",
    variants: normalizeVariants(input.variants || existing?.variants || []),
    startAt: toTs(input.startAt, existing?.startAt || currentTs - 1000),
    endAt: toTs(input.endAt, existing?.endAt || currentTs + 365 * 24 * 3600 * 1000),
    createdAt: Number(existing?.createdAt || currentTs),
    updatedAt: currentTs
  };
  if (next.endAt <= next.startAt) {
    return {
      ok: false,
      code: "INVALID_EXPERIMENT_TIME_RANGE",
      message: "endAt 必须大于 startAt"
    };
  }
  abExperiments.set(experimentId, next);
  schedulePersist();
  return {
    ok: true,
    experiment: next
  };
}

export function listAbExperiments({ status = "", limit = 200 } = {}) {
  const normalizedStatus = normalizeCode(status);
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(abExperiments.values())
    .filter((item) => (!normalizedStatus ? true : item.status === normalizedStatus))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

export function assignAbExperiment({
  experimentId,
  userId,
  stableSeed = ""
}) {
  const normalizedExperimentId = String(experimentId || "").trim();
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedExperimentId || !normalizedUserId) {
    return {
      ok: false,
      code: "INVALID_EXPERIMENT_ASSIGN_REQUEST",
      message: "缺少 experimentId 或 userId"
    };
  }
  const experiment = abExperiments.get(normalizedExperimentId);
  if (!experiment) {
    return {
      ok: false,
      code: "EXPERIMENT_NOT_FOUND",
      message: "实验不存在"
    };
  }
  if (experiment.status !== "ACTIVE") {
    return {
      ok: false,
      code: "EXPERIMENT_INACTIVE",
      message: "实验未启用"
    };
  }
  const nowTs = now();
  if (nowTs < Number(experiment.startAt || 0) || nowTs > Number(experiment.endAt || 0)) {
    return {
      ok: false,
      code: "EXPERIMENT_OUT_OF_WINDOW",
      message: "实验不在有效期内"
    };
  }
  const key = `${normalizedExperimentId}::${normalizedUserId}`;
  const existing = abAssignments.get(key);
  if (existing) {
    const exposure = recordAbExposure({
      eventKey: `ab_exposure:${normalizedExperimentId}:${normalizedUserId}`,
      experimentId: normalizedExperimentId,
      userId: normalizedUserId,
      variant: String(existing.variant || ""),
      ts: nowTs
    });
    return {
      ok: true,
      idempotent: true,
      assignment: existing,
      experiment,
      exposure
    };
  }
  const variant = selectVariant(
    normalizeVariants(experiment.variants),
    `${normalizedExperimentId}::${normalizedUserId}::${stableSeed}`
  );
  const assignment = {
    experimentId: normalizedExperimentId,
    userId: normalizedUserId,
    variant,
    assignedAt: nowTs
  };
  abAssignments.set(key, assignment);
  schedulePersist();
  const exposure = recordAbExposure({
    eventKey: `ab_exposure:${normalizedExperimentId}:${normalizedUserId}`,
    experimentId: normalizedExperimentId,
    userId: normalizedUserId,
    variant: assignment.variant,
    ts: nowTs
  });
  return {
    ok: true,
    idempotent: false,
    assignment,
    experiment,
    exposure
  };
}

function dayKey(ts = now()) {
  const date = new Date(Number(ts || now()));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function getOrCreateAbStats({ ts, experimentId, variant }) {
  const key = `${dayKey(ts)}::${experimentId}::${variant}`;
  const existing = abExperimentStats.get(key) || {
    day: dayKey(ts),
    experimentId,
    variant,
    exposureCount: 0,
    conversionCount: 0,
    conversionAmount: 0,
    uniqueExposureUsers: {},
    uniqueConversionUsers: {},
    updatedAt: ts
  };
  return {
    key,
    stats: existing
  };
}

export function recordAbExposure({
  eventKey = "",
  experimentId = "",
  userId = "",
  variant = "",
  ts = 0
} = {}) {
  const normalizedEventKey = String(eventKey || "").trim();
  const normalizedExperimentId = String(experimentId || "").trim();
  const normalizedUserId = String(userId || "").trim();
  const normalizedVariant = String(variant || "").trim();
  const normalizedTs = toTs(ts, now());
  if (!normalizedEventKey || !normalizedExperimentId || !normalizedUserId || !normalizedVariant) {
    return {
      ok: false,
      code: "INVALID_AB_EXPOSURE_EVENT",
      message: "缺少 eventKey/experimentId/userId/variant"
    };
  }
  if (abExposureEventIndex.has(normalizedEventKey)) {
    return {
      ok: true,
      idempotent: true
    };
  }
  const { key, stats } = getOrCreateAbStats({
    ts: normalizedTs,
    experimentId: normalizedExperimentId,
    variant: normalizedVariant
  });
  stats.exposureCount += 1;
  stats.uniqueExposureUsers[normalizedUserId] = 1;
  stats.updatedAt = normalizedTs;
  abExperimentStats.set(key, stats);
  abExposureEventIndex.set(normalizedEventKey, {
    eventKey: normalizedEventKey,
    experimentId: normalizedExperimentId,
    userId: normalizedUserId,
    variant: normalizedVariant,
    ts: normalizedTs
  });
  schedulePersist();
  return {
    ok: true,
    idempotent: false
  };
}

export function recordAbConversion({
  eventKey = "",
  experimentId = "",
  userId = "",
  variant = "",
  amount = 0,
  orderId = "",
  ts = 0
} = {}) {
  const normalizedEventKey = String(eventKey || "").trim();
  const normalizedExperimentId = String(experimentId || "").trim();
  const normalizedUserId = String(userId || "").trim();
  const normalizedVariant = String(variant || "").trim();
  const normalizedTs = toTs(ts, now());
  if (!normalizedEventKey || !normalizedExperimentId || !normalizedUserId || !normalizedVariant) {
    return {
      ok: false,
      code: "INVALID_AB_CONVERSION_EVENT",
      message: "缺少 eventKey/experimentId/userId/variant"
    };
  }
  if (abConversionEventIndex.has(normalizedEventKey)) {
    return {
      ok: true,
      idempotent: true
    };
  }
  const { key, stats } = getOrCreateAbStats({
    ts: normalizedTs,
    experimentId: normalizedExperimentId,
    variant: normalizedVariant
  });
  stats.conversionCount += 1;
  stats.conversionAmount = Number((Number(stats.conversionAmount || 0) + toAmount(amount)).toFixed(2));
  stats.uniqueConversionUsers[normalizedUserId] = 1;
  stats.updatedAt = normalizedTs;
  abExperimentStats.set(key, stats);
  abConversionEventIndex.set(normalizedEventKey, {
    eventKey: normalizedEventKey,
    experimentId: normalizedExperimentId,
    userId: normalizedUserId,
    variant: normalizedVariant,
    orderId: String(orderId || "").trim(),
    amount: toAmount(amount),
    ts: normalizedTs
  });
  schedulePersist();
  return {
    ok: true,
    idempotent: false
  };
}

export function recordAbOrderPaidConversion({
  userId = "",
  orderId = "",
  amount = 0,
  ts = 0
} = {}) {
  const normalizedUserId = String(userId || "").trim();
  const normalizedOrderId = String(orderId || "").trim();
  if (!normalizedUserId || !normalizedOrderId) {
    return {
      ok: false,
      code: "INVALID_AB_ORDER_CONVERSION_REQUEST",
      message: "缺少 userId/orderId"
    };
  }
  const assignments = [];
  for (const assignment of abAssignments.values()) {
    if (String(assignment?.userId || "") === normalizedUserId) {
      assignments.push(assignment);
    }
  }
  if (assignments.length === 0) {
    return {
      ok: true,
      tracked: 0,
      idempotent: true
    };
  }
  let tracked = 0;
  for (const assignment of assignments) {
    const conversion = recordAbConversion({
      eventKey: `ab_conversion:${assignment.experimentId}:${normalizedUserId}:${normalizedOrderId}`,
      experimentId: assignment.experimentId,
      userId: normalizedUserId,
      variant: assignment.variant,
      orderId: normalizedOrderId,
      amount,
      ts
    });
    if (conversion.ok && !conversion.idempotent) {
      tracked += 1;
    }
  }
  return {
    ok: true,
    tracked,
    idempotent: tracked === 0
  };
}

export function recordChannelEvent({
  eventKey = "",
  channelCode = "",
  userId = "",
  orderId = "",
  eventType = "ORDER_CREATED",
  amount = 0,
  ts = 0
} = {}) {
  const normalizedEventKey = String(eventKey || "").trim();
  if (!normalizedEventKey) {
    return {
      ok: false,
      code: "INVALID_CHANNEL_EVENT_KEY",
      message: "缺少 eventKey"
    };
  }
  if (channelEventIndex.has(normalizedEventKey)) {
    return {
      ok: true,
      idempotent: true
    };
  }
  const normalizedChannelCode = normalizeCode(channelCode || "DIRECT");
  const normalizedEventType = normalizeCode(eventType || "ORDER_CREATED");
  const normalizedTs = toTs(ts, now());
  const key = `${dayKey(normalizedTs)}::${normalizedChannelCode}`;
  const existing = channelStats.get(key) || {
    day: dayKey(normalizedTs),
    channelCode: normalizedChannelCode,
    uniqueUsers: {},
    orderCreatedCount: 0,
    orderPaidCount: 0,
    orderCreatedAmount: 0,
    orderPaidAmount: 0,
    updatedAt: normalizedTs
  };
  const normalizedUserId = String(userId || "").trim();
  if (normalizedUserId) {
    existing.uniqueUsers[normalizedUserId] = 1;
  }
  if (normalizedEventType === "ORDER_PAID") {
    existing.orderPaidCount += 1;
    existing.orderPaidAmount = Number((existing.orderPaidAmount + toAmount(amount)).toFixed(2));
  } else {
    existing.orderCreatedCount += 1;
    existing.orderCreatedAmount = Number((existing.orderCreatedAmount + toAmount(amount)).toFixed(2));
  }
  existing.updatedAt = normalizedTs;
  channelStats.set(key, existing);
  channelEventIndex.set(normalizedEventKey, {
    eventKey: normalizedEventKey,
    channelCode: normalizedChannelCode,
    orderId: String(orderId || "").trim(),
    eventType: normalizedEventType,
    ts: normalizedTs
  });
  schedulePersist();
  return {
    ok: true,
    idempotent: false
  };
}

function parseDayRange(date) {
  const raw = String(date || "").trim();
  const matched = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) {
    return null;
  }
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const start = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
  const end = start + 24 * 3600 * 1000;
  return {
    start,
    end
  };
}

export function getAbExperimentReport({
  experimentId = "",
  fromDate = "",
  toDate = "",
  limit = 300
} = {}) {
  const normalizedExperimentId = String(experimentId || "").trim();
  const fromRange = fromDate ? parseDayRange(fromDate) : null;
  const toRange = toDate ? parseDayRange(toDate) : null;
  const max = Math.max(1, Math.min(1000, Number(limit || 300)));
  const rows = [];
  for (const stats of abExperimentStats.values()) {
    if (normalizedExperimentId && String(stats.experimentId || "") !== normalizedExperimentId) {
      continue;
    }
    const dayStart = parseDayRange(stats.day)?.start;
    if (!dayStart) {
      continue;
    }
    if (fromRange && dayStart < fromRange.start) {
      continue;
    }
    if (toRange && dayStart >= toRange.end) {
      continue;
    }
    const exposureCount = Number(stats.exposureCount || 0);
    const conversionCount = Number(stats.conversionCount || 0);
    rows.push({
      day: stats.day,
      experimentId: String(stats.experimentId || ""),
      variant: String(stats.variant || ""),
      exposureCount,
      exposureUserCount: Object.keys(stats.uniqueExposureUsers || {}).length,
      conversionCount,
      conversionUserCount: Object.keys(stats.uniqueConversionUsers || {}).length,
      conversionAmount: Number(stats.conversionAmount || 0),
      conversionRate: exposureCount > 0 ? Number((conversionCount / exposureCount).toFixed(4)) : 0,
      updatedAt: Number(stats.updatedAt || 0)
    });
  }
  rows.sort((a, b) => {
    const dayDiff = String(b.day || "").localeCompare(String(a.day || ""));
    if (dayDiff !== 0) {
      return dayDiff;
    }
    const expDiff = String(a.experimentId || "").localeCompare(String(b.experimentId || ""));
    if (expDiff !== 0) {
      return expDiff;
    }
    return String(a.variant || "").localeCompare(String(b.variant || ""));
  });
  return rows.slice(0, max);
}

export function getChannelReport({ fromDate = "", toDate = "", channelCode = "", limit = 300 } = {}) {
  const fromRange = fromDate ? parseDayRange(fromDate) : null;
  const toRange = toDate ? parseDayRange(toDate) : null;
  const normalizedChannelCode = normalizeCode(channelCode);
  const max = Math.max(1, Math.min(1000, Number(limit || 300)));
  const list = [];
  for (const item of channelStats.values()) {
    const dayStart = parseDayRange(item.day)?.start;
    if (!dayStart) {
      continue;
    }
    if (fromRange && dayStart < fromRange.start) {
      continue;
    }
    if (toRange && dayStart >= toRange.end) {
      continue;
    }
    if (normalizedChannelCode && item.channelCode !== normalizedChannelCode) {
      continue;
    }
    list.push({
      day: item.day,
      channelCode: item.channelCode,
      userCount: Object.keys(item.uniqueUsers || {}).length,
      orderCreatedCount: Number(item.orderCreatedCount || 0),
      orderPaidCount: Number(item.orderPaidCount || 0),
      orderCreatedAmount: Number(item.orderCreatedAmount || 0),
      orderPaidAmount: Number(item.orderPaidAmount || 0),
      conversionRate:
        Number(item.orderCreatedCount || 0) > 0
          ? Number((Number(item.orderPaidCount || 0) / Number(item.orderCreatedCount || 1)).toFixed(4))
          : 0
    });
  }
  list.sort((a, b) => {
    const dayDiff = String(b.day).localeCompare(String(a.day));
    if (dayDiff !== 0) {
      return dayDiff;
    }
    return String(a.channelCode).localeCompare(String(b.channelCode));
  });
  return list.slice(0, max);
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

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    marketingFullReductionRules: Array.from(fullReductionRules.entries()),
    marketingAbExperiments: Array.from(abExperiments.entries()),
    marketingAbAssignments: Array.from(abAssignments.entries()),
    marketingAbExperimentStats: Array.from(abExperimentStats.entries()),
    marketingAbExposureEventIndex: Array.from(abExposureEventIndex.entries()),
    marketingAbConversionEventIndex: Array.from(abConversionEventIndex.entries()),
    marketingChannelStats: Array.from(channelStats.entries()),
    marketingChannelEventIndex: Array.from(channelEventIndex.entries()),
    marketingNewUserGiftConfig: Array.from(newUserGiftConfigMap.entries()),
    marketingNewUserGiftClaims: Array.from(newUserGiftClaims.entries())
  });
});
