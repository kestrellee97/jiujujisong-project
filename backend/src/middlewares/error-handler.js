// V2 重构 M1 Round 3：全局 error handler
// 来源：原 server.js 6475-6490

import { logError } from "../utils/logger.js";

export function errorHandler(err, req, res, _next) {
  const traceId = String(req?.traceId || "");
  logError("http.unhandled_error", {
    traceId,
    method: req?.method,
    path: req?.path,
    message: err?.message || "unknown_error"
  });
  if (res.headersSent) {
    return;
  }
  res.status(500).json({
    code: "INTERNAL_ERROR",
    message: "系统繁忙，请稍后重试"
  });
}
