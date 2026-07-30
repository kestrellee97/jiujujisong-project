import {
  applyAfterSale,
  cancelOrder,
  getOrderDetail,
  getRealtimeWsUrl
} from "../../utils/api";
import { normalizeSupportOrder, saveSupportContext } from "../../utils/support-context";

function resolveStatusMeta(status) {
  const normalized = String(status || "").toUpperCase();
  switch (normalized) {
    case "DRAFT":
    case "CREATED":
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

function resolveDispatchStatusText(status) {
  const normalized = String(status || "").toUpperCase();
  const map = {
    "": "\u5f85\u6d3e\u5355",
    PENDING: "\u5f85\u6d3e\u5355",
    WAITING_ACCEPT: "\u5f85\u63a5\u5355",
    ACCEPTED: "\u5df2\u63a5\u5355",
    REASSIGNED: "\u91cd\u65b0\u6d3e\u5355",
    PICKING: "\u5907\u8d27\u4e2d",
    DELIVERING: "\u914d\u9001\u4e2d",
    DELIVERED: "\u5df2\u9001\u8fbe",
    COMPLETED: "\u5df2\u5b8c\u6210",
    CANCELLED: "\u5df2\u53d6\u6d88"
  };
  return map[normalized] || "\u5f85\u5904\u7406";
}

function resolveMemberLevelText(level) {
  const normalized = String(level || "").toUpperCase();
  const map = {
    "": "\u666e\u901a\u4f1a\u5458",
    BRONZE: "\u9752\u94dc\u4f1a\u5458",
    SILVER: "\u767d\u94f6\u4f1a\u5458",
    GOLD: "\u9ec4\u91d1\u4f1a\u5458",
    PLATINUM: "\u94c2\u91d1\u4f1a\u5458"
  };
  return map[normalized] || level || "\u666e\u901a\u4f1a\u5458";
}

function formatTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) {
    return "";
  }
  const d = new Date(value);
  const hh = `${d.getHours()}`.padStart(2, "0");
  const mm = `${d.getMinutes()}`.padStart(2, "0");
  return `${hh}:${mm}`;
}

