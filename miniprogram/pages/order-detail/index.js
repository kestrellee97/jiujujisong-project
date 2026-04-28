import {
  cancelOrder,
  completeOrderFulfilling,
  getOrderDetail,
  getRealtimeWsUrl,
  payOrder,
  payOrderByWechatCallback,
  startOrderFulfilling
} from "../../utils/api";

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
    step: "创建订单",
    time: formatTime(order.createdAt),
    state: order.createdAt ? "done" : "pending"
  });
  timeline.push({
    step: "支付成功",
    time: formatTime(order.paidAt),
    state: paid ? "done" : cancelled ? "pending" : "current"
  });
  timeline.push({
    step: "骑手接单",
    time: formatTime(order.dispatchAcceptedAt),
    state: order.dispatchAcceptedAt ? "done" : fulfilling || completed ? "done" : "pending"
  });
  timeline.push({
    step: "履约配送",
    time: formatTime(order.fulfillingAt),
    state: fulfilling ? "current" : completed ? "done" : "pending"
  });
  timeline.push({
    step: "送达完成",
    time: formatTime(order.completedAt),
    state: completed ? "done" : "pending"
  });

  if (cancelled) {
    timeline.push({
      step: "订单取消",
      time: formatTime(order.cancelledAt),
      state: "current"
    });
  }
  return timeline;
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
  return {
    order,
    statusText: meta.text,
    statusTone: meta.tone,
    statusClass: `jjjs-tag jjjs-tag--${meta.tone}`,
    timeline: buildOrderTimeline(order)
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
    wx.navigateTo({
      url: "/pages/order-list/index"
    });
  },

  onTapOpenDispatchBoard() {
    wx.navigateTo({
      url: "/pages/dispatch-board/index"
    });
  },

  onTapOpenAfterSale() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) {
      wx.showToast({ title: "请先加载订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/aftersale/index?orderId=${orderId}`
    });
  },

  onTapOpenAfterSaleConsole() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) {
      wx.showToast({ title: "请先加载订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/aftersale-list/index?orderId=${encodeURIComponent(orderId)}`
    });
  },

  onTapOpenAuditLogs() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) {
      wx.showToast({ title: "请先加载订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/audit-logs/index?targetType=order&targetId=${encodeURIComponent(orderId)}`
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

  async onTapPay() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await payOrder(orderId);
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        timeline: normalized.timeline
      });
      wx.showToast({ title: "支付成功", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "支付失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapWechatPayCallback() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    const transactionId = `wxpay_${Date.now()}`;
    this.setData({ loading: true, error: "" });
    try {
      const res = await payOrderByWechatCallback(orderId, transactionId);
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        timeline: normalized.timeline
      });
      wx.showToast({ title: "支付回调成功", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "支付回调失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapStartFulfilling() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await startOrderFulfilling(orderId);
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        timeline: normalized.timeline
      });
      wx.showToast({ title: "已开始履约", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "操作失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapCompleteFulfilling() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await completeOrderFulfilling(orderId);
      const normalized = normalizeOrder(res.order);
      this.setData({
        order: normalized.order,
        orderStatusText: normalized.statusText,
        orderStatusTone: normalized.statusTone,
        orderStatusClass: normalized.statusClass,
        timeline: normalized.timeline
      });
      wx.showToast({ title: "订单已完成", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "操作失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapCancelOrder() {
    const orderId = this.data.order?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无订单", icon: "none" });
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
        timeline: normalized.timeline
      });
      wx.showToast({ title: "订单已取消", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "取消失败" });
    } finally {
      this.setData({ loading: false });
    }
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
            timeline: normalized.timeline
          });
        }
      }
    } catch (_err) {
      // ignore parse failures
    }
  }
});
