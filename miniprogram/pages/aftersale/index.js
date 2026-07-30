import { getAfterSaleTicket, listAfterSaleTickets, remindAfterSale } from "../../utils/api";

const TYPE_TEXT = {
  REFUND: "未收货退款",
  RETURN: "已收货退款",
  RESEND: "换货",
  TICKET: "售后工单"
};

const STATUS_META = {
  APPLIED: { text: "待审核", tone: "warning" },
  APPROVED: { text: "已受理", tone: "info" },
  PROCESSING: { text: "处理中", tone: "brand" },
  COMPLETED: { text: "已完成", tone: "success" },
  REJECTED: { text: "未通过", tone: "error" }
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

function getLogTime(ticket = {}, action) {
  const logs = Array.isArray(ticket.logs) ? ticket.logs : [];
  const log = logs.find((item) => String(item.action || "").toUpperCase() === action);
  return log?.createdAt || 0;
}

function normalizeTicket(ticket = {}) {
  const status = String(ticket.status || "").toUpperCase();
  const type = String(ticket.type || "").toUpperCase();
  const meta = STATUS_META[status] || { text: status || "未知", tone: "warning" };
  const items = Array.isArray(ticket.items) ? ticket.items : [];
  const itemCount = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  return {
    ...ticket,
    status,
    type,
    statusText: meta.text,
    statusTone: meta.tone,
    typeText: TYPE_TEXT[type] || "售后",
    requestedAmountText: formatAmount(ticket.requestedAmount),
    approvedAmountText: formatAmount(ticket.approvedAmount),
    createdAtText: formatDateTime(ticket.createdAt),
    updatedAtText: formatDateTime(ticket.updatedAt),
    refundRequestedAtText: formatDateTime(ticket.refundRequestedAt),
    refundDoneAtText: formatDateTime(ticket.refundDoneAt),
    lastRemindedAtText: formatDateTime(ticket.lastRemindedAt),
    items,
    itemCount,
    canRemind: !["COMPLETED", "REJECTED"].includes(status)
  };
}

function makeNode(title, desc, state, time) {
  return {
    title,
    desc,
    state,
    time: formatDateTime(time)
  };
}

function buildTimeline(ticket = {}) {
  const status = String(ticket.status || "").toUpperCase();
  const type = String(ticket.type || "").toUpperCase();
  const approved = ["APPROVED", "PROCESSING", "COMPLETED"].includes(status);
  const processing = ["PROCESSING", "COMPLETED"].includes(status);
  const completed = status === "COMPLETED";
  const rejected = status === "REJECTED";
  const nodes = [
    makeNode("提交售后申请", "申请已提交，系统记录商品、数量和原因", "done", ticket.createdAt),
    makeNode(
      "平台审核",
      rejected ? (ticket.rejectionReason || "审核未通过") : "客服会核对订单、售后类型和可退数量",
      rejected ? "failed" : approved ? "done" : "current",
      getLogTime(ticket, rejected ? "REJECT" : "APPROVE") || ticket.reviewedAt
    )
  ];

  if (rejected) {
    return nodes;
  }

  if (type === "RESEND") {
    nodes.push(
      makeNode(
        "安排换货",
        "店铺确认换货商品并安排重新配送",
        processing ? "done" : approved ? "current" : "pending",
        getLogTime(ticket, "PROGRESS")
      ),
      makeNode(
        "换货完成",
        "换货商品送达后售后完成",
        completed ? "done" : "pending",
        ticket.completedAt
      )
    );
    return nodes;
  }

  if (type === "RETURN") {
    nodes.push(
      makeNode(
        "退货处理中",
        "等待退货取件、验收或入仓",
        processing ? "done" : approved ? "current" : "pending",
        getLogTime(ticket, "PROGRESS")
      ),
      makeNode(
        "退款完成",
        "退货审核通过后按实付金额退款",
        completed ? "done" : "pending",
        ticket.refundDoneAt || ticket.completedAt
      )
    );
    return nodes;
  }

  nodes.push(
    makeNode(
      "发起退款",
      "财务或系统按可退商品实付金额发起退款",
      ticket.refundRequestedAt || processing ? "done" : approved ? "current" : "pending",
      ticket.refundRequestedAt || getLogTime(ticket, "REFUND_REQUEST")
    ),
    makeNode(
      "退款完成",
      "退款到账后售后流程结束",
      completed || String(ticket.refundStatus || "").toUpperCase() === "REFUNDED" ? "done" : "pending",
      ticket.refundDoneAt || ticket.completedAt
    )
  );
  return nodes;
}

Page({
  data: {
    loading: false,
    remindLoading: false,
    orderId: "",
    afterSaleId: "",
    tickets: [],
    selectedTicket: null,
    timeline: [],
    logs: [],
    error: ""
  },

  onLoad(query) {
    this.setData({
      orderId: String(query?.orderId || ""),
      afterSaleId: String(query?.afterSaleId || "")
    });
    this.refresh();
  },

  onShow() {
    if (this.data.orderId || this.data.afterSaleId) {
      this.refresh();
    }
  },

  onInputOrderId(event) {
    this.setData({ orderId: String(event.detail.value || "").trim() });
  },

  onInputAfterSaleId(event) {
    this.setData({ afterSaleId: String(event.detail.value || "").trim() });
  },

  async refresh() {
    if (this.data.afterSaleId) {
      await this.loadSingleTicket(this.data.afterSaleId);
      return;
    }
    await this.loadTickets();
  },

  async loadTickets() {
    const orderId = String(this.data.orderId || "");
    if (!orderId) {
      this.setData({ tickets: [], selectedTicket: null, timeline: [], logs: [] });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await listAfterSaleTickets({ orderId, limit: 100 });
      const tickets = (Array.isArray(res.tickets) ? res.tickets : []).map(normalizeTicket);
      const selected = tickets.find((item) => item.afterSaleId === this.data.afterSaleId) || tickets[0] || null;
      this.setSelectedTicket(selected, tickets);
    } catch (err) {
      this.setData({ error: err.message || "加载售后进度失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadSingleTicket(afterSaleId) {
    this.setData({ loading: true, error: "" });
    try {
      const res = await getAfterSaleTicket(afterSaleId);
      const ticket = normalizeTicket(res.ticket || {});
      this.setSelectedTicket(ticket, [ticket]);
    } catch (err) {
      this.setData({ error: err.message || "加载售后单失败", selectedTicket: null, timeline: [], logs: [] });
    } finally {
      this.setData({ loading: false });
    }
  },

  setSelectedTicket(ticket, tickets = this.data.tickets) {
    const selectedTicket = ticket ? normalizeTicket(ticket) : null;
    const logs = (Array.isArray(selectedTicket?.logs) ? selectedTicket.logs : []).map((log) => ({
      ...log,
      createdAtText: formatDateTime(log.createdAt)
    }));
    this.setData({
      tickets,
      selectedTicket,
      afterSaleId: selectedTicket?.afterSaleId || this.data.afterSaleId,
      timeline: selectedTicket ? buildTimeline(selectedTicket) : [],
      logs
    });
  },

  onTapTicket(event) {
    const afterSaleId = String(event.currentTarget.dataset.afterSaleId || "");
    const ticket = (this.data.tickets || []).find((item) => item.afterSaleId === afterSaleId);
    this.setSelectedTicket(ticket);
  },

  async onTapRemind() {
    const afterSaleId = String(this.data.selectedTicket?.afterSaleId || "");
    if (!afterSaleId) {
      wx.showToast({ title: "暂无售后单", icon: "none" });
      return;
    }
    if (!this.data.selectedTicket?.canRemind) {
      wx.showToast({ title: "该售后单已结束", icon: "none" });
      return;
    }
    this.setData({ remindLoading: true, error: "" });
    try {
      const res = await remindAfterSale(afterSaleId);
      const ticket = normalizeTicket(res.ticket || {});
      const tickets = (this.data.tickets || []).map((item) => (
        item.afterSaleId === afterSaleId ? ticket : item
      ));
      this.setSelectedTicket(ticket, tickets);
      wx.showToast({ title: "已催促处理", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "催处理失败" });
    } finally {
      this.setData({ remindLoading: false });
    }
  }
});
