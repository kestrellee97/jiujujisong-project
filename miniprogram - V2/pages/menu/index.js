import { getCatalog, reverseAddress, submitReservedOrder } from "../../utils/api";
import { getCartQtyMap, setCartQtyMap } from "../../utils/cart";
import { cacheImageUrl } from "../../utils/image-cache";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";
import {
  authorizeUserSession,
  getStoredUserSession,
  saveUserSession,
  updateUserProfile
} from "../../utils/user-session";

const CATEGORY_OPTIONS = ["全部", "白酒", "啤酒", "红酒", "洋酒", "清酒", "预调"];

function buildSelectedItems(products, cartQtyBySku) {
  return products
    .map((product) => ({
      sku_id: product.sku_id || product.skuId,
      skuId: product.skuId || product.sku_id,
      qty: Number(cartQtyBySku[product.skuId || product.sku_id] || 0)
    }))
    .filter((item) => item.qty > 0);
}

function calcCartSummary(products, cartQtyBySku) {
  let selectedCount = 0;
  let goodsAmount = 0;
  for (const product of products) {
    const qty = Number(cartQtyBySku[product.skuId] || 0);
    if (qty <= 0) continue;
    selectedCount += qty;
    goodsAmount += Number(product.price || 0) * qty;
  }
  return { selectedCount, goodsAmount };
}

function buildCartItems(products, cartQtyBySku) {
  return products
    .map((product) => {
      const qty = Number(cartQtyBySku[product.skuId] || 0);
      return {
        ...product,
        qty,
        lineAmount: Number(product.price || 0) * qty
      };
    })
    .filter((item) => item.qty > 0);
}

function resolveProductTone(product = {}) {
  const text = `${product.category || ""}${product.name || ""}`;
  if (text.includes("红") || text.toLowerCase().includes("wine")) return "crimson";
  if (text.includes("啤")) return "brand";
  if (text.includes("洋") || text.includes("威士忌")) return "slate";
  if (text.includes("清酒")) return "teal";
  if (text.includes("果") || text.includes("茶") || Number(product.price || 0) >= 300) return "golden";
  return "amber";
}

function resolveProductCategory(product = {}) {
  const category = String(product.category || "").trim();
  if (CATEGORY_OPTIONS.includes(category) && category !== "全部") {
    return category;
  }
  const text = `${product.category || ""}${product.name || ""}`;
  if (text.includes("红")) return "红酒";
  if (text.includes("啤")) return "啤酒";
  if (text.includes("洋") || text.includes("威士忌")) return "洋酒";
  if (text.includes("清酒")) return "清酒";
  if (text.includes("预调") || text.includes("鸡尾酒")) return "预调";
  return "白酒";
}

function pickImageUrl(...values) {
  for (const value of values) {
    if (Array.isArray(value)) {
      const matched = value.find((item) => {
        if (typeof item === "string") {
          return item.trim();
        }
        if (item && typeof item === "object") {
          return item.url || item.imageUrl || item.image_url || item.src;
        }
        return false;
      });
      if (matched && typeof matched === "object") {
        const url = matched.url || matched.imageUrl || matched.image_url || matched.src;
        if (typeof url === "string" && url.trim()) {
          return url.trim();
        }
      }
      if (typeof matched === "string" && matched.trim()) {
        return matched.trim();
      }
      continue;
    }

    if (value && typeof value === "object") {
      const url = value.url || value.imageUrl || value.image_url || value.src;
      if (typeof url === "string" && url.trim()) {
        return url.trim();
      }
      continue;
    }

    if (typeof value === "string") {
      const url = value.trim();
      if (url && url !== "[]" && url !== "[object Object]") {
        return url;
      }
    }
  }
  return "";
}

