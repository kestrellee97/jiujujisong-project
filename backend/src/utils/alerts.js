const REFUND_ALERT_WEBHOOK_URL = String(process.env.REFUND_ALERT_WEBHOOK_URL || "");
const REFUND_ALERT_ERROR_THRESHOLD = Math.max(
  1,
  Number(process.env.REFUND_ALERT_ERROR_THRESHOLD || 1)
);
const AFTERSALE_SLA_ALERT_WEBHOOK_URL = String(
  process.env.AFTERSALE_SLA_ALERT_WEBHOOK_URL || REFUND_ALERT_WEBHOOK_URL || ""
);
const OPS_ALERT_WEBHOOK_URL = String(
  process.env.OPS_ALERT_WEBHOOK_URL || REFUND_ALERT_WEBHOOK_URL || ""
);
const ORDER_STATE_MACHINE_ALERT_WEBHOOK_URL = String(
  process.env.ORDER_STATE_MACHINE_ALERT_WEBHOOK_URL || OPS_ALERT_WEBHOOK_URL || ""
);
const ORDER_STATE_MACHINE_ALERT_COOLDOWN_MINUTES = Math.max(
  0,
  Number(process.env.ORDER_STATE_MACHINE_ALERT_COOLDOWN_MINUTES || 10)
);
let lastOrderStateMachineAlertAt = 0;

function buildAlertText({ mode, trigger, summary }) {
  return [
    "[酒局急送] 退款对账告警",
    `模式: ${mode}`,
    `触发: ${trigger}`,
    `扫描: ${summary.scanned}`,
    `成功补偿: ${summary.completed}`,
    `失败补偿: ${summary.failed}`,
    `处理中: ${summary.processing}`,
    `异常: ${summary.errors}`
  ].join("\n");
}

async function sendWebhookText(webhookUrl, content) {
  if (!webhookUrl) {
    return { ok: false, skipped: true, reason: "missing_webhook" };
  }
  const payloads = [
    { msgtype: "text", text: { content } },
    { text: content },
    { content }
  ];
  let lastError = "";
  for (const payload of payloads) {
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        return { ok: true };
      }
      lastError = `status_${res.status}`;
    } catch (_err) {
      lastError = "network_error";
    }
  }
  return { ok: false, skipped: false, reason: lastError || "unknown" };
}

export function shouldSendRefundReconcileAlert(summary) {
  return Number(summary?.errors || 0) >= REFUND_ALERT_ERROR_THRESHOLD;
}

export async function sendRefundReconcileAlert({ mode, trigger, summary }) {
  const content = buildAlertText({ mode, trigger, summary });
  return sendWebhookText(REFUND_ALERT_WEBHOOK_URL, content);
}

export async function sendAfterSaleSlaAlert({ trigger = "manual", summary }) {
  const items = Array.isArray(summary?.items) ? summary.items : [];
  const preview = items
    .slice(0, 5)
    .map((item) => `${item.afterSaleId}(${item.code}, ${item.overdueMinutes}m)`)
    .join("; ");
  const content = [
    "[酒局急送] 售后 SLA 升级告警",
    `触发: ${trigger}`,
    `扫描: ${summary?.scanned || 0}`,
    `审核超时: ${summary?.overdueReview || 0}`,
    `处理超时: ${summary?.overdueProcessing || 0}`,
    `告警发送: ${summary?.alertsSent || 0}`,
    `告警抑制: ${summary?.alertsSkipped || 0}`,
    `样例: ${preview || "无"}`
  ].join("\n");
  return sendWebhookText(AFTERSALE_SLA_ALERT_WEBHOOK_URL, content);
}

export async function sendOpsHealthAlert({ summary, windowMinutes = 5 }) {
  const content = [
    "[酒局急送] 生产监控告警",
    `窗口: ${windowMinutes} 分钟`,
    `请求总量: ${summary?.total || 0}`,
    `2xx: ${summary?.success2xx || 0}`,
    `4xx: ${summary?.client4xx || 0}`,
    `403: ${summary?.forbidden403 || 0}`,
    `5xx: ${summary?.server5xx || 0}`,
    `平均耗时: ${summary?.avgElapsedMs || 0}ms`,
    `P95耗时: ${summary?.p95ElapsedMs || 0}ms`
  ].join("\n");
  return sendWebhookText(OPS_ALERT_WEBHOOK_URL, content);
}

export async function sendOrderStateMachineAlert({
  trigger = "update",
  actor = {},
  config = {},
  impact = {},
  diff = {}
} = {}) {
  if (String(impact?.riskLevel || "").toUpperCase() !== "HIGH") {
    return { ok: false, skipped: true, reason: "risk_not_high" };
  }
  const nowMs = Date.now();
  const cooldownMs = ORDER_STATE_MACHINE_ALERT_COOLDOWN_MINUTES * 60 * 1000;
  if (cooldownMs > 0 && lastOrderStateMachineAlertAt > 0 && nowMs - lastOrderStateMachineAlertAt < cooldownMs) {
    return { ok: false, skipped: true, reason: "cooldown" };
  }
  const warnings = Array.isArray(impact?.warnings) ? impact.warnings.slice(0, 3) : [];
  const missingCritical = Array.isArray(impact?.missingCriticalTransitions)
    ? impact.missingCriticalTransitions.slice(0, 3)
    : [];
  const diffLines = Array.isArray(diff?.lines) ? diff.lines.slice(0, 4) : [];
  const content = [
    "[酒局急送] 订单状态机高风险告警",
    `触发: ${trigger}`,
    `操作者: ${String(actor?.operator || "unknown")}(${String(actor?.role || "unknown")})`,
    `版本: ${String(config?.version || "unknown")}`,
    `风险级别: ${String(impact?.riskLevel || "HIGH")}`,
    `状态外订单: ${Number(impact?.outOfStateCount || 0)}`,
    `进行中无出边: ${Number(impact?.activeNoOutgoingCount || 0)}`,
    `关键流转缺失: ${Array.isArray(impact?.missingCriticalTransitions) ? impact.missingCriticalTransitions.length : 0}`,
    `告警摘要: ${warnings.length > 0 ? warnings.join("；") : "无"}`,
    `缺失样例: ${missingCritical.length > 0 ? missingCritical.map((item) => `${item.from}->${item.to}`).join("；") : "无"}`,
    `Diff: ${diffLines.length > 0 ? diffLines.join("；") : "无"}`
  ].join("\n");
  const sent = await sendWebhookText(ORDER_STATE_MACHINE_ALERT_WEBHOOK_URL, content);
  if (sent.ok) {
    lastOrderStateMachineAlertAt = nowMs;
  }
  return sent;
}
