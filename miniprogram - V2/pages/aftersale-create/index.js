import { applyAfterSale, getOrderDetail, listAfterSaleTickets } from "../../utils/api";

const TYPE_OPTIONS = [
  { value: "REFUND", label: "未收货退款" },
  { value: "RETURN", label: "已收货退款" },
  { value: "RESEND", label: "换货" }
];

function formatAmount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0.00";
  }
  return num.toFixed(2);
}

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Number(num.toFixed(2));
}

function buildCompletedQtyMap(tickets = []) {
  const map = {};
  (Array.isArray(tickets) ? tickets : [])
    .filter((ticket) => String(ticket.status || "").toUpperCase() === "COMPLETED")
    .forEach((ticket) => {
      (Array.isArray(ticket.items) ? ticket.items : []).forEach((item) => {
        const skuId = String(item.skuId || "");
        if (!skuId) return;
        map[skuId] = Number(map[skuId] || 0) + Number(item.qty || 0);
      });
    });
  return map;
}

function normalizeRefundItems(items = [], selectedMap = {}, completedQtyMap = {}) {
  return (Array.isArray(items) ? items : []).map((item, index) => {
    const skuId = String(item.skuId || `sku-${index}`);
    const orderItemId = String(item.orderItemId || "");
    const orderQty = Math.max(0, Number(item.qty || item.quantity || 0));
    const completedAfterSaleQty = Math.max(0, Number(completedQtyMap[skuId] || 0));
    const qty = Math.max(0, orderQty - completedAfterSaleQty);
    const lineAmount = toMoney(item.lineAmount || 0);
    const actualLineAmount = toMoney(item.actualLinePaidAmount ?? lineAmount);
    const fallbackUnitPrice = orderQty > 0 ? actualLineAmount / orderQty : (item.price || 0);
    const unitPrice = toMoney(item.actualUnitPaidAmount != null ? item.actualUnitPaidAmount : fallbackUnitPrice);
    const originalUnitPrice = toMoney(orderQty > 0 ? lineAmount / orderQty : item.price || 0);
    const deliveryFeeShareAmount = toMoney(item.deliveryFeeShareAmount || 0);
    const selectedQty = Math.max(0, Math.min(qty, Number(selectedMap[skuId] || 0)));
    const refundGoodsAmount = toMoney(selectedQty * unitPrice);
    const deliveryFeeRefundAmount = toMoney(orderQty > 0 ? deliveryFeeShareAmount * selectedQty / orderQty : 0);
    const refundLineAmount = toMoney(refundGoodsAmount + deliveryFeeRefundAmount);
    return {
      orderItemId,
      skuId,
      name: item.name || item.skuId || "商品",
      spec: item.spec || item.abv || "",
      orderQty,
      completedAfterSaleQty,
      qty,
      unitPrice,
      unitPriceText: formatAmount(unitPrice),
      originalUnitPrice,
      originalUnitPriceText: formatAmount(originalUnitPrice),
      actualLineAmount,
      deliveryFeeShareAmount,
      deliveryFeeShareAmountText: formatAmount(deliveryFeeShareAmount),
      refundQty: selectedQty,
      refundGoodsAmount,
      refundGoodsAmountText: formatAmount(refundGoodsAmount),
      deliveryFeeRefundAmount,
      deliveryFeeRefundAmountText: formatAmount(deliveryFeeRefundAmount),
      refundLineAmount,
      refundLineAmountText: formatAmount(refundLineAmount),
      canDec: selectedQty > 0,
      canInc: selectedQty < qty
    };
  });
}

function buildSelectedMap(items = []) {
  return (Array.isArray(items) ? items : []).reduce((acc, item) => {
    acc[item.skuId] = Number(item.refundQty || 0);
    return acc;
  }, {});
}

