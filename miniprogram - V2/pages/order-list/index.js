import {
  applyAfterSale,
  cancelOrder,
  confirmReceipt,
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
    case "PENDING_PAYMENT":
      return { text: "待支付", tone: "warning", progress: "等待支付，支付后门店开始备货" };
    case "PAID":
      return { text: "待配送", tone: "brand", progress: "门店备货中，请耐心等待" };
    case "FULFILLING":
      return { text: "配送中", tone: "info", progress: "配送员正在为你配送" };
    case "COMPLETED":
      return { text: "已完成", tone: "success", progress: "订单已完成，可再次购买或申请售后" };
    case "CANCELLED":
      return { text: "已取消", tone: "default", progress: "订单已取消" };
    default:
      return { text: normalized || "未知", tone: "default", progress: "订单处理中" };
  }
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

function guessCity(order = {}) {
  const text = String(order.selectedAddressText || order.address || "");
  const match = text.match(/([\u4e00-\u9fa5]{2,8})市/);
  if (match?.[1]) return match[1];
  return "附近";
}

function canConfirmReceipt(order = {}) {
  const status = String(order.status || "").toUpperCase();
  const paymentStatus = String(order.paymentStatus || order.payment_status || "").toUpperCase();
  const deliveryStatus = String(order.deliveryStatus || order.delivery_status || "").toUpperCase();
  if (["PENDING_PAYMENT", "COMPLETED", "CANCELLED"].includes(status)) return false;
  return paymentStatus === "SUCCESS" || ["PAID", "FULFILLING"].includes(status) || ["DELIVERING", "DELIVERED"].includes(deliveryStatus);
}

function normalizeOrders(orders = [], ticketMap = {}, expandedMap = {}) {
  return orders.map((order) => {
    const meta = resolveStatusMeta(order?.status);
    const orderId = String(order.orderId || order.order_id || "");
    const items = Array.isArray(order.items) ? order.items : [];
    const firstItem = items[0] || {};
    const tickets = ticketMap[orderId] || [];
    const latestTicket = tickets[0] || null;
    const afterSaleStatus = latestTicket ? resolveAfterSaleStatus(latestTicket) : null;
    const itemCount = items.reduce((sum, item) => sum + Number(item.qty || item.quantity || 0), 0);
    const expanded = Boolean(expandedMap[orderId]);
    return {
      ...order,
      orderId,
      order_id: orderId,
      paymentStatus: order.paymentStatus || order.payment_status || "",
      deliveryStatus: order.deliveryStatus || order.delivery_status || "",
      items,
      firstItem,
      visibleItems: expanded ? items : items.slice(0, 1),
      summary: order.summary || { totalAmount: 0 },
      statusText: order.statusLabel || order.status_label || meta.text,
      statusTone: meta.tone,
      progressText: latestTicket ? afterSaleStatus.progress : meta.progress,
      hasAfterSale: tickets.length > 0,
      afterSaleCount: tickets.length,
      afterSaleTypeText: latestTicket ? resolveAfterSaleType(latestTicket.type) : "",
      afterSaleStatusText: afterSaleStatus?.text || "",
      afterSaleAmountText: Number(latestTicket?.requestedAmount || 0).toFixed(2),
      itemCount,
      expanded,
      canExpand: items.length > 1,
      canConfirmReceipt: canConfirmReceipt(order),
      firstItemImage: firstItem.main_image_url || firstItem.mainImage || firstItem.image || firstItem.coverImage || "",
      cityText: guessCity(order),
      createdAtText: formatOrderTime(order.createdAt || order.created_at),
      totalAmountText: Number(order?.payable_amount != null ? order.payable_amount : (order?.summary?.totalAmount || 0)).toFixed(2),
      firstLineAmountText: Number(firstItem.lineAmount || firstItem.linePayableAmount || firstItem.price || 0).toFixed(2),
      searchText: `${orderId} ${items.map((item) => item.name || "").join(" ")}`.trim().toLowerCase()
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
        matchTab = ["PENDING_PAYMENT", "PAID", "FULFILLING"].includes(status);
      } else if (activeTab === "REVIEW") {
        matchTab = status === "COMPLETED";
      } else if (activeTab === "AFTERSALE") {
        matchTab = Boolean(order.hasAfterSale);
      }
    }
    return matchKeyword && matchOther && matchTab;
  });
}

