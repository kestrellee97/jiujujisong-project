// C 端 miniprogram api.js —— 仅含购物链路 6 页面（index / member-center / order-list /
// order-detail / aftersale / aftersale-list）所需端点。ops/dispatch/risk/marketing-admin
// 端点已剥离到 admin-miniprogram/utils/api.js（M9.1 + M9.2）。
import {
  BASE_URL,
  CLOUD_CONTAINER_CONFIG,
  TENCENT_MAP_KEY,
  TENCENT_MAP_SK,
  TRANSPORT_MODE,
  USE_MOCK_API,
  ensureCloudContainerReady
} from "./runtime";
import * as mockApi from "./mock-api";
import { md5 } from "./md5";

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
const DEFAULT_ROLE = "customer";
const DEFAULT_OPERATOR = "miniapp_customer";
const MUNICIPALITIES = ["北京市", "天津市", "上海市", "重庆市"];
let actorContext = null;

function getBaseUrl() {
  return String(BASE_URL || "").trim().replace(/\/$/, "");
}

function createLocalCustomerOperator() {
  const random = Math.random().toString(36).slice(2, 10);
  return `customer_local_${Date.now()}_${random}`;
}

function logApiStep(name, phase, payload) {
  try {
    console.log(`[JJJS API] ${name} ${phase}`, payload);
  } catch (_err) {
    // ignore console failures
  }
}

function normalizeRequestFail(err = {}) {
  const errMsg = String(err.errMsg || err.message || "");
  if (errMsg.includes("ERR_NAME_NOT_RESOLVED")) {
    return {
      ...err,
      message: "后端服务域名无法解析，请确认内网穿透域名已启动且 BASE_URL 已更新"
    };
  }
  if (errMsg.includes("timeout")) {
    return {
      ...err,
      message: "后端服务请求超时，请确认服务已启动"
    };
  }
  return {
    ...err,
    message: err.message || err.errMsg || "网络请求失败"
  };
}

function normalizeAssetUrl(value) {
  const text = String(value || "").replace(/\\/g, "/");
  const base = getBaseUrl();
  const absoluteUploadMatch = text.match(/^https?:\/\/[^/]+(\/uploads\/.*)$/i);
  if (absoluteUploadMatch) {
    return `${base}${absoluteUploadMatch[1]}`;
  }
  if (text.startsWith("/uploads/")) {
    return `${base}${text}`;
  }
  if (text.startsWith("uploads/")) {
    return `${base}/${text}`;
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

async function callMockApi(name, fn, ...args) {
  logApiStep(name, "mock:request", args);
  try {
    const res = await fn(...args);
    logApiStep(name, "mock:success", res);
    return res;
  } catch (err) {
    logApiStep(name, "mock:fail", err);
    throw err;
  }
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
    const normalized = normalizeActor(stored || {});
    if (!stored || !stored.operator || normalized.operator === DEFAULT_OPERATOR) {
      actorContext = normalizeActor({
        role: DEFAULT_ROLE,
        operator: createLocalCustomerOperator()
      });
      wx.setStorageSync(ACTOR_STORAGE_KEY, actorContext);
    } else {
      actorContext = normalized;
    }
  } catch (_err) {
    actorContext = normalizeActor({
      role: DEFAULT_ROLE,
      operator: createLocalCustomerOperator()
    });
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

function request(url, method, data) {
  const actor = getActorContext();
  logApiStep(`${method} ${url}`, "request", { data, actor, transport: TRANSPORT_MODE });
  if (TRANSPORT_MODE === "cloudContainer" && CLOUD_CONTAINER_CONFIG.enabled) {
    return requestByCloudContainer({ url, method, data, actor }).catch((err) => {
      logApiStep(`${method} ${url}`, "cloudContainer:fail", err);
      if (!CLOUD_CONTAINER_CONFIG.preferFallbackHttp) {
        throw err;
      }
      return requestByHttp({ url, method, data, actor });
    });
  }
  return requestByHttp({ url, method, data, actor });
}

function requestByHttp({ url, method, data, actor }) {
  const targetUrl = `${getBaseUrl()}${url}`;
  logApiStep(`${method} ${url}`, "http:target", { targetUrl });
  return new Promise((resolve, reject) => {
    wx.request({
      url: targetUrl,
      method,
      data,
      header: {
        "ngrok-skip-browser-warning": "true",
        "x-role": actor.role,
        "x-operator": actor.operator
      },
      success: (res) => {
        logApiStep(`${method} ${url}`, "http:response", res);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(normalizeResponseAssets(res.data));
          return;
        }
        reject(res.data || { message: "请求失败" });
      },
      fail: (err) => {
        logApiStep(`${method} ${url}`, "http:fail", err);
        reject(normalizeRequestFail(err));
      }
    });
  });
}

function requestByFullUrl(url, method = "GET", data = {}) {
  logApiStep(`${method} ${url}`, "request", { data, fullUrl: true });
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method,
      data,
      success: (res) => {
        logApiStep(`${method} ${url}`, "http:response", res);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(normalizeResponseAssets(res.data));
          return;
        }
        reject(res.data || { message: "请求失败" });
      },
      fail: (err) => {
        logApiStep(`${method} ${url}`, "http:fail", err);
        reject(normalizeRequestFail(err));
      }
    });
  });
}

