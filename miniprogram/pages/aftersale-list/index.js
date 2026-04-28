import {
  getActorContext,
  getPermissionPolicy,
  listAfterSaleTickets,
  mockWechatRefundCallback,
  progressAfterSale,
  requestAfterSaleRefund,
  reviewAfterSale
} from "../../utils/api";
import { applyPermissionSnapshot, resolveRolePermissions } from "../../utils/permission";

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "APPLIED", label: "待审核" },
  { value: "APPROVED", label: "已通过" },
  { value: "PROCESSING", label: "处理中" },
  { value: "COMPLETED", label: "已完成" },
  { value: "REJECTED", label: "已拒绝" }
];

const TYPE_OPTIONS = [
  { value: "", label: "全部类型" },
  { value: "REFUND", label: "退款" },
  { value: "RETURN", label: "退货" },
  { value: "RESEND", label: "补发" },
  { value: "TICKET", label: "工单" }
];

function formatAmount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0.00";
  }
  return num.toFixed(2);
}

function resolveTypeText(typeRaw) {
  const type = String(typeRaw || "").toUpperCase();
  const hit = TYPE_OPTIONS.find((item) => item.value === type);
  return hit?.label || "工单";
}

function resolveStatusMeta(statusRaw) {
  const status = String(statusRaw || "").toUpperCase();
  if (status === "APPLIED") {
    return { statusText: "待审核", statusClass: "jjjs-tag--warning" };
  }
  if (status === "APPROVED") {
    return { statusText: "已通过", statusClass: "jjjs-tag--info" };
  }
  if (status === "PROCESSING") {
    return { statusText: "处理中", statusClass: "jjjs-tag--brand" };
  }
  if (status === "COMPLETED") {
    return { statusText: "已完成", statusClass: "jjjs-tag--success" };
  }
  if (status === "REJECTED") {
    return { statusText: "已拒绝", statusClass: "jjjs-tag--error" };
  }
  return { statusText: status || "未知状态", statusClass: "jjjs-tag--warning" };
}

function resolveRefundMeta(refundStatusRaw) {
  const refundStatus = String(refundStatusRaw || "NONE").toUpperCase();
  if (refundStatus === "SUCCESS") {
    return { refundStatusText: "退款成功", refundStatusClass: "jjjs-tag--success" };
  }
  if (refundStatus === "PROCESSING") {
    return { refundStatusText: "退款处理中", refundStatusClass: "jjjs-tag--brand" };
  }
  if (refundStatus === "FAILED") {
    return { refundStatusText: "退款失败", refundStatusClass: "jjjs-tag--error" };
  }
  return { refundStatusText: "待退款", refundStatusClass: "jjjs-tag--warning" };
}

function normalizeTicket(item = {}) {
  const statusMeta = resolveStatusMeta(item.status);
  const refundMeta = resolveRefundMeta(item.refundStatus);
  return {
    ...item,
    typeText: resolveTypeText(item.type),
    statusText: statusMeta.statusText,
    statusClass: statusMeta.statusClass,
    refundStatusText: refundMeta.refundStatusText,
    refundStatusClass: refundMeta.refundStatusClass,
    requestedAmountText: formatAmount(item.requestedAmount),
    approvedAmountText: formatAmount(item.approvedAmount),
    createdAtText: Number(item.createdAt || 0) > 0 ? String(item.createdAt) : "-"
  };
}

