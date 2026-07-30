// admin-miniprogram 版本 api.js —— 仅含后台 5 页面（ops-console / dispatch-board / qa-center /
// audit-logs / order-state-alerts）所需端点。
// 与 miniprogram/utils/api.js 同源：core transport / actor context 完全一致；C 端独有端点
// （cart / trade / member / address-pick / new-user-gift 等）已剔除。
import {
  BASE_URL,
  CLOUD_CONTAINER_CONFIG,
  TRANSPORT_MODE,
  ensureCloudContainerReady
} from "./runtime";

const URLSearchParams =
  typeof globalThis !== "undefined" && typeof globalThis.URLSearchParams === "function"
    ? globalThis.URLSearchParams
    : class URLSearchParamsCompat {
        constructor() {
          this.map = {};
        }
        set(key, value) {
          this.map[String(key)] = String(value);
        }
        append(key, value) {
          this.set(key, value);
        }
        toString() {
          const keys = Object.keys(this.map);
          return keys
            .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(this.map[key])}`)
            .join("&");
        }
      };

const ACTOR_STORAGE_KEY = "mall_actor_context_v1";
const ADMIN_SESSION_STORAGE_KEY = "mall_admin_session_v1";
const DEFAULT_ROLE = "ops";
const DEFAULT_OPERATOR = "miniapp_admin_ops";
let actorContext = null;
let adminSession = null;

function getBaseUrl() {
  return String(BASE_URL || "").trim().replace(/\/$/, "");
}

function normalizeActor(input = {}) {
  const role = String(input.role || DEFAULT_ROLE)
    .trim()
    .toLowerCase();
  const operator = String(input.operator || DEFAULT_OPERATOR).trim() || DEFAULT_OPERATOR;
  return { role, operator };
}

export function getActorContext() {
  if (actorContext) {
    return actorContext;
  }
  try {
    const stored = wx.getStorageSync(ACTOR_STORAGE_KEY);
    actorContext = normalizeActor(stored || {});
  } catch (_err) {
    actorContext = normalizeActor();
  }
  return actorContext;
}

export function setActorContext(nextActor) {
  actorContext = normalizeActor(nextActor || {});
  try {
    wx.setStorageSync(ACTOR_STORAGE_KEY, actorContext);
  } catch (_err) {
    // ignore storage error
  }
  return actorContext;
}

export function getAdminSession() {
  if (adminSession) {
    return adminSession;
  }
  try {
    adminSession = wx.getStorageSync(ADMIN_SESSION_STORAGE_KEY) || null;
  } catch (_err) {
    adminSession = null;
  }
  return adminSession;
}

export function setAdminSession(nextSession) {
  adminSession = nextSession || null;
  try {
    if (adminSession) {
      wx.setStorageSync(ADMIN_SESSION_STORAGE_KEY, adminSession);
      setActorContext({
        role: adminSession.account?.role || "merchant",
        operator: adminSession.account?.username || adminSession.account?.accountId || "merchant"
      });
    } else {
      wx.removeStorageSync(ADMIN_SESSION_STORAGE_KEY);
    }
  } catch (_err) {
    // ignore storage error
  }
  return adminSession;
}

export function clearAdminSession() {
  return setAdminSession(null);
}

function request(url, method, data) {
  const actor = getActorContext();
  const session = getAdminSession();
  if (TRANSPORT_MODE === "cloudContainer" && CLOUD_CONTAINER_CONFIG.enabled) {
    return requestByCloudContainer({ url, method, data, actor, session }).catch((err) => {
      if (!CLOUD_CONTAINER_CONFIG.preferFallbackHttp) {
        throw err;
      }
      return requestByHttp({ url, method, data, actor, session });
    });
  }
  return requestByHttp({ url, method, data, actor, session });
}

function normalizeAssetUrl(value) {
  const text = String(value || "");
  const base = getBaseUrl();
  const absoluteUploadMatch = text.match(/^https?:\/\/[^/]+(\/uploads\/.*)$/i);
  if (absoluteUploadMatch) {
    return `${base}${absoluteUploadMatch[1]}`;
  }
  if (text.startsWith("/uploads/")) {
    return `${base}${text}`;
  }
  return value;
}

function normalizeResponseAssets(payload) {
  if (typeof payload === "string") {
    return normalizeAssetUrl(payload);
  }
  if (Array.isArray(payload)) {
    return payload.map((item) => normalizeResponseAssets(item));
  }
  if (payload && typeof payload === "object") {
    return Object.keys(payload).reduce((acc, key) => {
      acc[key] = normalizeResponseAssets(payload[key]);
      return acc;
    }, {});
  }
  return payload;
}

function requestByHttp({ url, method, data, actor, session }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${getBaseUrl()}${url}`,
      method,
      data,
      timeout: 10000,
      header: {
        "ngrok-skip-browser-warning": "true",
        "x-role": actor.role,
        "x-operator": actor.operator,
        "x-admin-token": session?.token || ""
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(normalizeResponseAssets(res.data));
          return;
        }
        reject(res.data || { message: "请求失败" });
      },
      fail: (err) => reject({ code: "HTTP_REQUEST_FAILED", message: err?.errMsg || "请求后端失败", ...err })
    });
  });
}

