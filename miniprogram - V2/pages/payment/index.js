import {
  getOrderPaymentStatus,
  getOrderAddressOptions,
  getOrderDetail,
  listUserAddresses,
  payOrder,
  payOrderByWechatCallback,
  updateOrderAddress
} from "../../utils/api";
import { saveUserSession } from "../../utils/user-session";

const MUNICIPALITIES = ["北京市", "天津市", "上海市", "重庆市"];

function formatPayAmount(order) {
  const cents = Number(order?.payable_amount_cents ?? order?.payableAmountCents ?? order?.amount?.payable_amount_cents ?? 0);
  if (Number.isFinite(cents) && cents > 0) {
    return (cents / 100).toFixed(2);
  }
  const summary = order?.summary || {};
  const goodsAmount = Number(summary.goodsAmount || calcItemsAmount(order));
  const deliveryFee = Number(summary.deliveryFee || 0);
  const couponDiscount = Number(summary.couponDiscountAmount || summary.coupon?.discountAmount || 0);
  const activityDiscount = Number(summary.activityDiscountAmount || summary.marketingDiscountAmount || 0);
  const computedAmount = goodsAmount + deliveryFee - couponDiscount - activityDiscount;
  const candidates = [
    Number(summary.payableAmount),
    Number(summary.totalAmount),
    Number(order?.payable_amount),
    Number(order?.payableAmount),
    computedAmount
  ];
  const valid = candidates.find((item) => Number.isFinite(item) && item > 0);
  return Number(valid || 0).toFixed(2);
}

function formatEta(order) {
  const dynamicEta = Number(order?.dynamicEtaMinutes || 0);
  const staticEta = Number(order?.expectedDeliveryMinutes || order?.summary?.etaMinutes || 0);
  const eta = dynamicEta > 0 ? dynamicEta : staticEta;
  if (!Number.isFinite(eta) || eta <= 0) return "预计 30-45 分钟送达";
  return `预计 ${Math.max(1, Math.round(eta))} 分钟送达`;
}

function formatMoney(value) {
  return Number(value || 0).toFixed(2);
}

function calcItemsAmount(order) {
  return (order?.items || []).reduce((sum, item) => sum + Number(item.lineAmount || item.linePayableAmount || 0), 0);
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

function normalizeOrderImages(order = null) {
  if (!order) return null;
  return {
    ...order,
    items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
      ...item,
      displayImage: pickImageUrl(
        item.displayImage,
        item.main_image_url,
        item.mainImageUrl,
        item.main_images,
        item.mainImages,
        item.mainImage,
        item.image,
        item.coverImage,
        item.images
      )
    }))
  };
}

function buildFeeLines(order) {
  const summary = order?.summary || {};
  const goodsAmount = Number(summary.goodsAmount || calcItemsAmount(order));
  const deliveryFee = Number(summary.deliveryFee || 0);
  const couponDiscount = Number(summary.couponDiscountAmount || summary.coupon?.discountAmount || 0);
  const activityDiscount = Number(summary.activityDiscountAmount || summary.marketingDiscountAmount || 0);
  const lines = [
    { label: "商品小计", amountText: `¥${formatMoney(goodsAmount)}`, strong: false },
    { label: "配送费", amountText: `¥${formatMoney(deliveryFee)}`, strong: false }
  ];
  if (couponDiscount > 0) {
    lines.push({ label: "优惠券抵扣", amountText: `-¥${formatMoney(couponDiscount)}`, discount: true });
  }
  if (activityDiscount > 0) {
    lines.push({ label: "活动优惠", amountText: `-¥${formatMoney(activityDiscount)}`, discount: true });
  }
  lines.push({
    label: "应付合计",
    amountText: `¥${formatMoney(summary.totalAmount || goodsAmount + deliveryFee - couponDiscount - activityDiscount)}`,
    strong: true
  });
  return lines;
}

function normalizeMunicipalityText(address = "") {
  let output = String(address || "").trim();
  MUNICIPALITIES.forEach((city) => {
    while (output.startsWith(`${city}${city}`)) {
      output = `${city}${output.slice((city + city).length)}`;
    }
  });
  return output;
}

