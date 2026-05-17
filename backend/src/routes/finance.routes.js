// V2 重构 M5.3：3 个 finance 路由实迁（M2 Round A 骨架 → 填实）
// 路径：
//   GET /api/finance/ledger          按 from/to/type/channel/orderId/afterSaleId/refundId/limit 查 ledger
//   GET /api/finance/report/daily    按日 finance 汇总
//   GET /api/finance/report/monthly  按月 finance 汇总

import { Router } from "express";

import { requireRoles } from "../middlewares/auth.js";
import {
  getFinanceDailyReport,
  getFinanceMonthlyReport,
  listFinanceLedger
} from "../services/finance/finance.service.js";

const router = Router();

router.get("/api/finance/ledger", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const from = Number(req.query.from || 0);
  const to = Number(req.query.to || 0);
  const type = String(req.query.type || "");
  const channel = String(req.query.channel || "");
  const orderId = String(req.query.orderId || "");
  const afterSaleId = String(req.query.afterSaleId || "");
  const refundId = String(req.query.refundId || "");
  const limit = Number(req.query.limit || 100);
  const items = listFinanceLedger({
    from,
    to,
    type,
    channel,
    orderId,
    afterSaleId,
    refundId,
    limit
  });
  return res.json({
    ok: true,
    count: items.length,
    entries: items
  });
});

router.get("/api/finance/report/daily", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const date = String(req.query.date || "");
  const { report, entries } = getFinanceDailyReport({ date });
  return res.json({
    ok: true,
    report,
    entries
  });
});

router.get("/api/finance/report/monthly", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const month = String(req.query.month || "");
  const { report, entries } = getFinanceMonthlyReport({ month });
  return res.json({
    ok: true,
    report,
    entries
  });
});

export default router;