function buildOrderTimeline(order = {}) {
  const timeline = [];
  const status = String(order.status || "").toUpperCase();
  const cancelled = status === "CANCELLED";
  const completed = status === "COMPLETED";
  const fulfilling = status === "FULFILLING";
  const paid = ["PAID", "FULFILLING", "COMPLETED"].includes(status);

  timeline.push({
    title: "创建订单",
    time: formatTime(order.createdAt),
    desc: "订单已生成，等待支付确认",
    state: order.createdAt ? "done" : "pending"
  });
  timeline.push({
    title: "支付成功",
    time: formatTime(order.paidAt),
    desc: paid ? "支付已完成，订单进入履约队列" : "请在支付截止前完成付款",
    state: paid ? "done" : cancelled ? "pending" : "current"
  });
  timeline.push({
    title: "骑手接单",
    time: formatTime(order.dispatchAcceptedAt),
    desc: order.riderName ? `骑手 ${order.riderName}` : "等待仓配接单",
    state: order.dispatchAcceptedAt ? "done" : fulfilling || completed ? "done" : "pending"
  });
  timeline.push({
    title: "履约配送",
    time: formatTime(order.fulfillingAt),
    desc: "拣货、出库、配送进度实时同步",
    state: fulfilling ? "current" : completed ? "done" : "pending"
  });
  timeline.push({
    title: "送达完成",
    time: formatTime(order.completedAt),
    desc: "本人签收后订单完成",
    state: completed ? "done" : "pending"
  });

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

function isPendingPaymentStatus(status) {
  return ["PENDING_PAYMENT", "DRAFT", "CREATED"].includes(String(status || "").toUpperCase());
}

function canCancelOrder(order) {
  const status = String(order?.status || "").toUpperCase();
  return isPendingPaymentStatus(status) || status === "FULFILLING";
}

function canPayOrder(order) {
  return isPendingPaymentStatus(order?.status);
}

function canReviewOrder(order) {
  return String(order?.status || "").toUpperCase() === "COMPLETED" && !Boolean(order?.reviewed || order?.reviewCount > 0);
}

function normalizeOrder(order = null) {
  if (!order) {
    return {
      order: null,
      statusText: "",
      statusTone: "default",
      statusClass: "jjjs-tag",
      timeline: []
    };
  }
  const meta = resolveStatusMeta(order.status);
  const normalizedOrder = {
    ...order,
    dispatchStatusText: resolveDispatchStatusText(order.dispatchStatus),
    memberLevelText: resolveMemberLevelText(order.memberLevel),
    items: Array.isArray(order.items) ? order.items : [],
    summary: order.summary || { totalAmount: 0 }
  };
  return {
    order: normalizedOrder,
    statusText: meta.text,
    statusTone: meta.tone,
    statusClass: `jjjs-tag jjjs-tag--${meta.tone}`,
    canAfterSale: canApplyAfterSale(normalizedOrder),
    canCancelOrder: canCancelOrder(normalizedOrder),
    canPayOrder: canPayOrder(normalizedOrder),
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
    canReviewOrder: false,
    timeline: [],
    error: ""
  },

  onLoad(query) {
    const orderId = String(query?.orderId || "");
    this.setData({ orderId });
    if (orderId) {
      this.fetchOrder(orderId);
    }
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

  onInputOrderId(event) {
    this.setData({ orderId: String(event.detail.value || "").trim() });
  },

  onTapOpenOrderList() {
    wx.switchTab({
      url: "/pages/order-list/index"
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
    wx.navigateTo({
      url: `/pages/aftersale-create/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapReviewOrder() {
    if (!this.data.orderId) return;
    wx.navigateTo({
      url: `/pages/order-review/index?orderId=${encodeURIComponent(this.data.orderId)}`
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

  async fetchOrder(orderId = this.data.orderId) {
    if (!orderId) {
      wx.showToast({ title: "请输入订单号", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getOrderDetail(orderId);
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        canAfterSale: normalized.canAfterSale,
        canCancelOrder: normalized.canCancelOrder,
        canPayOrder: normalized.canPayOrder,
        canReviewOrder: normalized.canReviewOrder,
        timeline: normalized.timeline
      });
      this.syncRealtimeSubscription(orderId);
    } catch (err) {
      this.setData({
        error: err.message || "加载订单失败",
        order: null,
        orderStatusText: "",
        orderStatusTone: "default",
        orderStatusClass: "jjjs-tag",
        canAfterSale: false,
        canCancelOrder: false,
        canPayOrder: false,
        canReviewOrder: false,
        timeline: []
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  syncRealtimeSubscription(orderId = this.data.orderId) {
    const nextOrderId = String(orderId || "");
    const prevOrderId = String(this._realtimeOrderId || "");
    if (prevOrderId && prevOrderId !== nextOrderId) {
      this.sendRealtimeMessage({
        action: "unsubscribe_order",
        orderId: prevOrderId
      });
    }
    if (nextOrderId) {
      this.sendRealtimeMessage({
        action: "subscribe_order",
        orderId: nextOrderId
      });
      this._realtimeOrderId = nextOrderId;
    }
  },

  onTapPay() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}`
    });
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
    if (!isPendingPaymentStatus(status)) {
      wx.showToast({ title: "当前订单不可取消", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await cancelOrder(orderId, "USER_CANCELLED");
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        canAfterSale: normalized.canAfterSale,
        canCancelOrder: normalized.canCancelOrder,
        canPayOrder: normalized.canPayOrder,
        timeline: normalized.timeline
      });
      wx.showToast({ title: "订单已取消", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "取消失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async submitUnreceivedRefund(order) {
    const confirmed = await this.confirm(
      "配送中的订单取消将按未收货退款提交售后申请，提交后可在售后进度中查看处理结果。"
    );
    if (!confirmed) {
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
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
      await applyAfterSale({
        orderId: order.orderId,
        type: "REFUND",
        reason: "配送中取消订单",
        description: "用户在配送中取消订单，按未收货退款处理",
        requestedAmount: Number(order?.summary?.totalAmount || 0),
        items: refundItems
      });
      wx.showToast({ title: "已提交未收货退款", icon: "success" });
      wx.navigateTo({
        url: `/pages/aftersale/index?orderId=${encodeURIComponent(order.orderId)}`
      });
    } catch (err) {
      this.setData({ error: err?.message || "提交未收货退款失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  confirm(content) {
    return new Promise((resolve) => {
      wx.showModal({
        title: "确认取消订单",
        content,
        confirmText: "提交退款",
        confirmColor: "#E71619",
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
  },

  startRealtime() {
    if (this._wsShouldRun) {
      return;
    }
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
    if (!wsUrl) {
      return;
    }
    try {
      const socketTask = wx.connectSocket({ url: wsUrl });
      this._socketTask = socketTask;

      socketTask.onOpen(() => {
        if (this._socketTask !== socketTask) {
          return;
        }
        this.syncRealtimeSubscription();
      });

      socketTask.onMessage((event) => {
        this.handleRealtimeMessage(event);
      });

      socketTask.onClose(() => {
        if (this._socketTask === socketTask) {
          this._socketTask = null;
        }
        if (this._wsShouldRun) {
          this.scheduleRealtimeReconnect(retryCount + 1);
        }
      });

      socketTask.onError(() => {
        if (this._wsShouldRun) {
          this.scheduleRealtimeReconnect(retryCount + 1);
        }
      });
    } catch (_err) {
      if (this._wsShouldRun) {
        this.scheduleRealtimeReconnect(retryCount + 1);
      }
    }
  },

  scheduleRealtimeReconnect(retryCount) {
    if (!this._wsShouldRun || this._wsReconnectTimer) {
      return;
    }
    const delay = Math.min(10000, 1000 * Math.max(1, retryCount));
    this._wsReconnectTimer = setTimeout(() => {
      this._wsReconnectTimer = null;
      this.connectRealtimeSocket(retryCount);
    }, delay);
  },

  sendRealtimeMessage(payload) {
    if (!this._socketTask) {
      return;
    }
    this._socketTask.send({
      data: JSON.stringify(payload)
    });
  },

  handleRealtimeMessage(event) {
    try {
      const message = JSON.parse(String(event?.data || ""));
      if (message?.type === "connected") {
        this.syncRealtimeSubscription();
        return;
      }
      if (message?.type === "order_update" && message.order) {
        const incomingOrderId = String(message.order.orderId || "");
        if (incomingOrderId && incomingOrderId === String(this.data.orderId || "")) {
          const normalized = normalizeOrder(message.order);
          this.setData({
            order: normalized.order,
            orderStatusText: normalized.statusText,
            orderStatusTone: normalized.statusTone,
            orderStatusClass: normalized.statusClass,
            canAfterSale: normalized.canAfterSale,
            canCancelOrder: normalized.canCancelOrder,
            canPayOrder: normalized.canPayOrder,
            canReviewOrder: normalized.canReviewOrder,
            timeline: normalized.timeline
          });
        }
      }
    } catch (_err) {
      // ignore parse failures
    }
  }
});
