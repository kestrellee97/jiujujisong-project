import { applyAfterSale, getOrderDetail, listAfterSaleTickets } from "../../utils/api";

const TYPE_OPTIONS = [
  { value: "REFUND", label: "退款" },
  { value: "RETURN", label: "退货" },
  { value: "RESEND", label: "补发" },
  { value: "TICKET", label: "售后工单" }
];

function formatAmount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0.00";
  }
  return num.toFixed(2);
}

function resolveTypeText(type) {
  const value = String(type || "").toUpperCase();
  const selected = TYPE_OPTIONS.find((item) => item.value === value);
  return selected?.label || "售后工单";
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
  return { statusText: status || "未知", statusClass: "jjjs-tag--warning" };
}

function normalizeTicket(item = {}) {
  const meta = resolveStatusMeta(item.status);
  return {
    ...item,
    typeText: resolveTypeText(item.type),
    statusText: meta.statusText,
    statusClass: meta.statusClass,
    requestedAmountText: formatAmount(item.requestedAmount),
    approvedAmountText: formatAmount(item.approvedAmount),
    createdAtText: Number(item.createdAt || 0) > 0 ? String(item.createdAt) : "-"
  };
}

Page({
  data: {
    loading: false,
    orderId: "",
    order: null,
    typeOptions: TYPE_OPTIONS,
    typeIndex: 0,
    reason: "",
    description: "",
    requestedAmount: "",
    tickets: [],
    error: ""
  },

  onLoad(query) {
    const orderId = String(query?.orderId || "");
    this.setData({ orderId });
    if (orderId) {
      this.refreshAll();
    }
  },

  onShow() {
    if (this.data.orderId) {
      this.loadTickets();
    }
  },

  onTapOpenAfterSaleList() {
    wx.navigateTo({
      url: "/pages/aftersale-list/index"
    });
  },

  getSelectedType() {
    return this.data.typeOptions[this.data.typeIndex] || this.data.typeOptions[0];
  },

  onInputOrderId(event) {
    this.setData({ orderId: String(event.detail.value || "").trim() });
  },

  onChangeType(event) {
    this.setData({
      typeIndex: Number(event.detail.value || 0)
    });
  },

  onInputReason(event) {
    this.setData({ reason: String(event.detail.value || "") });
  },

  onInputDescription(event) {
    this.setData({ description: String(event.detail.value || "") });
  },

  onInputAmount(event) {
    this.setData({ requestedAmount: String(event.detail.value || "") });
  },

  async refreshAll() {
    await Promise.all([this.loadOrder(), this.loadTickets()]);
  },

  async loadOrder() {
    const orderId = String(this.data.orderId || "");
    if (!orderId) {
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getOrderDetail(orderId);
      this.setData({ order: res.order });
    } catch (err) {
      this.setData({ error: err.message || "加载订单失败", order: null });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadTickets() {
    const orderId = String(this.data.orderId || "");
    if (!orderId) {
      return;
    }
    try {
      const res = await listAfterSaleTickets({ orderId, limit: 50 });
      this.setData({
        tickets: Array.isArray(res.tickets) ? res.tickets.map((item) => normalizeTicket(item)) : []
      });
    } catch (err) {
      this.setData({ error: err.message || "加载售后列表失败" });
    }
  },

  async onTapSubmit() {
    const orderId = String(this.data.orderId || "");
    const selectedType = this.getSelectedType();
    const reason = String(this.data.reason || "").trim();
    const description = String(this.data.description || "").trim();
    const requestedAmount = Number(this.data.requestedAmount || 0);
    if (!orderId) {
      wx.showToast({ title: "请先输入订单号", icon: "none" });
      return;
    }
    if (!reason) {
      wx.showToast({ title: "请填写售后原因", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "" });
    try {
      await applyAfterSale({
        orderId,
        type: selectedType.value,
        reason,
        description,
        requestedAmount
      });
      this.setData({
        reason: "",
        description: "",
        requestedAmount: ""
      });
      wx.showToast({ title: "售后申请已提交", icon: "success" });
      await this.loadTickets();
    } catch (err) {
      this.setData({ error: err.message || "提交售后失败" });
    } finally {
      this.setData({ loading: false });
    }
  }
});
