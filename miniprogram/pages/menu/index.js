import { createDraftOrder, getCatalog } from "../../utils/api";
import { getCartQtyMap, setCartQtyMap } from "../../utils/cart";
import { cacheImageUrl } from "../../utils/image-cache";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";
import {
  authorizeUserSession,
  getStoredUserSession,
  updateUserProfile
} from "../../utils/user-session";

const ALL_PRIMARY = {
  categoryId: "",
  id: "",
  name: "全部",
  iconUrl: "",
  subCategories: []
};

function text(value, fallback = "") {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

function normalizeCategoryTree(categories = [], products = []) {
  const source = Array.isArray(categories) ? categories : [];
  let tree = source
    .map((item) => {
      const categoryId = text(item.categoryId || item.id);
      if (!categoryId) return null;
      const subCategories = (Array.isArray(item.subCategories) ? item.subCategories : [])
        .map((sub) => {
          const subCategoryId = text(sub.subCategoryId || sub.id);
          if (!subCategoryId) return null;
          return {
            ...sub,
            subCategoryId,
            id: subCategoryId,
            primaryCategoryId: text(sub.primaryCategoryId || sub.categoryId || categoryId),
            categoryId,
            name: text(sub.name, subCategoryId),
            iconUrl: text(sub.iconUrl || sub.icon || sub.imageUrl || sub.image)
          };
        })
        .filter(Boolean);
      return {
        ...item,
        categoryId,
        id: categoryId,
        name: text(item.name, categoryId),
        iconUrl: text(item.iconUrl || item.icon || item.imageUrl || item.image),
        subCategories
      };
    })
    .filter(Boolean);

  if (tree.length === 0) {
    const byPrimary = {};
    for (const product of products) {
      const primaryId = text(product.primaryCategoryId || product.categoryId || product.primaryCategoryText || product.categoryText);
      if (!primaryId) continue;
      if (!byPrimary[primaryId]) {
        byPrimary[primaryId] = {
          categoryId: primaryId,
          id: primaryId,
          name: text(product.primaryCategoryText || product.categoryText, primaryId),
          subCategories: []
        };
      }
      const secondaryId = text(product.secondaryCategoryId);
      if (secondaryId && !byPrimary[primaryId].subCategories.some((item) => item.subCategoryId === secondaryId)) {
        byPrimary[primaryId].subCategories.push({
          subCategoryId: secondaryId,
          id: secondaryId,
          primaryCategoryId: primaryId,
          categoryId: primaryId,
          name: text(product.secondaryCategoryText, secondaryId),
          iconUrl: ""
        });
      }
    }
    tree = Object.values(byPrimary);
  }

  return tree;
}

async function hydrateCategoryImages(categories = []) {
  return Promise.all(
    categories.map(async (primary) => ({
      ...primary,
      iconUrl: await cacheImageUrl(primary.iconUrl),
      subCategories: await Promise.all(
        (primary.subCategories || []).map(async (sub) => ({
          ...sub,
          iconUrl: await cacheImageUrl(sub.iconUrl)
        }))
      )
    }))
  );
}

function getSecondariesForPrimary(categoryTree = [], primaryId = "") {
  const normalizedPrimaryId = text(primaryId);
  if (!normalizedPrimaryId) {
    return getAllSecondaries(categoryTree);
  }
  const primary = categoryTree.find((item) => item.categoryId === normalizedPrimaryId);
  return (primary && primary.subCategories) || [];
}

function getAllSecondaries(categoryTree = []) {
  const allSecondaries = [];
  for (const primary of categoryTree) {
    for (const sub of primary.subCategories || []) {
      allSecondaries.push({
        ...sub,
        primaryCategoryId: text(sub.primaryCategoryId || primary.categoryId),
        categoryId: text(primary.categoryId)
      });
    }
  }
  return allSecondaries;
}

function resolveProductTone(product = {}) {
  const value = `${product.primaryCategoryText || ""}${product.secondaryCategoryText || ""}${product.name || ""}`;
  if (value.includes("红")) return "crimson";
  if (value.includes("啤")) return "brand";
  if (value.includes("洋") || value.includes("威士忌")) return "slate";
  if (value.includes("清酒")) return "teal";
  if (value.includes("预调")) return "golden";
  return "amber";
}

function normalizeProduct(product = {}) {
  const availableStock = Number(product.availableStock || product.stock || 0);
  const price = Number(product.salePrice ?? product.price ?? product.effectivePrice ?? 0);
  const originalPrice = Number(product.originalPrice ?? price);
  const primaryCategoryId = text(product.primaryCategoryId || product.categoryId);
  const secondaryCategoryId = text(product.secondaryCategoryId);
  const primaryCategoryText = text(product.primaryCategoryText || product.categoryText || product.category, primaryCategoryId);
  const secondaryCategoryText = text(product.secondaryCategoryText, secondaryCategoryId);
  return {
    ...product,
    price,
    salePrice: price,
    originalPrice,
    originalPriceText: originalPrice > price ? Number(originalPrice.toFixed(2)).toString() : "",
    isFlashSale: Boolean(product.isFlashSale),
    primaryCategoryId,
    secondaryCategoryId,
    primaryCategoryText,
    secondaryCategoryText,
    categoryText: secondaryCategoryText || primaryCategoryText,
    displayImage:
      product.homeImage ||
      product.homeDisplayImage ||
      product.coverImage ||
      product.image ||
      product.mainImage ||
      "",
    bottleTone: resolveProductTone(product),
    stockText: availableStock <= 0 ? "已售罄" : availableStock <= 3 ? `仅剩 ${availableStock} 件` : "本仓有货",
    disabled: availableStock <= 0,
    availableStock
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

function buildSelectedItems(products, cartQtyBySku) {
  return products
    .map((product) => ({
      skuId: product.skuId,
      qty: Number(cartQtyBySku[product.skuId] || 0)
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
  return { selectedCount, goodsAmount: Number(goodsAmount.toFixed(2)) };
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

function formatOrderError(err, fallback = "请求失败") {
  const code = String(err?.code || "");
  if (code === "OUT_OF_MAX_DISTANCE") return "当前地址超出配送范围";
  if (code === "OUT_OF_STOCK") return err?.message || "当前地址对应店铺库存不足";
  if (code === "ADDRESS_RISK_BLOCKED") return err?.message || "该地址暂不支持配送";
  return err?.message || fallback;
}

Page({
  data: {
    loading: false,
    authLoading: false,
    userSession: null,
    allProducts: [],
    products: [],
    primaryCategories: [ALL_PRIMARY],
    activeSecondaries: [],
    topSecondaryOptions: [],
    activePrimaryId: "",
    activeSecondaryId: "",
    activeCategoryName: "全部",
    searchKeyword: "",
    appliedSearchKeyword: "",
    cartQtyBySku: {},
    cartItems: [],
    cartSummary: { selectedCount: 0, goodsAmount: 0 },
    cartSheetVisible: false,
    couponCode: "",
    createdOrder: null,
    pendingPrimaryId: "",
    pendingSecondaryId: "",
    pendingCategoryName: "",
    switchTip: "",
    error: ""
  },

  onLoad() {
    this.syncUserSession();
  },

  async onShow() {
    this.syncUserSession();
    this.syncCartFromStorage();
    let hasPendingCategoryFilter = false;
    try {
      const pendingKeyword = String(wx.getStorageSync("jjjs_pending_menu_keyword") || "").trim();
      if (pendingKeyword) {
        wx.removeStorageSync("jjjs_pending_menu_keyword");
        this.setData({ searchKeyword: pendingKeyword, appliedSearchKeyword: pendingKeyword });
      }
      const pendingPrimaryId = text(wx.getStorageSync("jjjs_pending_menu_primary_id"));
      const pendingSecondaryId = text(wx.getStorageSync("jjjs_pending_menu_secondary_id"));
      const pendingCategoryName = text(wx.getStorageSync("jjjs_pending_menu_category_name"));
      if (pendingPrimaryId || pendingSecondaryId || pendingCategoryName) {
        wx.removeStorageSync("jjjs_pending_menu_primary_id");
        wx.removeStorageSync("jjjs_pending_menu_secondary_id");
        wx.removeStorageSync("jjjs_pending_menu_category_name");
        hasPendingCategoryFilter = true;
        this.setData({ pendingPrimaryId, pendingSecondaryId, pendingCategoryName });
      }
    } catch (_err) {
      // ignore storage failures
    }
    if ((this.data.allProducts || []).length === 0 || hasPendingCategoryFilter) {
      try {
        await this.loadCatalog({ keepCartQty: true });
      } catch (_err) {
        // keep page available and show explicit errors from loadCatalog only when user acts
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
      if (app?.globalData) app.globalData.userSession = userSession;
      this.setData({ userSession });
      await this.loadCatalog({ keepCartQty: true });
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
    this.setData({ searchKeyword: String(event.detail.value || "").trim() });
  },

  onTapSearch() {
    this.setData({ appliedSearchKeyword: String(this.data.searchKeyword || "").trim() });
    this.applyProductFilters();
  },

  onTapClearSearch() {
    this.setData({ searchKeyword: "", appliedSearchKeyword: "" });
    this.applyProductFilters();
  },

  onTapPrimaryCategory(event) {
    const primaryId = text(event.currentTarget.dataset.primaryId);
    const primaryName = text(event.currentTarget.dataset.name, "全部");
    const activeSecondaries = getSecondariesForPrimary(this.data.categoryTree || [], primaryId);
    this.setData({
      activePrimaryId: primaryId,
      activeSecondaryId: "",
      activeCategoryName: primaryName,
      activeSecondaries
    });
    this.applyProductFilters();
  },

  onTapSecondaryCategory(event) {
    const secondaryId = text(event.currentTarget.dataset.secondaryId);
    const primaryId = text(event.currentTarget.dataset.primaryId || this.data.activePrimaryId);
    const name = text(event.currentTarget.dataset.name, "全部");
    const activeSecondaries = getSecondariesForPrimary(this.data.categoryTree || [], primaryId);
    this.setData({
      activePrimaryId: primaryId,
      activeSecondaryId: secondaryId,
      activeCategoryName: name,
      activeSecondaries
    });
    this.applyProductFilters();
  },

  applyProductFilters() {
    const allProducts = this.data.allProducts || [];
    const primaryId = text(this.data.activePrimaryId);
    const secondaryId = text(this.data.activeSecondaryId);
    const keyword = String(this.data.appliedSearchKeyword || "").trim().toLowerCase();
    const products = allProducts.filter((product) => {
      const matchedPrimary = !primaryId || product.primaryCategoryId === primaryId;
      const matchedSecondary = !secondaryId || product.secondaryCategoryId === secondaryId;
      const searchable = `${product.name || ""}${product.primaryCategoryText || ""}${product.secondaryCategoryText || ""}${product.spec || ""}${product.abv || ""}${product.merchantCode || ""}`.toLowerCase();
      const matchedKeyword = !keyword || searchable.includes(keyword);
      return matchedPrimary && matchedSecondary && matchedKeyword;
    });
    this.setData({ products });
  },

  onTapOpenProduct(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    wx.navigateTo({ url: `/pages/product-detail/index?skuId=${encodeURIComponent(skuId)}` });
  },

  onInputCouponCode(event) {
    this.setData({ couponCode: String(event.detail.value || "").trim().toUpperCase() });
    this.resetOrderStates();
  },

  resetOrderStates() {
    this.setData({ createdOrder: null, switchTip: "" });
  },

  syncCartSummary(products = this.data.allProducts, cartQtyBySku = this.data.cartQtyBySku) {
    const source = products && products.length ? products : this.data.allProducts || [];
    this.setData({
      cartItems: buildCartItems(source, cartQtyBySku),
      cartSummary: calcCartSummary(source, cartQtyBySku)
    });
  },

  onTapOpenCartSheet() {
    this.setData({ cartSheetVisible: true });
  },

  onTapCartCustomerService() {
    const cartItems = this.data.cartItems || [];
    if (cartItems.length === 0) {
      wx.showToast({ title: "请先选择商品", icon: "none" });
      return;
    }
    const contextId = saveSupportContext({
      source: "cart",
      title: "购物车商品",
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

  async loadCatalog(options = {}) {
    const preserveOrderStates = Boolean(options.preserveOrderStates);
    const keepCartQty = Boolean(options.keepCartQty);
    const currentQtyMap = this.data.cartQtyBySku || {};
    const catalogRes = await getCatalog("");
    const allProducts = await hydrateProductImages((catalogRes.items || []).map((item) => normalizeProduct(item)));
    const categoryTree = await hydrateCategoryImages(normalizeCategoryTree(catalogRes.categories || [], allProducts));
    const primaryCategories = [ALL_PRIMARY, ...categoryTree];
    const pendingPrimaryId = text(this.data.pendingPrimaryId);
    const pendingSecondaryId = text(this.data.pendingSecondaryId);
    const activePrimaryId = pendingPrimaryId || this.data.activePrimaryId;
    const activeSecondaryId = pendingSecondaryId || this.data.activeSecondaryId;
    const activeSecondaries = getSecondariesForPrimary(categoryTree, activePrimaryId);
    const topSecondaryOptions = getAllSecondaries(categoryTree);
    const selectedSecondary = topSecondaryOptions.find((item) => item.subCategoryId === activeSecondaryId);
    const selectedPrimary = primaryCategories.find((item) => item.categoryId === activePrimaryId);
    const activeCategoryName =
      this.data.pendingCategoryName ||
      selectedSecondary?.name ||
      selectedPrimary?.name ||
      this.data.activeCategoryName;
    const cartQtyBySku = {};
    for (const product of allProducts) {
      const qty = keepCartQty ? Number(currentQtyMap[product.skuId] || 0) : 0;
      cartQtyBySku[product.skuId] = Math.max(0, Math.min(qty, Number(product.availableStock || 0)));
    }
    this.setData({
      categoryTree,
      primaryCategories,
      activeSecondaries,
      topSecondaryOptions,
      activePrimaryId,
      activeSecondaryId,
      activeCategoryName,
      allProducts,
      cartQtyBySku,
      pendingPrimaryId: "",
      pendingSecondaryId: "",
      pendingCategoryName: ""
    });
    this.applyProductFilters();
    this.syncCartSummary(allProducts, cartQtyBySku);
    if (!preserveOrderStates) this.resetOrderStates();
  },

  onTapMinusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: Math.max(0, current - 1) };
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
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: current + 1 };
    this.setData({ cartQtyBySku: nextMap });
    setCartQtyMap(nextMap);
    this.syncCartSummary(this.data.allProducts, nextMap);
    this.resetOrderStates();
  },

  async onTapSubmitOrder() {
    const { allProducts, cartQtyBySku, couponCode } = this.data;
    const items = buildSelectedItems(allProducts, cartQtyBySku);
    if (items.length === 0) {
      wx.showToast({ title: "请先选择商品数量", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "", createdOrder: null, switchTip: "" });
    try {
      const createRes = await createDraftOrder({ items, couponCode });
      const orderId = createRes?.order?.orderId;
      if (!orderId) throw new Error("订单创建失败，请稍后重试");
      setCartQtyMap({});
      await this.loadCatalog({ preserveOrderStates: true });
      this.setData({ createdOrder: createRes.order, cartSheetVisible: false });
      wx.navigateTo({ url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}` });
    } catch (err) {
      this.setData({ error: formatOrderError(err, "订单提交失败") });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapOpenCart() {
    wx.navigateTo({ url: "/pages/cart/index" });
  },

  onTapOpenMemberCenter() {
    wx.switchTab({ url: "/pages/member-center/index" });
  }
});
