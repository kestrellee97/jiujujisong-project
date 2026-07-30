import {
  applyAfterSale,
  cancelOrder,
  confirmReceipt,
  getOrderDetail,
  getRealtimeWsUrl
} from "../../utils/api";
import { normalizeSupportOrder, saveSupportContext } from "../../utils/support-context";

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

function resolvePaymentStatusText(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "SUCCESS":
      return "已支付";
    case "PREPAY_CREATED":
      return "待完成支付";
    case "PENDING":
    case "":
      return "待支付";
    case "REFUNDED":
      return "已退款";
    case "CLOSED":
      return "已关闭";
    default:
      return "处理中";
  }
}

function resolveDispatchStatusText(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "WAITING_ACCEPT":
    case "PENDING":
    case "":
      return "待接单";
    case "ACCEPTED":
      return "已接单";
    case "REASSIGNED":
      return "已改派";
    case "DELIVERED":
      return "已送达";
    case "CANCELLED":
      return "已取消";
    default:
      return "处理中";
  }
}

function resolveDeliveryStatusText(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "PENDING":
    case "":
      return "待配送";
    case "PICKING":
      return "备货中";
    case "DELIVERING":
      return "配送中";
    case "DELIVERED":
    case "COMPLETED":
      return "已送达";
    case "CANCELLED":
      return "已取消";
    default:
      return "处理中";
  }
}

function formatTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) return "";
  const d = new Date(value);
  const hh = `${d.getHours()}`.padStart(2, "0");
  const mm = `${d.getMinutes()}`.padStart(2, "0");
  return `${hh}:${mm}`;
}

function buildOrderTimeline(order = {}) {
  const status = String(order.status || "").toUpperCase();
  const paid = ["PAID", "FULFILLING", "COMPLETED"].includes(status);
  const fulfilling = status === "FULFILLING";
  const completed = status === "COMPLETED";
  const cancelled = status === "CANCELLED";
  const timeline = [
    {
      title: "创建订单",
      time: formatTime(order.createdAt),
      desc: "订单已生成，等待支付确认",
      state: order.createdAt ? "done" : "pending"
    },
    {
      title: "支付成功",
      time: formatTime(order.paidAt),
      desc: paid ? "支付已完成，订单进入履约队列" : "请在支付截止前完成付款",
      state: paid ? "done" : cancelled ? "pending" : "current"
    },
    {
      title: "门店接单",
      time: formatTime(order.dispatchAcceptedAt),
      desc: order.riderName ? `配送员 ${order.riderName}` : "等待门店接单",
      state: fulfilling || completed ? "done" : "pending"
    },
    {
      title: "履约配送",
      time: formatTime(order.fulfillingAt),
      desc: "备货、出库、配送进度实时同步",
      state: fulfilling ? "current" : completed ? "done" : "pending"
    },
    {
      title: "送达完成",
      time: formatTime(order.completedAt),
      desc: "确认收货后订单完成",
      state: completed ? "done" : "pending"
    }
  ];
  if (cancelled) {
    timeline.push({
      title: "订单取消",
      time: formatTime(order.cancelledAt),
      desc: order.cancelReason || "订单已取消，库存将自动释放",
      state: "current"
    });
  }
  return timeline;
}

function canApplyAfterSale(order) {
  return ["PAID", "FULFILLING", "COMPLETED"].includes(String(order?.status || "").toUpperCase());
}

function canCancelOrder(order) {
  return ["PENDING_PAYMENT", "FULFILLING"].includes(String(order?.status || "").toUpperCase());
}

function canPayOrder(order) {
  return String(order?.status || "").toUpperCase() === "PENDING_PAYMENT";
}

function canConfirmReceipt(order) {
  const status = String(order?.status || "").toUpperCase();
  const paymentStatus = String(order?.paymentStatus || "").toUpperCase();
  const deliveryStatus = String(order?.deliveryStatus || "").toUpperCase();
  if (["PENDING_PAYMENT", "COMPLETED", "CANCELLED"].includes(status)) return false;
  return paymentStatus === "SUCCESS" || ["PAID", "FULFILLING"].includes(status) || ["DELIVERING", "DELIVERED"].includes(deliveryStatus);
}

