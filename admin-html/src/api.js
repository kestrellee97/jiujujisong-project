import { DEFAULT_BASE_URL, STORAGE_KEYS } from "./config.js";

let sessionCache = null;

export function getBaseUrl() {
  return String(localStorage.getItem(STORAGE_KEYS.baseUrl) || DEFAULT_BASE_URL).trim().replace(/\/$/, "");
}

export function setBaseUrl(value) {
  const url = String(value || DEFAULT_BASE_URL).trim().replace(/\/$/, "");
  localStorage.setItem(STORAGE_KEYS.baseUrl, url);
  return url;
}

export function getSession() {
  if (sessionCache) return sessionCache;
  try {
    sessionCache = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) || "null");
  } catch (_err) {
    sessionCache = null;
  }
  return sessionCache;
}

export function setSession(session) {
  sessionCache = session || null;
  if (sessionCache) {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(sessionCache));
  } else {
    localStorage.removeItem(STORAGE_KEYS.session);
  }
}

export function clearSession() {
  setSession(null);
}

function getHeaders(extra = {}) {
  const session = getSession();
  const account = session?.account || {};
  return {
    "content-type": "application/json",
    "ngrok-skip-browser-warning": "true",
    "x-role": account.role || "merchant",
    "x-operator": account.username || account.accountId || "admin-html",
    "x-admin-token": session?.token || "",
    ...extra
  };
}

function normalizeAssetUrl(value) {
  const text = String(value || "");
  const base = getBaseUrl();
  const match = text.match(/^https?:\/\/[^/]+(\/uploads\/.*)$/i);
  if (match) return `${base}${match[1]}`;
  if (text.startsWith("/uploads/")) return `${base}${text}`;
  return value;
}

export function normalizeAssets(payload) {
  if (typeof payload === "string") return normalizeAssetUrl(payload);
  if (Array.isArray(payload)) return payload.map((item) => normalizeAssets(item));
  if (payload && typeof payload === "object") {
    return Object.keys(payload).reduce((acc, key) => {
      acc[key] = normalizeAssets(payload[key]);
      return acc;
    }, {});
  }
  return payload;
}

export async function request(path, options = {}) {
  const method = options.method || "GET";
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const res = await fetch(`${getBaseUrl()}${path}`, {
    method,
    body,
    headers: getHeaders(options.headers || {})
  });
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json().catch(() => ({})) : await res.text();
  const normalized = normalizeAssets(data);
  if (!res.ok) {
    const error = normalized && typeof normalized === "object" ? normalized : { message: String(normalized || "请求失败") };
    throw Object.assign(new Error(error.message || "请求失败"), error);
  }
  return normalized;
}

export async function loginAdmin(payload) {
  const res = await request("/api/admin/auth/login", { method: "POST", body: payload });
  setSession(res);
  return res;
}

export function getAdminMe() {
  return request("/api/admin/auth/me");
}

export function listStores() {
  return request("/api/admin/v2/stores").then((res) => ({
    ...res,
    warehouses: res.stores || []
  }));
}

export function upsertStore(payload) {
  return request("/api/admin/v2/stores/upsert", { method: "POST", body: payload }).then((res) => ({
    ...res,
    warehouse: res.store || res.warehouse
  }));
}

export function deleteStore(id) {
  return request("/api/admin/v2/stores/delete", { method: "POST", body: { storeId: id } });
}

export function getMapConfig() {
  return request("/api/admin/v2/map/config");
}

export function reverseMapLocation(payload) {
  return request("/api/admin/v2/map/reverse", { method: "POST", body: payload });
}

export function searchMapPoi(payload) {
  return request("/api/admin/v2/map/search", { method: "POST", body: payload });
}

export function geocodeMapAddress(payload) {
  return request("/api/admin/v2/map/geocode", { method: "POST", body: payload });
}

export function listCatalog(storeId) {
  const query = storeId ? `?storeId=${encodeURIComponent(storeId)}` : "";
  return request(`/api/admin/v2/store-inventory${query}`);
}

export function upsertCatalogItem(payload) {
  return request("/api/admin/v2/store-inventory/upsert", {
    method: "POST",
    body: {
      ...payload,
      storeId: payload.storeId || payload.warehouseId
    }
  });
}

