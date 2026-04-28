import {
  getActorContext,
  getPermissionPolicy,
  listOrderStateMachineAlerts
} from "../../utils/api";
import { applyPermissionSnapshot, resolveRolePermissions } from "../../utils/permission";

const TRIGGER_OPTIONS = [
  { value: "", label: "全部触发" },
  { value: "preview", label: "预演 preview" },
  { value: "update", label: "更新 update" }
];
const SEND_RESULT_OPTIONS = [
  { value: "", label: "全部发送结果" },
  { value: "SENT", label: "已发送" },
  { value: "SKIPPED", label: "已跳过" },
  { value: "FAILED", label: "发送失败" }
];
const RISK_LEVEL_OPTIONS = [
  { value: "HIGH", label: "高风险(HIGH)" },
  { value: "ALL", label: "全部风险级别" }
];

function resolveSendResultMeta(resultRaw) {
  const result = String(resultRaw || "").toUpperCase();
  if (result === "SENT") {
    return { sendResultText: "已发送", sendResultClass: "jjjs-tag--success" };
  }
  if (result === "SKIPPED") {
    return { sendResultText: "已跳过", sendResultClass: "jjjs-tag--warning" };
  }
  return { sendResultText: "发送失败", sendResultClass: "jjjs-tag--error" };
}

function resolveRiskMeta(levelRaw) {
  const level = String(levelRaw || "").toUpperCase();
  if (level === "HIGH") {
    return { riskText: "HIGH", riskClass: "jjjs-tag--error" };
  }
  if (level === "LOW") {
    return { riskText: "LOW", riskClass: "jjjs-tag--success" };
  }
  return { riskText: level || "UNKNOWN", riskClass: "jjjs-tag--warning" };
}

function resolveReasonText(reasonRaw) {
  const reason = String(reasonRaw || "")
    .trim()
    .toLowerCase();
  if (reason === "sent") {
    return "已发送";
  }
  if (reason === "skipped") {
    return "已跳过";
  }
  if (reason === "cooldown") {
    return "冷却期抑制";
  }
  if (reason === "risk_not_high") {
    return "风险非 HIGH";
  }
  if (reason === "no_change") {
    return "配置无变化";
  }
  if (reason === "missing_webhook") {
    return "未配置 webhook";
  }
  if (reason === "network_error") {
    return "网络异常";
  }
  return reason || "-";
}

function normalizeAlertItem(item = {}) {
  const sendMeta = resolveSendResultMeta(item.sendResult);
  const riskMeta = resolveRiskMeta(item.riskLevel);
  const warnings = Array.isArray(item.warnings) ? item.warnings : [];
  const diffPreview = Array.isArray(item.diffPreview) ? item.diffPreview : [];
  return {
    ...item,
    ...sendMeta,
    ...riskMeta,
    triggerText: item.trigger === "update" ? "更新" : item.trigger === "preview" ? "预演" : "未知",
    reasonText: resolveReasonText(item.sendReason),
    warningsText: warnings.length > 0 ? warnings.join("；") : "无",
    diffPreviewText: diffPreview.length > 0 ? diffPreview.join("；") : "无"
  };
}

