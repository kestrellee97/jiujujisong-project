import { getActorContext, getPermissionPolicy, listAuditLogs } from "../../utils/api";
import { applyPermissionSnapshot, resolveRolePermissions } from "../../utils/permission";

const ACTION_OPTIONS = [
  { value: "", label: "全部动作" },
  { value: "AFTERSALE_REVIEW", label: "售后审核" },
  { value: "AFTERSALE_PROGRESS", label: "售后推进" },
  { value: "AFTERSALE_REFUND_REQUEST", label: "发起退款" },
  { value: "REFUND_RECONCILE_RUN", label: "退款对账" },
  { value: "ORDER_STATE_MACHINE_PREVIEW", label: "状态机预演" },
  { value: "ORDER_STATE_MACHINE_UPDATE", label: "状态机更新" }
];
const RESULT_OPTIONS = [
  { value: "", label: "全部结果" },
  { value: "SUCCESS", label: "成功" },
  { value: "DENIED", label: "拒绝" },
  { value: "FAILED", label: "失败" }
];
const TARGET_TYPE_OPTIONS = [
  { value: "", label: "全部目标" },
  { value: "order", label: "订单(order)" },
  { value: "afterSale", label: "售后(afterSale)" },
  { value: "refund", label: "退款(refund)" },
  { value: "afterSaleSla", label: "售后SLA(afterSaleSla)" },
  { value: "orderStateMachine", label: "状态机(orderStateMachine)" }
];

function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch (_err) {
    return String(value);
  }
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

function buildDiffLines(before, after, maxLines = 20) {
  if (!before && !after) {
    return [];
  }
  if (typeof before !== "object" || typeof after !== "object" || !before || !after) {
    return safeStringify(before) === safeStringify(after) ? [] : ["值发生变更"];
  }
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const lines = [];
  for (const key of keys) {
    const b = before[key];
    const a = after[key];
    if (safeStringify(b) !== safeStringify(a)) {
      lines.push(`${key}: ${safeStringify(b)} -> ${safeStringify(a)}`);
    }
    if (lines.length >= maxLines) {
      break;
    }
  }
  return lines;
}

function resolveResultMeta(resultRaw) {
  const result = String(resultRaw || "").toUpperCase();
  if (result === "SUCCESS") {
    return { resultText: "成功", resultClass: "jjjs-tag--success" };
  }
  if (result === "DENIED") {
    return { resultText: "拒绝", resultClass: "jjjs-tag--warning" };
  }
  return { resultText: result || "失败", resultClass: "jjjs-tag--error" };
}

function normalizeLog(item = {}) {
  const resultMeta = resolveResultMeta(item.result);
  return {
    ...item,
    ...resultMeta,
    roleText: String(item.role || "-").toLowerCase(),
    targetTypeText: String(item.targetType || "-"),
    targetIdText: String(item.targetId || "-"),
    hasDetail:
      item.before !== null ||
      item.after !== null ||
      (item.meta && typeof item.meta === "object" && Object.keys(item.meta).length > 0)
  };
}