async function requestByCloudContainer({ url, method, data, actor, session }) {
  const ready = await ensureCloudContainerReady();
  if (!ready.initialized) {
    throw {
      code: ready.code || "WX_CLOUD_NOT_READY",
      message: ready.message || "云托管初始化失败"
    };
  }
  if (!wx || !wx.cloud || typeof wx.cloud.callContainer !== "function") {
    throw {
      code: "WX_CLOUD_CALL_UNAVAILABLE",
      message: "当前环境不支持 callContainer"
    };
  }
  const res = await wx.cloud.callContainer({
    config: {
      env: CLOUD_CONTAINER_CONFIG.env
    },
    path: url,
    method,
    header: {
      "X-WX-SERVICE": CLOUD_CONTAINER_CONFIG.service,
      "x-role": actor.role,
      "x-operator": actor.operator,
      "x-admin-token": session?.token || ""
    },
    data
  });
  if (Number(res.statusCode) >= 200 && Number(res.statusCode) < 300) {
    return normalizeResponseAssets(res.data);
  }
  throw res.data || { message: "云托管请求失败", statusCode: res.statusCode };
}

export async function loginAdminAccount(payload) {
  const res = await request("/api/admin/auth/login", "POST", payload);
  setAdminSession(res);
  return res;
}

export function getAdminMe() {
  return request("/api/admin/auth/me", "GET");
}

export function listAdminAccounts() {
  return request("/api/admin/accounts", "GET");
}

export function upsertAdminAccount(payload) {
  return request("/api/admin/accounts/upsert", "POST", payload);
}

export function deleteAdminAccount(accountId) {
  return request("/api/admin/accounts/delete", "POST", { accountId });
}

export function listAdminWarehouses() {
  return request("/api/admin/v2/stores", "GET").then((res) => ({
    ...res,
    warehouses: res.stores || []
  }));
}

export function upsertAdminWarehouse(payload) {
  return request("/api/admin/v2/stores/upsert", "POST", payload).then((res) => ({
    ...res,
    warehouse: res.store || res.warehouse
  }));
}

export function deleteAdminWarehouse(warehouseId) {
  return request("/api/admin/v2/stores/delete", "POST", { storeId: warehouseId });
}

export function uploadAdminImage(filePath) {
  const actor = getActorContext();
  const session = getAdminSession();
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: `${getBaseUrl()}/api/admin/uploads/image`,
      filePath,
      name: "file",
      timeout: 10000,
      header: {
        "ngrok-skip-browser-warning": "true",
        "x-role": actor.role,
        "x-operator": actor.operator,
        "x-admin-token": session?.token || ""
      },
      success: (res) => {
        const data = (() => {
          try {
            return JSON.parse(res.data || "{}");
          } catch (_err) {
            return {};
          }
        })();
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
          return;
        }
        reject(data || { message: "上传失败" });
      },
      fail: reject
    });
  });
}

export function listAdminCatalog(warehouseId) {
  const suffix = warehouseId ? `?storeId=${encodeURIComponent(warehouseId)}` : "";
  return request(`/api/admin/v2/store-inventory${suffix}`, "GET");
}

