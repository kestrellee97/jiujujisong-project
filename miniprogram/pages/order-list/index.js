import {
  applyAfterSale,
  cancelOrder,
  listAfterSaleTickets,
  listOrderItems
} from "../../utils/api";
import { getCartQtyMap, setCartQtyMap } from "../../utils/cart";

const TAB_OPTIONS = [
  { key: "ALL", label: "全部" },
  { key: "RUNNING", label: "进行中" },
  { key: "REVIEW", label: "待评价" },
  { key: "AFTERSALE", label: "退款/售后" }
];

const OTHER_STATUS_OPTIONS = [
  { value: "", label: "其他订单" },
  { value: "PENDING_PAYMENT", label: "待支付" },
  { value: "CANCELLED", label: "已取消" }
];

function resolveStatusMeta(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "DRAFT":
    case "CREATED":
    case "PENDING_PAYMENT":
      return { text: "待支付", tone: "warning", progress: "等待支付，支付后店铺开始备货" };
    case "PAID":
      return { text: "待配送", tone: "brand", progress: "备货中，请耐心等待" };
    case "FULFILLING":
      return { text: "配送中", tone: "info", progress: "骑手正在为你配送" };
    case "COMPLETED":
      return { text: "已完成", tone: "success", progress: "订单已完成，可再次购买或申请售后" };
    case "CANCELLED":
      return { text: "已取消", tone: "default", progress: "订单已取消" };
    default:
      return { text: normalized || "未知", tone: "default", progress: "订单处理中" };
  }
}

function isPendingPaymentStatus(status) {
  return ["PENDING_PAYMENT", "DRAFT", "CREATED"].includes(String(status || "").toUpperCase());
}

function resolveAfterSaleStatus(ticket = {}) {
  const status = String(ticket.status || "").toUpperCase();
  if (status === "APPLIED") return { text: "待审核", progress: "售后已提交，等待审核" };
  if (status === "APPROVED") return { text: "已受理", progress: "售后已受理" };
  if (status === "PROCESSING") return { text: "处理中", progress: "售后处理中" };
  if (status === "COMPLETED") return { text: "已完成", progress: "售后已完成" };
  if (status === "REJECTED") return { text: "未通过", progress: "售后未通过" };
  return { text: status || "售后", progress: "" };
}

function resolveAfterSaleType(type) {
  const value = String(type || "").toUpperCase();
  if (value === "REFUND") return "未收货退款";
  if (value === "RETURN") return "已收货退款";
  if (value === "RESEND") return "换货";
  return "售后";
}

function formatOrderTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) return "";
  const d = new Date(value);
  const yyyy = d.getFullYear();
  const mm = `${d.getMonth() + 1}`.padStart(2, "0");
  const dd = `${d.getDate()}`.padStart(2, "0");
  const hh = `${d.getHours()}`.padStart(2, "0");
  const mi = `${d.getMinutes()}`.padStart(2, "0");
  const ss = `${d.getSeconds()}`.padStart(2, "0");
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}:${ss}`;
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const mm = `${Math.floor(total / 60)}`.padStart(2, "0");
  const ss = `${total % 60}`.padStart(2, "0");
  return `${mm}:${ss}`;
}

function guessCity(order = {}) {
  const text = String(order.selectedAddressText || order.address || "");
  if (text.startsWith("北京市")) return "北京";
  if (text.startsWith("天津市")) return "天津";
  if (text.startsWith("上海市")) return "上海";
  if (text.startsWith("重庆市")) return "重庆";
  const match = text.match(/([\u4e00-\u9fa5]{2,8})市/);
  if (match?.[1]) return match[1];
  return "附近";
}

function formatAmount(value) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function normalizeOrders(orders = [], ticketMap = {}, expandedMap = {}) {
  const now = Date.now();
  return orders.map((order) => {
    const meta = resolveStatusMeta(order?.status);
    const items = Array.isArray(order.items) ? order.items : [];
    const firstItem = items[0] || {};
    const tickets = ticketMap[String(order.orderId || "")] || [];
    const latestTicket = tickets[0] || null;
    const afterSaleStatus = latestTicket ? resolveAfterSaleStatus(latestTicket) : null;
    const itemCount = items.reduce((sum, item) => sum + Number(item.qty || item.quantity || 0), 0);
    const expanded = Boolean(expandedMap[order.orderId]);
    const reviewed = Boolean(order.reviewed || order.reviewCount > 0);
    const status = String(order.status || "").toUpperCase();
    const payExpireAt = Number(order.payExpireAt || 0);
    const payRemainingMs = isPendingPaymentStatus(status) && payExpireAt > 0 ? Math.max(0, payExpireAt - now) : 0;
    return {
      ...order,
      items,
      firstItem,
      visibleItems: expanded ? items : items.slice(0, 1),
      summary: order.summary || { totalAmount: 0 },
      statusText: meta.text,
      statusTone: meta.tone,
      progressText: latestTicket ? afterSaleStatus.progress : meta.progress,
      hasAfterSale: tickets.length > 0,
      afterSaleCount: tickets.length,
      afterSaleTypeText: latestTicket ? resolveAfterSaleType(latestTicket.type) : "",
      afterSaleStatusText: afterSaleStatus?.text || "",
      afterSaleAmountText: formatAmount(latestTicket?.requestedAmount),
      afterSaleSummaryText: latestTicket
        ? `${resolveAfterSaleType(latestTicket.type)} · ${afterSaleStatus.text}${Number(latestTicket.requestedAmount || 0) > 0 ? ` · ¥${formatAmount(latestTicket.requestedAmount)}` : ""}`
        : "",
      itemCount,
      expanded,
      canExpand: items.length > 1,
      reviewed,
      canReview: status === "COMPLETED" && !reviewed,
      payExpireAt,
      payRemainingMs,
      payCountdownText: payRemainingMs > 0 ? formatCountdown(payRemainingMs) : "",
      cityText: guessCity(order),
      createdAtText: formatOrderTime(order.createdAt),
      totalAmountText: formatAmount(order?.summary?.totalAmount),
      firstLineAmountText: formatAmount(firstItem.lineAmount || firstItem.price),
      searchText: `${order.orderId || ""} ${items.map((item) => item.name || "").join(" ")}`
        .trim()
        .toLowerCase()
    };
  });
}

function filterOrders(orders = [], { activeTab, searchKeyword, otherStatus }) {
  const keyword = String(searchKeyword || "").trim().toLowerCase();
  return orders.filter((order) => {
    const status = String(order.status || "").toUpperCase();
    const matchKeyword = !keyword || order.searchText.includes(keyword);
    const matchOther = !otherStatus || status === otherStatus;
    let matchTab = true;
    if (!otherStatus) {
      if (activeTab === "RUNNING") {
        matchTab = isPendingPaymentStatus(status) || ["PAID", "FULFILLING"].includes(status);
      } else if (activeTab === "REVIEW") {
        matchTab = status === "COMPLETED" && !order.reviewed;
      } else if (activeTab === "AFTERSALE") {
        matchTab = Boolean(order.hasAfterSale);
      }
    }
    return matchKeyword && matchOther && matchTab;
  });
}

Page({
  data: {
    loading: false,
    actionLoading: false,
    tabOptions: TAB_OPTIONS,
    activeTab: "ALL",
    otherStatusOptions: OTHER_STATUS_OPTIONS,
    otherStatusIndex: 0,
    searchKeyword: "",
    allOrders: [],
    orders: [],
    ticketMap: {},
    expandedMap: {},
    error: ""
  },

  onLoad() {
    this.fetchOrders();
  },

  onShow() {
    this.fetchOrders();
    this.startPaymentCountdown();
  },

  onHide() {
    this.stopPaymentCountdown();
  },

  onUnload() {
    this.stopPaymentCountdown();
  },

  async fetchOrders() {
    this.setData({ loading: true, error: "" });
    try {
      const [orderRes, afterSaleRes] = await Promise.all([
        listOrderItems({ limit: 100 }),
        listAfterSaleTickets({ limit: 100 })
      ]);
      const ticketMap = {};
      (afterSaleRes.tickets || []).forEach((ticket) => {
        const orderId = String(ticket.orderId || "");
        ticketMap[orderId] = ticketMap[orderId] || [];
        ticketMap[orderId].push(ticket);
      });
      const allOrders = normalizeOrders(orderRes.orders || [], ticketMap, this.data.expandedMap);
      this.setData({ allOrders, ticketMap });
      this.applyFilters();
      this.startPaymentCountdown();
    } catch (err) {
      this.setData({ error: err?.message || "加载订单列表失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  applyFilters() {
    const otherStatus =
      this.data.otherStatusOptions[this.data.otherStatusIndex]?.value || "";
    this.setData({
      orders: filterOrders(this.data.allOrders, {
        activeTab: this.data.activeTab,
        searchKeyword: this.data.searchKeyword,
        otherStatus
      })
    });
  },

  startPaymentCountdown() {
    if (this.paymentTimer) return;
    this.paymentTimer = setInterval(() => {
      const allOrders = normalizeOrders(this.data.allOrders || [], this.data.ticketMap || {}, this.data.expandedMap || {});
      const shouldRefresh = allOrders.some((order) => isPendingPaymentStatus(order.status) && Number(order.payExpireAt || 0) > 0 && Number(order.payRemainingMs || 0) <= 0);
      this.setData({ allOrders });
      this.applyFilters();
      if (shouldRefresh) {
        this.stopPaymentCountdown();
        this.fetchOrders();
      }
    }, 1000);
  },

  stopPaymentCountdown() {
    if (this.paymentTimer) {
      clearInterval(this.paymentTimer);
      this.paymentTimer = null;
    }
  },

  onInputSearch(event) {
    this.setData({ searchKeyword: String(event.detail.value || "") });
    this.applyFilters();
  },

  onTapClearSearch() {
    this.setData({ searchKeyword: "" });
    this.applyFilters();
  },

  onTapTab(event) {
    const key = String(event.currentTarget.dataset.key || "ALL");
    this.setData({ activeTab: key, otherStatusIndex: 0 });
    this.applyFilters();
  },

  onChangeOtherStatus(event) {
    this.setData({
      otherStatusIndex: Number(event.detail.value || 0),
      activeTab: "ALL"
    });
    this.applyFilters();
  },

  onTapToggleExpand(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    const expandedMap = {
      ...this.data.expandedMap,
      [orderId]: !this.data.expandedMap[orderId]
    };
    const allOrders = normalizeOrders(this.data.allOrders, this.data.ticketMap, expandedMap);
    this.setData({ expandedMap, allOrders });
    this.applyFilters();
  },

  onTapOpenOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapPayOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.navigateTo({
      url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapRemind(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.showToast({ title: "已提醒店铺加急处理", icon: "success" });
  },

  async onTapCancelOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const status = String(event.currentTarget.dataset.status || "").toUpperCase();
    if (!orderId) return;
    if (isPendingPaymentStatus(status)) {
      await this.cancelPendingOrder(orderId);
      return;
    }
    await this.submitUnreceivedRefund(orderId);
  },

  async cancelPendingOrder(orderId) {
    this.setData({ actionLoading: true, error: "" });
    try {
      await cancelOrder(orderId, "USER_CANCELLED");
      wx.showToast({ title: "订单已取消", icon: "success" });
      await this.fetchOrders();
    } catch (err) {
      this.setData({ error: err?.message || "取消订单失败" });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  async submitUnreceivedRefund(orderId) {
    const order = (this.data.allOrders || []).find((item) => item.orderId === orderId);
    const refundItems = (order?.items || []).map((item) => {
      const qty = Number(item.qty || item.quantity || 0);
      const lineAmount = Number(item.lineAmount || 0);
      const actualLineAmount = Number(item.actualLinePaidAmount ?? lineAmount);
      const unitPrice = Number(item.actualUnitPaidAmount ?? (qty > 0 ? Number((actualLineAmount / qty).toFixed(2)) : Number(item.price || 0)));
      return {
        skuId: item.skuId,
        name: item.name,
        qty,
        unitPrice,
        lineAmount: actualLineAmount,
        actualUnitPaidAmount: unitPrice,
        actualLinePaidAmount: actualLineAmount,
        originalUnitPrice: qty > 0 ? Number((lineAmount / qty).toFixed(2)) : Number(item.price || 0),
        originalLineAmount: lineAmount
      };
    }).filter((item) => item.skuId && item.qty > 0);
    this.setData({ actionLoading: true, error: "" });
    try {
      await applyAfterSale({
        orderId,
        type: "REFUND",
        reason: "订单取消，未收货退款",
        description: "用户在订单配送过程中取消订单，按未收货退款处理",
        requestedAmount: Number(order?.summary?.totalAmount || 0),
        items: refundItems
      });
      wx.showToast({ title: "已提交退款申请", icon: "success" });
      await this.fetchOrders();
    } catch (err) {
      this.setData({ error: err?.message || "提交退款申请失败" });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  onTapInvoice(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    wx.showToast({ title: orderId ? "补开发票申请已提交" : "已提交", icon: "success" });
  },

  onTapReviewOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.navigateTo({
      url: `/pages/order-review/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapCustomerService(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.navigateTo({
      url: `/pages/customer-service/index?source=order&orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapReorder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const order = (this.data.allOrders || []).find((item) => item.orderId === orderId);
    if (!order || !Array.isArray(order.items) || order.items.length === 0) {
      wx.showToast({ title: "暂无可复购商品", icon: "none" });
      return;
    }
    const current = getCartQtyMap();
    const next = { ...current };
    order.items.forEach((item) => {
      const skuId = String(item.skuId || "");
      if (skuId) {
        next[skuId] = Number(next[skuId] || 0) + Number(item.qty || item.quantity || 0);
      }
    });
    setCartQtyMap(next);
    wx.switchTab({ url: "/pages/cart/index" });
  },

  onTapCreateAfterSale(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    wx.navigateTo({
      url: orderId ? `/pages/aftersale-create/index?orderId=${encodeURIComponent(orderId)}` : "/pages/aftersale-create/index"
    });
  },

  onTapOpenAfterSaleProgress(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    wx.navigateTo({
      url: orderId ? `/pages/aftersale/index?orderId=${encodeURIComponent(orderId)}` : "/pages/aftersale/index"
    });
  }
});
