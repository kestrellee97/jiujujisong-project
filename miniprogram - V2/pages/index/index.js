import { getCatalog, getShopHome, reverseAddress } from "../../utils/api";
import { addCartQty, getCartQtyMap } from "../../utils/cart";
import { cacheImageUrl } from "../../utils/image-cache";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";
import {
  authorizeUserSession,
  getStoredUserSession,
  saveUserSession,
  updateUserProfile
} from "../../utils/user-session";

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "0";
  return Number(num.toFixed(2)).toString();
}

function formatDiscount(price, originalPrice) {
  if (!(originalPrice > price && originalPrice > 0)) return "";
  const rate = Math.round((price / originalPrice) * 100) / 10;
  return `${Math.max(1, rate)}折`;
}

function normalizeProduct(item = {}) {
  const price = Number(item.sale_price ?? item.salePrice ?? item.price ?? item.effectivePrice ?? 0);
  const originalPrice = Number(item.original_price ?? item.originalPrice ?? price);
  const categoryText =
    item.categoryText || item.categoryName || item.category || item.categoryId || "酒";
  const availableStock = Number(item.availableStock ?? item.stock ?? 0);

  return {
    ...item,
    skuId: item.skuId || item.sku_id || "",
    sku_id: item.sku_id || item.skuId || "",
    productId: item.productId || item.product_id || "",
    product_id: item.product_id || item.productId || "",
    price,
    salePrice: price,
    sale_price: price,
    priceText: toMoney(price),
    originalPrice,
    original_price: originalPrice,
    originalPriceText: originalPrice > price ? toMoney(originalPrice) : "",
    isFlashSale: Boolean(item.isFlashSale || item.isFlash),
    displayImage:
      item.main_image_url ||
      item.homeImage ||
      item.homeDisplayImage ||
      item.coverImage ||
      item.image ||
      item.mainImage ||
      "",
    categoryText,
    availableStock,
    coverText: item.coverText || String(categoryText).slice(0, 1),
    discountText: formatDiscount(price, originalPrice),
    stockText: availableStock > 0 ? "本店有货" : "暂时缺货"
  };
}

