// V2 重构 M7.3：13 个 ops 路由实迁（V2 重构最后一个 routes 文件）
//
// 涵盖 5 个 ops 子模块：
//   - wechat-open 安全状态：/api/ops/wechat-open/security/status
//   - permissions 策略：/api/ops/permissions/policy (GET + POST)
//   - dashboard + config-center：4 个综合视图
//   - order-state-machine：4 个（GET / preview / POST / alerts）
//   - metrics 摘要：1 个
//
// 同步迁移的 module-local helpers（9 个，仅 ops handler 使用）：
//   - resolveOrderStateMachineAlertTriggerByAction / normalizeOrderStateMachineAlertRecord
//   - normalizeScopeType / uniqueStringList / splitCsv / resolveActorDataScope
//   - toDayKey / startOfDayTs / buildOpsDashboardOverview
//
// （这些 helper 跨 4-6 个域调用 + 复杂 audit/alert 逻辑，属 route-layer
//  composition；不抽 service 因为它们不是 single-domain service 候选 —— 与
//  D.4 的 handleWechatPaymentCallback 同逻辑。）

import { Router } from "express";
import { listStores } from "../services/store/store-admin.service.js";

import {
  AFTERSALE_PROCESS_SLA_HOURS,
  AFTERSALE_REVIEW_SLA_HOURS,
  DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES,
  DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS,
  DISPATCH_WAITING_TIMEOUT_MINUTES,
  OPS_MONITOR_5XX_THRESHOLD,
  OPS_MONITOR_ERROR_RATE_THRESHOLD,
  OPS_MONITOR_FORBIDDEN_THRESHOLD,
  OPS_MONITOR_WINDOW_MINUTES,
  ORDER_STATE_MACHINE_ALERT_ACTIONS,
  RIDER_MAX_ACTIVE_ORDERS
} from "../config/constants.js";
import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { analyzeWechatOpenApiSecurityStatus } from "../utils/wechat-open-api-security.js";
import { getOpsMetricsSummary } from "../utils/monitoring.js";
import { appendAuditLog, listAuditLogs } from "../services/audit/audit.service.js";
import {
  getPermissionPolicyAdminView,
  resolvePermissionSnapshot,
  updatePermissionPolicyConfig
} from "../services/permission/permission-policy.service.js";
import {
  getRiskPolicyConfig,
  listCityCompliancePolicies,
  listRiskEvaluationLogs,
  updateRiskPolicyConfig
} from "../services/risk/risk-control.service.js";
import { listFullReductionRules } from "../services/marketing/full-reduction.service.js";
import { listAbExperiments } from "../services/marketing/ab-experiment.service.js";
import {
  getNewUserGiftConfig,
  updateNewUserGiftConfig
} from "../services/marketing/new-user-gift.service.js";
import {
  buildOrderStateMachineDiff,
  buildOrderStateMachineGraph,
  buildOrderStateMachineImpact,
  getOrderStateMachineConfig,
  normalizeOrderStateMachineConfig,
  setOrderStateMachineConfig,
  trySendOrderStateMachineRiskAlert
} from "../services/order/state-machine.service.js";
import {
  countActiveOrdersByWarehouse,
  countOrdersByCustomer,
  listOrdersForAnalytics
} from "../services/order/order.service.js";
import { listAfterSaleTicketsForAnalytics } from "../services/aftersale/review.service.js";

// === module-local helpers (route-layer composition) ============================

function resolveOrderStateMachineAlertTriggerByAction(action = "") {
  const normalized = String(action || "")
    .trim()
    .toUpperCase();
  if (normalized === "ORDER_STATE_MACHINE_PREVIEW") {
    return "preview";
  }
  if (normalized === "ORDER_STATE_MACHINE_UPDATE") {
    return "update";
  }
  return "unknown";
}