function normalizeMunicipalityAddress(address = "", component = {}) {
  let output = String(address || "").trim();
  const province = String(component?.province || "").trim();
  const city = String(component?.city || "").trim();
  const district = String(component?.district || "").trim();
  const street = String(component?.street || "").trim();
  const streetNumber = String(component?.street_number || "").trim();
  const municipality = MUNICIPALITIES.includes(province)
    ? province
    : MUNICIPALITIES.includes(city)
      ? city
      : "";
  if (!municipality) {
    return output;
  }
  while (output.startsWith(`${municipality}${municipality}`)) {
    output = `${municipality}${output.slice((municipality + municipality).length)}`;
  }
  if (output) {
    return output;
  }
  const tail = [district, street, streetNumber].filter(Boolean).join("");
  return `${municipality}${tail}`;
}

async function reverseAddressByTencentMap(lat, lng) {
  if (!TENCENT_MAP_KEY) {
    throw { code: "TENCENT_MAP_KEY_MISSING", message: "未配置腾讯地图 Key" };
  }
  if (!TENCENT_MAP_SK) {
    throw { code: "TENCENT_MAP_SK_MISSING", message: "未配置腾讯地图 SK" };
  }
  const path = "/ws/geocoder/v1/";
  const params = {
    get_poi: "0",
    key: TENCENT_MAP_KEY,
    location: `${lat},${lng}`,
    output: "json"
  };
  const rawQuery = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  const sigSource = `${path}?${rawQuery}${TENCENT_MAP_SK}`;
  const sig = md5(sigSource);
  logApiStep("reverseAddressByTencentMap", "sig", { path, rawQuery, sigSource, sig });
  const res = await requestByFullUrl(`https://apis.map.qq.com${path}`, "GET", {
    ...params,
    sig
  });
  if (Number(res.status) !== 0) {
    const message =
      Number(res.status) === 199
        ? "腾讯地图 Key 未开启或未生效 WebServiceAPI，请确认控制台已保存配置，且当前项目 AppID 与 Key 授权 AppID 一致"
        : res.message || "腾讯地图逆地理编码失败";
    throw {
      code: "TENCENT_MAP_REVERSE_FAILED",
      message,
      raw: res
    };
  }
  const result = res.result || {};
  const addressComponent = result.address_component || {};
  return {
    formattedAddress: normalizeMunicipalityAddress(
      result.address || result.formatted_addresses?.recommend || "",
      addressComponent
    ),
    addressComponent,
    raw: res
  };
}

async function requestByCloudContainer({ url, method, data, actor }) {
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
      "x-operator": actor.operator
    },
    data
  });
  logApiStep(`${method} ${url}`, "cloudContainer:response", res);
  if (Number(res.statusCode) >= 200 && Number(res.statusCode) < 300) {
    return normalizeResponseAssets(res.data);
  }
  throw res.data || { message: "云托管请求失败", statusCode: res.statusCode };
}

export function matchWarehouse(lat, lng) {
  if (USE_MOCK_API) return callMockApi("matchWarehouse", mockApi.matchWarehouse, lat, lng);
  return request("/api/dispatch/match", "POST", { lat, lng });
}

