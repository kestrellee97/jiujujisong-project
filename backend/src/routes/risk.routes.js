// V2 重构 M7.3：10 个 risk + compliance 路由实迁
//   GET  /api/ops/risk/policy                    risk 策略读
//   POST /api/ops/risk/policy                    risk 策略写 + audit
//   GET  /api/ops/risk/users                     用户标签列表
//   POST /api/ops/risk/user/upsert               用户标签写
//   GET  /api/ops/risk/devices                   设备风险档案列表
//   POST /api/ops/risk/device/upsert             设备风险档案写
//   GET  /api/ops/compliance/city-policies       城市合规策略列表
//   POST /api/ops/compliance/city-policy/upsert  城市合规策略写
//   POST /api/risk/evaluate                      下单风险评估
//   GET  /api/ops/risk/evaluations               风险评估历史

import { Router } from "express";

import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import {
  evaluateOrderRisk,
  getCityCompliancePolicy,
  getRiskPolicyConfig,
  listCityCompliancePolicies,
  listDeviceRiskProfiles,
  listRiskEvaluationLogs,
  listRiskUserLabels,
  updateRiskPolicyConfig,
  upsertCityCompliancePolicy,
  upsertDeviceRiskProfile,
  upsertRiskUserLabel
} from "../services/risk/risk-control.service.js";

const router = Router();

router.get("/api/ops/risk/policy", requireRoles(["ops", "admin"]), (_req, res) => {
  return res.json({
    ok: true,
    config: getRiskPolicyConfig()
  });
});

router.post("/api/ops/risk/policy", requireRoles(["ops", "admin"]), (req, res) => {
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
    action: "RISK_POLICY_UPDATE",
    targetType: "riskPolicy",
    targetId: String(updated.config.version || "unknown"),
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

router.get("/api/ops/risk/users", requireRoles(["ops", "admin"]), (req, res) => {
  const label = String(req.query.label || "");
  const limit = Number(req.query.limit || 200);
  const items = listRiskUserLabels({ label, limit });
  return res.json({
    ok: true,
    count: items.length,
    users: items
  });
});

router.post("/api/ops/risk/user/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertRiskUserLabel({
    userId: req.body?.userId,
    label: req.body?.label,
    reason: req.body?.reason,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    ...result
  });
});

router.get("/api/ops/risk/devices", requireRoles(["ops", "admin"]), (req, res) => {
  const limit = Number(req.query.limit || 200);
  const items = listDeviceRiskProfiles({ limit });
  return res.json({
    ok: true,
    count: items.length,
    devices: items
  });
});

router.post("/api/ops/risk/device/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertDeviceRiskProfile({
    deviceFingerprint: req.body?.deviceFingerprint,
    score: req.body?.score,
    label: req.body?.label,
    reason: req.body?.reason,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    profile: result.profile
  });
});

router.get("/api/ops/compliance/city-policies", requireRoles(["ops", "admin"]), (req, res) => {
  const city = String(req.query.city || "");
  const limit = Number(req.query.limit || 200);
  const list = listCityCompliancePolicies({ city, limit });
  return res.json({
    ok: true,
    count: list.length,
    policies: list
  });
});

router.post("/api/ops/compliance/city-policy/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertCityCompliancePolicy({
    city: req.body?.city,
    enabled: req.body?.enabled,
    allowSale: req.body?.allowSale,
    minAge: req.body?.minAge,
    saleStartHour: req.body?.saleStartHour,
    saleEndHour: req.body?.saleEndHour,
    remark: req.body?.remark,
    operator: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    policy: result.policy
  });
});

router.post("/api/risk/evaluate", requireRoles(["ops", "admin"]), (req, res) => {
  const city = String(req.body?.city || "").trim();
  const fallbackCityPolicy = getCityCompliancePolicy(city);
  const risk = evaluateOrderRisk({
    userId: req.body?.userId,
    deviceFingerprint: req.body?.deviceFingerprint,
    realNameVerified: req.body?.realNameVerified,
    userAge: req.body?.userAge,
    city: city || fallbackCityPolicy?.city || "",
    currentHour: req.body?.currentHour
  });
  return res.json({
    ok: true,
    risk
  });
});

router.get("/api/ops/risk/evaluations", requireRoles(["ops", "admin"]), (req, res) => {
  const allowed = req.query.allowed;
  const code = String(req.query.code || "");
  const userId = String(req.query.userId || "");
  const city = String(req.query.city || "");
  const limit = Number(req.query.limit || 200);
  const items = listRiskEvaluationLogs({
    allowed,
    code,
    userId,
    city,
    limit
  });
  return res.json({
    ok: true,
    count: items.length,
    evaluations: items
  });
});


export default router;
