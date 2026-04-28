import { loadStateEntries, saveStateSnapshot } from "./state-store.js";

const riskPolicyConfig = new Map(loadStateEntries("riskPolicyConfig"));
const userRiskLabels = new Map(loadStateEntries("riskUserLabels"));
const deviceRiskProfiles = new Map(loadStateEntries("riskDeviceProfiles"));
const cityCompliancePolicies = new Map(loadStateEntries("cityCompliancePolicies"));
const riskEvaluationLogs = new Map(loadStateEntries("riskEvaluationLogs"));

let persistTimer = null;
const MAX_RISK_EVALUATION_LOGS = Math.max(200, Math.min(5000, Number(process.env.RISK_EVAL_LOG_LIMIT || 2000)));

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateSnapshot({
      riskPolicyConfig: Array.from(riskPolicyConfig.entries()),
      riskUserLabels: Array.from(userRiskLabels.entries()),
      riskDeviceProfiles: Array.from(deviceRiskProfiles.entries()),
      cityCompliancePolicies: Array.from(cityCompliancePolicies.entries()),
      riskEvaluationLogs: Array.from(riskEvaluationLogs.entries())
    });
  }, 120);
}

function now() {
  return Date.now();
}

function normalizeUserId(userId) {
  return String(userId || "").trim();
}

function normalizeLabel(value) {
  const label = String(value || "")
    .trim()
    .toUpperCase();
  if (label === "BLACK") {
    return "BLACK";
  }
  if (label === "WHITE") {
    return "WHITE";
  }
  return "NONE";
}

function normalizeCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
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

function toSafeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

const DEFAULT_RISK_POLICY = {
  version: "2026-04-22.v1",
  requireRealName:
    process.env.RISK_REQUIRE_REALNAME === "1" ||
    String(process.env.RISK_REQUIRE_REALNAME || "").toLowerCase() === "true",
  blockScoreThreshold: Math.max(1, Math.trunc(toSafeNumber(process.env.RISK_BLOCK_SCORE_THRESHOLD, 80))),
  reviewScoreThreshold: Math.max(0, Math.trunc(toSafeNumber(process.env.RISK_REVIEW_SCORE_THRESHOLD, 60))),
  unknownDeviceScore: Math.max(0, Math.trunc(toSafeNumber(process.env.RISK_UNKNOWN_DEVICE_SCORE, 20))),
  whitelistBypass: true,
  enabled: true
};

export function getRiskPolicyConfig() {
  return {
    ...DEFAULT_RISK_POLICY,
    ...(riskPolicyConfig.get("default") || {})
  };
}

export function updateRiskPolicyConfig(input = {}) {
  const existing = getRiskPolicyConfig();
  const next = {
    ...existing,
    version: String(input.version || existing.version || "2026-04-22.v1").trim() || "2026-04-22.v1",
    requireRealName: toBoolean(input.requireRealName, existing.requireRealName),
    enabled: toBoolean(input.enabled, existing.enabled),
    whitelistBypass: toBoolean(input.whitelistBypass, existing.whitelistBypass),
    blockScoreThreshold: Math.max(1, Math.min(1000, Math.trunc(toSafeNumber(input.blockScoreThreshold, existing.blockScoreThreshold)))),
    reviewScoreThreshold: Math.max(0, Math.min(1000, Math.trunc(toSafeNumber(input.reviewScoreThreshold, existing.reviewScoreThreshold)))),
    unknownDeviceScore: Math.max(0, Math.min(1000, Math.trunc(toSafeNumber(input.unknownDeviceScore, existing.unknownDeviceScore)))),
    updatedAt: now()
  };
  if (next.blockScoreThreshold < next.reviewScoreThreshold) {
    return {
      ok: false,
      code: "INVALID_RISK_POLICY_THRESHOLD",
      message: "blockScoreThreshold 不能小于 reviewScoreThreshold"
    };
  }
  riskPolicyConfig.set("default", next);
  schedulePersist();
  return {
    ok: true,
    config: next
  };
}

