// V2 重构 M2 Round A：鉴权中间件
// 来源：原 server.js 733-762（resolveActor + requireRoles）
// 用法：
//   app.use(createTraceMiddleware({ resolveActor }));
//   router.post("/api/ops/...", requireRoles(["admin"]), handler);

import { appendAuditLog } from "../services/audit/audit.service.js";

export function resolveActor(req) {
  const role = String(req.headers["x-role"] || "customer")
    .trim()
    .toLowerCase();
  const operator = String(req.headers["x-operator"] || role || "customer").trim();
  return { role, operator };
}

export function requireRoles(allowedRoles) {
  const allowed = new Set((allowedRoles || []).map((r) => String(r).toLowerCase()));
  return (req, res, next) => {
    const actor = resolveActor(req);
    req.actor = actor;
    if (allowed.size > 0 && !allowed.has(actor.role)) {
      appendAuditLog({
        operator: actor.operator,
        role: actor.role,
        action: `AUTH_DENIED:${req.method} ${req.path}`,
        result: "DENIED",
        message: `role ${actor.role} not allowed`,
        meta: { path: req.path, method: req.method, allowedRoles: Array.from(allowed) }
      });
      return res.status(403).json({
        code: "FORBIDDEN",
        message: "当前角色无权限执行该操作"
      });
    }
    return next();
  };
}