export function deleteCatalogItem(payload) {
  return request("/api/admin/v2/store-inventory/delete", {
    method: "POST",
    body: {
      ...payload,
      storeId: payload.storeId || payload.warehouseId
    }
  });
}

export function listProductDetails(params = {}) {
  const query = params.storeId ? `?storeId=${encodeURIComponent(params.storeId)}` : "";
  return request(`/api/admin/v2/global-products${query}`);
}

export function getCachedCategoryProducts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.categoryProducts) || "null");
  } catch (_err) {
    return null;
  }
}

export function setCachedCategoryProducts(payload) {
  localStorage.setItem(STORAGE_KEYS.categoryProducts, JSON.stringify({
    cachedAt: Date.now(),
    payload
  }));
}

export async function listCategoryProducts(options = {}) {
  const cached = getCachedCategoryProducts();
  if (!options.force && cached?.payload) return cached.payload;
  try {
    const payload = await request("/category/products/list");
    setCachedCategoryProducts(payload);
    return payload;
  } catch (err) {
    if (cached?.payload) return cached.payload;
    throw err;
  }
}

export function upsertProductDetail(payload) {
  return request("/api/admin/v2/global-products/upsert", { method: "POST", body: payload });
}

export function deleteProductDetail(payload) {
  return request("/api/admin/v2/global-products/delete", { method: "POST", body: payload });
}

export function listCategories() {
  return request("/api/admin/categories");
}

export function upsertCategory(payload) {
  return request("/api/admin/categories/upsert", { method: "POST", body: payload });
}

export function deleteCategory(id) {
  return request("/api/admin/categories/delete", { method: "POST", body: { id } });
}

export function listSubCategories(params = {}) {
  const query = params.primaryCategoryId ? `?primaryCategoryId=${encodeURIComponent(params.primaryCategoryId)}` : "";
  return request(`/api/admin/sub-categories${query}`);
}

export function upsertSubCategory(payload) {
  return request("/api/admin/sub-categories/upsert", { method: "POST", body: payload });
}

export function deleteSubCategory(id) {
  return request("/api/admin/sub-categories/delete", { method: "POST", body: { id } });
}

export function listBanners() {
  return request("/api/admin/banners");
}

export function upsertBanner(payload) {
  return request("/api/admin/banners/upsert", { method: "POST", body: payload });
}

export function deleteBanner(id) {
  return request("/api/admin/banners/delete", { method: "POST", body: { id } });
}

export function listZones(type) {
  return request(`/api/admin/v2/zones?type=${encodeURIComponent(type || "product")}`);
}

export function upsertZone(payload) {
  return request("/api/admin/v2/zones/upsert", { method: "POST", body: payload });
}

export function deleteZone(payload) {
  return request("/api/admin/v2/zones/delete", { method: "POST", body: payload });
}

export function upsertZoneSku(payload) {
  return request("/api/admin/v2/zones/skus/upsert", { method: "POST", body: payload });
}

export function deleteZoneSku(payload) {
  return request("/api/admin/v2/zones/skus/delete", { method: "POST", body: payload });
}

export function batchZoneSkus(payload) {
  return request("/api/admin/v2/zones/skus/batch", { method: "POST", body: payload });
}

export function listAccounts() {
  return request("/api/admin/accounts");
}

export function upsertAccount(payload) {
  return request("/api/admin/accounts/upsert", { method: "POST", body: payload });
}

export function deleteAccount(accountId) {
  return request("/api/admin/accounts/delete", { method: "POST", body: { accountId } });
}

export function listOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.warehouseId) query.set("warehouseId", params.warehouseId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/orders?${query.toString()}`);
}

export function getOrder(orderId) {
  return request(`/api/admin/orders/${encodeURIComponent(orderId)}`);
}

export function progressOrder(payload) {
  return request("/api/admin/orders/progress", { method: "POST", body: payload });
}

export function listAfterSales(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) query.set("orderId", params.orderId);
  if (params.status) query.set("status", params.status);
  if (params.type) query.set("type", params.type);
  query.set("limit", String(params.limit || 100));
  return request(`/api/aftersale/list?${query.toString()}`);
}

export function reviewAfterSale(payload) {
  return request("/api/aftersale/review", { method: "POST", body: payload });
}

export function progressAfterSale(payload) {
  return request("/api/aftersale/progress", { method: "POST", body: payload });
}

export function requestAfterSaleRefund(payload) {
  return request("/api/aftersale/refund/request", { method: "POST", body: payload });
}

export function listProfitSharing(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) query.set("orderId", params.orderId);
  if (params.orderSubId) query.set("orderSubId", params.orderSubId);
  if (params.storeId || params.warehouseId) query.set("storeId", params.storeId || params.warehouseId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/finance/profit-sharing?${query.toString()}`);
}