export function upsertRiskUserLabel({
  userId,
  label,
  reason = "",
  operator = "system"
}) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return {
      ok: false,
      code: "INVALID_RISK_USER_ID",
      message: "缺少 userId"
    };
  }
  const normalizedLabel = normalizeLabel(label);
  if (normalizedLabel === "NONE") {
    userRiskLabels.delete(normalizedUserId);
    schedulePersist();
    return {
      ok: true,
      removed: true,
      userId: normalizedUserId
    };
  }
  const next = {
    userId: normalizedUserId,
    label: normalizedLabel,
    reason: String(reason || "").trim(),
    operator: String(operator || "system").trim() || "system",
    updatedAt: now()
  };
  userRiskLabels.set(normalizedUserId, next);
  schedulePersist();
  return {
    ok: true,
    profile: next
  };
}

export function listRiskUserLabels({ label = "", limit = 200 } = {}) {
  const normalizedLabel = normalizeLabel(label);
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(userRiskLabels.values())
    .filter((item) => (normalizedLabel === "NONE" ? true : item.label === normalizedLabel))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

export function getRiskUserLabel(userId) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return null;
  }
  return userRiskLabels.get(normalizedUserId) || null;
}

export function upsertDeviceRiskProfile({
  deviceFingerprint,
  score = 0,
  label = "",
  reason = "",
  operator = "system"
}) {
  const normalizedFingerprint = String(deviceFingerprint || "").trim();
  if (!normalizedFingerprint) {
    return {
      ok: false,
      code: "INVALID_DEVICE_FINGERPRINT",
      message: "缺少 deviceFingerprint"
    };
  }
  const normalizedLabel = normalizeLabel(label);
  const next = {
    deviceFingerprint: normalizedFingerprint,
    score: Math.max(0, Math.min(1000, Math.trunc(toSafeNumber(score, 0)))),
    label: normalizedLabel,
    reason: String(reason || "").trim(),
    operator: String(operator || "system").trim() || "system",
    updatedAt: now()
  };
  deviceRiskProfiles.set(normalizedFingerprint, next);
  schedulePersist();
  return {
    ok: true,
    profile: next
  };
}

export function getDeviceRiskProfile(deviceFingerprint) {
  const normalizedFingerprint = String(deviceFingerprint || "").trim();
  if (!normalizedFingerprint) {
    return null;
  }
  return deviceRiskProfiles.get(normalizedFingerprint) || null;
}

export function listDeviceRiskProfiles({ limit = 200 } = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(deviceRiskProfiles.values())
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

function normalizeHour(value, fallback) {
  const num = Math.trunc(toSafeNumber(value, fallback));
  if (!Number.isInteger(num) || num < 0 || num > 23) {
    return fallback;
  }
  return num;
}

export function upsertCityCompliancePolicy({
  city,
  enabled = true,
  allowSale = true,
  minAge = 18,
  saleStartHour = 0,
  saleEndHour = 23,
  remark = "",
  operator = "system"
}) {
  const normalizedCity = String(city || "").trim();
  if (!normalizedCity) {
    return {
      ok: false,
      code: "INVALID_CITY_POLICY_CITY",
      message: "缺少 city"
    };
  }
  const existing = cityCompliancePolicies.get(normalizedCity) || null;
  const next = {
    city: normalizedCity,
    enabled: toBoolean(enabled, existing?.enabled ?? true),
    allowSale: toBoolean(allowSale, existing?.allowSale ?? true),
    minAge: Math.max(0, Math.min(99, Math.trunc(toSafeNumber(minAge, existing?.minAge ?? 18)))),
    saleStartHour: normalizeHour(saleStartHour, existing?.saleStartHour ?? 0),
    saleEndHour: normalizeHour(saleEndHour, existing?.saleEndHour ?? 23),
    remark: String(remark || existing?.remark || "").trim(),
    operator: String(operator || "system").trim() || "system",
    updatedAt: now()
  };
  cityCompliancePolicies.set(normalizedCity, next);
  schedulePersist();
  return {
    ok: true,
    policy: next
  };
}

export function listCityCompliancePolicies({ city = "", limit = 200 } = {}) {
  const normalizedCity = String(city || "").trim();
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(cityCompliancePolicies.values())
    .filter((item) => (!normalizedCity ? true : item.city === normalizedCity))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, max);
}

export function getCityCompliancePolicy(city) {
  const normalizedCity = String(city || "").trim();
  if (!normalizedCity) {
    return null;
  }
  return cityCompliancePolicies.get(normalizedCity) || null;
}

