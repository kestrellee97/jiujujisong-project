import { getProductZone } from "../../utils/api";
import { addCartQty, getCartQtyMap } from "../../utils/cart";
import { cacheImageUrl } from "../../utils/image-cache";

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "0";
  return Number(num.toFixed(2)).toString();
}

async function normalizeZoneProduct(item = {}) {
  const price = Number(item.salePrice ?? item.price ?? item.effectivePrice ?? 0);
  const originalPrice = Number(item.originalPrice ?? price);
  const image =
    item.homeImage ||
    item.homeDisplayImage ||
    item.coverImage ||
    item.image ||
    item.mainImage ||
    "";
  return {
    ...item,
    title: item.displayTitle || item.displayName || item.name || item.skuId,
    subtitle: item.displaySubtitle || item.subtitle || item.secondaryCategoryText || "",
    imageUrl: await cacheImageUrl(image),
    price,
    priceText: toMoney(price),
    originalPrice,
    originalPriceText: originalPrice > price ? toMoney(originalPrice) : "",
    promoLabel: item.promoLabel || "",
    promoPriceText: item.promoPriceText || "",
    badgeText: item.badgeText || "",
    coverText: item.coverText || String(item.name || item.skuId || "酒").slice(0, 1)
  };
}

async function normalizeProducts(items = []) {
  return Promise.all((Array.isArray(items) ? items : []).map((item) => normalizeZoneProduct(item)));
}

Page({
  data: {
    loading: false,
    zoneId: "",
    title: "商品专区",
    subtitle: "",
    bannerImage: "",
    products: [],
    error: ""
  },

  onLoad(options = {}) {
    const zoneId = String(options.zoneId || options.id || "");
    const title = String(options.title || "商品专区");
    this.setData({ zoneId, title });
    this.loadZone(zoneId);
  },

  async loadZone(zoneId = this.data.zoneId) {
    if (!zoneId) {
      this.setData({ error: "缺少商品专区 ID" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getProductZone(zoneId);
      const zone = res.zone || {};
      const products = await normalizeProducts(res.products || zone.products || []);
      this.setData({
        title: zone.title || zone.zoneName || this.data.title,
        subtitle: zone.subtitle || "",
        bannerImage: await cacheImageUrl(zone.bannerImage || ""),
        products,
        error: ""
      });
    } catch (err) {
      this.setData({ error: err?.message || "商品专区加载失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapOpenProduct(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) return;
    wx.navigateTo({ url: `/pages/product-detail/index?skuId=${encodeURIComponent(skuId)}` });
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
    wx.showToast({ title: "已加入购物车", icon: "success" });
  },

  onTapBackHome() {
    wx.switchTab({ url: "/pages/index/index" });
  }
});
