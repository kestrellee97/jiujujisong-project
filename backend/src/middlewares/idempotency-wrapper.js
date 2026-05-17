// V2 重构 M3 Round A：route handler 装饰器
// 来源：原 server.js 1003-1057（runWithIdempotency）
// 用法：app.post("/api/xxx", (req, res) => runWithIdempotency(req, res, { scope, handler }));
// 性质：HTTP-aware（接收 req/res），故放 middlewares 层

import {
  buildIdempotencyFingerprint,
  claimIdempotency,
  completeIdempotency,
  releaseIdempotency
} from "../services/order/idempotency.service.js";
import { logError } from "../utils/logger.js";

export async function runWithIdempotency(req, res, { scope, handler }) {
  const idempotencyKey = String(req.headers["x-idempotency-key"] || "").trim();
  if (!idempotencyKey) {
    const direct = await handler({ enabled: false, key: "" });
    return res.status(direct.statusCode || 200).json(direct.body || {});
  }
  const claim = claimIdempotency({
    scope: String(scope || req.path),
    key: idempotencyKey,
    fingerprint: buildIdempotencyFingerprint({
      method: req.method,
      path: req.path,
      body: req.body || {}
    })
  });
  if (!claim.ok) {
    return res.status(409).json({
      code: claim.code,
      message: claim.message
    });
  }
  if (claim.replay) {
    return res.status(claim.record.statusCode || 200).json({
      ...(claim.record.response || {}),
      idempotent: true,
      replayed: true
    });
  }

  try {
    const out = await handler({ enabled: true, key: idempotencyKey });
    const statusCode = Number(out?.statusCode || 200);
    const body = out?.body || {};
    completeIdempotency({
      claimKey: claim.claimKey,
      statusCode,
      response: body
    });
    return res.status(statusCode).json({
      ...body,
      idempotent: false
    });
  } catch (err) {
    releaseIdempotency({ claimKey: claim.claimKey });
    logError("idempotency.handler_error", {
      traceId: String(req.traceId || ""),
      scope: String(scope || req.path),
      message: err?.message || "unknown_error"
    });
    return res.status(500).json({
      code: "INTERNAL_ERROR",
      message: "系统繁忙，请稍后重试"
    });
  }
}
