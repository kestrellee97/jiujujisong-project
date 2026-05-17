// V2 重构 M2 Round B：实迁 meta 域路由（1 条）
// 来源：原 server.js 3170-3180

import { Router } from "express";
import { resolveActor } from "../middlewares/auth.js";
import { resolvePermissionSnapshot } from "../services/permission/permission-policy.service.js";

const router = Router();

router.get("/api/meta/permissions", (req, res) => {
  const actor = resolveActor(req);
  const snapshot = resolvePermissionSnapshot({
    role: actor.role,
    operator: actor.operator
  });
  return res.json({
    ok: true,
    ...snapshot
  });
});

export default router;
