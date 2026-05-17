// V2 重构 M1 Round 3：售后 SLA 扫档
// 来源：原 server.js 3388-3403

import { logError } from "../utils/logger.js";

export function startAfterSaleSlaSweeper({ runFn, intervalMs }) {
  return setInterval(() => {
    runFn().catch((err) => {
      logError("aftersale.sla_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalMs);
}