function normalizeOrderStateMachineAlertRecord(log = {}) {
  const meta = typeof log.meta === "object" && log.meta ? log.meta : {};
  const alert = typeof meta.alert === "object" && meta.alert ? meta.alert : {};
  const impactAfter = typeof meta.impactAfter === "object" && meta.impactAfter ? meta.impactAfter : {};
  const diff = typeof meta.diff === "object" && meta.diff ? meta.diff : {};
  const warnings = Array.isArray(impactAfter.warnings) ? impactAfter.warnings : [];
  const diffLines = Array.isArray(diff.lines) ? diff.lines : [];
  let sendResult = "FAILED";
  if (alert.ok === true) {
    sendResult = "SENT";
  } else if (alert.skipped === true) {
    sendResult = "SKIPPED";
  }
  const reason = String(
    alert.reason || (sendResult === "SENT" ? "sent" : sendResult === "SKIPPED" ? "skipped" : "unknown")
  ).trim();
  return {
    logId: String(log.id || ""),
    at: Number(log.at || 0),
    action: String(log.action || ""),
    trigger: resolveOrderStateMachineAlertTriggerByAction(log.action),
    operator: String(log.operator || "unknown"),
    role: String(log.role || "unknown"),
    targetId: String(log.targetId || ""),
    version: String(log.after?.version || log.before?.version || log.targetId || ""),
    sendResult,
    sendReason: reason,
    riskLevel: String(impactAfter.riskLevel || "UNKNOWN")
      .trim()
      .toUpperCase(),
    warnings,
    outOfStateCount: Number(impactAfter.outOfStateCount || 0),
    activeNoOutgoingCount: Number(impactAfter.activeNoOutgoingCount || 0),
    missingCriticalTransitionCount: Number(impactAfter.missingCriticalTransitionCount || 0),
    diffChanged: Boolean(diff.changed),
    diffPreview: diffLines.slice(0, 5),
    alert,
    impactAfter
  };
}

function normalizeScopeType(value) {
  const normalized = String(value || "ALL")
    .trim()
    .toUpperCase();
  return ["ALL", "WAREHOUSE", "CITY", "SELF"].includes(normalized) ? normalized : "ALL";
}

function uniqueStringList(values = []) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    )
  );
}

function splitCsv(value = "") {
  return uniqueStringList(
    String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

function resolveActorDataScope({
  actor,
  requestedWarehouseId = "",
  requestedCity = "",
  req
}) {
  const snapshot = resolvePermissionSnapshot({
    role: actor?.role || "customer",
    operator: actor?.operator || "anonymous"
  });
  const currentDataScope = snapshot.currentDataScope || {
    scopeType: "ALL",
    warehouseIds: [],
    cityCodes: []
  };
  const scopeType = normalizeScopeType(currentDataScope.scopeType);
  const requestedWh = String(requestedWarehouseId || "").trim();
  const requestedCityCode = String(requestedCity || "").trim();
  const headerWarehouseIds = splitCsv(req?.headers?.["x-data-warehouse-id"] || "");
  const headerCityCodes = splitCsv(req?.headers?.["x-data-city"] || "");

  const allowedWarehouseIds = uniqueStringList(
    (currentDataScope.warehouseIds || []).concat(headerWarehouseIds)
  );
  const allowedCityCodes = uniqueStringList((currentDataScope.cityCodes || []).concat(headerCityCodes));

  if (scopeType === "ALL") {
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh,
      city: requestedCityCode,
      allowedWarehouseIds,
      allowedCityCodes,
      snapshot
    };
  }
  if (scopeType === "WAREHOUSE") {
    const candidates = allowedWarehouseIds.length > 0 ? allowedWarehouseIds : requestedWh ? [requestedWh] : [];
    if (candidates.length === 0) {
      return {
        denied: true,
        message: "当前角色未配置可访问仓库数据域",
        scopeType,
        snapshot
      };
    }
    if (requestedWh && !candidates.includes(requestedWh)) {
      return {
        denied: true,
        message: "请求仓库不在当前角色数据域内",
        scopeType,
        snapshot
      };
    }
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh || candidates[0],
      city: requestedCityCode,
      allowedWarehouseIds: candidates,
      allowedCityCodes,
      snapshot
    };
  }
  if (scopeType === "CITY") {
    const candidates = allowedCityCodes.length > 0 ? allowedCityCodes : requestedCityCode ? [requestedCityCode] : [];
    if (candidates.length === 0) {
      return {
        denied: true,
        message: "当前角色未配置可访问城市数据域",
        scopeType,
        snapshot
      };
    }
    if (requestedCityCode && !candidates.includes(requestedCityCode)) {
      return {
        denied: true,
        message: "请求城市不在当前角色数据域内",
        scopeType,
        snapshot
      };
    }
    return {
      denied: false,
      scopeType,
      warehouseId: requestedWh,
      city: requestedCityCode || candidates[0],
      allowedWarehouseIds,
      allowedCityCodes: candidates,
      snapshot
    };
  }
  return {
    denied: false,
    scopeType: "SELF",
    warehouseId: requestedWh,
    city: requestedCityCode,
    allowedWarehouseIds,
    allowedCityCodes,
    snapshot
  };
}