Page({
  data: {
    loading: false,
    statusOptions: STATUS_OPTIONS,
    statusIndex: 0,
    typeOptions: TYPE_OPTIONS,
    typeIndex: 0,
    orderId: "",
    actorRole: "customer",
    canReview: false,
    canProgress: false,
    canRequestRefund: false,
    canMockRefundCallback: false,
    actionLoadingMap: {},
    tickets: [],
    error: ""
  },

  async onLoad(query) {
    const orderId = String(query?.orderId || "").trim();
    const status = String(query?.status || "").trim().toUpperCase();
    const type = String(query?.type || "").trim().toUpperCase();
    const statusIndex = Math.max(
      0,
      STATUS_OPTIONS.findIndex((item) => String(item.value || "").toUpperCase() === status)
    );
    const typeIndex = Math.max(
      0,
      TYPE_OPTIONS.findIndex((item) => String(item.value || "").toUpperCase() === type)
    );
    this.setData({
      orderId,
      statusIndex,
      typeIndex
    });
    await this.syncPermissionPolicy();
    this.refreshActorPermissions();
    this.fetchTickets();
  },

  async onShow() {
    await this.syncPermissionPolicy();
    this.refreshActorPermissions();
    this.fetchTickets();
  },

  async syncPermissionPolicy() {
    try {
      const res = await getPermissionPolicy();
      applyPermissionSnapshot(res || {});
    } catch (_err) {
      // ignore policy fetch failures and fallback to local defaults
    }
  },

  refreshActorPermissions() {
    const actor = getActorContext();
    const role = String(actor.role || "customer").toLowerCase();
    const perm = resolveRolePermissions(role);
    this.setData({
      actorRole: role,
      canReview: Boolean(perm.aftersaleReview),
      canProgress: Boolean(perm.aftersaleProgress),
      canRequestRefund: Boolean(perm.aftersaleRefundRequest),
      canMockRefundCallback: Boolean(perm.refundMockCallback)
    });
  },

  isActionLoading(actionKey) {
    return Boolean(this.data.actionLoadingMap[actionKey]);
  },

  async withActionLock(actionKey, task) {
    if (!actionKey || typeof task !== "function") {
      return;
    }
    if (this.isActionLoading(actionKey)) {
      wx.showToast({ title: "操作处理中，请勿重复点击", icon: "none" });
      return;
    }
    this.setData({
      actionLoadingMap: {
        ...this.data.actionLoadingMap,
        [actionKey]: true
      }
    });
    try {
      await task();
    } finally {
      this.setData({
        actionLoadingMap: {
          ...this.data.actionLoadingMap,
          [actionKey]: false
        }
      });
    }
  },

  onChangeStatus(event) {
    this.setData({ statusIndex: Number(event.detail.value || 0) });
    this.fetchTickets();
  },

  onChangeType(event) {
    this.setData({ typeIndex: Number(event.detail.value || 0) });
    this.fetchTickets();
  },

  onInputOrderId(event) {
    this.setData({
      orderId: String(event.detail.value || "").trim()
    });
  },

  async fetchTickets() {
    const status = this.data.statusOptions[this.data.statusIndex]?.value || "";
    const type = this.data.typeOptions[this.data.typeIndex]?.value || "";
    const orderId = String(this.data.orderId || "").trim();
    this.setData({ loading: true, error: "" });
    try {
      const res = await listAfterSaleTickets({ orderId, status, type, limit: 100 });
      this.setData({
        tickets: Array.isArray(res.tickets) ? res.tickets.map((item) => normalizeTicket(item)) : []
      });
    } catch (err) {
      this.setData({ error: err.message || "加载售后列表失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapApprove(event) {
    if (!this.data.canReview) {
      wx.showToast({ title: "当前角色无审核权限", icon: "none" });
      return;
    }
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    if (!afterSaleId) {
      return;
    }
    await this.withActionLock(`approve_${afterSaleId}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await reviewAfterSale({
          afterSaleId,
          decision: "APPROVE",
          reviewer: "ops_console",
          remark: "审核通过"
        });
        wx.showToast({ title: "已审核通过", icon: "success" });
        await this.fetchTickets();
      } catch (err) {
        this.setData({ error: err.message || "审核失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapReject(event) {
    if (!this.data.canReview) {
      wx.showToast({ title: "当前角色无审核权限", icon: "none" });
      return;
    }
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    if (!afterSaleId) {
      return;
    }
    await this.withActionLock(`reject_${afterSaleId}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await reviewAfterSale({
          afterSaleId,
          decision: "REJECT",
          reviewer: "ops_console",
          remark: "审核拒绝"
        });
        wx.showToast({ title: "已拒绝", icon: "none" });
        await this.fetchTickets();
      } catch (err) {
        this.setData({ error: err.message || "操作失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapProgress(event) {
    if (!this.data.canProgress) {
      wx.showToast({ title: "当前角色无售后推进权限", icon: "none" });
      return;
    }
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    const action = String(event.currentTarget.dataset.action || "");
    if (!afterSaleId || !action) {
      return;
    }
    const payload = {
      afterSaleId,
      action,
      operator: "ops_console",
      remark: `处理动作 ${action}`
    };
    if (action === "RESEND_SHIPPED") {
      payload.logisticsNo = `SF${Date.now()}`;
    }
    if (action === "RETURN_PICKED") {
      payload.reverseWaybillNo = `RV${Date.now()}`;
    }

    await this.withActionLock(`progress_${afterSaleId}_${action}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await progressAfterSale(payload);
        wx.showToast({ title: "已推进节点", icon: "success" });
        await this.fetchTickets();
      } catch (err) {
        this.setData({ error: err.message || "推进失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapRequestRefund(event) {
    if (!this.data.canRequestRefund) {
      wx.showToast({ title: "当前角色无发起退款权限", icon: "none" });
      return;
    }
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    if (!afterSaleId) {
      return;
    }
    await this.withActionLock(`refund_request_${afterSaleId}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await requestAfterSaleRefund({
          afterSaleId,
          operator: "finance_console",
          reason: "AFTERSALE_REFUND"
        });
        wx.showToast({ title: "退款请求已受理", icon: "success" });
        await this.fetchTickets();
      } catch (err) {
        this.setData({ error: err.message || "发起退款失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapMockRefundCallback(event) {
    if (!this.data.canMockRefundCallback) {
      wx.showToast({ title: "当前角色无退款回调模拟权限", icon: "none" });
      return;
    }
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    const refundId = String(event.currentTarget.dataset.refundId || "");
    const success = String(event.currentTarget.dataset.success || "") === "true";
    if (!afterSaleId || !refundId) {
      return;
    }
    await this.withActionLock(`refund_callback_${afterSaleId}_${success ? "ok" : "fail"}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await mockWechatRefundCallback({
          afterSaleId,
          refundId,
          success,
          channelRefundNo: success ? `wxrf_${Date.now()}` : "",
          failReason: success ? "" : "账户状态异常，微信退款失败"
        });
        wx.showToast({ title: success ? "退款回调成功" : "退款回调失败", icon: "none" });
        await this.fetchTickets();
      } catch (err) {
        this.setData({ error: err.message || "退款回调失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  onTapOpenAuditLogs(event) {
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    if (!afterSaleId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/audit-logs/index?targetType=afterSale&targetId=${encodeURIComponent(afterSaleId)}`
    });
  }
});
