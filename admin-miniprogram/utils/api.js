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
const DEFAULT_ROLE = "ops";
const DEFAULT_OPERATOR = "miniapp_admin_ops";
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

export function getDispatchBoard() {
  return request("/api/dispatch/board", "GET");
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