Page({
  data: {
    loading: false,
    actionOptions: ACTION_OPTIONS,
    actionIndex: 0,
    resultOptions: RESULT_OPTIONS,
    resultIndex: 0,
    targetTypeOptions: TARGET_TYPE_OPTIONS,
    targetTypeIndex: 0,
    actorRole: "customer",
    canViewAudit: false,
    operator: "",
    targetId: "",
    logs: [],
    selectedLogId: "",
    selectedLogDetail: null,
    error: ""
  },

  async onLoad(query) {
    const action = String(query?.action || "").trim().toUpperCase();
    const result = String(query?.result || "").trim().toUpperCase();
    const targetType = String(query?.targetType || "").trim().toLowerCase();
    const operator = String(query?.operator || "").trim();
    const targetId = String(query?.targetId || "").trim();
    const actionIndex = Math.max(
      0,
      ACTION_OPTIONS.findIndex((item) => String(item.value || "").toUpperCase() === action)
    );
    const resultIndex = Math.max(
      0,
      RESULT_OPTIONS.findIndex((item) => String(item.value || "").toUpperCase() === result)
    );
    const targetTypeIndex = Math.max(
      0,
      TARGET_TYPE_OPTIONS.findIndex((item) => String(item.value || "").toLowerCase() === targetType)
    );
    this.setData({
      actionIndex,
      resultIndex,
      targetTypeIndex,
      operator,
      targetId
    });
    await this.syncPermissionPolicy();
    this.loadActorContext();
    this.fetchLogs();
  },

  async onShow() {
    await this.syncPermissionPolicy();
    this.loadActorContext();
    this.fetchLogs();
  },

  async syncPermissionPolicy() {
    try {
      const res = await getPermissionPolicy();
      applyPermissionSnapshot(res || {});
    } catch (_err) {
      // ignore policy fetch failures and fallback to local defaults
    }
  },

  loadActorContext() {
    const actor = getActorContext();
    const role = String(actor.role || "customer").toLowerCase();
    const perm = resolveRolePermissions(role);
    this.setData({
      actorRole: role,
      canViewAudit: Boolean(perm.auditLogsAccess),
      operator: actor.operator || ""
    });
  },

  onChangeAction(event) {
    this.setData({
      actionIndex: Number(event.detail.value || 0)
    });
    this.fetchLogs();
  },

  onChangeResult(event) {
    this.setData({
      resultIndex: Number(event.detail.value || 0)
    });
    this.fetchLogs();
  },

  onChangeTargetType(event) {
    this.setData({
      targetTypeIndex: Number(event.detail.value || 0)
    });
    this.fetchLogs();
  },

  onInputOperator(event) {
    this.setData({
      operator: String(event.detail.value || "")
    });
  },

  onInputTargetId(event) {
    this.setData({
      targetId: String(event.detail.value || "")
    });
  },

  async fetchLogs() {
    if (!this.data.canViewAudit) {
      this.setData({
        error: "当前角色无审计日志权限（需 ops/finance/admin）",
        logs: []
      });
      return;
    }
    const action = this.data.actionOptions[this.data.actionIndex]?.value || "";
    const result = this.data.resultOptions[this.data.resultIndex]?.value || "";
    const targetType = this.data.targetTypeOptions[this.data.targetTypeIndex]?.value || "";
    const operator = String(this.data.operator || "").trim();
    const targetId = String(this.data.targetId || "").trim();
    this.setData({ loading: true, error: "" });
    try {
      const res = await listAuditLogs({
        action,
        result,
        targetType,
        targetId,
        operator,
        limit: 100
      });
      const logs = Array.isArray(res.logs) ? res.logs.map((item) => normalizeLog(item)) : [];
      const selectedLogId = String(this.data.selectedLogId || "");
      const selected = logs.find((item) => item.id === selectedLogId) || null;
      this.setData({
        logs,
        selectedLogId: selected?.id || "",
        selectedLogDetail: selected ? this.buildLogDetail(selected) : null
      });
    } catch (err) {
      this.setData({
        error: err.message || "加载审计日志失败",
        logs: [],
        selectedLogId: "",
        selectedLogDetail: null
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  buildLogDetail(log = {}) {
    const before = log.before ?? null;
    const after = log.after ?? null;
    const meta = log.meta ?? null;
    const diffLines = buildDiffLines(before, after, 24);
    return {
      id: log.id,
      action: log.action || "-",
      resultText: log.resultText || "-",
      resultClass: log.resultClass || "jjjs-tag--warning",
      operator: log.operator || "-",
      roleText: log.roleText || "-",
      targetTypeText: log.targetTypeText || "-",
      targetIdText: log.targetIdText || "-",
      message: log.message || "",
      at: log.at || "-",
      diffLines,
      beforeJson: formatJson(before),
      afterJson: formatJson(after),
      metaJson: formatJson(meta)
    };
  },

  onTapViewDetail(event) {
    const logId = String(event.currentTarget.dataset.logId || "");
    if (!logId) {
      return;
    }
    const log = (this.data.logs || []).find((item) => item.id === logId);
    if (!log) {
      return;
    }
    this.setData({
      selectedLogId: logId,
      selectedLogDetail: this.buildLogDetail(log)
    });
  },

  onTapClearDetail() {
    this.setData({
      selectedLogId: "",
      selectedLogDetail: null
    });
  }
});
