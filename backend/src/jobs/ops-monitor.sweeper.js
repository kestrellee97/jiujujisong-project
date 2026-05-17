// V2 重构 M1 Round 3：运营监控扫档
// 来源：原 server.js 3405-3417

import { logError } from "../utils/logger.js";

export function startOpsMonitorSweeper({ runFn, intervalMs }) {
  return setInterval(() => {
    runFn().catch((err) => {
      logError("ops.monitor_scheduler_error", {
        message: err?.message || "unknown_error"
      });
    });
  }, intervalMs);
}
