// V2 重构 M6.1：marketing AB 实验
// 拆自 backend/src/marketing.js (M6.1)
// State：abExperiments + abAssignments + abExperimentStats +
//        abExposureEventIndex + abConversionEventIndex (via marketing-store.js)

import {
  abAssignments,
  abConversionEventIndex,
  abExperiments,
  abExperimentStats,
  abExposureEventIndex,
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

