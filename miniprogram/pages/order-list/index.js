import {
  getActorContext,
  getPermissionPolicy,
  listOrderItems,
  setActorContext
} from "../../utils/api";
import {
  applyPermissionSnapshot,
  getPermissionMeta,
  resolveRoleMenuPermissions,
  resolveRolePermissions
} from "../../utils/permission";

const STATUS_OPTIONS = [
  { value: "", label: "全部" },
  { value: "PENDING_PAYMENT", label: "待支付" },
  { value: "PAID", label: "待接单" },
  { value: "FULFILLING", label: "履约中" },
  { value: "COMPLETED", label: "已完成" },
  { value: "CANCELLED", label: "已取消" }
];
const ROLE_OPTIONS = [
  { value: "customer", label: "用户(customer)" },
  { value: "ops", label: "运营(ops)" },
  { value: "warehouse", label: "仓配(warehouse)" },
  { value: "finance", label: "财务(finance)" },
  { value: "admin", label: "管理员(admin)" }
];

function resolveStatusMeta(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "PENDING_PAYMENT":
      return { text: "待支付", tone: "warning" };
    case "PAID":
      return { text: "待接单", tone: "brand" };
    case "FULFILLING":
      return { text: "配送中", tone: "info" };
    case "COMPLETED":
      return { text: "已完成", tone: "success" };
    case "CANCELLED":
      return { text: "已取消", tone: "default" };
    default:
      return { text: normalized || "未知", tone: "default" };
  }
}

function normalizeOrders(orders = []) {
  return orders.map((order) => {
    const meta = resolveStatusMeta(order?.status);
    const statusClass = `jjjs-tag jjjs-tag--${meta.tone}`;
    return {
      ...order,
      statusText: meta.text,
      statusTone: meta.tone,
      statusClass
    };
  });
}