function toDayKey(ts = Date.now()) {
  const date = new Date(Number(ts || Date.now()));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function startOfDayTs(ts = Date.now()) {
  const date = new Date(Number(ts || Date.now()));
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function buildOpsDashboardOverview({
  windowDays = 7,
  warehouseId = "",
  city = "",
  scope = {}
} = {}) {
  const nowTs = Date.now();
  const rangeDays = Math.max(1, Math.min(30, Number(windowDays || 7)));
  const fromTs = nowTs - rangeDays * 24 * 3600 * 1000;
  const warehouseCityMap = new Map(
    listStores().map((wh) => [String(wh.id || ""), String(wh.city || "")])
  );
  const scopedWarehouseId = String(scope.warehouseId || warehouseId || "").trim();
  const scopedCity = String(scope.city || city || "").trim();
  const sourceOrders = listOrdersForAnalytics({ limit: 50000 });
  const orders = sourceOrders
    .filter((order) => Number(order?.createdAt || 0) >= fromTs)
    .filter((order) => (!scopedWarehouseId ? true : String(order.warehouseId || "") === scopedWarehouseId))
    .filter((order) => {
      if (!scopedCity) {
        return true;
      }
      const orderCity = String(warehouseCityMap.get(String(order.warehouseId || "")) || "");
      return orderCity === scopedCity;
    });
  const orderById = new Map(orders.map((order) => [String(order.orderId || ""), order]));

  const paidStatusSet = new Set(["PAID", "FULFILLING", "COMPLETED"]);
  const summary = {
    windowDays: rangeDays,
    fromTs,
    toTs: nowTs,
    totalOrders: orders.length,
    paidOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    pendingDispatchOrders: 0,
    gmv: 0,
    conversionRate: 0,
    cancelRate: 0,
    avgOrderAmount: 0,
    onTimeFulfillmentRate: 0,
    avgFulfillmentMinutes: 0,
    refundRate: 0,
    complaintRate: 0,
    riskBlockedCount: 0
  };

  const fulfillmentMinutes = [];
  let onTimeCount = 0;
  for (const order of orders) {
    const status = String(order.status || "");
    if (status === "CANCELLED") {
      summary.cancelledOrders += 1;
    }
    if (paidStatusSet.has(status)) {
      summary.paidOrders += 1;
    }
    if (status === "COMPLETED") {
      summary.completedOrders += 1;
    }
    if (status === "PAID" && String(order.dispatchStatus || "") === "WAITING_ACCEPT") {
      summary.pendingDispatchOrders += 1;
    }
    const paidAt = Number(order.paidAt || 0);
    const amount = Number(order?.summary?.totalAmount || 0);
    if (paidAt > 0 && Number.isFinite(amount) && amount > 0) {
      summary.gmv += amount;
    }
    const completedAt = Number(order.completedAt || 0);
    const etaMinutes = Number(order?.summary?.etaMinutes || 0);
    if (paidAt > 0 && completedAt > paidAt) {
      const minutes = Math.ceil((completedAt - paidAt) / 60000);
      fulfillmentMinutes.push(minutes);
      if (etaMinutes > 0 && minutes <= etaMinutes + DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES) {
        onTimeCount += 1;
      }
    }
  }
  summary.gmv = Number(summary.gmv.toFixed(2));
  summary.conversionRate =
    summary.totalOrders > 0 ? Number((summary.paidOrders / summary.totalOrders).toFixed(4)) : 0;
  summary.cancelRate =
    summary.totalOrders > 0 ? Number((summary.cancelledOrders / summary.totalOrders).toFixed(4)) : 0;
  summary.avgOrderAmount =
    summary.paidOrders > 0 ? Number((summary.gmv / summary.paidOrders).toFixed(2)) : 0;
  summary.onTimeFulfillmentRate =
    fulfillmentMinutes.length > 0 ? Number((onTimeCount / fulfillmentMinutes.length).toFixed(4)) : 0;
  summary.avgFulfillmentMinutes =
    fulfillmentMinutes.length > 0
      ? Number(
          (
            fulfillmentMinutes.reduce((acc, current) => acc + Number(current || 0), 0) /
            fulfillmentMinutes.length
          ).toFixed(2)
        )
      : 0;

  const sourceAfterSales = listAfterSaleTicketsForAnalytics({ limit: 50000 });
  const afterSales = sourceAfterSales
    .filter((ticket) => Number(ticket.createdAt || 0) >= fromTs)
    .filter((ticket) => {
      if (!scopedWarehouseId && !scopedCity) {
        return true;
      }
      const order = orderById.get(String(ticket.orderId || ""));
      if (!order) {
        return false;
      }
      if (scopedWarehouseId && String(order.warehouseId || "") !== scopedWarehouseId) {
        return false;
      }
      if (scopedCity) {
        const orderCity = String(warehouseCityMap.get(String(order.warehouseId || "")) || "");
        if (orderCity !== scopedCity) {
          return false;
        }
      }
      return true;
    });
  const refundDoneOrderIds = new Set(
    afterSales
      .filter(
        (ticket) =>
          String(ticket.type || "") === "REFUND" && String(ticket.refundStatus || "") === "DONE"
      )
      .map((ticket) => String(ticket.orderId || ""))
      .filter(Boolean)
  );
  summary.refundRate =
    summary.paidOrders > 0 ? Number((refundDoneOrderIds.size / summary.paidOrders).toFixed(4)) : 0;
  const complaintCount = afterSales.filter((ticket) => {
    const reason = String(ticket.reason || "");
    const description = String(ticket.description || "");
    return reason.includes("投诉") || description.includes("投诉");
  }).length;
  summary.complaintRate =
    summary.completedOrders > 0 ? Number((complaintCount / summary.completedOrders).toFixed(4)) : 0;

  const riskLogs = listRiskEvaluationLogs({ allowed: false, limit: 1000 });
  summary.riskBlockedCount = riskLogs.filter((item) => {
    if (Number(item.ts || 0) < fromTs) {
      return false;
    }
    if (scopedCity && String(item.city || "") !== scopedCity) {
      return false;
    }
    return true;
  }).length;

  const trend = [];
  const dailyMap = new Map();
  for (const order of orders) {
    const key = toDayKey(order.createdAt || nowTs);
    const existing = dailyMap.get(key) || {
      day: key,
      orderCount: 0,
      paidOrderCount: 0,
      gmv: 0
    };
    existing.orderCount += 1;
    if (paidStatusSet.has(String(order.status || ""))) {
      existing.paidOrderCount += 1;
    }
    if (Number(order.paidAt || 0) > 0) {
      existing.gmv = Number((existing.gmv + Number(order?.summary?.totalAmount || 0)).toFixed(2));
    }
    dailyMap.set(key, existing);
  }
  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    const dayTs = startOfDayTs(nowTs - offset * 24 * 3600 * 1000);
    const key = toDayKey(dayTs);
    const item = dailyMap.get(key) || {
      day: key,
      orderCount: 0,
      paidOrderCount: 0,
      gmv: 0
    };
    trend.push(item);
  }

  return {
    summary,
    trend,
    scope: {
      warehouseId: scopedWarehouseId,
      city: scopedCity,
      scopeType: String(scope.scopeType || "ALL")
    }
  };
}


// === routes =================================================================

const router = Router();

router.get("/api/ops/wechat-open/security/status", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const status = analyzeWechatOpenApiSecurityStatus();
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "WECHAT_OPEN_API_SECURITY_STATUS_VIEW",
    targetType: "wechatOpenApiSecurity",
    targetId: status.ready ? "ready" : "not_ready",
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    status
  });
});