function isHourWithinWindow(hour, startHour, endHour) {
  if (startHour === endHour) {
    return true;
  }
  if (startHour < endHour) {
    return hour >= startHour && hour <= endHour;
  }
  return hour >= startHour || hour <= endHour;
}

function maskDeviceFingerprint(deviceFingerprint = "") {
  const text = String(deviceFingerprint || "").trim();
  if (!text) {
    return "";
  }
  if (text.length <= 8) {
    return `${text.slice(0, 2)}***`;
  }
  return `${text.slice(0, 4)}***${text.slice(-4)}`;
}

function appendRiskEvaluationLog({
  userId = "",
  deviceFingerprint = "",
  city = "",
  currentHour = 0,
  result = {},
  policy = {}
}) {
  const ts = now();
  const evaluationId = `reval_${ts}_${Math.floor(Math.random() * 10000)}`;
  const tags = Array.isArray(result.tags) ? result.tags.slice(0, 20) : [];
  const entry = {
    evaluationId,
    ts,
    userId: String(userId || "").trim(),
    city: String(city || "").trim(),
    currentHour: normalizeHour(currentHour, new Date().getHours()),
    allowed: Boolean(result.allowed),
    code: String(result.code || (result.allowed ? "ALLOW" : "BLOCKED")),
    message: String(result.message || ""),
    riskScore: Math.trunc(toSafeNumber(result.riskScore, 0)),
    requiresReview: Boolean(result.requiresReview),
    tags,
    policyVersion: String(policy.version || ""),
    deviceFingerprintMasked: maskDeviceFingerprint(deviceFingerprint)
  };
  riskEvaluationLogs.set(evaluationId, entry);
  if (riskEvaluationLogs.size > MAX_RISK_EVALUATION_LOGS) {
    const sortedIds = Array.from(riskEvaluationLogs.values())
      .sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0))
      .slice(0, Math.max(1, riskEvaluationLogs.size - MAX_RISK_EVALUATION_LOGS))
      .map((item) => String(item.evaluationId || ""));
    for (const id of sortedIds) {
      riskEvaluationLogs.delete(id);
    }
  }
  schedulePersist();
  return entry;
}

export function listRiskEvaluationLogs({
  allowed,
  code = "",
  userId = "",
  city = "",
  limit = 200
} = {}) {
  const normalizedCode = normalizeCode(code);
  const normalizedUserId = String(userId || "").trim();
  const normalizedCity = String(city || "").trim();
  const hasAllowedFilter = allowed !== undefined && allowed !== null && String(allowed) !== "";
  const allowedFlag = toBoolean(allowed, false);
  const max = Math.max(1, Math.min(1000, Number(limit || 200)));
  return Array.from(riskEvaluationLogs.values())
    .filter((item) => (!hasAllowedFilter ? true : Boolean(item.allowed) === allowedFlag))
    .filter((item) => (!normalizedCode ? true : normalizeCode(item.code) === normalizedCode))
    .filter((item) => (!normalizedUserId ? true : String(item.userId || "") === normalizedUserId))
    .filter((item) => (!normalizedCity ? true : String(item.city || "") === normalizedCity))
    .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0))
    .slice(0, max);
}