function canReviewOrder(order) {
  return String(order?.status || "").toUpperCase() === "COMPLETED";
}

function pickImageUrl(...values) {
  for (const value of values) {
    if (Array.isArray(value)) {
      const matched = value.find((item) => typeof item === "string" && item.trim());
      if (matched) return matched.trim();
      continue;
    }
    if (value && typeof value === "object") {
      const url = value.url || value.imageUrl || value.image_url || value.src;
      if (typeof url === "string" && url.trim()) return url.trim();
      continue;
    }
    if (typeof value === "string") {
      const url = value.trim();
      if (url && url !== "[]" && url !== "[object Object]") return url;
    }
  }
  return "";
}

function buildReceiptPreviewItems(order = {}) {
  return (Array.isArray(order.items) ? order.items : []).map((item) => ({
    skuId: item.skuId || item.sku_id,
    name: item.name || "商品",
    qty: Number(item.qty || item.quantity || 0),
    image: pickImageUrl(item.main_image_url, item.mainImageUrl, item.main_images, item.mainImages, item.mainImage, item.image, item.coverImage, item.images)
  }));
}

function normalizeOrder(order = null) {
  if (!order) {
    return {
      order: null,
      statusText: "",
      statusTone: "default",
      statusClass: "jjjs-tag",
      canAfterSale: false,
      canCancelOrder: false,
      canPayOrder: false,
      canConfirmReceipt: false,
      canReviewOrder: false,
      timeline: []
    };
  }
  const meta = resolveStatusMeta(order.status);
  const normalizedOrder = {
    ...order,
    orderId: order.orderId || order.order_id || "",
    order_id: order.order_id || order.orderId || "",
    items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
      ...item,
      image: pickImageUrl(item.main_image_url, item.mainImageUrl, item.main_images, item.mainImages, item.mainImage, item.image, item.coverImage, item.images)
    })),
    summary: order.summary || { totalAmount: 0 },
    paymentStatus: order.paymentStatus || order.payment_status || "",
    deliveryStatus: order.deliveryStatus || order.delivery_status || "",
    dispatchStatus: order.dispatchStatus || order.dispatch_status || "",
    paymentStatusText: order.paymentStatusLabel || order.payment_status_label || resolvePaymentStatusText(order.paymentStatus || order.payment_status),
    dispatchStatusText: order.dispatchStatusLabel || order.dispatch_status_label || resolveDispatchStatusText(order.dispatchStatus || order.dispatch_status),
    deliveryStatusText: order.deliveryStatusLabel || order.delivery_status_label || resolveDeliveryStatusText(order.deliveryStatus || order.delivery_status)
  };
  return {
    order: normalizedOrder,
    statusText: meta.text,
    statusTone: meta.tone,
    statusClass: `jjjs-tag jjjs-tag--${meta.tone}`,
    canAfterSale: canApplyAfterSale(normalizedOrder),
    canCancelOrder: canCancelOrder(normalizedOrder),
    canPayOrder: canPayOrder(normalizedOrder),
    canConfirmReceipt: canConfirmReceipt(normalizedOrder),
    canReviewOrder: canReviewOrder(normalizedOrder),
    timeline: buildOrderTimeline(normalizedOrder)
  };
}