router.get("/api/ops/permissions/policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const config = getPermissionPolicyAdminView();
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "PERMISSION_POLICY_VIEW",
    targetType: "permissionPolicy",
    targetId: String(config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config
  });
});

router.post("/api/ops/permissions/policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  try {
    const updated = updatePermissionPolicyConfig({
      version: req.body?.version,
      effectiveAt: req.body?.effectiveAt,
      policy: req.body?.policy,
      menuPolicy: req.body?.menuPolicy,
      buttonPolicy: req.body?.buttonPolicy,
      dataScopePolicy: req.body?.dataScopePolicy,
      features: req.body?.features,
      rolloutPercent: req.body?.rolloutPercent
    });
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: String(updated.version || "unknown"),
      result: "SUCCESS",
      after: {
        version: updated.version,
        effectiveAt: updated.effectiveAt,
        rolloutPercent: updated.rolloutPercent
      }
    });
    return res.json({
      ok: true,
      config: updated
    });
  } catch (err) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: "unknown",
      result: "FAILED",
      message: err?.message || "update_failed"
    });
    return res.status(400).json({
      code: "INVALID_PERMISSION_POLICY_CONFIG",
      message: err?.message || "权限策略配置不合法"
    });
  }
});

router.get("/api/ops/dashboard/overview", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const requestedWarehouseId = String(req.query.warehouseId || "");
  const requestedCity = String(req.query.city || "");
  const scope = resolveActorDataScope({
    actor,
    requestedWarehouseId,
    requestedCity,
    req
  });
  if (scope.denied) {
    return res.status(403).json({
      code: "DATA_SCOPE_DENIED",
      message: scope.message || "当前角色无权限访问该数据域"
    });
  }
  const windowDays = Math.max(1, Math.min(30, Number(req.query.windowDays || 7)));
  const overview = buildOpsDashboardOverview({
    windowDays,
    warehouseId: scope.warehouseId,
    city: scope.city,
    scope
  });
  const summary = getOpsMetricsSummary({
    windowMinutes: Math.max(1, Number(req.query.windowMinutes || OPS_MONITOR_WINDOW_MINUTES))
  });
  return res.json({
    ok: true,
    generatedAt: Date.now(),
    actor,
    dataScope: {
      scopeType: scope.scopeType,
      warehouseId: scope.warehouseId || "",
      city: scope.city || "",
      allowedWarehouseIds: scope.allowedWarehouseIds || [],
      allowedCityCodes: scope.allowedCityCodes || []
    },
    business: overview,
    platform: {
      httpMetrics: summary
    }
  });
});

