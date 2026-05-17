// C 端 miniprogram api.js —— 仅含购物链路 6 页面（index / member-center / order-list /
// order-detail / aftersale / aftersale-list）所需端点。ops/dispatch/risk/marketing-admin
// 端点已剥离到 admin-miniprogram/utils/api.js（M9.1 + M9.2）。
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
const DEFAULT_ROLE = "customer";
const DEFAULT_OPERATOR = "miniapp_customer";
let actorContext = null;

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

function request(url, method, data) {
  const actor = getActorContext();
  if (TRANSPORT_MODE === "cloudContainer" && CLOUD_CONTAINER_CONFIG.enabled) {
    return requestByCloudContainer({ url, method, data, actor }).catch((err) => {
      if (!CLOUD_CONTAINER_CONFIG.preferFallbackHttp) {
        throw err;
      }
      return requestByHttp({ url, method, data, actor });
    });
  }
  return requestByHttp({ url, method, data, actor });
}

function requestByHttp({ url, method, data, actor }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${url}`,
      method,
      data,
      header: {
        "x-role": actor.role,
        "x-operator": actor.operator
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
          return;
        }
        reject(res.data || { message: "请求失败" });
      },
      fail: (err) => reject(err)
    });
  });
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
  if (Number(res.statusCode) >= 200 && Number(res.statusCode) < 300) {
    return res.data;
  }
  throw res.data || { message: "云托管请求失败", statusCode: res.statusCode };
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

export function listOrderItems(params = {}) {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/orders${suffix}`, "GET");
}

export function payOrder(orderId) {
  return request("/api/order/pay", "POST", { orderId });
}

export function payOrderByWechatCallback(orderId, transactionId) {
  return request("/api/payment/wechat/callback/mock", "POST", { orderId, transactionId });
}

export function cancelOrder(orderId, reason = "USER_CANCELLED") {
  return request("/api/order/cancel", "POST", { orderId, reason });
}

export function startOrderFulfilling(orderId) {
  return request("/api/order/fulfill/start", "POST", { orderId });
}

export function completeOrderFulfilling(orderId) {
  return request("/api/order/fulfill/complete", "POST", { orderId });
}

export function checkAddress(lat, lng) {
  return request("/api/address/check", "POST", { lat, lng });
}

export function reverseAddress(lat, lng) {
  return request("/api/address/reverse", "POST", { lat, lng });
}

export function getPermissionPolicy() {
  return request("/api/meta/permissions", "GET");
}

export function getMemberProfile(params = {}) {
  const query = new URLSearchParams();
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/member/profile${suffix}`, "GET");
}

export function getMemberBenefits() {
  return request("/api/member/benefits", "GET");
}

export function claimMemberCoupon(couponCode) {
  return request("/api/member/coupon/claim", "POST", { couponCode });
}

export function listMemberCoupons() {
  return request("/api/member/coupons", "GET");
}

export function getRealtimeWsUrl() {
  return `${BASE_URL.replace(/^http/, "ws")}/ws`;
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

export function mockWechatRefundCallback(payload) {
  return request("/api/payment/wechat/refund/callback/mock", "POST", payload);
}