Page({
  data: {
    loading: false,
    statusOptions: STATUS_OPTIONS,
    statusIndex: 0,
    roleOptions: ROLE_OPTIONS,
    roleIndex: 0,
    roleValue: "customer",
    operator: "",
    permissionVersion: "local-default",
    permissionEffectiveAt: "",
    permissionHintsV2: false,
    canOpenDispatchBoard: false,
    canOpenAfterSaleConsole: false,
    canOpenAuditLogs: false,
    canOpenOpsConsole: false,
    orders: [],
    error: ""
  },

  onLoad() {
    this.loadActorContext();
    this.syncPermissionPolicyAndRefresh();
    this.fetchOrders();
  },

  onShow() {
    this.loadActorContext();
    this.syncPermissionPolicyAndRefresh();
    this.fetchOrders();
  },

  async syncPermissionPolicyAndRefresh() {
    try {
      const res = await getPermissionPolicy();
      applyPermissionSnapshot(res || {});
      this.loadActorContext();
    } catch (_err) {
      // ignore policy fetch failures and fallback to local defaults
    }
  },

  loadActorContext() {
    const actor = getActorContext();
    const permissionMeta = getPermissionMeta();
    const idx = ROLE_OPTIONS.findIndex((r) => r.value === actor.role);
    const roleValue = idx >= 0 ? ROLE_OPTIONS[idx].value : "customer";
    const perm = resolveRolePermissions(roleValue);
    const menuPerm = resolveRoleMenuPermissions(roleValue);
    this.setData({
      roleIndex: idx >= 0 ? idx : 0,
      roleValue,
      operator: actor.operator || "",
      permissionVersion: String(permissionMeta.version || "local-default"),
      permissionEffectiveAt: String(permissionMeta.effectiveAt || ""),
      permissionHintsV2: Boolean(permissionMeta.experiments?.permissionHintsV2),
      canOpenDispatchBoard: Boolean(perm.dispatchBoardAccess),
      canOpenAfterSaleConsole:
        Boolean(perm.aftersaleReview) ||
        Boolean(perm.aftersaleProgress) ||
        Boolean(perm.aftersaleRefundRequest),
      canOpenAuditLogs: Boolean(perm.auditLogsAccess),
      canOpenOpsConsole: Boolean(menuPerm.opsDashboard) || Boolean(menuPerm.configCenter)
    });
  },

  onChangeStatus(event) {
    const statusIndex = Number(event.detail.value || 0);
    this.setData({ statusIndex });
    this.fetchOrders();
  },

  onChangeRole(event) {
    const roleIndex = Number(event.detail.value || 0);
    const role = this.data.roleOptions[roleIndex]?.value || "customer";
    const operator = String(this.data.operator || `${role}_operator`).trim();
    const perm = resolveRolePermissions(role);
    const menuPerm = resolveRoleMenuPermissions(role);
    setActorContext({ role, operator });
    this.setData({
      roleIndex,
      roleValue: role,
      operator,
      canOpenDispatchBoard: Boolean(perm.dispatchBoardAccess),
      canOpenAfterSaleConsole:
        Boolean(perm.aftersaleReview) ||
        Boolean(perm.aftersaleProgress) ||
        Boolean(perm.aftersaleRefundRequest),
      canOpenAuditLogs: Boolean(perm.auditLogsAccess),
      canOpenOpsConsole: Boolean(menuPerm.opsDashboard) || Boolean(menuPerm.configCenter)
    });
    wx.showToast({ title: `已切换角色: ${role}`, icon: "none" });
  },

  onInputOperator(event) {
    this.setData({ operator: String(event.detail.value || "") });
  },

  onTapSaveActor() {
    const role = this.data.roleOptions[this.data.roleIndex]?.value || "customer";
    const operator = String(this.data.operator || `${role}_operator`).trim();
    const perm = resolveRolePermissions(role);
    const menuPerm = resolveRoleMenuPermissions(role);
    setActorContext({ role, operator });
    this.setData({
      roleValue: role,
      operator,
      canOpenDispatchBoard: Boolean(perm.dispatchBoardAccess),
      canOpenAfterSaleConsole:
        Boolean(perm.aftersaleReview) ||
        Boolean(perm.aftersaleProgress) ||
        Boolean(perm.aftersaleRefundRequest),
      canOpenAuditLogs: Boolean(perm.auditLogsAccess),
      canOpenOpsConsole: Boolean(menuPerm.opsDashboard) || Boolean(menuPerm.configCenter)
    });
    wx.showToast({ title: "角色设置已保存", icon: "success" });
  },

  async fetchOrders() {
    const option = this.data.statusOptions[this.data.statusIndex] || this.data.statusOptions[0];
    this.setData({ loading: true, error: "" });
    try {
      const res = await listOrderItems({ status: option.value, limit: 100 });
      this.setData({ orders: normalizeOrders(res.orders || []) });
    } catch (err) {
      this.setData({ error: err.message || "加载订单列表失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapOpenOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${orderId}`
    });
  },

  onTapOpenDispatchBoard() {
    if (!this.data.canOpenDispatchBoard) {
      wx.showToast({ title: "当前角色无履约看板权限", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/dispatch-board/index"
    });
  },

  onTapOpenAfterSaleList() {
    if (!this.data.canOpenAfterSaleConsole) {
      wx.showToast({ title: "当前角色无售后处理权限", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/aftersale-list/index"
    });
  },

  onTapOpenAuditLogs() {
    if (!this.data.canOpenAuditLogs) {
      wx.showToast({ title: "当前角色无审计日志权限", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/audit-logs/index"
    });
  },

  onTapOpenOpsConsole() {
    if (!this.data.canOpenOpsConsole) {
      wx.showToast({ title: "当前角色无运营后台权限", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/ops-console/index"
    });
  },

  onTapOpenQaCenter() {
    wx.navigateTo({
      url: "/pages/qa-center/index"
    });
  }
});