router.get("/api/ops/config-center", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const snapshot = resolvePermissionSnapshot({
    role: actor.role,
    operator: actor.operator
  });
  const fullReductionRules = listFullReductionRules({ limit: 1000 });
  const abExperiments = listAbExperiments({ limit: 1000 });
  const cityPolicies = listCityCompliancePolicies({ limit: 1000 });
  const permissionConfig = actor.role === "admin" ? getPermissionPolicyAdminView() : null;
  return res.json({
    ok: true,
    generatedAt: Date.now(),
    actor,
    permission: {
      current: snapshot.current,
      currentMenu: snapshot.currentMenu,
      currentButtons: snapshot.currentButtons,
      currentDataScope: snapshot.currentDataScope,
      version: snapshot.version,
      effectiveAt: snapshot.effectiveAt,
      features: snapshot.features,
      rolloutPercent: snapshot.cohort?.rolloutPercent ?? 0,
      fullConfig: permissionConfig
    },
    risk: {
      policy: getRiskPolicyConfig(),
      cityPolicyCount: cityPolicies.length
    },
    marketing: {
      newUserGift: getNewUserGiftConfig(),
      fullReductionRuleCount: fullReductionRules.length,
      abExperimentCount: abExperiments.length
    },
    dispatch: {
      riderMaxActiveOrders: RIDER_MAX_ACTIVE_ORDERS,
      waitingTimeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      autoReassignIntervalSeconds: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
    },
    monitoring: {
      windowMinutes: OPS_MONITOR_WINDOW_MINUTES,
      errorRateThreshold: OPS_MONITOR_ERROR_RATE_THRESHOLD,
      forbiddenThreshold: OPS_MONITOR_FORBIDDEN_THRESHOLD,
      serverErrorThreshold: OPS_MONITOR_5XX_THRESHOLD
    },
    orderStateMachine: getOrderStateMachineConfig()
  });
});