function normalizeProduct(product = {}) {
  const availableStock = Number(product.availableStock ?? product.stock ?? 0);
  const price = Number(product.sale_price ?? product.salePrice ?? product.price ?? product.effectivePrice ?? 0);
  const originalPrice = Number(product.original_price ?? product.originalPrice ?? price);
  const stockText = availableStock <= 0 ? "已售罄" : availableStock <= 3 ? `仅剩 ${availableStock} 件` : "现货";
  const displayImage = pickImageUrl(
    product.main_image_url,
    product.mainImageUrl,
    product.main_images,
    product.mainImages,
    product.homeImage,
    product.homeDisplayImage,
    product.coverImage,
    product.image,
    product.mainImage,
    product.images
  );
  return {
    ...product,
    skuId: product.skuId || product.sku_id || "",
    sku_id: product.sku_id || product.skuId || "",
    productId: product.productId || product.product_id || "",
    product_id: product.product_id || product.productId || "",
    price,
    salePrice: price,
    sale_price: price,
    originalPrice,
    original_price: originalPrice,
    originalPriceText: originalPrice > price ? Number(originalPrice.toFixed(2)).toString() : "",
    isFlashSale: Boolean(product.isFlashSale),
    displayImage,
    categoryText: resolveProductCategory(product),
    bottleTone: resolveProductTone(product),
    stockText,
    disabled: availableStock <= 0
  };
}

async function hydrateProductImages(items = []) {
  return Promise.all(
    items.map(async (item) => ({
      ...item,
      displayImage: await cacheImageUrl(item.displayImage)
    }))
  );
}

function formatOrderError(err, fallback = "请求失败") {
  const code = String(err?.code || "");
  if (code === "OUT_OF_MAX_DISTANCE") {
    return "当前地址超出配送范围";
  }
  if (code === "OUT_OF_STOCK") {
    return err?.message || "当前地址对应店铺库存不足";
  }
  if (code === "ADDRESS_RISK_BLOCKED") {
    return err?.message || "该地址暂不支持配送";
  }
  return err?.message || fallback;
}

function formatCurrentLocationText(location = {}) {
  const lat = Number(location.latitude);
  const lng = Number(location.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "当前位置已授权";
  }
  const accuracy = Number(location.accuracy);
  const accuracyText = Number.isFinite(accuracy) ? ` · 精度约${Math.round(accuracy)}m` : "";
  return `当前位置 ${lat.toFixed(5)}, ${lng.toFixed(5)}${accuracyText}`;
}

function isWeakLocationText(text = "", lat, lng) {
  const value = String(text || "").trim();
  if (!value) return true;
  return (
    value.startsWith("当前位置 ") ||
    value === "地图地址" ||
    value.startsWith("地图选址") ||
    value.startsWith("坐标(") ||
    value.includes(`${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`)
  );
}