function buildRefundItems(order = {}) {
  return (order.items || [])
    .map((item) => {
      const qty = Number(item.qty || item.quantity || 0);
      const lineAmount = Number(item.lineAmount || item.linePayableAmount || 0);
      const unitPrice = qty > 0 ? Number((lineAmount / qty).toFixed(2)) : Number(item.price || item.unitPrice || 0);
      return {
        skuId: item.skuId || item.sku_id,
        name: item.name,
        qty,
        unitPrice,
        lineAmount,
        actualUnitPaidAmount: unitPrice,
        actualLinePaidAmount: lineAmount
      };
    })
    .filter((item) => item.skuId && item.qty > 0);
}

Page({
  data: {
    loading: false,
    actionLoading: false,
    receiptSubmitting: false,
    receiptModalVisible: false,
    receiptOrder: null,
    receiptPreviewItems: [],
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
  },

  noop() {},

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
    } catch (err) {
      this.setData({ error: err?.message || "加载订单列表失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  applyFilters() {
    const otherStatus = this.data.otherStatusOptions[this.data.otherStatusIndex]?.value || "";
    this.setData({
      orders: filterOrders(this.data.allOrders, {
        activeTab: this.data.activeTab,
        searchKeyword: this.data.searchKeyword,
        otherStatus
      })
    });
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
    wx.navigateTo({ url: `/pages/order-detail/index?orderId=${encodeURIComponent(orderId)}` });
  },

  onTapPayOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.navigateTo({ url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}` });
  },

  onTapRemind(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) return;
    wx.showToast({ title: "已提醒门店处理", icon: "success" });
  },

  async onTapCancelOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const status = String(event.currentTarget.dataset.status || "").toUpperCase();
    if (!orderId) return;
    if (status === "PENDING_PAYMENT") {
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
    this.setData({ actionLoading: true, error: "" });
    try {
      await applyAfterSale({
        orderId,
        type: "REFUND",
        reason: "订单取消，未收货退款",
        description: "用户在订单配送过程中取消订单，按未收货退款处理",
        requestedAmount: Number(order?.summary?.totalAmount || 0),
        items: buildRefundItems(order)
      });
      wx.showToast({ title: "已提交退款申请", icon: "success" });
      await this.fetchOrders();
    } catch (err) {
      this.setData({ error: err?.message || "提交退款申请失败" });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  onTapOpenReceiptModal(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const order = (this.data.allOrders || []).find((item) => item.orderId === orderId);
    if (!order || !order.canConfirmReceipt) {
      wx.showToast({ title: "当前订单不可确认收货", icon: "none" });
      return;
    }
    this.setData({
      receiptOrder: order,
      receiptPreviewItems: (order.items || []).map((item) => ({
        skuId: item.skuId,
        name: item.name || "商品",
        qty: Number(item.qty || item.quantity || 0),
        image: item.mainImage || item.image || item.coverImage || ""
      })),
      receiptModalVisible: true
    });
  },

  onTapCloseReceiptModal() {
    if (this.data.receiptSubmitting) return;
    this.setData({ receiptModalVisible: false });
  },

  async onTapConfirmReceipt() {
    const orderId = String(this.data.receiptOrder?.orderId || "");
    if (!orderId || this.data.receiptSubmitting) return;
    this.setData({ receiptSubmitting: true, error: "" });
    try {
      await confirmReceipt(orderId);
      wx.showToast({ title: "已确认收货", icon: "success" });
      this.setData({ receiptModalVisible: false, receiptOrder: null, receiptPreviewItems: [] });
      await this.fetchOrders();
    } catch (err) {
      this.setData({ error: err?.message || "确认收货失败" });
    } finally {
      this.setData({ receiptSubmitting: false });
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
      if (skuId) next[skuId] = Number(next[skuId] || 0) + Number(item.qty || item.quantity || 0);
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