export function upsertAdminCatalogItem(payload) {
  return request("/api/admin/v2/store-inventory/upsert", "POST", {
    ...payload,
    storeId: payload.storeId || payload.warehouseId
  });
}

export function deleteAdminCatalogItem(payload) {
  return request("/api/admin/v2/store-inventory/delete", "POST", {
    ...payload,
    storeId: payload.storeId || payload.warehouseId
  });
}

export function listAdminProductDetails(params = {}) {
  const query = new URLSearchParams();
  if (params.storeId) query.set("storeId", params.storeId);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/admin/v2/global-products${suffix}`, "GET");
}

export function upsertAdminProductDetail(payload) {
  return request("/api/admin/v2/global-products/upsert", "POST", payload);
}

export function deleteAdminProductDetail(payload) {
  return request("/api/admin/v2/global-products/delete", "POST", payload);
}

export function listAdminCategories() {
  return request("/api/admin/categories", "GET");
}

export function upsertAdminCategory(payload) {
  return request("/api/admin/categories/upsert", "POST", payload);
}

export function deleteAdminCategory(id) {
  return request("/api/admin/categories/delete", "POST", { id });
}

export function listAdminSubCategories(params = {}) {
  const query = new URLSearchParams();
  if (params.primaryCategoryId) query.set("primaryCategoryId", params.primaryCategoryId);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/admin/sub-categories${suffix}`, "GET");
}

export function upsertAdminSubCategory(payload) {
  return request("/api/admin/sub-categories/upsert", "POST", payload);
}

export function deleteAdminSubCategory(id) {
  return request("/api/admin/sub-categories/delete", "POST", { id });
}

export function listAdminBanners() {
  return request("/api/admin/banners", "GET");
}

export function upsertAdminBanner(payload) {
  return request("/api/admin/banners/upsert", "POST", payload);
}

export function deleteAdminBanner(id) {
  return request("/api/admin/banners/delete", "POST", { id });
}

export function listAdminOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.warehouseId) query.set("warehouseId", params.warehouseId);
  if (params.status) query.set("status", params.status);
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/admin/orders${suffix}`, "GET");
}

export function getAdminOrderDetail(orderId) {
  return request(`/api/admin/orders/${encodeURIComponent(orderId)}`, "GET");
}

export function progressAdminOrder(payload) {
  return request("/api/admin/orders/progress", "POST", payload);
}

export function getHealthStatus() {
  return request("/health", "GET");
}

export function matchWarehouse(lat, lng) {
  return request("/api/dispatch/match", "POST", { lat, lng });
}

export function getCatalog(warehouseId) {
  return request(`/api/catalog?warehouseId=${warehouseId}`, "GET");
}

export function previewOrder(payload) {
  return request("/api/order/preview", "POST", payload);
}

export function reserveOrder(payload) {
  return request("/api/order/reserve", "POST", payload);
}

export function createOrder(payload) {
  return request("/api/order/create", "POST", payload);
}

export function getOrderDetail(orderId) {
  return request(`/api/order/${orderId}`, "GET");
}

export function listRiders() {
  return request("/api/riders", "GET");
}

export function getDispatchBoard(params = {}) {
  const query = new URLSearchParams();
  if (params.warehouseId) {
    query.set("warehouseId", String(params.warehouseId));
  }
  if (params.pendingOnly !== undefined) {
    query.set("pendingOnly", params.pendingOnly ? "1" : "0");
  }
  if (params.mine !== undefined) {
    query.set("mine", params.mine ? "1" : "0");
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/dispatch/board${suffix}`, "GET");
}

export function acceptDispatchOrder(payload) {
  return request("/api/dispatch/accept", "POST", payload);
}

export function reassignDispatchOrder(payload) {
  return request("/api/dispatch/reassign", "POST", payload);
}

export function updateDispatchStage(payload) {
  return request("/api/dispatch/stage", "POST", payload);
}

export function reportRiderLocation(payload) {
  return request("/api/dispatch/rider/location", "POST", payload);
}

export function getDispatchTrack(orderId) {
  return request(`/api/dispatch/track/${orderId}`, "GET");
}