function summarizeRefundItems(items = [], type = "REFUND") {
  const selectedItems = (Array.isArray(items) ? items : []).filter((item) => Number(item.refundQty || 0) > 0);
  const selectedQty = selectedItems.reduce((sum, item) => sum + Number(item.refundQty || 0), 0);
  const amount = String(type || "").toUpperCase() === "RESEND"
    ? 0
    : selectedItems.reduce((sum, item) => sum + Number(item.refundLineAmount || 0), 0);
  return {
    selectedItems,
    selectedQty,
    amount: toMoney(amount),
    amountText: formatAmount(amount)
  };
}

function resolveTypeText(type) {
  const value = String(type || "").toUpperCase();
  const selected = TYPE_OPTIONS.find((item) => item.value === value);
  return selected?.label || "售后申请";
}

function resolveStatusMeta(statusRaw) {
  const status = String(statusRaw || "").toUpperCase();
  if (status === "APPLIED") {
    return { statusText: "待受理", statusClass: "jjjs-tag--warning" };
  }
  if (status === "APPROVED") {
    return { statusText: "已受理", statusClass: "jjjs-tag--info" };
  }
  if (status === "PROCESSING") {
    return { statusText: "处理中", statusClass: "jjjs-tag--brand" };
  }
  if (status === "COMPLETED") {
    return { statusText: "已完成", statusClass: "jjjs-tag--success" };
  }
  if (status === "REJECTED") {
    return { statusText: "未通过", statusClass: "jjjs-tag--error" };
  }
  return { statusText: status || "未知", statusClass: "jjjs-tag--warning" };
}

function normalizeTicket(item = {}) {
  const meta = resolveStatusMeta(item.status);
  return {
    ...item,
    items: Array.isArray(item.items) ? item.items : [],
    typeText: resolveTypeText(item.type),
    statusText: meta.statusText,
    statusClass: meta.statusClass,
    requestedAmountText: formatAmount(item.requestedAmount),
    approvedAmountText: formatAmount(item.approvedAmount),
    createdAtText: Number(item.createdAt || 0) > 0 ? String(item.createdAt) : "-"
  };
}

function canApplyAfterSale(order) {
  return ["PAID", "FULFILLING", "COMPLETED"].includes(String(order?.status || "").toUpperCase());
}

