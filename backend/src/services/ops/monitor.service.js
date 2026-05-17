// V2 重构 M7.2：ops 域 monitor 抽出
// 来源：server.js L670-705 runOpsMonitorSweep（V2 重构最后一个 sweeper runFn）
// 调用方：server.js sweeper hookup (startOpsMonitorSweeper) + 未来 routes/ops.routes.js
//        可手动触发（虽然目前没有 ops/monitor/run 路由）。

import {
  OPS_MONITOR_5XX_THRESHOLD,
  OPS_MONITOR_ALERT_COOLDOWN_MINUTES,
  OPS_MONITOR_ERROR_RATE_THRESHOLD,
  OPS_MONITOR_FORBIDDEN_THRESHOLD,
  OPS_MONITOR_WINDOW_MINUTES
} from "../../config/constants.js";
import { logInfo } from "../../utils/logger.js";
import {
  canTriggerOpsAlert,
  getOpsMetricsSummary,
  markOpsAlertTriggered,
  shouldSendOpsHealthAlert
} from "../../utils/monitoring.js";
import { sendOpsHealthAlert } from "../../utils/alerts.js";

export async function runOpsMonitorSweep({ trigger = "scheduler" } = {}) {
  const summary = getOpsMetricsSummary({ windowMinutes: OPS_MONITOR_WINDOW_MINUTES });
  const shouldAlert = shouldSendOpsHealthAlert({
    summary,
    errorRateThreshold: OPS_MONITOR_ERROR_RATE_THRESHOLD,
    forbiddenThreshold: OPS_MONITOR_FORBIDDEN_THRESHOLD,
    serverErrorThreshold: OPS_MONITOR_5XX_THRESHOLD
  });
  let alert = { ok: false, skipped: true, reason: "below_threshold" };
  if (
    shouldAlert &&
    canTriggerOpsAlert({
      cooldownMs: OPS_MONITOR_ALERT_COOLDOWN_MINUTES * 60 * 1000
    })
  ) {
    alert = await sendOpsHealthAlert({
      summary,
      windowMinutes: OPS_MONITOR_WINDOW_MINUTES
    });
    if (alert.ok) {
      markOpsAlertTriggered();
    }
  }
  logInfo("ops.monitor_sweep", {
    trigger,
    windowMinutes: OPS_MONITOR_WINDOW_MINUTES,
    total: summary.total,
    forbidden403: summary.forbidden403,
    server5xx: summary.server5xx,
    alert: alert?.ok === true ? "sent" : "skipped"
  });
  return {
    trigger,
    summary,
    alert
  };
}