export function payOrder(orderId) {
  return request("/api/order/pay", "POST", { orderId });
}

export function cancelOrder(orderId, reason = "USER_CANCELLED") {
  return request("/api/order/cancel", "POST", { orderId, reason });
}

export function getPermissionPolicy() {
  return request("/api/meta/permissions", "GET");
}

export function getOpsDashboardOverview(params = {}) {
  const query = new URLSearchParams();
  if (params.windowDays) {
    query.set("windowDays", String(params.windowDays));
  }
  if (params.windowMinutes) {
    query.set("windowMinutes", String(params.windowMinutes));
  }
  if (params.warehouseId) {
    query.set("warehouseId", String(params.warehouseId));
  }
  if (params.city) {
    query.set("city", String(params.city));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/dashboard/overview${suffix}`, "GET");
}

export function getOpsConfigCenter() {
  return request("/api/ops/config-center", "GET");
}

export function previewOrderStateMachineConfig(payload) {
  return request("/api/ops/order-state-machine/preview", "POST", payload);
}

export function updateOrderStateMachineConfig(payload) {
  return request("/api/ops/order-state-machine", "POST", payload);
}

export function listOrderStateMachineAlerts(params = {}) {
  const query = new URLSearchParams();
  if (params.trigger) {
    query.set("trigger", String(params.trigger));
  }
  if (params.sendResult) {
    query.set("sendResult", String(params.sendResult));
  }
  if (params.riskLevel) {
    query.set("riskLevel", String(params.riskLevel));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/order-state-machine/alerts${suffix}`, "GET");
}

export function getOpsMetricsSummary(params = {}) {
  const query = new URLSearchParams();
  if (params.windowMinutes) {
    query.set("windowMinutes", String(params.windowMinutes));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/metrics/summary${suffix}`, "GET");
}

export function updateOpsConfigCenterRiskPolicy(payload) {
  return request("/api/ops/config-center/risk-policy", "POST", payload);
}

export function updateOpsConfigCenterNewUserGift(payload) {
  return request("/api/ops/config-center/new-user-gift", "POST", payload);
}

export function updateOpsConfigCenterPermissionPolicy(payload) {
  return request("/api/ops/config-center/permission-policy", "POST", payload);
}

export function getRealtimeWsUrl() {
  return `${getBaseUrl().replace(/^http/, "ws")}/ws`;
}

export function applyAfterSale(payload) {
  return request("/api/aftersale/apply", "POST", payload);
}

export function listAfterSaleTickets(params = {}) {
  const query = new URLSearchParams();
  if (params.orderId) {
    query.set("orderId", params.orderId);
  }
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.type) {
    query.set("type", params.type);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/aftersale/list${suffix}`, "GET");
}

export function reviewAfterSale(payload) {
  return request("/api/aftersale/review", "POST", payload);
}

export function progressAfterSale(payload) {
  return request("/api/aftersale/progress", "POST", payload);
}

export function requestAfterSaleRefund(payload) {
  return request("/api/aftersale/refund/request", "POST", payload);
}

export function listReverseOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.storeId || params.warehouseId) {
    query.set("storeId", String(params.storeId || params.warehouseId));
  }
  if (params.status) {
    query.set("status", String(params.status));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/admin/aftersale/reverse-orders${suffix}`, "GET");
}

export function getReverseOrder(reverseOrderId) {
  return request(`/api/admin/aftersale/reverse-orders/${encodeURIComponent(reverseOrderId)}`, "GET");
}

export function progressReverseOrder(payload) {
  return request("/api/admin/aftersale/reverse-orders/progress", "POST", payload);
}

export function listAuditLogs(params = {}) {
  const query = new URLSearchParams();
  if (params.action) {
    query.set("action", params.action);
  }
  if (params.operator) {
    query.set("operator", params.operator);
  }
  if (params.result) {
    query.set("result", params.result);
  }
  if (params.targetType) {
    query.set("targetType", params.targetType);
  }
  if (params.targetId) {
    query.set("targetId", params.targetId);
  }
  if (params.from) {
    query.set("from", String(params.from));
  }
  if (params.to) {
    query.set("to", String(params.to));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/audit/logs${suffix}`, "GET");
}
