import { getAfterSaleTicket } from "../../utils/api";

const STATUS_TEXT = {
  APPLIED: "待审核",
  APPROVED: "已受理",
  PROCESSING: "处理中",
  COMPLETED: "已完成",
  REJECTED: "未通过"
};

function formatAmount(value) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function formatDateTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) return "";
  const d = new Date(value);
  const mm = `${d.getMonth() + 1}`.padStart(2, "0");
  const dd = `${d.getDate()}`.padStart(2, "0");
  const hh = `${d.getHours()}`.padStart(2, "0");
  const mi = `${d.getMinutes()}`.padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

function normalizeTicket(ticket = {}) {
  const status = String(ticket.status || "").toUpperCase();
  const items = Array.isArray(ticket.items) ? ticket.items : [];
  return {
    ...ticket,
    status,
    statusText: STATUS_TEXT[status] || status || "已提交",
    createdAtText: formatDateTime(ticket.createdAt),
    requestedAmountText: formatAmount(ticket.requestedAmount),
    itemCount: items.reduce((sum, item) => sum + Number(item.qty || 0), 0),
    items
  };
}

Page({
  data: {
    loading: false,
    afterSaleId: "",
    orderId: "",
    ticket: null,
    error: ""
  },

  onLoad(query) {
    const afterSaleId = String(query?.afterSaleId || "");
    const orderId = String(query?.orderId || "");
    this.setData({ afterSaleId, orderId });
    if (afterSaleId) {
      this.loadTicket(afterSaleId);
    }
  },

  async loadTicket(afterSaleId) {
    this.setData({ loading: true, error: "" });
    try {
      const res = await getAfterSaleTicket(afterSaleId);
      this.setData({ ticket: normalizeTicket(res.ticket || {}) });
    } catch (err) {
      this.setData({ error: err.message || "加载售后单失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapProgress() {
    const afterSaleId = String(this.data.afterSaleId || this.data.ticket?.afterSaleId || "");
    const orderId = String(this.data.orderId || this.data.ticket?.orderId || "");
    const params = [];
    if (afterSaleId) params.push(`afterSaleId=${encodeURIComponent(afterSaleId)}`);
    if (orderId) params.push(`orderId=${encodeURIComponent(orderId)}`);
    wx.redirectTo({
      url: `/pages/aftersale/index${params.length ? `?${params.join("&")}` : ""}`
    });
  },

  onTapOrderList() {
    wx.switchTab({ url: "/pages/order-list/index" });
  }
});
