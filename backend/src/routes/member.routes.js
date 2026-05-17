// V2 重构 M6.3：5 个 member 路由实迁
//   GET  /api/member/profile              个人资料 + 积分流水
//   GET  /api/member/benefits             会员权益快照
//   POST /api/member/coupon/claim         领取优惠券
//   GET  /api/member/coupons              我的优惠券列表
//   POST /api/ops/member/points/adjust    ops/admin 手动调点 + audit + 自动发等级专属券

import { Router } from "express";

import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import { claimCouponForUser, listUserCoupons } from "../services/coupon/coupon.service.js";
import { grantExclusiveCouponsForUser } from "../services/coupon/exclusive-grant.service.js";
import {
  adjustMemberPoints,
  getMemberBenefitsSnapshot,
  getMemberProfile,
  listMemberPointsLedger
} from "../services/member/member.service.js";

const router = Router();

router.get("/api/member/profile", (req, res) => {
  const actor = resolveActor(req);
  const profile = getMemberProfile(actor.operator);
  return res.json({
    ok: true,
    profile,
    pointsLedger: listMemberPointsLedger({ userId: actor.operator, limit: Number(req.query.limit || 20) })
  });
});

router.get("/api/member/benefits", (req, res) => {
  const actor = resolveActor(req);
  const snapshot = getMemberBenefitsSnapshot(actor.operator);
  return res.json({
    ok: true,
    snapshot
  });
});

router.post("/api/member/coupon/claim", (req, res) => {
  const actor = resolveActor(req);
  const couponCode = String(req.body?.couponCode || "");
  if (!couponCode) {
    return res.status(400).json({
      code: "INVALID_COUPON_CODE",
      message: "couponCode 不能为空"
    });
  }
  const result = claimCouponForUser({
    couponCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    claimed: true,
    idempotent: Boolean(result.idempotent),
    claim: result.claim
  });
});

router.get("/api/member/coupons", (req, res) => {
  const actor = resolveActor(req);
  const coupons = listUserCoupons({ userId: actor.operator });
  return res.json({
    ok: true,
    coupons,
    count: coupons.length
  });
});

router.post("/api/ops/member/points/adjust", requireRoles(["ops", "admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const userId = String(req.body?.userId || "").trim();
  const delta = Number(req.body?.delta || 0);
  const reason = String(req.body?.reason || "OPS_MANUAL_ADJUST");
  if (!userId || !Number.isFinite(delta) || Math.trunc(delta) === 0) {
    return res.status(400).json({
      code: "INVALID_MEMBER_POINTS_ADJUST_REQUEST",
      message: "缺少 userId 或 delta 非法（delta 需为非 0 整数）"
    });
  }
  const result = adjustMemberPoints({
    userId,
    delta: Math.trunc(delta),
    reason,
    sourceType: "OPS",
    sourceId: String(req.body?.sourceId || ""),
    operator: actor.operator
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "MEMBER_POINTS_ADJUST",
      targetType: "member",
      targetId: userId,
      result: "FAILED",
      message: result.message
    });
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  const benefitsSnapshot = getMemberBenefitsSnapshot(userId);
  const grantedCoupons = grantExclusiveCouponsForUser(
    userId,
    Array.isArray(benefitsSnapshot?.benefits?.exclusiveCouponCodes)
      ? benefitsSnapshot.benefits.exclusiveCouponCodes
      : []
  );
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "MEMBER_POINTS_ADJUST",
    targetType: "member",
    targetId: userId,
    result: "SUCCESS",
    after: {
      delta: result.ledger.delta,
      points: result.profile.points,
      level: result.profile.level,
      grantedCoupons: grantedCoupons.map((item) => item.couponCode)
    }
  });
  return res.json({
    ok: true,
    profile: result.profile,
    ledger: result.ledger,
    benefits: benefitsSnapshot,
    grantedCoupons
  });
});


export default router;