function resolveOrderStatusText(status) {
  const value = String(status || "").toUpperCase();
  if (value === "PENDING_PAYMENT") return "待支付";
  if (value === "PAID") return "已付款";
  if (value === "FULFILLING") return "配送中";
  if (value === "COMPLETED") return "已完成";
  if (value === "CANCELLED") return "已取消";
  return value || "待加载";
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
    refundItems: [],
    selectedRefundQty: 0,
    requestedAmount: 0,
    requestedAmountText: "0.00",
    evidenceList: [],
    completedQtyMap: {},
    canApply: false,
    orderStatusText: "",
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

  getSelectedType() {
    return this.data.typeOptions[this.data.typeIndex] || this.data.typeOptions[0];
  },

  onInputOrderId(event) {
    this.setData({ orderId: String(event.detail.value || "").trim() });
  },

  onChangeType(event) {
    this.setData({
      typeIndex: Number(event.detail.value || 0)
    }, () => this.recalculateRefundSummary());
  },

  onInputReason(event) {
    this.setData({ reason: String(event.detail.value || "") });
  },

  onTapReasonChip(event) {
    const reason = String(event.currentTarget.dataset.reason || "").trim();
    if (reason) {
      this.setData({ reason });
    }
  },

  onInputDescription(event) {
    this.setData({ description: String(event.detail.value || "") });
  },

  onTapChooseEvidence() {
    const chooseMedia = wx.chooseMedia || wx.chooseImage;
    if (typeof chooseMedia !== "function") {
      wx.showToast({ title: "当前环境暂不支持选择凭证", icon: "none" });
      return;
    }
    const current = this.data.evidenceList || [];
    const remainCount = Math.max(0, 3 - current.length);
    if (remainCount <= 0) {
      wx.showToast({ title: "最多上传 3 张凭证", icon: "none" });
      return;
    }
    chooseMedia({
      count: remainCount,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const files = Array.isArray(res.tempFiles)
          ? res.tempFiles.map((item) => item.tempFilePath || item.path).filter(Boolean)
          : Array.isArray(res.tempFilePaths)
            ? res.tempFilePaths
            : [];
        this.setData({
          evidenceList: current.concat(files).slice(0, 3)
        });
      }
    });
  },

  onTapRemoveEvidence(event) {
    const index = Number(event.currentTarget.dataset.index);
    const evidenceList = (this.data.evidenceList || []).filter((_item, itemIndex) => itemIndex !== index);
    this.setData({ evidenceList });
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
      const status = String(res.order?.status || "").toUpperCase();
      const suggestedTypeIndex = status === "COMPLETED" ? 1 : 0;
      this.setData({
        order: res.order
          ? {
              ...res.order,
              items: Array.isArray(res.order.items) ? res.order.items : [],
              summary: res.order.summary || { totalAmount: 0 }
            }
          : null,
        typeIndex: suggestedTypeIndex,
        canApply: canApplyAfterSale(res.order),
        orderStatusText: resolveOrderStatusText(res.order?.status),
        refundItems: normalizeRefundItems(
          res.order?.items || [],
          buildSelectedMap(this.data.refundItems),
          this.data.completedQtyMap
        )
      });
      this.recalculateRefundSummary();
    } catch (err) {
      this.setData({
        error: err.message || "加载订单失败",
        order: null,
        refundItems: [],
        selectedRefundQty: 0,
        requestedAmount: 0,
        requestedAmountText: "0.00",
        canApply: false,
        orderStatusText: ""
      });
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
      const tickets = Array.isArray(res.tickets) ? res.tickets.map((item) => normalizeTicket(item)) : [];
      const completedQtyMap = buildCompletedQtyMap(tickets);
      this.setData({
        completedQtyMap,
        refundItems: this.data.order
          ? normalizeRefundItems(this.data.order.items || [], buildSelectedMap(this.data.refundItems), completedQtyMap)
          : this.data.refundItems
      });
      this.recalculateRefundSummary();
    } catch (err) {
      this.setData({ error: err.message || "加载售后列表失败" });
    }
  },

  recalculateRefundSummary() {
    const selectedType = this.getSelectedType();
    const summary = summarizeRefundItems(this.data.refundItems, selectedType.value);
    this.setData({
      selectedRefundQty: summary.selectedQty,
      requestedAmount: summary.amount,
      requestedAmountText: summary.amountText
    });
    return summary;
  },

  updateRefundItemQty(skuId, nextQty) {
    const refundItems = (this.data.refundItems || []).map((item) => {
      if (String(item.skuId) !== String(skuId)) {
        return item;
      }
      const refundQty = Math.max(0, Math.min(Number(item.qty || 0), Number(nextQty || 0)));
      const refundGoodsAmount = toMoney(refundQty * Number(item.unitPrice || 0));
      const deliveryFeeRefundAmount = toMoney(Number(item.orderQty || 0) > 0 ? Number(item.deliveryFeeShareAmount || 0) * refundQty / Number(item.orderQty || 1) : 0);
      const refundLineAmount = toMoney(refundGoodsAmount + deliveryFeeRefundAmount);
      return {
        ...item,
        refundQty,
        refundGoodsAmount,
        refundGoodsAmountText: formatAmount(refundGoodsAmount),
        deliveryFeeRefundAmount,
        deliveryFeeRefundAmountText: formatAmount(deliveryFeeRefundAmount),
        refundLineAmount,
        refundLineAmountText: formatAmount(refundLineAmount),
        canDec: refundQty > 0,
        canInc: refundQty < Number(item.qty || 0)
      };
    });
    this.setData({ refundItems }, () => this.recalculateRefundSummary());
  },

  onTapRefundQtyDec(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const item = (this.data.refundItems || []).find((goods) => String(goods.skuId) === skuId);
    if (!item) return;
    this.updateRefundItemQty(skuId, Number(item.refundQty || 0) - 1);
  },

  onTapRefundQtyInc(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const item = (this.data.refundItems || []).find((goods) => String(goods.skuId) === skuId);
    if (!item) return;
    this.updateRefundItemQty(skuId, Number(item.refundQty || 0) + 1);
  },

  onTapSelectAllRefundItems() {
    const refundItems = (this.data.refundItems || []).map((item) => {
      const refundQty = Number(item.qty || 0);
      const refundGoodsAmount = toMoney(refundQty * Number(item.unitPrice || 0));
      const deliveryFeeRefundAmount = toMoney(Number(item.orderQty || 0) > 0 ? Number(item.deliveryFeeShareAmount || 0) * refundQty / Number(item.orderQty || 1) : 0);
      const refundLineAmount = toMoney(refundGoodsAmount + deliveryFeeRefundAmount);
      return {
        ...item,
        refundQty,
        refundGoodsAmount,
        refundGoodsAmountText: formatAmount(refundGoodsAmount),
        deliveryFeeRefundAmount,
        deliveryFeeRefundAmountText: formatAmount(deliveryFeeRefundAmount),
        refundLineAmount,
        refundLineAmountText: formatAmount(refundLineAmount),
        canDec: refundQty > 0,
        canInc: false
      };
    });
    this.setData({ refundItems }, () => this.recalculateRefundSummary());
  },

  onTapClearRefundItems() {
    const refundItems = (this.data.refundItems || []).map((item) => ({
      ...item,
      refundQty: 0,
      refundGoodsAmount: 0,
      refundGoodsAmountText: "0.00",
      deliveryFeeRefundAmount: 0,
      deliveryFeeRefundAmountText: "0.00",
      refundLineAmount: 0,
      refundLineAmountText: "0.00",
      canDec: false,
      canInc: Number(item.qty || 0) > 0
    }));
    this.setData({ refundItems }, () => this.recalculateRefundSummary());
  },

  async onTapSubmit() {
    const orderId = String(this.data.orderId || "");
    const selectedType = this.getSelectedType();
    const reason = String(this.data.reason || "").trim();
    const description = String(this.data.description || "").trim();
    const refundSummary = this.recalculateRefundSummary();
    const selectedItems = refundSummary.selectedItems.map((item) => ({
      orderItemId: item.orderItemId,
      skuId: item.skuId,
      name: item.name,
      qty: Number(item.refundQty || 0),
      unitPrice: Number(item.unitPrice || 0),
      lineAmount: Number(item.refundLineAmount || 0),
      actualUnitPaidAmount: Number(item.unitPrice || 0),
      actualLinePaidAmount: Number(item.refundLineAmount || 0),
      originalUnitPrice: Number(item.originalUnitPrice || 0),
      deliveryFeeRefundAmount: Number(item.deliveryFeeRefundAmount || 0)
    }));
    if (!orderId) {
      wx.showToast({ title: "请先输入订单号", icon: "none" });
      return;
    }
    if (!reason) {
      wx.showToast({ title: "请填写售后原因", icon: "none" });
      return;
    }
    if (!this.data.canApply) {
      wx.showToast({ title: "仅已付款订单可申请售后", icon: "none" });
      return;
    }
    if (selectedItems.length === 0) {
      wx.showToast({ title: "请选择售后商品数量", icon: "none" });
      return;
    }
    if (selectedType.value !== "RESEND" && refundSummary.amount <= 0) {
      wx.showToast({ title: "退款金额需大于 0", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "" });
    try {
      const res = await applyAfterSale({
        orderId,
        type: selectedType.value,
        reason,
        description,
        requestedAmount: refundSummary.amount,
        items: selectedItems,
        evidenceCount: (this.data.evidenceList || []).length
      });
      const afterSaleId = res.ticket?.afterSaleId || "";
      wx.redirectTo({
        url: `/pages/aftersale-success/index?afterSaleId=${encodeURIComponent(afterSaleId)}&orderId=${encodeURIComponent(orderId)}`
      });
    } catch (err) {
      this.setData({ error: err.message || "提交售后失败" });
    } finally {
      this.setData({ loading: false });
    }
  }
});
