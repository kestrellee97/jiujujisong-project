// V2 重构 M1 Round 3：退款对账扫档
// 来源：原 server.js 3370-3386
// 行为：runFn 是 async；失败时 logError 但不中断后续轮询

import { logError } from "../utils/logger.js";

export function startRefundReconcileSweeper({ runFn, intervalMs }) {
  return setInterval(() => {
    runFn().catch((err) => {
      logError("refund.reconcile_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalMs);
}
