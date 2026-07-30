import { getProductDetail, submitReservedOrder } from "../../utils/api";
import { addCartQty } from "../../utils/cart";
import { cacheImageList, cacheImageUrl } from "../../utils/image-cache";
import { normalizeSupportProduct, saveSupportContext } from "../../utils/support-context";

function resolveCategoryTone(category) {
  const text = String(category || "");
  if (text.includes("红")) return "crimson";
  if (text.includes("啤") || text === "beer") return "brand";
  if (text.includes("洋") || text.includes("威士忌") || text === "whisky") return "slate";
  if (text.includes("清酒")) return "teal";
  if (text.includes("预调")) return "golden";
  return "amber";
}

function isMeaningfulParamValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") {
    const text = value.trim();
    return Boolean(text && text !== "{}" && text !== "[]" && text.toLowerCase() !== "null" && text.toLowerCase() !== "undefined");
  }
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function formatParamValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.filter(isMeaningfulParamValue).map(formatParamValue).filter(Boolean).join("、");
  }
  return "";
}

function parseParameterSource(source) {
  if (!isMeaningfulParamValue(source)) return [];
  if (typeof source === "string") {
    const text = source.trim();
    if (!text.startsWith("{") && !text.startsWith("[")) return [];
    try {
      return parseParameterSource(JSON.parse(text));
    } catch (_err) {
      return [];
    }
  }
  if (Array.isArray(source)) {
    return source
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const name = String(item.name || item.label || item.key || item.param_name || "").trim();
        const value = formatParamValue(item.value ?? item.param_value ?? item.text);
        return name && value ? { name, value } : null;
      })
      .filter(Boolean);
  }
  if (typeof source === "object") {
    return Object.keys(source)
      .map((key) => {
        const name = String(key || "").trim();
        const value = formatParamValue(source[key]);
        return name && value ? { name, value } : null;
      })
      .filter(Boolean);
  }
  return [];
}

function normalizeParameters(merged = {}) {
  const sources = [
    merged.parameters,
    merged.attributes,
    merged.product_parameters,
    merged.productParameters,
    merged.spec_params,
    merged.specParams
  ];
  for (const source of sources) {
    const rows = parseParameterSource(source);
    if (rows.length > 0) return rows;
  }
  return [];
}

function normalizeProductDetail(item = {}, detail = {}, recommendations = []) {
  const merged = {
    ...item,
    ...(detail || {})
  };
  const store = merged.store || merged.nearestStockStore || {};
  const price = Number(merged.sale_price ?? merged.salePrice ?? merged.price ?? merged.effectivePrice ?? 0);
  const originalPrice = Number(merged.original_price ?? merged.originalPrice ?? price);
  const images =
    Array.isArray(merged.main_images) && merged.main_images.length > 0
      ? merged.main_images
      : Array.isArray(merged.images) && merged.images.length > 0
      ? merged.images
      : [merged.main_image_url || merged.mainImage || merged.coverImage || merged.image].filter(Boolean);
  const mainImage = merged.main_image_url || merged.mainImage || images[0] || "";
  return {
    ...merged,
    skuId: merged.skuId || merged.sku_id || "",
    sku_id: merged.sku_id || merged.skuId || "",
    productId: merged.productId || merged.product_id || "",
    product_id: merged.product_id || merged.productId || "",
    specName: merged.specName || merged.spec_name || "",
    price,
    salePrice: price,
    sale_price: price,
    priceText: Number(price.toFixed(2)).toString(),
    originalPrice,
    original_price: originalPrice,
    originalPriceText: originalPrice > price ? Number(originalPrice.toFixed(2)).toString() : "",
    isFlashSale: Boolean(merged.isFlashSale),
    mainImage,
    images,
    detailImages: Array.isArray(merged.detail_images) ? merged.detail_images : Array.isArray(merged.detailImages) ? merged.detailImages : [],
    sellingPoints: Array.isArray(merged.sellingPoints) ? merged.sellingPoints : [],
    serviceTags: Array.isArray(merged.serviceTags) ? merged.serviceTags : [],
    details: Array.isArray(merged.details) ? merged.details : [],
    parameters: normalizeParameters(merged),
    recommendations: Array.isArray(recommendations) ? recommendations : [],
    nearestStockStore: store || null,
    nearestStockStoreName: merged.nearestStockStoreName || store.storeName || store.store_name || "",
    displayStoreName: merged.nearestStockStoreName || store.storeName || store.store_name || "暂无匹配店铺",
    bottleTone: resolveCategoryTone(merged.category || merged.categoryId),
    stockText: Number(merged.availableStock || merged.stock || 0) > 0 ? "有货" : "已售罄"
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
      const res = await getProductDetail(skuId);
      const item = res.item || res.goods || null;
      const product = item
        ? await hydrateDetailImages(normalizeProductDetail(item, res.detail, res.recommendations))
        : null;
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

  onTapAddCart() {
    if (!this.data.product?.skuId) return;
    addCartQty(this.data.product.skuId, this.data.qty);
    wx.showToast({ title: "已加入购物车", icon: "success" });
  },

  onTapBuyNow() {
    this.createDirectOrder();
  },

  onTapCustomerService() {
    const product = this.data.product || {};
    const skuId = String(product.skuId || this.data.skuId || "");
    const contextId = saveSupportContext({
      source: "product",
      title: "商品咨询",
      products: [
        normalizeSupportProduct(product, {
          skuId,
          qty: this.data.qty,
          price: product.price,
          image: product.mainImage
        })
      ]
    });
    wx.navigateTo({
      url: `/pages/customer-service/index?source=product&skuId=${encodeURIComponent(skuId)}&contextId=${encodeURIComponent(contextId)}`
    });
  },

  onTapStoreQualification() {
    const store = this.data.product?.nearestStockStore || {};
    const storeId = String(store.storeId || store.store_id || store.id || "");
    if (!storeId) {
      wx.showToast({ title: "暂无店铺资质信息", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/store-qualification/index?storeId=${encodeURIComponent(storeId)}`
    });
  },

  async createDirectOrder() {
    if (this.data.buying) return;
    const product = this.data.product || {};
    const skuId = String(product.skuId || "");
    const qty = Number(this.data.qty || 1);
    if (!skuId || qty <= 0) return;

    this.setData({ buying: true, error: "" });
    try {
      const createRes = await submitReservedOrder({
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