export function evaluateOrderRisk({
  userId,
  deviceFingerprint = "",
  realNameVerified = false,
  userAge = 0,
  city = "",
  currentHour = new Date().getHours()
}) {
  const policy = getRiskPolicyConfig();
  const normalizedUserId = normalizeUserId(userId);
  const userLabel = getRiskUserLabel(normalizedUserId);
  const normalizedCity = String(city || "").trim();
  const normalizedDeviceFingerprint = String(deviceFingerprint || "").trim();
  const deviceProfile = getDeviceRiskProfile(normalizedDeviceFingerprint);
  const cityPolicy = getCityCompliancePolicy(normalizedCity);
  const resolvedCurrentHour = normalizeHour(currentHour, new Date().getHours());
  const tags = [];
  const finalize = (result) => {
    appendRiskEvaluationLog({
      userId: normalizedUserId,
      deviceFingerprint: normalizedDeviceFingerprint,
      city: normalizedCity,
      currentHour: resolvedCurrentHour,
      result,
      policy
    });
    return result;
  };

  if (!policy.enabled) {
    return finalize({
      allowed: true,
      riskScore: 0,
      tags: ["RISK_POLICY_DISABLED"],
      policy,
      userLabel,
      deviceProfile,
      cityPolicy
    });
  }

  if (userLabel?.label === "WHITE" && policy.whitelistBypass) {
    return finalize({
      allowed: true,
      riskScore: 0,
      tags: ["WHITELIST_BYPASS"],
      policy,
      userLabel,
      deviceProfile,
      cityPolicy
    });
  }

  if (userLabel?.label === "BLACK") {
    return finalize({
      allowed: false,
      code: "USER_BLACKLISTED",
      message: "当前账号存在风控限制，暂不可下单",
      riskScore: 1000,
      tags: ["USER_BLACKLISTED"],
      policy,
      userLabel,
      deviceProfile,
      cityPolicy
    });
  }

  if (policy.requireRealName && !toBoolean(realNameVerified, false)) {
    return finalize({
      allowed: false,
      code: "REALNAME_REQUIRED",
      message: "当前城市下单需实名校验",
      riskScore: 700,
      tags: ["REALNAME_REQUIRED"],
      policy,
      userLabel,
      deviceProfile,
      cityPolicy
    });
  }

  if (cityPolicy?.enabled) {
    if (!cityPolicy.allowSale) {
      return finalize({
        allowed: false,
        code: "CITY_SALE_DISABLED",
        message: `${cityPolicy.city} 当前不支持酒类销售`,
        riskScore: 900,
        tags: ["CITY_SALE_DISABLED"],
        policy,
        userLabel,
        deviceProfile,
        cityPolicy
      });
    }
    const ageNum = Math.trunc(toSafeNumber(userAge, 0));
    if (ageNum > 0 && ageNum < Number(cityPolicy.minAge || 18)) {
      return finalize({
        allowed: false,
        code: "UNDERAGE_BLOCKED",
        message: `未达到 ${cityPolicy.minAge} 周岁限制，无法下单`,
        riskScore: 950,
        tags: ["UNDERAGE_BLOCKED"],
        policy,
        userLabel,
        deviceProfile,
        cityPolicy
      });
    }
    const hour = resolvedCurrentHour;
    if (!isHourWithinWindow(hour, cityPolicy.saleStartHour, cityPolicy.saleEndHour)) {
      return finalize({
        allowed: false,
        code: "CITY_SALE_TIME_BLOCKED",
        message: `${cityPolicy.city} 当前非售卖时段（${cityPolicy.saleStartHour}:00-${cityPolicy.saleEndHour}:00）`,
        riskScore: 800,
        tags: ["CITY_SALE_TIME_BLOCKED"],
        policy,
        userLabel,
        deviceProfile,
        cityPolicy
      });
    }
  }

  let riskScore = 0;
  if (deviceProfile) {
    riskScore += Number(deviceProfile.score || 0);
    if (deviceProfile.label === "BLACK") {
      riskScore += 300;
      tags.push("DEVICE_BLACK");
    } else if (deviceProfile.label === "WHITE") {
      riskScore = Math.max(0, riskScore - 100);
      tags.push("DEVICE_WHITE");
    }
  } else if (deviceFingerprint) {
    riskScore += Number(policy.unknownDeviceScore || 0);
    tags.push("UNKNOWN_DEVICE");
  }

  if (riskScore >= Number(policy.blockScoreThreshold || 80)) {
    return finalize({
      allowed: false,
      code: "RISK_SCORE_BLOCKED",
      message: "订单风控评分过高，暂不可下单",
      riskScore,
      tags: tags.concat(["RISK_BLOCKED"]),
      policy,
      userLabel,
      deviceProfile,
      cityPolicy
    });
  }

  const requiresReview = riskScore >= Number(policy.reviewScoreThreshold || 60);
  if (requiresReview) {
    tags.push("RISK_REVIEW_RECOMMENDED");
  }
  return finalize({
    allowed: true,
    riskScore,
    tags,
    requiresReview,
    policy,
    userLabel,
    deviceProfile,
    cityPolicy
  });
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  saveStateSnapshot({
    riskPolicyConfig: Array.from(riskPolicyConfig.entries()),
    riskUserLabels: Array.from(userRiskLabels.entries()),
    riskDeviceProfiles: Array.from(deviceRiskProfiles.entries()),
    cityCompliancePolicies: Array.from(cityCompliancePolicies.entries()),
    riskEvaluationLogs: Array.from(riskEvaluationLogs.entries())
  });
});