router.post("/api/ops/config-center/risk-policy", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateRiskPolicyConfig({
    version: req.body?.version,
    requireRealName: req.body?.requireRealName,
    enabled: req.body?.enabled,
    whitelistBypass: req.body?.whitelistBypass,
    blockScoreThreshold: req.body?.blockScoreThreshold,
    reviewScoreThreshold: req.body?.reviewScoreThreshold,
    unknownDeviceScore: req.body?.unknownDeviceScore
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "CONFIG_CENTER_RISK_POLICY_UPDATE",
    targetType: "riskPolicy",
    targetId: String(updated.config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

router.post("/api/ops/config-center/new-user-gift", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const updated = updateNewUserGiftConfig({
    campaignId: req.body?.campaignId,
    enabled: req.body?.enabled,
    couponCode: req.body?.couponCode,
    couponName: req.body?.couponName,
    discountAmount: req.body?.discountAmount,
    minSpendAmount: req.body?.minSpendAmount,
    validDays: req.body?.validDays,
    pointsReward: req.body?.pointsReward
  });
  if (!updated.ok) {
    return res.status(400).json({
      code: updated.code,
      message: updated.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "CONFIG_CENTER_NEW_USER_GIFT_UPDATE",
    targetType: "marketingNewUserGift",
    targetId: String(updated.config.campaignId || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

router.post("/api/ops/config-center/permission-policy", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  try {
    const updated = updatePermissionPolicyConfig({
      version: req.body?.version,
      effectiveAt: req.body?.effectiveAt,
      policy: req.body?.policy,
      menuPolicy: req.body?.menuPolicy,
      buttonPolicy: req.body?.buttonPolicy,
      dataScopePolicy: req.body?.dataScopePolicy,
      features: req.body?.features,
      rolloutPercent: req.body?.rolloutPercent
    });
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "CONFIG_CENTER_PERMISSION_POLICY_UPDATE",
      targetType: "permissionPolicy",
      targetId: String(updated.version || "unknown"),
      result: "SUCCESS"
    });
    return res.json({
      ok: true,
      config: updated
    });
  } catch (err) {
    return res.status(400).json({
      code: "INVALID_PERMISSION_POLICY_CONFIG",
      message: err?.message || "权限策略配置不合法"
    });
  }
});

router.get("/api/ops/order-state-machine", requireRoles(["ops", "admin"]), (_req, res) => {
  const impact = buildOrderStateMachineImpact(getOrderStateMachineConfig());
  return res.json({
    ok: true,
    config: getOrderStateMachineConfig(),
    graph: buildOrderStateMachineGraph(getOrderStateMachineConfig()),
    impact
  });
});

router.post("/api/ops/order-state-machine/preview", requireRoles(["admin"]), async (req, res) => {
  const actor = req.actor || resolveActor(req);
  const normalized = normalizeOrderStateMachineConfig(req.body || {}, {
    fallbackVersion: getOrderStateMachineConfig().version
  });
  if (!normalized.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "ORDER_STATE_MACHINE_PREVIEW",
      targetType: "orderStateMachine",
      targetId: String(getOrderStateMachineConfig().version || "unknown"),
      result: "FAILED",
      message: normalized.message || "预演配置不合法"
    });
    return res.status(400).json({
      code: normalized.code || "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: normalized.message || "状态机配置不合法"
    });
  }
  const diff = buildOrderStateMachineDiff(getOrderStateMachineConfig(), normalized.config);
  const impactBefore = buildOrderStateMachineImpact(getOrderStateMachineConfig());
  const impactAfter = buildOrderStateMachineImpact(normalized.config);
  const alert = await trySendOrderStateMachineRiskAlert({
    trigger: "preview",
    actor,
    config: normalized.config,
    diff,
    impactAfter
  });
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "ORDER_STATE_MACHINE_PREVIEW",
    targetType: "orderStateMachine",
    targetId: String(getOrderStateMachineConfig().version || "unknown"),
    result: "SUCCESS",
    before: {
      version: getOrderStateMachineConfig().version,
      states: getOrderStateMachineConfig().states,
      transitions: getOrderStateMachineConfig().transitions
    },
    after: {
      version: normalized.config.version,
      states: normalized.config.states,
      transitions: normalized.config.transitions
    },
    meta: {
      diff,
      impactBefore: {
        riskLevel: impactBefore.riskLevel,
        warnings: impactBefore.warnings,
        outOfStateCount: impactBefore.outOfStateCount,
        activeNoOutgoingCount: impactBefore.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactBefore.missingCriticalTransitions.length
      },
      impactAfter: {
        riskLevel: impactAfter.riskLevel,
        warnings: impactAfter.warnings,
        outOfStateCount: impactAfter.outOfStateCount,
        activeNoOutgoingCount: impactAfter.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactAfter.missingCriticalTransitions.length
      },
      alert
    }
  });
  return res.json({
    ok: true,
    config: normalized.config,
    graph: buildOrderStateMachineGraph(normalized.config),
    diff,
    impactBefore,
    impactAfter,
    alert
  });
});

router.post("/api/ops/order-state-machine", requireRoles(["admin"]), async (req, res) => {
  const actor = req.actor || resolveActor(req);
  const normalized = normalizeOrderStateMachineConfig(req.body || {}, {
    fallbackVersion: getOrderStateMachineConfig().version
  });
  if (!normalized.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "ORDER_STATE_MACHINE_UPDATE",
      targetType: "orderStateMachine",
      targetId: String(getOrderStateMachineConfig().version || "unknown"),
      result: "FAILED",
      message: normalized.message || "状态机配置不合法"
    });
    return res.status(400).json({
      code: normalized.code || "INVALID_ORDER_STATE_MACHINE_CONFIG",
      message: normalized.message || "状态机配置不合法"
    });
  }
  const beforeConfig = {
    version: getOrderStateMachineConfig().version,
    states: getOrderStateMachineConfig().states,
    transitions: getOrderStateMachineConfig().transitions
  };
  const diff = buildOrderStateMachineDiff(beforeConfig, normalized.config);
  const impactBefore = buildOrderStateMachineImpact(beforeConfig);
  const impactAfter = buildOrderStateMachineImpact(normalized.config);
  setOrderStateMachineConfig(normalized.config);
  const alert = await trySendOrderStateMachineRiskAlert({
    trigger: "update",
    actor,
    config: getOrderStateMachineConfig(),
    diff,
    impactAfter
  });
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "ORDER_STATE_MACHINE_UPDATE",
    targetType: "orderStateMachine",
    targetId: String(getOrderStateMachineConfig().version || "unknown"),
    result: "SUCCESS",
    before: beforeConfig,
    after: {
      version: getOrderStateMachineConfig().version,
      states: getOrderStateMachineConfig().states,
      transitions: getOrderStateMachineConfig().transitions
    },
    meta: {
      diff,
      impactBefore: {
        riskLevel: impactBefore.riskLevel,
        warnings: impactBefore.warnings,
        outOfStateCount: impactBefore.outOfStateCount,
        activeNoOutgoingCount: impactBefore.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactBefore.missingCriticalTransitions.length
      },
      impactAfter: {
        riskLevel: impactAfter.riskLevel,
        warnings: impactAfter.warnings,
        outOfStateCount: impactAfter.outOfStateCount,
        activeNoOutgoingCount: impactAfter.activeNoOutgoingCount,
        missingCriticalTransitionCount: impactAfter.missingCriticalTransitions.length
      },
      alert
    }
  });
  return res.json({
    ok: true,
    config: getOrderStateMachineConfig(),
    graph: buildOrderStateMachineGraph(getOrderStateMachineConfig()),
    diff,
    impactBefore,
    impactAfter,
    alert
  });
});