function formatJson(value) {
  if (value === undefined || value === null || value === "") {
    return "-";
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch (_err) {
    return String(value);
  }
}

function resolveAuditActionByTrigger(triggerText = "") {
  const trigger = String(triggerText || "")
    .trim()
    .toLowerCase();
  if (trigger === "preview") {
    return "ORDER_STATE_MACHINE_PREVIEW";
  }
  if (trigger === "update") {
    return "ORDER_STATE_MACHINE_UPDATE";
  }
  return "";
}

Page({
  data: {
    loading: false,
    error: "",
    actorRole: "customer",
    canViewAlerts: false,
    triggerOptions: TRIGGER_OPTIONS,
    triggerIndex: 0,
    sendResultOptions: SEND_RESULT_OPTIONS,
    sendResultIndex: 0,
    riskLevelOptions: RISK_LEVEL_OPTIONS,
    riskLevelIndex: 0,
    alerts: [],
    selectedAlertLogId: "",
    selectedAlertDetail: null
  },

  async onLoad(query) {
    const trigger = String(query?.trigger || "").trim().toLowerCase();
    const sendResult = String(query?.sendResult || "")
      .trim()
      .toUpperCase();
    const riskLevel = String(query?.riskLevel || "HIGH")
      .trim()
      .toUpperCase();
    const triggerIndex = Math.max(
      0,
      TRIGGER_OPTIONS.findIndex((item) => item.value === trigger)
    );
    const sendResultIndex = Math.max(
      0,
      SEND_RESULT_OPTIONS.findIndex((item) => item.value === sendResult)
    );
    const riskLevelIndex = Math.max(
      0,
      RISK_LEVEL_OPTIONS.findIndex((item) => item.value === riskLevel)
    );
    this.setData({
      triggerIndex,
      sendResultIndex,
      riskLevelIndex
    });
    await this.syncPermissionPolicy();
    this.loadActorContext();
    this.fetchAlerts();
  },

  async onShow() {
    await this.syncPermissionPolicy();
    this.loadActorContext();
    this.fetchAlerts();
  },

  async syncPermissionPolicy() {
    try {
      const snapshot = await getPermissionPolicy();
      applyPermissionSnapshot(snapshot || {});
    } catch (_err) {
      // fallback to local permission defaults
    }
  },

  loadActorContext() {
    const actor = getActorContext();
    const role = String(actor.role || "customer").toLowerCase();
    const perm = resolveRolePermissions(role);
    this.setData({
      actorRole: role,
      canViewAlerts: Boolean(perm.auditLogsAccess)
    });
  },

  onChangeTrigger(event) {
    this.setData({
      triggerIndex: Number(event.detail.value || 0)
    });
    this.fetchAlerts();
  },

  onChangeSendResult(event) {
    this.setData({
      sendResultIndex: Number(event.detail.value || 0)
    });
    this.fetchAlerts();
  },

  onChangeRiskLevel(event) {
    this.setData({
      riskLevelIndex: Number(event.detail.value || 0)
    });
    this.fetchAlerts();
  },

  async fetchAlerts() {
    if (!this.data.canViewAlerts) {
      this.setData({
        error: "当前角色无告警记录查看权限（需 ops/finance/admin）",
        alerts: []
      });
      return;
    }
    const trigger = this.data.triggerOptions[this.data.triggerIndex]?.value || "";
    const sendResult = this.data.sendResultOptions[this.data.sendResultIndex]?.value || "";
    const riskLevel = this.data.riskLevelOptions[this.data.riskLevelIndex]?.value || "HIGH";
    this.setData({ loading: true, error: "" });
    try {
      const res = await listOrderStateMachineAlerts({
        trigger,
        sendResult,
        riskLevel,
        limit: 100
      });
      const alerts = Array.isArray(res.items) ? res.items.map((item) => normalizeAlertItem(item)) : [];
      const selectedAlertLogId = String(this.data.selectedAlertLogId || "");
      const selected = alerts.find((item) => item.logId === selectedAlertLogId) || null;
      this.setData({
        alerts,
        selectedAlertLogId: selected?.logId || "",
        selectedAlertDetail: selected ? this.buildAlertDetail(selected) : null
      });
    } catch (err) {
      this.setData({
        error: err.message || "加载状态机告警记录失败",
        alerts: [],
        selectedAlertLogId: "",
        selectedAlertDetail: null
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  buildAlertDetail(item = {}) {
    return {
      logId: item.logId,
      at: item.at,
      trigger: item.trigger || "",
      triggerText: item.triggerText,
      version: item.version || item.targetId || "-",
      targetId: item.targetId || "",
      operator: item.operator || "-",
      role: item.role || "-",
      riskText: item.riskText || "-",
      riskClass: item.riskClass || "jjjs-tag--warning",
      sendResultText: item.sendResultText || "-",
      sendResultClass: item.sendResultClass || "jjjs-tag--warning",
      reasonText: item.reasonText || "-",
      warningsText: item.warningsText || "-",
      outOfStateCount: Number(item.outOfStateCount || 0),
      activeNoOutgoingCount: Number(item.activeNoOutgoingCount || 0),
      missingCriticalTransitionCount: Number(item.missingCriticalTransitionCount || 0),
      diffPreviewText: item.diffPreviewText || "-",
      impactAfterJson: formatJson(item.impactAfter),
      alertJson: formatJson(item.alert)
    };
  },

  onTapViewDetail(event) {
    const logId = String(event.currentTarget.dataset.logId || "");
    if (!logId) {
      return;
    }
    const selected = (this.data.alerts || []).find((item) => item.logId === logId);
    if (!selected) {
      return;
    }
    this.setData({
      selectedAlertLogId: logId,
      selectedAlertDetail: this.buildAlertDetail(selected)
    });
  },

  onTapClearDetail() {
    this.setData({
      selectedAlertLogId: "",
      selectedAlertDetail: null
    });
  },

  onTapOpenAuditLogByDetail() {
    const detail = this.data.selectedAlertDetail || {};
    const action = resolveAuditActionByTrigger(detail.trigger);
    const query = [];
    if (action) {
      query.push(`action=${encodeURIComponent(action)}`);
    }
    query.push(`targetType=${encodeURIComponent("orderStateMachine")}`);
    if (detail.operator && detail.operator !== "-") {
      query.push(`operator=${encodeURIComponent(detail.operator)}`);
    }
    const targetId = detail.targetId && detail.targetId !== "-" ? detail.targetId : detail.version;
    if (targetId && targetId !== "-") {
      query.push(`targetId=${encodeURIComponent(targetId)}`);
    }
    const suffix = query.length > 0 ? `?${query.join("&")}` : "";
    wx.navigateTo({
      url: `/pages/audit-logs/index${suffix}`
    });
  }
});