function normalizeAddress(item = {}) {
  const displayAddress = normalizeMunicipalityText(item.detail || item.fullAddress || item.displayAddress || item.addressText || "");
  const availabilityStatus = String(item.availabilityStatus || (item.available === false ? "INVALID" : "AVAILABLE")).toUpperCase();
  const stockAdjustments = Array.isArray(item.stockAdjustments) ? item.stockAdjustments : [];
  const firstAdjustment = stockAdjustments[0] || null;
  let statusText = "可配送";
  let statusClass = "ok";
  if (availabilityStatus === "OUT_OF_RANGE") {
    statusText = "超出配送范围";
    statusClass = "error";
  } else if (availabilityStatus === "OUT_OF_STOCK") {
    statusText = "库存不足";
    statusClass = "warning";
  } else if (!["AVAILABLE", "UNKNOWN"].includes(availabilityStatus)) {
    statusText = "待检查";
    statusClass = "error";
  }
  return {
    ...item,
    id: String(item.id || item.addressId || ""),
    displayAddress,
    availabilityStatus,
    available: item.available !== false && availabilityStatus !== "OUT_OF_RANGE",
    statusText,
    statusClass,
    stockAdjustments,
    stockTip: firstAdjustment
      ? `${firstAdjustment.name || "商品"}最多可售 ${firstAdjustment.availableQty || 0} 件`
      : String(item.message || ""),
    coordText:
      Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng))
        ? `${Number(item.lat).toFixed(5)}, ${Number(item.lng).toFixed(5)}`
        : ""
  };
}

function findMatchedAddress(order, addresses = []) {
  const orderText = normalizeMunicipalityText(order?.selectedAddressText || order?.address || "");
  const lat = Number(order?.lat ?? order?.position?.lat);
  const lng = Number(order?.lng ?? order?.position?.lng);
  return (
    (Array.isArray(addresses) ? addresses : []).find((address) => {
      const sameText = normalizeMunicipalityText(address.displayAddress || address.detail || "") === orderText;
      const sameLat = Math.abs(Number(address.lat) - lat) < 0.00001;
      const sameLng = Math.abs(Number(address.lng) - lng) < 0.00001;
      return sameText && (!Number.isFinite(lat) || !Number.isFinite(lng) || (sameLat && sameLng));
    }) || null
  );
}

function formatAddressForOrder(address = {}) {
  return normalizeMunicipalityText(address.displayAddress || address.detail || address.fullAddress || "");
}

function requestWechatPayment(payParams = {}) {
  return new Promise((resolve, reject) => {
    wx.requestPayment({
      timeStamp: String(payParams.timeStamp || ""),
      nonceStr: String(payParams.nonceStr || ""),
      package: String(payParams.package || ""),
      signType: String(payParams.signType || "RSA"),
      paySign: String(payParams.paySign || ""),
      success: resolve,
      fail: reject
    });
  });
}

