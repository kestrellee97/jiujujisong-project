// V2 重构 M6.3：10 个 marketing 路由实迁
//   GET  /api/marketing/full-reduction/rules           满减规则列表
//   POST /api/ops/marketing/full-reduction/upsert      创/改满减规则 + audit
//   GET  /api/ops/marketing/ab/experiments             AB 实验列表
//   POST /api/ops/marketing/ab/upsert                  创/改 AB 实验 + audit
//   POST /api/marketing/ab/assign                      为用户分配 variant + 记录 exposure
//   GET  /api/ops/marketing/ab/report                  AB 实验统计报告
//   GET  /api/ops/marketing/channel/report             渠道归因报告
//   GET  /api/marketing/new-user/gift/config           新人礼配置（read）
//   POST /api/ops/marketing/new-user/gift/config       新人礼配置（write）+ audit
//   POST /api/marketing/new-user/gift/claim            新人礼领取（含 coupon + points 副作用）

import { Router } from "express";

import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import {
  claimCouponForUser,
  upsertCoupon
} from "../services/coupon/coupon.service.js";
import { adjustMemberPoints } from "../services/member/member.service.js";
import { countOrdersByCustomer } from "../services/order/order.service.js";
import {
  listFullReductionRules,
  upsertFullReductionRule
} from "../services/marketing/full-reduction.service.js";
import {
  assignAbExperiment,
  getAbExperimentReport,
  listAbExperiments,
  upsertAbExperiment
} from "../services/marketing/ab-experiment.service.js";
import { getChannelReport } from "../services/marketing/channel-attribution.service.js";
import {
  claimNewUserGift,
  getNewUserGiftConfig,
  updateNewUserGiftConfig
} from "../services/marketing/new-user-gift.service.js";

const router = Router();

router.get("/api/marketing/full-reduction/rules", (req, res) => {
  const status = String(req.query.status || "");
  const city = String(req.query.city || "");
  const warehouseId = String(req.query.warehouseId || "");
  const limit = Number(req.query.limit || 200);
  const rules = listFullReductionRules({ status, city, warehouseId, limit });
  return res.json({
    ok: true,
    count: rules.length,
    rules
  });
});

router.post("/api/ops/marketing/full-reduction/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertFullReductionRule({
    ruleId: req.body?.ruleId,
    name: req.body?.name,
    status: req.body?.status,
    city: req.body?.city,
    warehouseId: req.body?.warehouseId,
    minSpendAmount: req.body?.minSpendAmount,
    discountAmount: req.body?.discountAmount,
    stackableWithCoupon: req.body?.stackableWithCoupon,
    startAt: req.body?.startAt,
    endAt: req.body?.endAt
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MARKETING_FULL_REDUCTION_UPSERT",
    targetType: "marketingRule",
    targetId: result.rule.ruleId,
    result: "SUCCESS",
    after: {
      status: result.rule.status,
      minSpendAmount: result.rule.minSpendAmount,
      discountAmount: result.rule.discountAmount
    }
  });
  return res.json({
    ok: true,
    rule: result.rule
  });
});

router.get("/api/ops/marketing/ab/experiments", requireRoles(["ops", "admin"]), (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 200);
  const experiments = listAbExperiments({ status, limit });
  return res.json({
    ok: true,
    count: experiments.length,
    experiments
  });
});

router.post("/api/ops/marketing/ab/upsert", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertAbExperiment({
    experimentId: req.body?.experimentId,
    name: req.body?.name,
    status: req.body?.status,
    variants: req.body?.variants,
    startAt: req.body?.startAt,
    endAt: req.body?.endAt
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MARKETING_AB_UPSERT",
    targetType: "abExperiment",
    targetId: result.experiment.experimentId,
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    experiment: result.experiment
  });
});

router.post("/api/marketing/ab/assign", (req, res) => {
  const actor = resolveActor(req);
  const experimentId = String(req.body?.experimentId || "");
  const stableSeed = String(req.body?.stableSeed || "");
  const result = assignAbExperiment({
    experimentId,
    userId: actor.operator,
    stableSeed
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    idempotent: Boolean(result.idempotent),
    assignment: result.assignment,
    experiment: result.experiment,
    exposure: result.exposure
  });
});

