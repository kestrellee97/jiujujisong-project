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

export function getHealthStatus() {
  return request("/health", "GET");
}

export function matchWarehouse(lat, lng) {
  return request("/api/dispatch/match", "POST", { lat, lng });
}

export function getDispatchCapacityStatus(warehouseId) {
  return request(`/api/dispatch/capacity/status?warehouseId=${encodeURIComponent(String(warehouseId || ""))}`, "GET");
}

export function getCatalog(warehouseId) {
  return request(`/api/catalog?warehouseId=${warehouseId}`, "GET");
}

export function listSpuCatalog(params = {}) {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/catalog/spu${suffix}`, "GET");
}

export function listSkuCatalog(params = {}) {
  const query = new URLSearchParams();
  if (params.warehouseId) {
    query.set("warehouseId", String(params.warehouseId));
  }
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/catalog/skus${suffix}`, "GET");
}

export function upsertSpuCatalog(payload) {
  return request("/api/ops/catalog/spu/upsert", "POST", payload);
}

export function upsertSkuCatalog(payload) {
  return request("/api/ops/catalog/sku/upsert", "POST", payload);
}

export function listInventoryBatches(params = {}) {
  const query = new URLSearchParams();
  if (params.warehouseId) {
    query.set("warehouseId", String(params.warehouseId));
  }
  if (params.skuId) {
    query.set("skuId", String(params.skuId));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/inventory/batches${suffix}`, "GET");
}

export function upsertInventoryBatch(payload) {
  return request("/api/ops/inventory/batch/upsert", "POST", payload);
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

export function getUserCart() {
  return request("/api/cart", "GET");
}

export function setCartAddress(payload) {
  return request("/api/cart/address", "POST", payload);
}

export function addCartItem(payload) {
  return request("/api/cart/item", "POST", payload);
}

export function updateCartItem(payload) {
  return request("/api/cart/item/update", "POST", payload);
}

export function removeCartItem(payload) {
  return request("/api/cart/item/remove", "POST", payload);
}

export function clearCart() {
  return request("/api/cart/clear", "POST");
}

export function createOrderFromCart(payload) {
  return request("/api/trade/order/create-from-cart", "POST", payload);
}

export function getTradeDetail(tradeNo) {
  return request(`/api/trade/${encodeURIComponent(String(tradeNo || ""))}`, "GET");
}

export function listMyTrades(params = {}) {
  const query = new URLSearchParams();
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/trades${suffix}`, "GET");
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

export function listRiders() {
  return request("/api/riders", "GET");
}

export function getDispatchBoard() {
  return request("/api/dispatch/board", "GET");
}

export function getDispatchRiderWorkloads(params = {}) {
  const query = new URLSearchParams();
  if (params.includeInactive) {
    query.set("includeInactive", "1");
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/dispatch/riders/workload${suffix}`, "GET");
}

export function acceptDispatchOrder(payload) {
  return request("/api/dispatch/accept", "POST", payload);
}

export function reassignDispatchOrder(payload) {
  return request("/api/dispatch/reassign", "POST", payload);
}

export function runDispatchTimeoutReassign(payload = {}) {
  return request("/api/dispatch/timeout/reassign/run", "POST", payload);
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

export function getPermissionPolicyAdminView() {
  return request("/api/ops/permissions/policy", "GET");
}

export function updatePermissionPolicy(payload) {
  return request("/api/ops/permissions/policy", "POST", payload);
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

export function getOrderStateMachineConfig() {
  return request("/api/ops/order-state-machine", "GET");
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

export function listCoupons(params = {}) {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/coupons${suffix}`, "GET");
}

export function upsertCoupon(payload) {
  return request("/api/ops/coupons/upsert", "POST", payload);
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

export function listMarketingFullReductionRules(params = {}) {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", String(params.status));
  }
  if (params.city) {
    query.set("city", String(params.city));
  }
  if (params.warehouseId) {
    query.set("warehouseId", String(params.warehouseId));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/marketing/full-reduction/rules${suffix}`, "GET");
}

export function upsertMarketingFullReductionRule(payload) {
  return request("/api/ops/marketing/full-reduction/upsert", "POST", payload);
}

export function listAbExperiments(params = {}) {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", String(params.status));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/marketing/ab/experiments${suffix}`, "GET");
}

export function upsertAbExperiment(payload) {
  return request("/api/ops/marketing/ab/upsert", "POST", payload);
}

export function assignAbExperiment(payload) {
  return request("/api/marketing/ab/assign", "POST", payload);
}

export function getMarketingChannelReport(params = {}) {
  const query = new URLSearchParams();
  if (params.fromDate) {
    query.set("fromDate", String(params.fromDate));
  }
  if (params.toDate) {
    query.set("toDate", String(params.toDate));
  }
  if (params.channelCode) {
    query.set("channelCode", String(params.channelCode));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/marketing/channel/report${suffix}`, "GET");
}

export function getAbExperimentReport(params = {}) {
  const query = new URLSearchParams();
  if (params.experimentId) {
    query.set("experimentId", String(params.experimentId));
  }
  if (params.fromDate) {
    query.set("fromDate", String(params.fromDate));
  }
  if (params.toDate) {
    query.set("toDate", String(params.toDate));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/marketing/ab/report${suffix}`, "GET");
}

export function getNewUserGiftConfig() {
  return request("/api/marketing/new-user/gift/config", "GET");
}

export function updateNewUserGiftConfig(payload) {
  return request("/api/ops/marketing/new-user/gift/config", "POST", payload);
}

export function claimNewUserGift(payload = {}) {
  return request("/api/marketing/new-user/gift/claim", "POST", payload);
}

export function getRiskPolicy() {
  return request("/api/ops/risk/policy", "GET");
}

export function updateRiskPolicy(payload) {
  return request("/api/ops/risk/policy", "POST", payload);
}

export function listRiskUsers(params = {}) {
  const query = new URLSearchParams();
  if (params.label) {
    query.set("label", String(params.label));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/risk/users${suffix}`, "GET");
}

export function upsertRiskUser(payload) {
  return request("/api/ops/risk/user/upsert", "POST", payload);
}

export function listRiskDevices(params = {}) {
  const query = new URLSearchParams();
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/risk/devices${suffix}`, "GET");
}

export function upsertRiskDevice(payload) {
  return request("/api/ops/risk/device/upsert", "POST", payload);
}

export function listCityCompliancePolicies(params = {}) {
  const query = new URLSearchParams();
  if (params.city) {
    query.set("city", String(params.city));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/compliance/city-policies${suffix}`, "GET");
}

export function upsertCityCompliancePolicy(payload) {
  return request("/api/ops/compliance/city-policy/upsert", "POST", payload);
}

export function evaluateRisk(payload) {
  return request("/api/risk/evaluate", "POST", payload);
}

export function listRiskEvaluations(params = {}) {
  const query = new URLSearchParams();
  if (params.allowed !== undefined && params.allowed !== null && String(params.allowed) !== "") {
    query.set("allowed", String(params.allowed));
  }
  if (params.code) {
    query.set("code", String(params.code));
  }
  if (params.userId) {
    query.set("userId", String(params.userId));
  }
  if (params.city) {
    query.set("city", String(params.city));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/ops/risk/evaluations${suffix}`, "GET");
}

export function adjustMemberPoints(payload) {
  return request("/api/ops/member/points/adjust", "POST", payload);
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

export function getAfterSaleDetail(afterSaleId) {
  return request(`/api/aftersale/${afterSaleId}`, "GET");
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

export function runRefundReconcile(payload = {}) {
  return request("/api/ops/refund/reconcile/run", "POST", payload);
}

export function getRefundReconcileDailyReport(date) {
  const suffix = date ? `?date=${encodeURIComponent(date)}` : "";
  return request(`/api/ops/refund/reconcile/report/daily${suffix}`, "GET");
}

export function listFinanceLedger(params = {}) {
  const query = new URLSearchParams();
  if (params.from) {
    query.set("from", String(params.from));
  }
  if (params.to) {
    query.set("to", String(params.to));
  }
  if (params.type) {
    query.set("type", String(params.type));
  }
  if (params.channel) {
    query.set("channel", String(params.channel));
  }
  if (params.orderId) {
    query.set("orderId", String(params.orderId));
  }
  if (params.afterSaleId) {
    query.set("afterSaleId", String(params.afterSaleId));
  }
  if (params.refundId) {
    query.set("refundId", String(params.refundId));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/api/finance/ledger${suffix}`, "GET");
}

export function getFinanceDailyReport(date = "") {
  const suffix = date ? `?date=${encodeURIComponent(date)}` : "";
  return request(`/api/finance/report/daily${suffix}`, "GET");
}

export function getFinanceMonthlyReport(month = "") {
  const suffix = month ? `?month=${encodeURIComponent(month)}` : "";
  return request(`/api/finance/report/monthly${suffix}`, "GET");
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