export function generateProfitSharing(payload) {
  return request("/api/finance/profit-sharing/generate", { method: "POST", body: payload });
}

export function executeProfitSharing(payload) {
  return request("/api/finance/profit-sharing/execute", { method: "POST", body: payload });
}

export function listCoupons(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/ops/coupons?${query.toString()}`);
}

export function upsertCoupon(payload) {
  return request("/api/ops/coupons/upsert", { method: "POST", body: payload });
}

export function deleteCoupon(couponCode) {
  return request("/api/ops/coupons/delete", { method: "POST", body: { couponCode } });
}

export function listCouponClaims(params = {}) {
  const query = new URLSearchParams();
  if (params.couponCode) query.set("couponCode", params.couponCode);
  if (params.userId) query.set("userId", params.userId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/ops/coupon-claims?${query.toString()}`);
}

export function listUserCoupons(params = {}) {
  const query = new URLSearchParams();
  if (params.userId) query.set("userId", params.userId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/ops/user-coupons?${query.toString()}`);
}

export function listCouponUsages(params = {}) {
  const query = new URLSearchParams();
  if (params.couponCode) query.set("couponCode", params.couponCode);
  if (params.userId) query.set("userId", params.userId);
  if (params.orderId) query.set("orderId", params.orderId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/ops/coupon-usages?${query.toString()}`);
}

export function listOrderReservations(params = {}) {
  const query = new URLSearchParams();
  if (params.storeId || params.warehouseId) query.set("storeId", params.storeId || params.warehouseId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/order-reservations?${query.toString()}`);
}

export function listOrderDiscounts(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) query.set("orderId", params.orderId);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/order-discounts?${query.toString()}`);
}

export function listPaymentOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) query.set("orderId", params.orderId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/payment-orders?${query.toString()}`);
}

export function listPaymentCallbacks(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) query.set("orderId", params.orderId);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/payment-callbacks?${query.toString()}`);
}

export function listRefundCallbacks(params = {}) {
  const query = new URLSearchParams();
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/refund-callbacks?${query.toString()}`);
}

export function listReverseOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.storeId || params.warehouseId) query.set("storeId", params.storeId || params.warehouseId);
  if (params.status) query.set("status", params.status);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/aftersale/reverse-orders?${query.toString()}`);
}

export function getReverseOrder(reverseOrderId) {
  return request(`/api/admin/aftersale/reverse-orders/${encodeURIComponent(reverseOrderId)}`);
}

export function progressReverseOrder(payload) {
  return request("/api/admin/aftersale/reverse-orders/progress", { method: "POST", body: payload });
}

export function listSupportConversations(params = {}) {
  const query = new URLSearchParams();
  if (params.status && params.status !== "ALL") query.set("status", params.status);
  if (params.keyword) query.set("keyword", params.keyword);
  query.set("limit", String(params.limit || 200));
  return request(`/api/admin/support/conversations?${query.toString()}`);
}

export function getSupportConversation(conversationId, limit = 200) {
  return request(`/api/admin/support/conversations/${encodeURIComponent(conversationId)}?limit=${encodeURIComponent(limit)}`);
}

export function sendSupportMessage(payload) {
  return request("/api/admin/support/message/send", { method: "POST", body: payload });
}

export function closeSupportConversation(conversationId) {
  return request("/api/admin/support/conversation/close", { method: "POST", body: { conversationId } });
}

export async function uploadImage(file) {
  const session = getSession();
  const account = session?.account || {};
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getBaseUrl()}/api/admin/uploads/image`, {
    method: "POST",
    body: form,
    headers: {
      "ngrok-skip-browser-warning": "true",
      "x-role": account.role || "merchant",
      "x-operator": account.username || account.accountId || "admin-html",
      "x-admin-token": session?.token || ""
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.message || "上传失败"), data);
  }
  return normalizeAssets(data);
}
