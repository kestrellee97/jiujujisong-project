// V2 重构 M6.3：2 个 coupon ops 路由实迁
//   GET  /api/ops/coupons         列优惠券（ops/finance/admin）
//   POST /api/ops/coupons/upsert  创/改优惠券（admin 含 audit）

import { Router } from "express";

import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import { listCoupons, upsertCoupon } from "../services/coupon/coupon.service.js";

const router = Router();

router.get("/api/ops/coupons", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 200);
  const items = listCoupons({ status, limit });
  return res.json({
    ok: true,
    count: items.length,
    coupons: items
  });
});

router.post("/api/ops/coupons/upsert", requireRoles(["admin"]), (req, res) => {
  const actor = req.actor || resolveActor(req);
  const result = upsertCoupon({
    couponCode: req.body?.couponCode,
    name: req.body?.name,
    status: req.body?.status,
    discountAmount: req.body?.discountAmount,
    minSpendAmount: req.body?.minSpendAmount,
    perUserLimit: req.body?.perUserLimit,
    claimRequired: req.body?.claimRequired,
    totalLimit: req.body?.totalLimit,
    validFrom: req.body?.validFrom,
    validTo: req.body?.validTo,
    remark: req.body?.remark
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "COUPON_UPSERT",
      targetType: "coupon",
      targetId: String(req.body?.couponCode || ""),
      result: "FAILED",
      message: result.message
    });
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "COUPON_UPSERT",
    targetType: "coupon",
    targetId: result.coupon.couponCode,
    result: "SUCCESS",
    after: {
      status: result.coupon.status,
      discountAmount: result.coupon.discountAmount,
      minSpendAmount: result.coupon.minSpendAmount
    }
  });
  return res.json({
    ok: true,
    coupon: result.coupon
  });
});


export default router;
