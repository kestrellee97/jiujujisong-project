// V2 重构 M3 Round D.1：inventory 域临时占位
// 用途：cancel 链路上的库存释放/还原操作，供 server.js 多个 route handler + state-machine.service.js
// 的 runOrderTimeoutSweep（D.1 commit 2 才搬过去）共同复用。
//
// 来源（逐字搬迁，业务规则零变化）：
//   - server.js L1126-1138 restoreStockForOrder（private，仅 settleInventoryForCancelledOrder 调用）
//   - server.js L1150-1159 settleInventoryForCancelledOrder
//
// 本轮不含（留 D.2/D.3 路由实迁拖）：
//   - deductStockForOrder（server.js，2 调用方 in createOrderByReservationToken / 支付链路）
//   - restoreStockForDraft（server.js，1 调用方 in createOrderByReservationToken）
//
// M3 临时占位，M5/M6 inventory 域深化时在本 service 内重组。

import { catalogByWarehouse } from "../../data.js";
import { releaseCouponForOrder } from "../../coupon.js";
import { markOrderStockRestored } from "../order/order.service.js";
import { releaseStockLock } from "../order/reservation.service.js";

function restoreStockForOrder(order) {
  if (!order || order.stockRestored || !order.stockDeducted) {
    return;
  }
  const warehouseItems = catalogByWarehouse[order.warehouseId] || [];
  for (const line of order.items || []) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (sku) {
      sku.stock += line.qty;
    }
  }
  markOrderStockRestored(order.orderId);
}

export function settleInventoryForCancelledOrder(order) {
  if (!order) {
    return;
  }
  releaseStockLock(order.orderId);
  releaseCouponForOrder(order.orderId, order.cancelReason || "ORDER_CANCELLED");
  if (order.stockDeducted) {
    restoreStockForOrder(order);
  }
}