Page({
  data: {
    loading: false,
    authLoading: false,
    userSession: null,
    locationText: "未获取定位",
    selectedAddressText: "未选择地址",
    selectedCoords: null,
    warehouse: null,
    allProducts: [],
    products: [],
    categoryOptions: CATEGORY_OPTIONS,
    activeCategory: "全部",
    searchKeyword: "",
    appliedSearchKeyword: "",
    cartQtyBySku: {},
    cartItems: [],
    cartSummary: { selectedCount: 0, goodsAmount: 0 },
    cartSheetVisible: false,
    couponCode: "",
    createdOrder: null,
    switchTip: "",
    error: ""
  },

  onLoad() {
    this.syncUserSession();
  },

  async onShow() {
    this.syncUserSession();
    this.syncCartFromStorage();
    try {
      const pendingKeyword = String(wx.getStorageSync("jjjs_pending_menu_keyword") || "").trim();
      if (pendingKeyword) {
        wx.removeStorageSync("jjjs_pending_menu_keyword");
        this.setData({ searchKeyword: pendingKeyword, appliedSearchKeyword: pendingKeyword });
      }
    } catch (_err) {
      // ignore storage failures
    }
    const session = getStoredUserSession() || {};
    this.setData({
      selectedCoords:
        Number(session.latitude || 0) && Number(session.longitude || 0)
          ? {
              lat: Number(session.latitude || 0),
              lng: Number(session.longitude || 0)
            }
          : null,
      selectedAddressText: session.addressText || this.data.selectedAddressText,
      warehouse: null
    });
    if ((this.data.allProducts || []).length === 0) {
      try {
        await this.loadCatalog({ keepCartQty: true });
      } catch (_err) {
        // ignore initial catalog load failure
      }
    }
  },

  syncUserSession() {
    this.setData({ userSession: getStoredUserSession() });
  },

  syncCartFromStorage() {
    const cartQtyBySku = getCartQtyMap();
    this.setData({ cartQtyBySku });
    this.syncCartSummary(this.data.allProducts, cartQtyBySku);
  },

  async onTapAuthorizeUser() {
    this.setData({ authLoading: true, error: "" });
    try {
      const userSession = await authorizeUserSession();
      const app = getApp();
      if (app?.globalData) {
        app.globalData.userSession = userSession;
      }
      this.setData({ userSession });
      await this.onTapLocateAndMatch();
    } catch (err) {
      this.setData({ error: err?.message || "授权失败，请稍后重试" });
    } finally {
      this.setData({ authLoading: false });
    }
  },

  onChooseAvatar(event) {
    const avatarUrl = event.detail?.avatarUrl || "";
    const userSession = updateUserProfile({
      ...(this.data.userSession || {}),
      avatarUrl
    });
    this.setData({ userSession });
  },

  onInputNickName(event) {
    const nickName = String(event.detail.value || "");
    const userSession = updateUserProfile({
      ...(this.data.userSession || {}),
      nickName
    });
    this.setData({ userSession });
  },

  onInputSearchKeyword(event) {
    this.setData({
      searchKeyword: String(event.detail.value || "").trim()
    });
  },

  onTapSearch() {
    this.setData({
      appliedSearchKeyword: String(this.data.searchKeyword || "").trim()
    });
    this.applyProductFilters();
  },

  onTapClearSearch() {
    this.setData({ searchKeyword: "", appliedSearchKeyword: "" });
    this.applyProductFilters();
  },

  onTapCategory(event) {
    const category = String(event.currentTarget.dataset.category || "全部");
    this.setData({ activeCategory: category });
    this.applyProductFilters();
  },

  applyProductFilters() {
    const allProducts = this.data.allProducts || [];
    const activeCategory = String(this.data.activeCategory || "全部");
    const keyword = String(this.data.appliedSearchKeyword || "").trim().toLowerCase();
    const products = allProducts.filter((product) => {
      const matchedCategory = activeCategory === "全部" || product.categoryText === activeCategory;
      const text = `${product.name || ""}${product.categoryText || ""}${product.spec || ""}${product.abv || ""}`.toLowerCase();
      const matchedKeyword = !keyword || text.includes(keyword);
      return matchedCategory && matchedKeyword;
    });
    this.setData({ products });
  },

  onTapOpenProduct(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    wx.navigateTo({
      url: `/pages/product-detail/index?skuId=${encodeURIComponent(skuId)}`
    });
  },

  onInputCouponCode(event) {
    this.setData({
      couponCode: String(event.detail.value || "").trim().toUpperCase()
    });
    this.resetOrderStates();
  },

  resetOrderStates() {
    this.setData({
      createdOrder: null,
      switchTip: ""
    });
  },

  syncCartSummary(products = this.data.products, cartQtyBySku = this.data.cartQtyBySku) {
    this.setData({
      cartItems: buildCartItems(this.data.allProducts || products, cartQtyBySku),
      cartSummary: calcCartSummary(products, cartQtyBySku)
    });
  },

  onTapOpenCartSheet() {
    this.setData({ cartSheetVisible: true });
  },

  onTapCartCustomerService() {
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

  onTapCloseCartSheet() {
    this.setData({ cartSheetVisible: false });
  },

  noop() {},

  onTapAddSelectedToCart() {
    if (this.data.cartSummary.selectedCount <= 0) {
      wx.showToast({ title: "请先选择商品", icon: "none" });
      return;
    }
    setCartQtyMap(this.data.cartQtyBySku || {});
    wx.showToast({ title: "已加入购物车", icon: "success" });
  },

  async loadCatalog(options = {}) {
    const preserveOrderStates = Boolean(options.preserveOrderStates);
    const keepCartQty = Boolean(options.keepCartQty);
    const currentQtyMap = this.data.cartQtyBySku || {};
    const catalogRes = await getCatalog("");
    const allProducts = await hydrateProductImages((catalogRes.items || []).map((item) => normalizeProduct(item)));
    const cartQtyBySku = {};
    for (const product of allProducts) {
      const qty = keepCartQty ? Number(currentQtyMap[product.skuId] || 0) : 0;
      cartQtyBySku[product.skuId] = Math.max(0, Math.min(qty, Number(product.availableStock || 0)));
    }
    this.setData({
      warehouse: null,
      allProducts,
      cartQtyBySku
    });
    this.applyProductFilters();
    this.syncCartSummary(allProducts, cartQtyBySku);
    if (!preserveOrderStates) {
      this.resetOrderStates();
    }
  },

  async onTapLocateAndMatch() {
    this.setData({ loading: true, error: "" });
    this.resetOrderStates();
    try {
      const location = await this.getLocation();
      const lat = location.latitude;
      const lng = location.longitude;
      let selectedAddressText = formatCurrentLocationText(location);
      try {
        const reverse = await reverseAddress(lat, lng);
        if (reverse?.formattedAddress && !isWeakLocationText(reverse.formattedAddress, lat, lng)) {
          selectedAddressText = reverse.formattedAddress;
        }
      } catch (_err) {
        // keep fallback location text
      }
      this.setData({
        locationText: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        selectedCoords: { lat, lng },
        selectedAddressText
      });
      saveUserSession({
        latitude: lat,
        longitude: lng,
        addressText: selectedAddressText,
        warehouseId: "",
        warehouseName: "",
        etaMinutes: "",
        distanceKm: ""
      });
      await this.loadCatalog({ keepCartQty: true });
    } catch (err) {
      this.setData({ error: err?.message || "定位或网络请求失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapMinusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    const next = Math.max(0, current - 1);
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: next };
    this.setData({ cartQtyBySku: nextMap });
    setCartQtyMap(nextMap);
    this.syncCartSummary(this.data.allProducts, nextMap);
    this.resetOrderStates();
  },

  onTapPlusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const stock = Number(event.currentTarget.dataset.stock || 0);
    const disabled = event.currentTarget.dataset.disabled === true || event.currentTarget.dataset.disabled === "true";
    if (!skuId || disabled) return;
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    if (current >= stock) {
      wx.showToast({ title: "已到可用库存上限", icon: "none" });
      return;
    }
    const next = current + 1;
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: next };
    this.setData({ cartQtyBySku: nextMap });
    setCartQtyMap(nextMap);
    this.syncCartSummary(this.data.allProducts, nextMap);
    this.resetOrderStates();
  },

  async onTapSubmitOrder() {
    const { allProducts, cartQtyBySku, couponCode } = this.data;
    if (allProducts.length === 0) {
      wx.showToast({ title: "请先选择商品", icon: "none" });
      return;
    }
    const items = buildSelectedItems(allProducts, cartQtyBySku);
    if (items.length === 0) {
      wx.showToast({ title: "请先选择商品数量", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "", createdOrder: null, switchTip: "" });
    try {
      const createRes = await submitReservedOrder({
        items,
        couponCode
      });
      const orderId = createRes?.order?.orderId;
      if (!orderId) {
        throw new Error("订单创建失败，请稍后重试");
      }
      setCartQtyMap({});
      await this.loadCatalog({ preserveOrderStates: true });
      this.setData({
        createdOrder: createRes.order,
        cartSheetVisible: false
      });
      wx.navigateTo({
        url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}`
      });
    } catch (err) {
      this.setData({ error: formatOrderError(err, "订单提交失败") });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapOpenOrderDetail() {
    const orderId = this.data.createdOrder?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无可查看订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${orderId}`
    });
  },

  onTapOpenOrderList() {
    wx.switchTab({
      url: "/pages/order-list/index"
    });
  },

  onTapOpenCart() {
    wx.navigateTo({
      url: "/pages/cart/index"
    });
  },

  onTapOpenMemberCenter() {
    wx.switchTab({
      url: "/pages/member-center/index"
    });
  },

  getLocation() {
    return new Promise((resolve, reject) => {
      wx.getLocation({
        type: "gcj02",
        success: resolve,
        fail: (err) => reject(new Error(err?.errMsg || "请允许定位权限后重试"))
      });
    });
  }
});
