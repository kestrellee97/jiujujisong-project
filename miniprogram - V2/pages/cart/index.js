import { getCatalog, submitReservedOrder } from "../../utils/api";
import { getCartQtyMap, setCartQtyMap } from "../../utils/cart";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";

function resolveProductTone(product = {}) {
  const text = `${product.category || ""}${product.categoryText || ""}${product.name || ""}`;
  if (text.includes("红") || text.toLowerCase().includes("wine")) return "crimson";
  if (text.includes("啤")) return "brand";
  if (text.includes("洋") || text.includes("威士忌")) return "slate";
  if (text.includes("清酒")) return "teal";
  if (text.includes("茶") || text.includes("酒") || Number(product.price || 0) >= 300) return "golden";
  return "amber";
}

function normalizeProduct(product = {}, qty = 0) {
  const price = Number(product.sale_price ?? product.salePrice ?? product.price ?? product.effectivePrice ?? 0);
  const availableStock = Number(product.availableStock || product.stock || 0);
  const safeQty = Math.max(0, Math.min(Number(qty || 0), availableStock));
  return {
    ...product,
    skuId: product.skuId || product.sku_id || "",
    sku_id: product.sku_id || product.skuId || "",
    productId: product.productId || product.product_id || "",
    product_id: product.product_id || product.productId || "",
    price,
    salePrice: price,
    sale_price: price,
    availableStock,
    qty: safeQty,
    lineAmount: price * safeQty,
    displayImage:
      product.main_image_url ||
      product.homeImage ||
      product.homeDisplayImage ||
      product.coverImage ||
      product.image ||
      product.mainImage ||
      "",
    bottleTone: resolveProductTone(product),
    stockText: availableStock > 0 ? "有货" : "已售罄"
  };
}

function calcCart(items = []) {
  return items.reduce(
    (summary, item) => ({
      selectedCount: summary.selectedCount + Number(item.qty || 0),
      goodsAmount: Number((summary.goodsAmount + Number(item.lineAmount || 0)).toFixed(2))
    }),
    { selectedCount: 0, goodsAmount: 0 }
  );
}

function compactQtyMap(nextMap = {}) {
  const compacted = {};
  Object.keys(nextMap).forEach((skuId) => {
    const qty = Number(nextMap[skuId] || 0);
    if (qty > 0) compacted[skuId] = qty;
  });
  return compacted;
}

Page({
  data: {
    loading: false,
    submitting: false,
    allProducts: [],
    cartItems: [],
    cartQtyBySku: {},
    cartSummary: { selectedCount: 0, goodsAmount: 0 },
    couponCode: "",
    error: ""
  },

  onShow() {
    this.loadCart();
  },

  async loadCart() {
    this.setData({ loading: true, error: "" });
    try {
      const cartQtyBySku = compactQtyMap(getCartQtyMap());
      setCartQtyMap(cartQtyBySku);
      const catalogRes = await getCatalog({ limit: 500 });
      const allProducts = catalogRes.items || [];
      const cartItems = allProducts
        .map((product) => normalizeProduct(product, cartQtyBySku[product.skuId]))
        .filter((item) => item.qty > 0);
      this.setData({
        allProducts,
        cartItems,
        cartQtyBySku,
        cartSummary: calcCart(cartItems)
      });
    } catch (err) {
      console.log("[JJJS CART] loadCart fail", err);
      this.setData({ error: err?.message || "购物车加载失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  refreshCartItems(nextMap) {
    const cartQtyBySku = compactQtyMap(nextMap);
    const cartItems = (this.data.allProducts || [])
      .map((product) => normalizeProduct(product, cartQtyBySku[product.skuId]))
      .filter((item) => item.qty > 0);
    setCartQtyMap(cartQtyBySku);
    this.setData({
      cartQtyBySku,
      cartItems,
      cartSummary: calcCart(cartItems)
    });
  },

  onTapMinusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    this.refreshCartItems({ ...this.data.cartQtyBySku, [skuId]: Math.max(0, current - 1) });
  },

  onTapPlusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const stock = Number(event.currentTarget.dataset.stock || 0);
    if (!skuId) return;
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    if (current >= stock) {
      wx.showToast({ title: "已到库存上限", icon: "none" });
      return;
    }
    this.refreshCartItems({ ...this.data.cartQtyBySku, [skuId]: current + 1 });
  },

  onInputCouponCode(event) {
    this.setData({ couponCode: String(event.detail.value || "").trim().toUpperCase() });
  },

  onTapOpenProduct(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    wx.navigateTo({ url: `/pages/product-detail/index?skuId=${encodeURIComponent(skuId)}` });
  },

  onTapGoHome() {
    wx.switchTab({ url: "/pages/index/index" });
  },

  onTapCustomerService() {
    const cartItems = this.data.cartItems || [];
    const contextId = saveSupportContext({
      source: "cart",
      title: "购物车咨询",
      products: cartItems.map((item) => normalizeSupportProduct(item))
    });
    wx.navigateTo({
      url: `/pages/customer-service/index?source=cart&contextId=${encodeURIComponent(contextId)}`
    });
  },

  async onTapCheckout() {
    const cartItems = this.data.cartItems || [];
    if (cartItems.length === 0) {
      wx.showToast({ title: "请先选择商品", icon: "none" });
      return;
    }
    const items = cartItems.map((item) => ({ skuId: item.skuId, qty: item.qty }));
    this.setData({ submitting: true, error: "" });
    try {
      const createRes = await submitReservedOrder({
        items,
        couponCode: this.data.couponCode
      });
      const orderId = createRes?.order?.orderId;
      if (!orderId) throw new Error("订单创建失败，请稍后重试");
      setCartQtyMap({});
      this.setData({
        cartQtyBySku: {},
        cartItems: [],
        cartSummary: { selectedCount: 0, goodsAmount: 0 }
      });
      wx.navigateTo({ url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}` });
    } catch (err) {
      console.log("[JJJS CART] checkout fail", err);
      this.setData({ error: err?.message || "订单提交失败" });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
