import { createDraftOrder, getProductDetail } from "../../utils/api";
import { addCartQty } from "../../utils/cart";
import { cacheImageList, cacheImageUrl } from "../../utils/image-cache";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";
import { getStoredUserSession } from "../../utils/user-session";

function resolveCategoryTone(category) {
  const text = String(category || "");
  if (text.includes("红")) return "crimson";
  if (text.includes("啤") || text === "beer") return "brand";
  if (text.includes("洋") || text.includes("威士忌") || text === "whisky") return "slate";
  if (text.includes("清酒")) return "teal";
  if (text.includes("预调")) return "golden";
  return "amber";
}

function normalizeProductDetail(item = {}, detail = {}, recommendations = []) {
  const merged = {
    ...item,
    ...(detail || {})
  };
  const price = Number(merged.salePrice ?? merged.price ?? merged.effectivePrice ?? 0);
  const originalPrice = Number(merged.originalPrice ?? price);
  const images =
    Array.isArray(merged.images) && merged.images.length > 0
      ? merged.images
      : [merged.mainImage || merged.coverImage || merged.image].filter(Boolean);
  const mainImage = merged.mainImage || images[0] || "";
  const nearestStockStore = merged.nearestStockStore || merged.nearestStore || merged.stockStore || null;
  const nearestStockStoreName =
    merged.nearestStockStoreName ||
    nearestStockStore?.storeName ||
    nearestStockStore?.name ||
    merged.storeName ||
    "";
  const reviewSummary = merged.reviewSummary || {};
  const reviews = Array.isArray(merged.reviews) ? merged.reviews : [];
  return {
    ...merged,
    price,
    salePrice: price,
    priceText: Number(price.toFixed(2)).toString(),
    originalPrice,
    originalPriceText: originalPrice > price ? Number(originalPrice.toFixed(2)).toString() : "",
    isFlashSale: Boolean(merged.isFlashSale),
    mainImage,
    images,
    detailImages: Array.isArray(merged.detailImages) ? merged.detailImages : [],
    sellingPoints: Array.isArray(merged.sellingPoints) ? merged.sellingPoints : [],
    serviceTags: Array.isArray(merged.serviceTags) ? merged.serviceTags : [],
    details: Array.isArray(merged.details) ? merged.details : [],
    parameters: Array.isArray(merged.parameters) ? merged.parameters : [],
    reviewSummary: {
      count: Number(reviewSummary.count || 0),
      averageRating: Number(reviewSummary.averageRating || 0),
      goodRate: Number(reviewSummary.goodRate || 0)
    },
    reviews,
    recommendations: Array.isArray(recommendations) ? recommendations : [],
    bottleTone: resolveCategoryTone(merged.category || merged.categoryId),
    nearestStockStore,
    nearestStockStoreName,
    nearestStockStoreText:
      nearestStockStoreName || (Number(merged.availableStock || 0) > 0 ? "附近有货店" : "暂无有货店铺"),
    stockText: Number(merged.availableStock || 0) > 0 ? "有货" : "已售罄"
  };
}

function formatReviewTime(value) {
  const date = new Date(Number(value || 0));
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeReview(review = {}) {
  const rating = Math.max(1, Math.min(Number(review.rating || 5), 5));
  return {
    ...review,
    rating,
    ratingStars: "★★★★★".slice(0, rating),
    nickname: review.nickname || "匿名用户",
    reviewerInitial: String(review.nickname || "匿").slice(0, 1),
    content: review.content || "用户未填写评价内容",
    images: Array.isArray(review.images) ? review.images : [],
    timeText: formatReviewTime(review.createdAt)
  };
}

async function hydrateDetailImages(product) {
  if (!product) return product;
  const [mainImage, images, detailImages] = await Promise.all([
    cacheImageUrl(product.mainImage),
    cacheImageList(product.images),
    cacheImageList(product.detailImages)
  ]);
  return {
    ...product,
    mainImage,
    images,
    detailImages
  };
}

Page({
  data: {
    loading: false,
    skuId: "",
    product: null,
    qty: 1,
    activeInfoTab: "detail",
    buying: false,
    error: ""
  },

  onLoad(query) {
    const skuId = String(query?.skuId || "");
    this.setData({ skuId });
    if (skuId) {
      this.fetchProduct(skuId);
    }
  },

  async fetchProduct(skuId = this.data.skuId) {
    if (!skuId) {
      this.setData({ error: "缺少商品信息" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const session = getStoredUserSession() || {};
      const lat = Number(session.latitude || 0);
      const lng = Number(session.longitude || 0);
      const res = await getProductDetail(skuId, {
        lat: Number.isFinite(lat) && lat ? lat : "",
        lng: Number.isFinite(lng) && lng ? lng : ""
      });
      const item = res.item || res.goods || null;
      const product = item
        ? await hydrateDetailImages(normalizeProductDetail(item, { ...(res.detail || {}), reviewSummary: res.reviewSummary, reviews: res.reviews }, res.recommendations))
        : null;
      if (product) {
        product.reviews = product.reviews.map(normalizeReview);
      }
      this.setData({ product });
    } catch (err) {
      this.setData({ error: err?.message || "加载商品详情失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapMinusQty() {
    this.setData({ qty: Math.max(1, Number(this.data.qty || 1) - 1) });
  },

  onTapPlusQty() {
    const stock = Number(this.data.product?.availableStock || 0);
    const current = Number(this.data.qty || 1);
    if (current >= stock) {
      wx.showToast({ title: "已到库存上限", icon: "none" });
      return;
    }
    this.setData({ qty: current + 1 });
  },

  onTapInfoTab(event) {
    const tab = String(event.currentTarget?.dataset?.tab || "detail");
    this.setData({ activeInfoTab: tab });
  },

  onTapAddCart() {
    if (!this.data.product?.skuId) return;
    addCartQty(this.data.product.skuId, this.data.qty);
    wx.showToast({ title: "已加入购物车", icon: "success" });
  },

  onTapCustomerService() {
    const skuId = String(this.data.product?.skuId || this.data.skuId || "");
    const product = this.data.product || {};
    const contextId = saveSupportContext({
      source: "product",
      title: "商品咨询",
      products: [
        normalizeSupportProduct(product, {
          qty: this.data.qty,
          amount: Number(product.price || 0) * Number(this.data.qty || 1)
        })
      ]
    });
    wx.navigateTo({
      url: `/pages/customer-service/index?source=product&skuId=${encodeURIComponent(skuId)}&contextId=${encodeURIComponent(contextId)}`
    });
  },

  onTapBuyNow() {
    this.createDirectOrder();
  },

  async createDirectOrder() {
    if (this.data.buying) return;
    const product = this.data.product || {};
    const skuId = String(product.skuId || "");
    const qty = Number(this.data.qty || 1);
    if (!skuId || qty <= 0) return;

    this.setData({ buying: true, error: "" });
    try {
      const createRes = await createDraftOrder({
        items: [{ skuId, qty }]
      });
      const orderId = createRes?.order?.orderId;
      if (!orderId) {
        throw new Error("订单创建失败，请稍后重试");
      }
      wx.navigateTo({
        url: `/pages/payment/index?orderId=${encodeURIComponent(orderId)}`
      });
    } catch (err) {
      console.log("[JJJS PRODUCT] buy now fail", err);
      this.setData({ error: err?.message || "订单提交失败" });
    } finally {
      this.setData({ buying: false });
    }
  }
});