function buildCartItems(products = [], cartQtyBySku = {}) {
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

function calcCartSummary(products = [], cartQtyBySku = {}) {
  let selectedCount = 0;
  let goodsAmount = 0;
  for (const product of products) {
    const qty = Number(cartQtyBySku[product.skuId] || 0);
    if (qty <= 0) continue;
    selectedCount += qty;
    goodsAmount += Number(product.price || 0) * qty;
  }
  return {
    selectedCount,
    goodsAmount: Number(goodsAmount.toFixed(2))
  };
}

function normalizeBanner(item = {}, index = 0) {
  const activityZoneId = item.activityZoneId || item.linkValue || item.zoneId || "";
  return {
    ...item,
    id: item.id || item.bannerId || `banner-${index}`,
    title: item.title || "酒局活动",
    subtitle: item.subtitle || "附近店铺急速配送",
    imageUrl: item.imageUrl || item.image || "",
    linkType: "ACTIVITY_ZONE",
    linkValue: activityZoneId,
    activityZoneId
  };
}

function normalizeCategory(item = {}) {
  const name = String(item.name || item.title || item.categoryName || "酒");
  return {
    ...item,
    id: item.id || item.categoryId || name,
    name,
    coverText: String(item.icon || name).slice(0, 1),
    iconUrl: item.iconUrl || item.imageUrl || item.image || ""
  };
}

function normalizeSecondaryCategories(categories = []) {
  const secondaries = [];
  const primaryFallback = [];
  for (const primary of Array.isArray(categories) ? categories : []) {
    const primaryId = primary.categoryId || primary.id || "";
    const primaryName = primary.name || primary.title || primary.categoryName || "";
    primaryFallback.push(normalizeCategory(primary));
    for (const sub of Array.isArray(primary.subCategories) ? primary.subCategories : []) {
      const name = String(sub.name || sub.title || sub.categoryName || "").trim();
      const id = String(sub.subCategoryId || sub.id || name).trim();
      if (!id || !name) continue;
      secondaries.push({
        ...sub,
        id,
        subCategoryId: id,
        primaryCategoryId: sub.primaryCategoryId || primaryId,
        categoryId: primaryId,
        name,
        coverText: String(sub.icon || name).slice(0, 1),
        iconUrl: sub.iconUrl || sub.imageUrl || sub.image || sub.icon || "",
        primaryName
      });
    }
  }
  return (secondaries.length ? secondaries : primaryFallback).slice(0, 10);
}

function buildActivityZones(rawZones = []) {
  const rows = Array.isArray(rawZones) ? rawZones : [];
  if (rows.length > 0) {
    return rows.slice(0, 3).map((item, index) => ({
      ...item,
      id: item.id || item.zoneId || `activity-${index + 1}`,
      type: item.id || item.zoneId || String(index + 1),
      title: item.title || item.zoneName || item.zone_name || `活动专区${index + 1}`,
      subtitle: item.subtitle || "好价专区",
      tag: item.tag || "立即进入"
    }));
  }
  return [
    { id: "activity-1", type: "activity-1", title: "百亿补贴", subtitle: "神价专区", tag: "立即抢购" },
    { id: "activity-2", type: "activity-2", title: "领券中心", subtitle: "好券享不停", tag: "立即领券" },
    { id: "activity-3", type: "activity-3", title: "网红爆品", subtitle: "精选来啤", tag: "立即热购" }
  ];
}

function getRawProductZones(res = {}) {
  const candidates = [
    res.productZones,
    res.productSections,
    res.productAreas,
    res.productZoneList,
    res.productDetailList
  ];
  return candidates.find((item) => Array.isArray(item)) || [];
}

async function hydrateProductZones(rawZones = [], fallbackGoods = []) {
  if (!Array.isArray(rawZones) || rawZones.length === 0) {
    return [
      {
        id: "default-zone",
        title: "商品专区",
        goods: fallbackGoods.slice(0, 9)
      }
    ];
  }
  return Promise.all(
    rawZones.map(async (zone, index) => {
      const rawGoods = zone.goods || zone.products || zone.items || zone.productList || [];
      const goods = await hydrateProductImages(
        (Array.isArray(rawGoods) ? rawGoods : []).map((item) => normalizeProduct(item)).slice(0, 9)
      );
      return {
        ...zone,
        id: zone.id || zone.zoneId || zone.sectionId || `zone-${index}`,
        title: zone.title || zone.name || zone.sectionTitle || "商品专区",
        goods
      };
    })
  );
}

async function hydrateProductImages(items = []) {
  return Promise.all(
    items.map(async (item) => ({
      ...item,
      displayImage: await cacheImageUrl(item.displayImage)
    }))
  );
}

async function hydrateBannerImages(items = []) {
  return Promise.all(
    items.map(async (item) => ({
      ...item,
      imageUrl: await cacheImageUrl(item.imageUrl)
    }))
  );
}

async function hydrateCategoryImages(items = []) {
  return Promise.all(
    items.map(async (item) => ({
      ...item,
      iconUrl: await cacheImageUrl(item.iconUrl)
    }))
  );
}

function isWeakAddress(text = "", lat, lng) {
  const value = String(text || "").trim();
  if (!value) return true;
  if (value.startsWith("坐标(")) return true;
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return false;
  return value.includes(`${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`);
}

Page({
  data: {
    loading: false,
    authLoading: false,
    profileAuthVisible: false,
    pendingAvatarUrl: "",
    pendingNickName: "",
    userSession: null,
    cityText: "附近",
    locationTitle: "",
    businessHours: "30-45 分钟送达",
    selectedAddressText: "先浏览商品，下单时再选择收货地址",
    autoLocationTried: false,
    warehouse: null,
    banners: [],
    categories: [],
    secondaryCategories: [],
    activityZones: buildActivityZones(),
    hotGoods: [],
    homeGoods: [],
    productZones: [],
    flashGoods: [],
    cartProducts: [],
    cartItems: [],
    cartQtyBySku: {},
    cartSummary: { selectedCount: 0, goodsAmount: 0 },
    searchKeyword: "",
    error: ""
  },

  onLoad() {
    this.syncUserSession();
    this.loadFromStoredSession();
    this.syncHomeCart();
  },

  onShow() {
    this.syncUserSession();
    this.loadFromStoredSession();
    this.syncHomeCart();
  },

  syncUserSession() {
    this.setData({ userSession: getStoredUserSession() });
  },

  async loadFromStoredSession() {
    const session = getStoredUserSession() || {};
    const lat = Number(session.latitude || 0);
    const lng = Number(session.longitude || 0);

    this.setData({
      selectedAddressText: session.addressText || this.data.selectedAddressText,
      locationTitle: session.addressText || this.data.locationTitle,
      warehouse: session.warehouseId
        ? {
            id: session.warehouseId,
            name: session.warehouseName || "已匹配店铺",
            etaMinutes: session.etaMinutes || ""
          }
        : null
    });

    const shouldAutoLocate =
      this.data.userSession?.authorized &&
      !this.data.autoLocationTried &&
      !(Number.isFinite(lat) && lat && Number.isFinite(lng) && lng);
    if (shouldAutoLocate) {
      this.setData({ autoLocationTried: true });
    }

    await this.loadHome(Number.isFinite(lat) && lat ? lat : "", Number.isFinite(lng) && lng ? lng : "");
    if (shouldAutoLocate) {
      await this.onTapLocateAndMatch();
    }
  },

  onTapAuthorizeUser() {
    this.onTapOpenProfileAuth();
  },

  onTapOpenProfileAuth() {
    const session = getStoredUserSession() || this.data.userSession || {};
    this.setData({
      profileAuthVisible: true,
      pendingAvatarUrl: session.avatarUrl || this.data.pendingAvatarUrl || "",
      pendingNickName: session.nickName || this.data.pendingNickName || "",
      error: ""
    });
  },

  onTapCloseProfileAuth() {
    if (this.data.authLoading) return;
    this.setData({ profileAuthVisible: false });
  },

  noop() {},

  onChooseProfileAvatar(event) {
    const avatarUrl = event.detail?.avatarUrl || "";
    this.setData({ pendingAvatarUrl: avatarUrl });
    updateUserProfile({
      nickName: this.data.pendingNickName,
      avatarUrl
    });
  },

  onInputProfileNickName(event) {
    const nickName = String(event.detail.value || "").trim();
    this.setData({ pendingNickName: nickName });
    updateUserProfile({
      nickName,
      avatarUrl: this.data.pendingAvatarUrl
    });
  },

  async onTapConfirmProfileAuth() {
    const nickName = String(this.data.pendingNickName || "").trim();
    const avatarUrl = String(this.data.pendingAvatarUrl || "").trim();
    if (!avatarUrl) {
      wx.showToast({ title: "请选择头像", icon: "none" });
      return;
    }
    if (!nickName) {
      wx.showToast({ title: "请确认昵称", icon: "none" });
      return;
    }

    this.setData({ authLoading: true, error: "" });
    try {
      const userSession = await authorizeUserSession({ nickName, avatarUrl });
      this.setData({
        userSession,
        profileAuthVisible: false,
        pendingAvatarUrl: "",
        pendingNickName: ""
      });
      await this.onTapLocateAndMatch();
    } catch (err) {
      this.setData({ error: err?.message || "授权失败，请稍后重试" });
    } finally {
      this.setData({ authLoading: false });
    }
  },

  onInputSearch(event) {
    this.setData({ searchKeyword: String(event.detail.value || "").trim() });
  },

  onTapSearch() {
    const keyword = String(this.data.searchKeyword || "").trim();
    if (keyword) {
      wx.setStorageSync("jjjs_pending_menu_keyword", keyword);
    }
    wx.switchTab({ url: "/pages/menu/index" });
  },

  async onTapLocateAndMatch() {
    this.setData({ loading: true, error: "" });
    try {
      const location = await this.getLocation();
      await this.applyLocation(location.latitude, location.longitude, "");
    } catch (err) {
      this.setData({ error: err?.message || "定位失败，请稍后重试" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapChooseAddress() {
    this.setData({ loading: true, error: "" });
    try {
      const location = await this.chooseLocation();
      await this.applyLocation(
        location.latitude,
        location.longitude,
        location.address || location.name || ""
      );
    } catch (err) {
      this.setData({ error: err?.message || "地图选址失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async applyLocation(lat, lng, addressText = "") {
    const address = await this.resolveAddress(lat, lng, addressText);
    saveUserSession({
      latitude: lat,
      longitude: lng,
      addressText: address,
      warehouseId: "",
      warehouseName: "",
      etaMinutes: "",
      distanceKm: ""
    });
    this.setData({
      selectedAddressText: address,
      locationTitle: address,
      warehouse: null
    });
    await this.loadHome(lat, lng);
  },

  async loadHome(lat = "", lng = "") {
    try {
      const res = await getShopHome(lat, lng);
      const hotGoods = (res.hotGoods || []).map((item) => normalizeProduct(item));
      const rawFlashGoods = Array.isArray(res.flashGoods) ? res.flashGoods : [];
      const normalizedFlashGoods = rawFlashGoods.length
        ? rawFlashGoods.map((item) => normalizeProduct(item))
        : hotGoods.filter((item) => item.isFlashSale).slice(0, 4);

      const rawCategories = Array.isArray(res.categories) ? res.categories : [];
      const [banners, cachedHotGoods, flashGoods, secondaryCategories] = await Promise.all([
        hydrateBannerImages((res.banners || []).map(normalizeBanner)),
        hydrateProductImages(hotGoods),
        hydrateProductImages(normalizedFlashGoods),
        hydrateCategoryImages(normalizeSecondaryCategories(rawCategories))
      ]);

      const productZones = await hydrateProductZones(getRawProductZones(res), cachedHotGoods);
      const warehouse = res.warehouse || null;

      this.setData({
        warehouse,
        cityText: warehouse?.city || res.cityText || this.data.cityText,
        businessHours: warehouse?.businessHours || res.businessHours || this.data.businessHours,
        banners,
        categories: rawCategories.map((item) => normalizeCategory(item)).slice(0, 10),
        secondaryCategories,
        activityZones: buildActivityZones(res.activityZones),
        hotGoods: cachedHotGoods,
        homeGoods: cachedHotGoods.slice(0, 9),
        productZones,
        flashGoods,
        error: ""
      });
      this.syncCartSummary(this.data.cartProducts.length ? this.data.cartProducts : cachedHotGoods, getCartQtyMap());
    } catch (err) {
      this.setData({ error: err?.message || "首页数据加载失败" });
    }
  },

  async syncHomeCart() {
    const cartQtyBySku = getCartQtyMap();
    let products = this.data.cartProducts || [];
    try {
      const catalogRes = await getCatalog("");
      products = (catalogRes.items || []).map((item) => normalizeProduct(item));
    } catch (_err) {
      const zoneGoods = (this.data.productZones || []).reduce((list, zone) => list.concat(zone.goods || []), []);
      products = products.length ? products : [...(this.data.hotGoods || []), ...zoneGoods];
    }
    this.syncCartSummary(products, cartQtyBySku);
  },

  syncCartSummary(products = this.data.cartProducts, cartQtyBySku = this.data.cartQtyBySku) {
    const source = Array.isArray(products) ? products : [];
    this.setData({
      cartProducts: source,
      cartQtyBySku,
      cartItems: buildCartItems(source, cartQtyBySku),
      cartSummary: calcCartSummary(source, cartQtyBySku)
    });
  },

  async resolveAddress(lat, lng, fallback = "") {
    if (fallback && !isWeakAddress(fallback, lat, lng)) return fallback;
    try {
      const reverse = await reverseAddress(lat, lng);
      const text = String(reverse?.formattedAddress || "").trim();
      if (text && !isWeakAddress(text, lat, lng)) {
        return text;
      }
    } catch (_err) {
      // ignore reverse geocode error and fallback to coordinate text
    }
    return fallback || `坐标(${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)})`;
  },

  onTapGoMenu() {
    wx.switchTab({ url: "/pages/menu/index" });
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

  onTapCategory(event) {
    const keyword = String(event.currentTarget.dataset.keyword || "");
    if (keyword) {
      wx.setStorageSync("jjjs_pending_menu_keyword", keyword);
    }
    wx.switchTab({ url: "/pages/menu/index" });
  },

  onTapSecondaryCategory(event) {
    const secondaryId = String(event.currentTarget.dataset.secondaryId || "");
    const primaryId = String(event.currentTarget.dataset.primaryId || "");
    const keyword = String(event.currentTarget.dataset.keyword || "");
    if (secondaryId) wx.setStorageSync("jjjs_pending_menu_secondary_id", secondaryId);
    if (primaryId) wx.setStorageSync("jjjs_pending_menu_primary_id", primaryId);
    if (keyword) {
      wx.setStorageSync("jjjs_pending_menu_keyword", keyword);
      wx.setStorageSync("jjjs_pending_menu_category_name", keyword);
    }
    wx.switchTab({ url: "/pages/menu/index" });
  },

  onTapActivityZone(event) {
    const type = String(event.currentTarget.dataset.type || "1");
    wx.navigateTo({ url: `/pages/activity-zone/index?type=${encodeURIComponent(type)}` });
  },

  onTapProductZone(event) {
    const zoneId = String(event.currentTarget.dataset.zoneId || "");
    const title = String(event.currentTarget.dataset.title || "商品专区");
    if (!zoneId || zoneId === "default-zone") {
      this.onTapGoMenu();
      return;
    }
    wx.navigateTo({
      url: `/pages/product-zone/index?zoneId=${encodeURIComponent(zoneId)}&title=${encodeURIComponent(title)}`
    });
  },

  onTapBanner(event) {
    const bannerId = event.currentTarget.dataset.id;
    const item = (this.data.banners || []).find((banner) => banner.id === bannerId);
    const zoneId = String(item?.activityZoneId || item?.linkValue || "");
    if (!zoneId) {
      wx.showToast({ title: "活动专区未配置", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/activity-zone/index?zoneId=${encodeURIComponent(zoneId)}`
    });
  },

  onTapProduct(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    wx.navigateTo({
      url: `/pages/product-detail/index?skuId=${encodeURIComponent(skuId)}`
    });
  },

  onTapAddCart(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const stock = Number(event.currentTarget.dataset.stock || 0);
    if (!skuId) return;
    const current = Number(getCartQtyMap()[skuId] || 0);
    if (stock > 0 && current >= stock) {
      wx.showToast({ title: "已到可用库存上限", icon: "none" });
      return;
    }
    addCartQty(skuId, 1);
    this.syncHomeCart();
    wx.showToast({ title: "已加入购物车", icon: "success" });
  },

  getLocation() {
    return new Promise((resolve, reject) => {
      wx.getLocation({
        type: "gcj02",
        success: resolve,
        fail: (err) => reject(new Error(err?.errMsg || "请先授权定位"))
      });
    });
  },

  chooseLocation() {
    return new Promise((resolve, reject) => {
      wx.chooseLocation({
        success: resolve,
        fail: (err) => reject(new Error(err?.errMsg || "请选择有效地址"))
      });
    });
  }
});
