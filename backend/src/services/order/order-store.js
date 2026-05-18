// V2 重构 M3 Round C.1：order 域共享 state 单例
// 来源：原 order.js L2-17（createOrderRepository 调用 + beforeExit 钩子）
// 设计：order.js 与 services/order/*.service.js 共享同一组内存 Map（同一份 DB 后挂两组 Map）。
//
// post-v2 #6：在 orders Map 上叠加二级索引 byWarehouseStatus，避免热路径 O(n) 全表扫描。
//   - 索引 key：`${warehouseId}::${status}` → Set<orderId>
//   - 维护点：orders 这个 Proxy 的 set/delete handler 同步更新索引
//   - 暴露 getOrdersByWarehouseStatus(warehouseId, statuses[]) helper 给 7 处旧扫描调用方迁移

import { createOrderRepository } from "../../repositories/order-repository.js";

const {
  reservations,
  orders: ordersRaw,
  pendingPaymentLocks,
  afterSales,
  refundReconcileRuns,
  flush: flushOrderStores
} = createOrderRepository();

// post-v2 #6：byWarehouseStatus 索引（启动时基于现有 orders 一次性 backfill）
const byWarehouseStatus = new Map();

function indexKey(warehouseId, status) {
  return `${String(warehouseId || "")}::${String(status || "")}`;
}

function indexAdd(order) {
  if (!order) return;
  const key = indexKey(order.warehouseId, order.status);
  let set = byWarehouseStatus.get(key);
  if (!set) {
    set = new Set();
    byWarehouseStatus.set(key, set);
  }
  set.add(String(order.orderId || ""));
}

function indexRemove(order) {
  if (!order) return;
  const key = indexKey(order.warehouseId, order.status);
  const set = byWarehouseStatus.get(key);
  if (!set) return;
  set.delete(String(order.orderId || ""));
  if (set.size === 0) byWarehouseStatus.delete(key);
}

// 启动 backfill
for (const order of ordersRaw.values()) indexAdd(order);

// 二级 Proxy：截 set/delete 同步索引；其余 prop 透传到 ordersRaw（已是 Proxy）
const orders = new Proxy(ordersRaw, {
  get(target, prop, receiver) {
    if (prop === "set") {
      return (mapKey, value) => {
        const existing = target.get(mapKey);
        if (existing) indexRemove(existing);
        const result = target.set(mapKey, value);
        indexAdd(value);
        return result;
      };
    }
    if (prop === "delete") {
      return (mapKey) => {
        const existing = target.get(mapKey);
        const result = target.delete(mapKey);
        if (existing && result) indexRemove(existing);
        return result;
      };
    }
    if (prop === "clear") {
      return () => {
        byWarehouseStatus.clear();
        return target.clear();
      };
    }
    const value = Reflect.get(target, prop, receiver);
    return typeof value === "function" ? value.bind(target) : value;
  }
});

/**
 * post-v2 #6: 索引化查询。
 * @param {string} warehouseId
 * @param {string[]} statuses
 * @returns {Iterable<object>} matching orders
 */
export function getOrdersByWarehouseStatus(warehouseId = "", statuses = []) {
  const wh = String(warehouseId || "");
  const out = [];
  for (const s of statuses) {
    const set = byWarehouseStatus.get(indexKey(wh, s));
    if (!set) continue;
    for (const orderId of set) {
      const order = ordersRaw.get(orderId);
      if (order) out.push(order);
    }
  }
  return out;
}

/** 给 listOrders 等不带 warehouse 过滤的场景：迭代某 status 的全部订单 */
export function getOrdersByStatus(statuses = []) {
  const out = [];
  for (const [key, set] of byWarehouseStatus.entries()) {
    const [, status] = key.split("::");
    if (!statuses.includes(status)) continue;
    for (const orderId of set) {
      const order = ordersRaw.get(orderId);
      if (order) out.push(order);
    }
  }
  return out;
}

process.on("beforeExit", () => {
  flushOrderStores();
});

export {
  reservations,
  orders,
  pendingPaymentLocks,
  afterSales,
  refundReconcileRuns,
  flushOrderStores
};