export function wechatLogin(payload = {}) {
  if (USE_MOCK_API) {
    const openid = payload.code ? `mock_openid_${String(payload.code).slice(-8)}` : "mock_openid_customer";
    return Promise.resolve({
      ok: true,
      user: {
        userId: openid,
        openid,
        unionid: "",
        nickName: payload.nickName || "",
        avatarUrl: payload.avatarUrl || ""
      },
      actor: {
        role: "customer",
        operator: openid
      }
    });
  }
  return request("/api/auth/wechat-login", "POST", payload);
}

export function uploadCustomerAvatar(filePath) {
  if (USE_MOCK_API) {
    return Promise.resolve({
      ok: true,
      url: filePath,
      relativeUrl: filePath
    });
  }
  const actor = getActorContext();
  const targetUrl = `${getBaseUrl()}/api/uploads/avatar`;
  logApiStep("uploadCustomerAvatar", "http:target", { targetUrl });
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: targetUrl,
      filePath,
      name: "file",
      timeout: 10000,
      header: {
        "ngrok-skip-browser-warning": "true",
        "x-role": actor.role,
        "x-operator": actor.operator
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
          resolve(normalizeResponseAssets(data));
          return;
        }
        reject(data || { message: "头像上传失败" });
      },
      fail: (err) => reject(normalizeRequestFail(err))
    });
  });
}

export function uploadCustomerImage(filePath, useCase = "review") {
  if (USE_MOCK_API) {
    return Promise.resolve({
      ok: true,
      url: filePath,
      relativeUrl: filePath
    });
  }
  const actor = getActorContext();
  const targetUrl = `${getBaseUrl()}/api/uploads/image`;
  logApiStep("uploadCustomerImage", "http:target", { targetUrl, useCase });
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: targetUrl,
      filePath,
      name: "file",
      formData: { useCase },
      timeout: 10000,
      header: {
        "ngrok-skip-browser-warning": "true",
        "x-role": actor.role,
        "x-operator": actor.operator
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
          resolve(normalizeResponseAssets(data));
          return;
        }
        reject(data || { message: "图片上传失败" });
      },
      fail: (err) => reject(normalizeRequestFail(err))
    });
  });
}

