// V2 重构 M1 Round 3：trace 中间件抽离
// 来源：原 server.js 776-803
// 职责：注入 traceId、记录请求耗时与状态码、调 monitoring 与 logger
// resolveActor 由调用方传入（暂留 server.js 内，M7 重构 permission 时一并迁出）

import { recordHttpMetric } from "../utils/monitoring.js";
import { createTraceId, logInfo } from "../utils/logger.js";

export function createTraceMiddleware({ resolveActor }) {
  return function traceMiddleware(req, res, next) {
    const traceId = String(req.headers["x-trace-id"] || "").trim() || createTraceId();
    req.traceId = traceId;
    req.requestAt = Date.now();
    res.setHeader("x-trace-id", traceId);
    res.on("finish", () => {
      const elapsedMs = Math.max(0, Date.now() - Number(req.requestAt || Date.now()));
      const actor = req.actor || resolveActor(req);
      recordHttpMetric({
        ts: Date.now(),
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        elapsedMs
      });
      logInfo("http.request", {
        traceId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        elapsedMs,
        role: actor.role,
        operator: actor.operator,
        ip: req.ip
      });
    });
    next();
  };
}