router.get("/api/ops/order-state-machine/alerts", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const trigger = String(req.query.trigger || "")
    .trim()
    .toLowerCase();
  const sendResult = String(req.query.sendResult || "")
    .trim()
    .toUpperCase();
  const riskLevel = String(req.query.riskLevel || "HIGH")
    .trim()
    .toUpperCase();
  const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));
  const scanLimit = Math.max(100, Math.min(1000, Math.max(limit * 6, 120)));
  const applyRiskFilter = riskLevel !== "" && riskLevel !== "ALL";

  const logs = listAuditLogs({
    targetType: "orderStateMachine",
    limit: scanLimit
  });
  const items = logs
    .filter((log) => ORDER_STATE_MACHINE_ALERT_ACTIONS.includes(String(log.action || "").toUpperCase()))
    .map((log) => normalizeOrderStateMachineAlertRecord(log))
    .filter((item) => (trigger ? item.trigger === trigger : true))
    .filter((item) => (sendResult ? item.sendResult === sendResult : true))
    .filter((item) => (applyRiskFilter ? item.riskLevel === riskLevel : true))
    .slice(0, limit);

  return res.json({
    ok: true,
    count: items.length,
    scanned: logs.length,
    filters: {
      trigger: trigger || "",
      sendResult: sendResult || "",
      riskLevel: applyRiskFilter ? riskLevel : "ALL"
    },
    items
  });
});

router.get("/api/ops/metrics/summary", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const windowMinutes = Number(req.query.windowMinutes || OPS_MONITOR_WINDOW_MINUTES);
  const summary = getOpsMetricsSummary({ windowMinutes });
  return res.json({
    ok: true,
    summary,
    thresholds: {
      errorRate: OPS_MONITOR_ERROR_RATE_THRESHOLD,
      forbidden403: OPS_MONITOR_FORBIDDEN_THRESHOLD,
      server5xx: OPS_MONITOR_5XX_THRESHOLD
    }
  });
});


export default router;