export function getCatalog(params = {}) {
  if (USE_MOCK_API) return callMockApi("getCatalog", mockApi.getCatalog, params);
  const input = typeof params === "string" ? { warehouseId: params } : params || {};
  const query = new URLSearchParams();
  if (input.keyword) query.set("keyword", input.keyword);
  if (input.categoryId) query.set("categoryId", input.categoryId);
  if (input.secondaryCategoryId) query.set("secondaryCategoryId", input.secondaryCategoryId);
  if (input.limit) query.set("limit", String(input.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/customer/v2/catalog${suffix}`, "GET");
}

export function getShopHome(lat = "", lng = "") {
  if (USE_MOCK_API) return callMockApi("getShopHome", mockApi.getShopHome, lat, lng);
  return request(`/api/customer/v2/home?_t=${Date.now()}`, "GET");
}

export function getProductZones() {
  return request(`/api/customer/v2/product-zones?_t=${Date.now()}`, "GET");
}

export function getProductZone(zoneId, limit = 200) {
  return request(
    `/api/customer/v2/product-zone?id=${encodeURIComponent(zoneId)}&limit=${encodeURIComponent(limit)}&_t=${Date.now()}`,
    "GET"
  );
}

export function getActivityZone(zoneId, limit = 200) {
  return request(
    `/api/customer/v2/activity-zone?id=${encodeURIComponent(zoneId)}&limit=${encodeURIComponent(limit)}&_t=${Date.now()}`,
    "GET"
  );
}

export async function getProductDetail(skuId, warehouseId = "") {
  if (USE_MOCK_API) return callMockApi("getProductDetail", mockApi.getProductDetail, skuId);
  const input = typeof warehouseId === "object" && warehouseId ? warehouseId : {};
  const query = new URLSearchParams();
  if (input.lat) query.set("lat", String(input.lat));
  if (input.lng) query.set("lng", String(input.lng));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const res = await request(`/api/customer/v2/product/${encodeURIComponent(skuId)}${suffix}`, "GET");
  return {
    ...res,
    item: res.goods || res.item || null
  };
}

export function getProductReviews(skuId, options = {}) {
  const limit = options.limit || 20;
  const offset = options.offset || 0;
  return request(
    `/api/customer/v2/product/${encodeURIComponent(skuId)}/reviews?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`,
    "GET"
  );
}

export function getStoreQualification(storeId) {
  return request(`/api/customer/v2/store/${encodeURIComponent(storeId)}/qualification`, "GET");
}

export function createProductReview(payload) {
  return request("/api/customer/v2/product/review", "POST", payload);
}

export function previewOrder(payload) {
  if (USE_MOCK_API) return callMockApi("previewOrder", mockApi.reserveOrder, payload);
  return request("/api/customer/v2/order/preview", "POST", payload);
}

export function validateOrderCoupons(payload) {
  if (USE_MOCK_API) return Promise.resolve({ ok: true, availableCoupons: [], unavailableCoupons: [], bestCoupon: null });
  return request("/api/customer/v2/order/coupons/validate", "POST", payload);
}

export function reserveOrder(payload) {
  if (USE_MOCK_API) return callMockApi("reserveOrder", mockApi.reserveOrder, payload);
  return request("/api/customer/v2/order/reserve", "POST", payload);
}

export function createOrder(payload) {
  if (USE_MOCK_API) return callMockApi("createOrder", mockApi.createOrder, payload);
  return request("/api/customer/v2/order/create", "POST", payload);
}

export function createDraftOrder(payload) {
  if (USE_MOCK_API) return callMockApi("createDraftOrder", mockApi.createOrder, payload);
  return request("/api/customer/v2/order/draft", "POST", payload);
}

function createClientRequestId(prefix = "order") {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

function normalizeOrderCouponPayload(payload = {}) {
  const couponCode = String(payload.couponCode || "").trim().toUpperCase();
  if (!couponCode || Array.isArray(payload.couponIds) || Array.isArray(payload.orderCouponIds)) {
    return payload;
  }
  return {
    ...payload,
    couponIds: [couponCode]
  };
}

export async function submitReservedOrder(payload = {}) {
  const clientRequestId = payload.clientRequestId || payload.idempotencyKey || createClientRequestId("order");
  const createPayload = normalizeOrderCouponPayload({
    ...payload,
    clientRequestId
  });
  const reserveRes = null;
  const createRes = await createOrder(createPayload);
  return {
    ...createRes,
    reserve: reserveRes,
    reservation: createRes.reservation || null,
    clientRequestId
  };
}

export async function submitReservedOrderLegacy(payload = {}) {
  const clientRequestId = payload.clientRequestId || payload.idempotencyKey || createClientRequestId("reserve");
  const reservePayload = normalizeOrderCouponPayload({
    ...payload,
    clientRequestId
  });
  const reserveRes = await reserveOrder(reservePayload);
  const reservationToken = reserveRes?.reservation?.reservationToken;
  if (!reservationToken) {
    throw new Error("库存预留失败，请稍后重试");
  }
  const createRes = await createOrder({ reservationToken });
  return {
    ...createRes,
    reserve: reserveRes,
    reservation: reserveRes.reservation,
    clientRequestId
  };
}

export function getOrderDetail(orderId) {
  if (USE_MOCK_API) return callMockApi("getOrderDetail", mockApi.getOrderDetail, orderId);
  return request(`/api/customer/v2/order/${encodeURIComponent(orderId)}`, "GET");
}

export function getOrderAddressOptions(orderId) {
  if (USE_MOCK_API) return callMockApi("getOrderAddressOptions", mockApi.getOrderAddressOptions, orderId);
  return request("/api/customer/v2/order/address/options", "POST", { orderId });
}

export function updateOrderAddress(payload) {
  if (USE_MOCK_API) return callMockApi("updateOrderAddress", mockApi.updateOrderAddress, payload);
  return request("/api/customer/v2/order/address/update", "POST", payload);
}

export function listOrderItems(params = {}) {
  if (USE_MOCK_API) return callMockApi("listOrderItems", mockApi.listOrderItems, params);
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/customer/v2/orders${suffix}`, "GET");
}

export function payOrder(orderId, options = {}) {
  if (USE_MOCK_API) return callMockApi("payOrder", mockApi.payOrder, orderId);
  const actor = getActorContext();
  return request("/api/customer/v2/order/pay", "POST", {
    orderId,
    openid: options.openid || actor.operator,
    clientRequestId: options.clientRequestId || createClientRequestId("pay")
  });
}

export function getOrderPaymentStatus(orderId) {
  if (USE_MOCK_API) {
    return Promise.resolve({ ok: true, orderId, orderStatus: "PAID", paymentStatus: "SUCCESS" });
  }
  return request(`/api/customer/v2/order/payment-status?orderId=${encodeURIComponent(orderId)}`, "GET");
}

export function getWechatPaymentParams(orderId) {
  if (USE_MOCK_API) return callMockApi("getWechatPaymentParams", mockApi.getWechatPaymentParams, orderId);
  return Promise.resolve({ ok: false, mode: "backend_pay_only", orderId });
}

export function payOrderByWechatCallback(orderId, transactionId) {
  if (USE_MOCK_API) return callMockApi("payOrderByWechatCallback", mockApi.payOrder, orderId, transactionId);
  return request("/api/payment/wechat/callback/mock", "POST", { orderId, transactionId });
}

export function cancelOrder(orderId, reason = "USER_CANCELLED") {
  if (USE_MOCK_API) return callMockApi("cancelOrder", mockApi.cancelOrder, orderId, reason);
  return request("/api/customer/v2/order/cancel", "POST", { orderId, reason });
}

export function confirmReceipt(orderId) {
  if (USE_MOCK_API) return callMockApi("confirmReceipt", mockApi.noopSuccess, { orderId });
  return request("/api/customer/v2/order/confirm-receipt", "POST", { orderId });
}

export function startOrderFulfilling(orderId) {
  if (USE_MOCK_API) return callMockApi("startOrderFulfilling", mockApi.noopSuccess, { orderId });
  return getOrderDetail(orderId);
}

export function completeOrderFulfilling(orderId) {
  if (USE_MOCK_API) return callMockApi("completeOrderFulfilling", mockApi.noopSuccess, { orderId });
  return confirmReceipt(orderId);
}

export function checkAddress(lat, lng) {
  if (USE_MOCK_API) return callMockApi("checkAddress", mockApi.checkAddress, lat, lng);
  return request("/api/address/check", "POST", { lat, lng });
}

export function listUserAddresses() {
  if (USE_MOCK_API) return callMockApi("listUserAddresses", mockApi.listUserAddresses);
  return request("/api/address/list", "GET");
}

export function upsertUserAddress(payload) {
  if (USE_MOCK_API) return callMockApi("upsertUserAddress", mockApi.upsertUserAddress, payload);
  return request("/api/address/upsert", "POST", payload);
}

export function setDefaultUserAddress(addressId) {
  if (USE_MOCK_API) return callMockApi("setDefaultUserAddress", mockApi.noopSuccess, { addressId });
  return request("/api/address/default", "POST", { addressId });
}

export function deleteUserAddress(addressId) {
  if (USE_MOCK_API) return callMockApi("deleteUserAddress", mockApi.noopSuccess, { addressId });
  return request("/api/address/delete", "POST", { addressId });
}

export function reverseAddress(lat, lng) {
  if (USE_MOCK_API) {
    return reverseAddressByTencentMap(lat, lng).catch((err) => {
      logApiStep("reverseAddress", "tencentMap:fail", err);
      return callMockApi("reverseAddress", mockApi.reverseAddress, lat, lng);
    });
  }
  return request("/api/address/reverse", "POST", { lat, lng }).then((res) => {
    const formattedAddress = normalizeMunicipalityAddress(res?.formattedAddress || "", res?.addressComponent || {});
    const isFallback =
      String(res?.provider || "") === "fallback" ||
      formattedAddress.startsWith("坐标(") ||
      formattedAddress.startsWith("鍧愭爣(");
    if (!isFallback) {
      return {
        ...res,
        formattedAddress
      };
    }
    return reverseAddressByTencentMap(lat, lng).catch((err) => {
      logApiStep("reverseAddress", "tencentMap:fallbackFail", err);
      return res;
    });
  });
}

export function getPermissionPolicy() {
  if (USE_MOCK_API) return callMockApi("getPermissionPolicy", mockApi.getPermissionPolicy);
  return request("/api/meta/permissions", "GET");
}

export function getMemberProfile(params = {}) {
  if (USE_MOCK_API) return callMockApi("getMemberProfile", mockApi.getMemberProfile, params);
  const query = new URLSearchParams();
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/member/profile${suffix}`, "GET");
}

export function getMemberBenefits() {
  if (USE_MOCK_API) return callMockApi("getMemberBenefits", mockApi.getMemberBenefits);
  return request("/api/member/benefits", "GET");
}

export function claimMemberCoupon(couponCode) {
  if (USE_MOCK_API) return callMockApi("claimMemberCoupon", mockApi.claimMemberCoupon, couponCode);
  return request("/api/member/coupon/claim", "POST", { couponCode });
}

export function listMemberCoupons() {
  if (USE_MOCK_API) return callMockApi("listMemberCoupons", mockApi.listMemberCoupons);
  return request("/api/member/coupons", "GET");
}

export function getRealtimeWsUrl() {
  if (USE_MOCK_API) return "";
  return `${getBaseUrl().replace(/^http/, "ws")}/ws`;
}

export function applyAfterSale(payload) {
  if (USE_MOCK_API) return callMockApi("applyAfterSale", mockApi.applyAfterSale, payload);
  return request("/api/aftersale/apply", "POST", payload);
}

export function listAfterSaleTickets(params = {}) {
  if (USE_MOCK_API) return callMockApi("listAfterSaleTickets", mockApi.listAfterSaleTickets, params);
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

export function getAfterSaleTicket(afterSaleId) {
  if (USE_MOCK_API) return callMockApi("getAfterSaleTicket", mockApi.getAfterSaleTicket, afterSaleId);
  return request(`/api/aftersale/${encodeURIComponent(afterSaleId)}`, "GET");
}

export function remindAfterSale(afterSaleId, remark = "用户催促售后处理") {
  if (USE_MOCK_API) return callMockApi("remindAfterSale", mockApi.remindAfterSale, { afterSaleId, remark });
  return request("/api/aftersale/remind", "POST", { afterSaleId, remark });
}

export function reviewAfterSale(payload) {
  if (USE_MOCK_API) return callMockApi("reviewAfterSale", mockApi.noopSuccess, payload);
  return request("/api/aftersale/review", "POST", payload);
}

export function progressAfterSale(payload) {
  if (USE_MOCK_API) return callMockApi("progressAfterSale", mockApi.noopSuccess, payload);
  return request("/api/aftersale/progress", "POST", payload);
}

export function requestAfterSaleRefund(payload) {
  if (USE_MOCK_API) return callMockApi("requestAfterSaleRefund", mockApi.noopSuccess, payload);
  return request("/api/aftersale/refund/request", "POST", payload);
}

export function mockWechatRefundCallback(payload) {
  if (USE_MOCK_API) return callMockApi("mockWechatRefundCallback", mockApi.noopSuccess, payload);
  return request("/api/payment/wechat/refund/callback/mock", "POST", payload);
}

export function startSupportConversation(payload = {}) {
  if (USE_MOCK_API) {
    const content = payload.orderId
      ? `已为您带入订单号：${payload.orderId}，客服会根据订单信息协助处理。`
      : "您好，酒局急送客服为您服务，请描述您遇到的问题。";
    return Promise.resolve({
      ok: true,
      conversation: {
        conversationId: "mock_cs_001",
        source: payload.source || "member",
        orderId: payload.orderId || "",
        skuId: payload.skuId || "",
        status: "OPEN",
        messages: [
          {
            messageId: 1,
            senderRole: "system",
            senderName: "酒局急送",
            content,
            createdAt: Date.now()
          }
        ]
      },
      messages: [
        {
          messageId: 1,
          senderRole: "system",
          senderName: "酒局急送",
          content,
          createdAt: Date.now()
        }
      ]
    });
  }
  return request("/api/support/customer/conversation/start", "POST", payload);
}

export function getSupportConversation(conversationId, limit = 100) {
  if (USE_MOCK_API) return startSupportConversation({});
  return request(`/api/support/customer/conversation/${encodeURIComponent(conversationId)}?limit=${encodeURIComponent(limit)}`, "GET");
}

export function sendSupportMessage(payload = {}) {
  if (USE_MOCK_API) {
    return Promise.resolve({
      ok: true,
      message: {
        messageId: Date.now(),
        conversationId: payload.conversationId || "mock_cs_001",
        senderRole: "customer",
        senderName: "用户",
        content: payload.content || "",
        createdAt: Date.now()
      }
    });
  }
  return request("/api/support/customer/message/send", "POST", payload);
}