router.get("/api/ops/marketing/ab/report", requireRoles(["ops", "admin"]), (req, res) => {
  const experimentId = String(req.query.experimentId || "");
  const fromDate = String(req.query.fromDate || "");
  const toDate = String(req.query.toDate || "");
  const limit = Number(req.query.limit || 300);
  const rows = getAbExperimentReport({
    experimentId,
    fromDate,
    toDate,
    limit
  });
  return res.json({
    ok: true,
    count: rows.length,
    rows
  });
});

router.get("/api/ops/marketing/channel/report", requireRoles(["ops", "admin"]), (req, res) => {
  const fromDate = String(req.query.fromDate || "");
  const toDate = String(req.query.toDate || "");
  const channelCode = String(req.query.channelCode || "");
  const limit = Number(req.query.limit || 300);
  const rows = getChannelReport({ fromDate, toDate, channelCode, limit });
  return res.json({
    ok: true,
    count: rows.length,
    rows
  });
});

router.get("/api/marketing/new-user/gift/config", (req, res) => {
  const config = getNewUserGiftConfig();
  return res.json({
    ok: true,
    config
  });
});

router.post("/api/ops/marketing/new-user/gift/config", requireRoles(["ops", "admin"]), (req, res) => {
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
    action: "MARKETING_NEW_USER_GIFT_CONFIG_UPDATE",
    targetType: "marketingNewUserGift",
    targetId: updated.config.campaignId,
    result: "SUCCESS"
  });
  return res.json({
    ok: true,
    config: updated.config
  });
});

router.post("/api/marketing/new-user/gift/claim", (req, res) => {
  const actor = resolveActor(req);
  const config = getNewUserGiftConfig();
  const existedOrders = countOrdersByCustomer(actor.operator);
  if (existedOrders > 0) {
    return res.status(400).json({
      code: "NEW_USER_GIFT_NOT_ELIGIBLE",
      message: "当前账号已有下单记录，无法领取新人礼"
    });
  }
  const claimed = claimNewUserGift({
    userId: actor.operator,
    campaignId: req.body?.campaignId
  });
  if (!claimed.ok) {
    return res.status(400).json({
      code: claimed.code,
      message: claimed.message
    });
  }
  const nowTs = Date.now();
  const couponUpsert = upsertCoupon({
    couponCode: config.couponCode,
    name: config.couponName,
    status: "ACTIVE",
    discountAmount: config.discountAmount,
    minSpendAmount: config.minSpendAmount,
    perUserLimit: 1,
    claimRequired: true,
    totalLimit: 0,
    validFrom: nowTs - 3600 * 1000,
    validTo: nowTs + Number(config.validDays || 30) * 24 * 3600 * 1000,
    remark: "NEW_USER_GIFT_AUTO"
  });
  if (!couponUpsert.ok) {
    return res.status(400).json({
      code: couponUpsert.code,
      message: couponUpsert.message
    });
  }
  const couponClaim = claimCouponForUser({
    couponCode: config.couponCode,
    userId: actor.operator
  });
  if (!couponClaim.ok) {
    return res.status(400).json({
      code: couponClaim.code,
      message: couponClaim.message
    });
  }
  let pointsLedger = null;
  if (Number(config.pointsReward || 0) > 0) {
    const points = adjustMemberPoints({
      userId: actor.operator,
      delta: Math.trunc(Number(config.pointsReward || 0)),
      reason: "NEW_USER_GIFT",
      sourceType: "MARKETING",
      sourceId: String(config.campaignId || ""),
      operator: "marketing_system"
    });
    if (points.ok) {
      pointsLedger = points.ledger;
    }
  }
  return res.json({
    ok: true,
    idempotent: Boolean(claimed.idempotent),
    claim: claimed.claim,
    couponCode: config.couponCode,
    couponClaim: couponClaim.claim,
    pointsLedger
  });
});


export default router;