async function waitPaymentSuccess(orderId, retries = 5) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  for (let index = 0; index < retries; index += 1) {
    const res = await getOrderPaymentStatus(orderId).catch(() => null);
    const paymentStatus = String(res?.paymentStatus || res?.payment_status || "").toUpperCase();
    const orderStatus = String(res?.orderStatus || res?.order_status || "").toUpperCase();
    if (res?.paid || paymentStatus === "SUCCESS" || ["PAID", "FULFILLING", "COMPLETED"].includes(orderStatus)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
}

Page({
  data: {
    loading: false,
    paying: false,
    addressUpdating: false,
    addressLoading: false,
    addressModalVisible: false,
    orderId: "",
    order: null,
    addresses: [],
    selectedAddress: null,
    selectedAddressId: "",
    addressConfirmed: false,
    payAmountText: "0.00",
    etaText: "",
    feeLines: [],
    error: ""
  },

  onLoad(query) {
    const orderId = String(query?.orderId || "");
    this.setData({ orderId });
    if (orderId) this.fetchOrder(orderId);
  },

  onShow() {
    if (this.data.orderId) this.loadAddresses();
  },

  noop() {},

  async fetchOrder(orderId = this.data.orderId) {
    if (!orderId) {
      this.setData({ error: "缺少订单号" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const [orderRes, addressRes] = await Promise.all([
        getOrderDetail(orderId),
        getOrderAddressOptions(orderId).catch(() =>
          listUserAddresses()
            .then((res) => ({ options: res.addresses || [] }))
            .catch(() => ({ options: [] }))
        )
      ]);
      const order = normalizeOrderImages(orderRes.order || null);
      const addressRows = Array.isArray(addressRes?.options) ? addressRes.options : addressRes?.addresses;
      const addresses = Array.isArray(addressRows) ? addressRows.map(normalizeAddress) : [];
      const selectedAddress = findMatchedAddress(order, addresses);
      this.setData({
        order,
        addresses,
        selectedAddress,
        selectedAddressId: selectedAddress?.id || "",
        addressConfirmed: Boolean(selectedAddress),
        payAmountText: formatPayAmount(order),
        etaText: formatEta(order),
        feeLines: buildFeeLines(order)
      });
    } catch (err) {
      this.setData({ error: err?.message || "加载订单失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadAddresses() {
    this.setData({ addressLoading: true });
    try {
      const orderId = String(this.data.order?.orderId || this.data.orderId || "");
      const res = orderId ? await getOrderAddressOptions(orderId) : await listUserAddresses();
      const addressRows = Array.isArray(res?.options) ? res.options : res?.addresses;
      const addresses = Array.isArray(addressRows) ? addressRows.map(normalizeAddress) : [];
      const selectedAddress =
        (this.data.selectedAddress?.id ? addresses.find((item) => item.id === this.data.selectedAddress.id) : null) ||
        findMatchedAddress(this.data.order, addresses);
      this.setData({
        addresses,
        selectedAddress,
        selectedAddressId: selectedAddress?.id || "",
        addressConfirmed: Boolean(selectedAddress)
      });
    } catch (err) {
      this.setData({ error: err?.message || "加载地址库失败" });
    } finally {
      this.setData({ addressLoading: false });
    }
  },

  async onTapOpenAddressPicker() {
    if (this.data.order?.status !== "PENDING_PAYMENT") {
      wx.showToast({ title: "当前订单不可修改地址", icon: "none" });
      return;
    }
    this.setData({ addressModalVisible: true, error: "" });
    await this.loadAddresses();
  },

  onTapCloseAddressPicker() {
    this.setData({ addressModalVisible: false });
  },

  onTapAddAddress() {
    wx.navigateTo({ url: "/pages/address-manager/index?mode=create&returnTo=payment" });
  },

  async onTapSelectAddress(event) {
    const addressId = String(event.currentTarget.dataset.id || "");
    const address = (this.data.addresses || []).find((item) => item.id === addressId);
    if (!address) return;
    if (address.availabilityStatus === "OUT_OF_RANGE") {
      wx.showModal({
        title: "无法配送",
        content: "当前地址超出配送范围，请选择其他收货地址",
        showCancel: false,
        confirmColor: "#E71619"
      });
      return;
    }
    await this.applyAddress(address);
  },

  async applyAddress(address) {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) return;
    const lat = Number(address.lat);
    const lng = Number(address.lng);
    const selectedAddressText = formatAddressForOrder(address);
    if (!selectedAddressText || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      wx.showToast({ title: "该地址信息不完整", icon: "none" });
      return;
    }
    this.setData({ addressUpdating: true, error: "" });
    try {
      const res = await updateOrderAddress({ orderId, selectedAddressText, lat, lng });
      const order = res.order || this.data.order;
      saveUserSession({
        latitude: lat,
        longitude: lng,
        addressText: selectedAddressText,
        warehouseId: order?.warehouseId || this.data.order?.warehouseId || ""
      });
      this.setData({
        order,
        selectedAddress: address,
        selectedAddressId: address.id,
        addressConfirmed: true,
        addressModalVisible: false,
        payAmountText: formatPayAmount(order),
        etaText: formatEta(order),
        feeLines: buildFeeLines(order)
      });
      wx.showToast({ title: res.stockAdjusted ? "库存已自动调整" : "收货地址已选择", icon: "success" });
    } catch (err) {
      this.setData({ error: err?.message || "选择地址失败" });
    } finally {
      this.setData({ addressUpdating: false });
    }
  },

  async onTapPay() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) {
      wx.showToast({ title: "暂无可支付订单", icon: "none" });
      return;
    }
    if (this.data.order?.status !== "PENDING_PAYMENT") {
      wx.showToast({ title: "该订单无需支付", icon: "none" });
      return;
    }
    if (!this.data.addressConfirmed) {
      wx.showToast({ title: "请先选择收货地址", icon: "none" });
      return;
    }
    this.setData({ paying: true, error: "" });
    try {
      const payRes = await payOrder(orderId);
      const payment = payRes.payment || {};
      if (payment.mock) {
        await payOrderByWechatCallback(orderId, `mock_txn_${Date.now()}`);
      } else if (payment.payParams && payment.payParams.package) {
        await requestWechatPayment(payment.payParams || {});
        await waitPaymentSuccess(orderId);
      }
      wx.showToast({ title: "支付成功", icon: "success" });
      wx.redirectTo({ url: `/pages/order-detail/index?orderId=${encodeURIComponent(orderId)}` });
    } catch (err) {
      this.setData({ error: err?.message || "支付失败，请稍后重试" });
    } finally {
      this.setData({ paying: false });
    }
  },

  onTapCancelPay() {
    wx.showToast({ title: "订单待支付，可稍后继续", icon: "none" });
    wx.switchTab({ url: "/pages/order-list/index" });
  },

  onTapViewOrder() {
    const orderId = String(this.data.order?.orderId || this.data.orderId || "");
    if (!orderId) return;
    wx.redirectTo({ url: `/pages/order-detail/index?orderId=${encodeURIComponent(orderId)}` });
  }
});