Page({
  data: {
    loading: false,
    orderId: "",
    order: null,
    orderStatusText: "",
    orderStatusTone: "default",
    orderStatusClass: "jjjs-tag",
    canAfterSale: false,
    canCancelOrder: false,
    canPayOrder: false,
    canConfirmReceipt: false,
    canReviewOrder: false,
    receiptModalVisible: false,
    receiptPreviewItems: [],
    receiptSubmitting: false,
    timeline: [],
    error: ""
  },

  onLoad(query) {
    const orderId = String(query?.orderId || "");
    this.setData({ orderId });
    if (orderId) this.fetchOrder(orderId);
  },

  onShow() {
    this.startRealtime();
  },

  onHide() {
    this.stopRealtime();
  },

  onUnload() {
    this.stopRealtime();
  },

  noop() {},

  applyNormalizedOrder(order) {
    const normalized = normalizeOrder(order);
    this.setData({
      order: normalized.order,
      orderStatusText: normalized.statusText,
      orderStatusTone: normalized.statusTone,
      orderStatusClass: normalized.statusClass,
      canAfterSale: normalized.canAfterSale,
      canCancelOrder: normalized.canCancelOrder,
      canPayOrder: normalized.canPayOrder,
      canConfirmReceipt: normalized.canConfirmReceipt,
      canReviewOrder: normalized.canReviewOrder,
      receiptPreviewItems: buildReceiptPreviewItems(normalized.order),
      timeline: normalized.timeline
    });
  },

  onTapOpenOrderList() {
    wx.switchTab({ url: "/pages/order-list/index" });
  },

  async fetchOrder(orderId = this.data.orderId) {
    if (!orderId) {
      wx.showToast({ title: "缺少订单号", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getOrderDetail(orderId);
      this.applyNormalizedOrder(res.order);
      this.syncRealtimeSubscription(orderId);
    } catch (err) {
      this.setData({ error: err?.message || "加载订单失败" });
      this.applyNormalizedOrder(null);
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapPay() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    wx.navigateTo({ url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}` });
  },

  async onTapCancelOrder() {
    const order = this.data.order || {};
    const orderId = order.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    const status = String(order.status || "").toUpperCase();
    if (status === "FULFILLING") {
      await this.submitUnreceivedRefund(order);
      return;
    }
    if (status !== "PENDING_PAYMENT") {
      wx.showToast({ title: "当前订单不可取消", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await cancelOrder(orderId, "USER_CANCELLED");
      this.applyNormalizedOrder(res.order);
      wx.showToast({ title: "订单已取消", icon: "success" });
    } catch (err) {
      this.setData({ error: err?.message || "取消失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async submitUnreceivedRefund(order) {
    const confirmed = await this.confirmCancelRefund();
    if (!confirmed) return;
    this.setData({ loading: true, error: "" });
    try {
      const refundItems = (order?.items || [])
        .map((item) => {
          const qty = Number(item.qty || item.quantity || 0);
          const lineAmount = Number(item.lineAmount || item.linePayableAmount || 0);
          const unitPrice = qty > 0 ? Number((lineAmount / qty).toFixed(2)) : Number(item.unitPrice || 0);
          return {
            skuId: item.skuId,
            name: item.name,
            qty,
            unitPrice,
            lineAmount,
            actualUnitPaidAmount: unitPrice,
            actualLinePaidAmount: lineAmount
          };
        })
        .filter((item) => item.skuId && item.qty > 0);
      await applyAfterSale({
        orderId: order.orderId,
        type: "REFUND",
        reason: "配送中取消订单",
        description: "用户在配送中取消订单，按未收货退款处理",
        requestedAmount: Number(order?.summary?.totalAmount || 0),
        items: refundItems
      });
      wx.showToast({ title: "已提交退款", icon: "success" });
      wx.navigateTo({ url: `/pages/aftersale/index?orderId=${encodeURIComponent(order.orderId)}` });
    } catch (err) {
      this.setData({ error: err?.message || "提交退款失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  confirmCancelRefund() {
    return new Promise((resolve) => {
      wx.showModal({
        title: "确认取消订单",
        content: "配送中的订单取消后会按未收货退款提交售后申请。",
        confirmText: "提交退款",
        confirmColor: "#E71619",
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
  },

  onTapOpenAfterSale() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) {
      wx.showToast({ title: "请先加载订单", icon: "none" });
      return;
    }
    if (!this.data.canAfterSale) {
      wx.showToast({ title: "仅已付款订单可申请售后", icon: "none" });
      return;
    }
    wx.navigateTo({ url: `/pages/aftersale-create/index?orderId=${encodeURIComponent(orderId)}` });
  },

  onTapReviewOrder() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) return;
    wx.navigateTo({
      url: `/pages/order-review/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapCustomerService() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    const contextId = saveSupportContext({
      source: "order",
      title: "订单咨询",
      order: normalizeSupportOrder(this.data.order || { orderId })
    });
    wx.navigateTo({
      url: `/pages/customer-service/index?source=order&orderId=${encodeURIComponent(orderId)}&contextId=${encodeURIComponent(contextId)}`
    });
  },

  onTapOpenReceiptModal() {
    if (!this.data.canConfirmReceipt) {
      wx.showToast({ title: "当前订单不可确认收货", icon: "none" });
      return;
    }
    this.setData({
      receiptModalVisible: true,
      receiptPreviewItems: buildReceiptPreviewItems(this.data.order)
    });
  },

  onTapCloseReceiptModal() {
    if (this.data.receiptSubmitting) return;
    this.setData({ receiptModalVisible: false });
  },

  async onTapConfirmReceipt() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId || this.data.receiptSubmitting) return;
    this.setData({ receiptSubmitting: true, error: "" });
    try {
      const res = await confirmReceipt(orderId);
      this.applyNormalizedOrder(res.order);
      this.setData({ receiptModalVisible: false });
      wx.showToast({ title: "已确认收货", icon: "success" });
    } catch (err) {
      this.setData({ error: err?.message || "确认收货失败" });
    } finally {
      this.setData({ receiptSubmitting: false });
    }
  },

  startRealtime() {
    if (this._wsShouldRun) return;
    this._wsShouldRun = true;
    this.connectRealtimeSocket(0);
  },

  stopRealtime() {
    this._wsShouldRun = false;
    this._realtimeOrderId = "";
    if (this._wsReconnectTimer) {
      clearTimeout(this._wsReconnectTimer);
      this._wsReconnectTimer = null;
    }
    if (this._socketTask) {
      this._socketTask.close({ code: 1000, reason: "page_hidden" });
      this._socketTask = null;
    }
  },

  connectRealtimeSocket(retryCount) {
    const wsUrl = getRealtimeWsUrl();
    if (!wsUrl) return;
    try {
      const socketTask = wx.connectSocket({ url: wsUrl });
      this._socketTask = socketTask;
      socketTask.onOpen(() => this.syncRealtimeSubscription());
      socketTask.onMessage((event) => this.handleRealtimeMessage(event));
      socketTask.onClose(() => {
        if (this._socketTask === socketTask) this._socketTask = null;
        if (this._wsShouldRun) this.scheduleRealtimeReconnect(retryCount + 1);
      });
      socketTask.onError(() => {
        if (this._wsShouldRun) this.scheduleRealtimeReconnect(retryCount + 1);
      });
    } catch (_err) {
      if (this._wsShouldRun) this.scheduleRealtimeReconnect(retryCount + 1);
    }
  },

  scheduleRealtimeReconnect(retryCount) {
    if (!this._wsShouldRun || this._wsReconnectTimer) return;
    const delay = Math.min(10000, 1000 * Math.max(1, retryCount));
    this._wsReconnectTimer = setTimeout(() => {
      this._wsReconnectTimer = null;
      this.connectRealtimeSocket(retryCount);
    }, delay);
  },

  syncRealtimeSubscription(orderId = this.data.orderId) {
    const nextOrderId = String(orderId || "");
    if (!this._socketTask || !nextOrderId) return;
    this._realtimeOrderId = nextOrderId;
    this._socketTask.send({
      data: JSON.stringify({ action: "subscribe_order", orderId: nextOrderId })
    });
  },

  handleRealtimeMessage(event) {
    try {
      const message = JSON.parse(String(event?.data || ""));
      const incomingOrderId = String(message?.order?.orderId || "");
      if (message?.type === "order_update" && incomingOrderId === String(this.data.orderId || "")) {
        this.applyNormalizedOrder(message.order);
      }
    } catch (_err) {
      // ignore realtime parse failures
    }
  }
});
