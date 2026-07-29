import {
  getOrderDetail,
  getSupportConversation,
  sendSupportMessage,
  startSupportConversation
} from "../../utils/api";
import {
  getSupportContext,
  normalizeSupportOrder,
  normalizeSupportProduct
} from "../../utils/support-context";
import { syncCustomerActorFromSession } from "../../utils/user-session";

function nowText() {
  const date = new Date();
  const hh = `${date.getHours()}`.padStart(2, "0");
  const mm = `${date.getMinutes()}`.padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatMessageTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) return nowText();
  const date = new Date(value);
  const hh = `${date.getHours()}`.padStart(2, "0");
  const mm = `${date.getMinutes()}`.padStart(2, "0");
  return `${hh}:${mm}`;
}

function normalizeMessage(item = {}) {
  const id = String(item.messageId || item.id || `local-${Date.now()}`);
  const role = String(item.senderRole || item.sender || "system").toLowerCase();
  return {
    id,
    anchorId: `anchor-msg-${id}`,
    sender: role === "customer" ? "customer" : role === "admin" ? "admin" : "system",
    senderName: item.senderName || (role === "admin" ? "客服" : "酒局急送"),
    content: item.content || "",
    time: formatMessageTime(item.createdAt)
  };
}

function buildContextText({ source = "", orderId = "", skuId = "", cardCount = 0 } = {}) {
  if (orderId) return `已为您带入订单 ${orderId}，请描述需要咨询的问题。`;
  if (cardCount > 0) return `已为您带入 ${cardCount} 个商品，请描述需要咨询的问题。`;
  if (skuId) return `已为您带入商品 ${skuId}，请描述需要咨询的问题。`;
  if (source === "member") return "您好，酒局急送客服为您服务。";
  return "您好，酒局急送客服为您服务，请描述您遇到的问题。";
}

Page({
  data: {
    loading: false,
    source: "",
    contextId: "",
    orderId: "",
    skuId: "",
    conversationId: "",
    inputText: "",
    lastMessageId: "",
    messages: [],
    contextTitle: "",
    contextCards: [],
    orderContext: null,
    error: ""
  },

  onLoad(query = {}) {
    const source = String(query.source || "");
    const contextId = String(query.contextId || "");
    const orderId = String(query.orderId || "");
    const skuId = String(query.skuId || "");
    this.setData({ source, contextId, orderId, skuId });
    this.applyStoredContext();
    this.setBootMessage();
    this.loadOrderContext();
    this.startConversation();
  },

  onUnload() {
    this.stopPolling();
  },

  onHide() {
    this.stopPolling();
  },

  onShow() {
    if (this.data.conversationId) this.startPolling();
  },

  applyStoredContext() {
    const context = getSupportContext(this.data.contextId);
    if (!context) return;
    const products = Array.isArray(context.products)
      ? context.products.map((item) => normalizeSupportProduct(item))
      : [];
    const orderContext = context.order ? normalizeSupportOrder(context.order) : null;
    this.setData({
      contextTitle: context.title || (orderContext ? "订单咨询" : products.length ? "商品咨询" : ""),
      contextCards: orderContext ? orderContext.items : products,
      orderContext: orderContext || null
    });
  },

  setBootMessage() {
    const message = normalizeMessage({
      id: "boot",
      senderRole: "system",
      content: buildContextText({
        source: this.data.source,
        orderId: this.data.orderId,
        skuId: this.data.skuId,
        cardCount: (this.data.contextCards || []).length
      }),
      createdAt: Date.now()
    });
    this.setData({
      messages: [message],
      lastMessageId: message.anchorId
    });
  },

  async loadOrderContext() {
    const orderId = String(this.data.orderId || "");
    if (!orderId) return;
    try {
      const res = await getOrderDetail(orderId);
      const orderContext = normalizeSupportOrder(res.order || {});
      this.setData({
        contextTitle: "订单咨询",
        orderContext,
        contextCards: orderContext.items || []
      });
      this.setBootMessage();
    } catch (_err) {
      // Keep stored context if the order lookup fails.
    }
  },

  async startConversation() {
    syncCustomerActorFromSession();
    this.setData({ loading: true, error: "" });
    try {
      const res = await startSupportConversation({
        source: this.data.source,
        orderId: this.data.orderId,
        skuId: this.data.skuId
      });
      this.applyConversationResponse(res);
      this.startPolling();
    } catch (err) {
      const message = err?.message || "客服会话创建失败，请稍后重试";
      this.setData({ error: message });
      wx.showToast({ title: message, icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  applyConversationResponse(res = {}) {
    const conversation = res.conversation || {};
    const rawMessages = Array.isArray(res.messages)
      ? res.messages
      : Array.isArray(conversation.messages)
        ? conversation.messages
        : [];
    const messages = rawMessages.length > 0 ? rawMessages.map(normalizeMessage) : this.data.messages;
    this.setData({
      conversationId: conversation.conversationId || this.data.conversationId,
      messages,
      lastMessageId: messages.length > 0 ? messages[messages.length - 1].anchorId : this.data.lastMessageId
    });
  },

  startPolling() {
    this.stopPolling();
    if (!this.data.conversationId) return;
    this._pollTimer = setInterval(() => {
      this.refreshMessages(false);
    }, 5000);
  },

  stopPolling() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
  },

  async refreshMessages(showError = true) {
    const conversationId = String(this.data.conversationId || "");
    if (!conversationId) return;
    try {
      const res = await getSupportConversation(conversationId, 100);
      this.applyConversationResponse(res);
    } catch (err) {
      if (showError) wx.showToast({ title: err?.message || "消息刷新失败", icon: "none" });
    }
  },

  onTapBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.switchTab({ url: "/pages/member-center/index" });
  },

  onTapPhone() {
    wx.makePhoneCall({ phoneNumber: "1010-5959" });
  },

  onInputMessage(event) {
    this.setData({ inputText: String(event.detail.value || "") });
  },

  onTapSendMessage() {
    this.sendCurrentMessage();
  },

  async sendCurrentMessage() {
    const content = String(this.data.inputText || "").trim();
    if (!content) return;
    if (!this.data.conversationId) {
      wx.showToast({ title: "客服会话尚未创建", icon: "none" });
      return;
    }
    const id = `msg-${Date.now()}`;
    const message = {
      id,
      anchorId: `anchor-msg-${id}`,
      sender: "customer",
      content,
      time: nowText()
    };
    const messages = [...(this.data.messages || []), message];
    this.setData({
      messages,
      inputText: "",
      lastMessageId: message.anchorId
    });
    try {
      await sendSupportMessage({
        conversationId: this.data.conversationId,
        content
      });
      this.refreshMessages(false);
    } catch (err) {
      wx.showToast({ title: err?.message || "消息发送失败", icon: "none" });
    }
  },

  onTapTool() {
    wx.showToast({ title: "功能即将接入", icon: "none" });
  }
});
