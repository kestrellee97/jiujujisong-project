// V2 重构 M7.3：1 个 audit ops 路由实迁
//   GET /api/ops/audit/logs  ops/finance/admin 查 audit 日志

import { Router } from "express";

import { requireRoles } from "../middlewares/auth.js";
import { listAuditLogs } from "../services/audit/audit.service.js";

const router = Router();

router.get("/api/ops/audit/logs", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const action = String(req.query.action || "");
  const operator = String(req.query.operator || "");
  const result = String(req.query.result || "");
  const targetType = String(req.query.targetType || "");
  const targetId = String(req.query.targetId || "");
  const limit = Number(req.query.limit || 100);
  const from = Number(req.query.from || 0);
  const to = Number(req.query.to || 0);
  const logs = listAuditLogs({
    action,
    operator,
    result,
    targetType,
    targetId,
    from,
    to,
    limit
  });
  return res.json({
    ok: true,
    count: logs.length,
    logs
  });
});


export default router;
