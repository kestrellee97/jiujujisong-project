// V2 重构 M3 Round C.1：order 域共享 state 单例
// 来源：原 order.js L2-17（createOrderRepository 调用 + beforeExit 钩子）
// 设计：Round C 期间 order.js 与 services/order/*.service.js 共享同一组内存 Map，
//      避免 createOrderRepository 多次调用产生发散的内存索引（同一份 DB 后挂两组 Map）。
//      order.js 整文件在 Round C 结束时删除，到那时所有消费者都已读这里。

import { createOrderRepository } from "../../repositories/order-repository.js";

const {
  reservations,
  orders,
  pendingPaymentLocks,
  afterSales,
  refundReconcileRuns,
  flush: flushOrderStores
} = createOrderRepository();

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
