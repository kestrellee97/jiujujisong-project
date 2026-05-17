// V2 重构 M3 Round D.1 / D.2：inventory 域临时占位
// 用途：库存增减/释放操作（settle cancel / deduct on create / restore on draft revoke）
//
// 来源（逐字搬迁，业务规则零变化）：
//   - server.js L1126-1138 restoreStockForOrder（private，仅 settleInventoryForCancelledOrder 调用）（D.1）
//   - server.js L1150-1159 settleInventoryForCancelledOrder（D.1）
//   - server.js L1104-1124 deductStockForOrder（D.2，因 createOrderByReservationToken 搬到 order.service 拖带）
//   - server.js L1140-1148 restoreStockForDraft（D.2，同上）
//
// M3 临时占位，M5/M6 inventory 域深化时在本 service 内重组。

import { catalogByWarehouse } from "../warehouse/data.service.js";
import { releaseCouponForOrder } from "../coupon/coupon.service.js";
import { getOrder, markOrderStockRestored } from "../order/order.service.js";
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

export function deductStockForOrder(order) {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return { ok: false, code: "INVALID_ORDER_ITEMS", message: "订单商品无效" };
  }
  const warehouseItems = catalogByWarehouse[order.warehouseId] || [];
  for (const line of order.items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (!sku || sku.stock < line.qty) {
      return {
        ok: false,
        code: "STOCK_CHANGED",
        message: `${line.name} 库存发生变化，请重新下单`
      };
    }
  }
  for (const line of order.items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    sku.stock -= line.qty;
  }
  return { ok: true };
}

export function restoreStockForDraft({ warehouseId, items = [] }) {
  const warehouseItems = catalogByWarehouse[String(warehouseId || "")] || [];
  for (const line of items) {
    const sku = warehouseItems.find((item) => item.skuId === line.skuId);
    if (sku) {
      sku.stock += Number(line.qty || 0);
    }
  }
}

// V2 重构 M3 Round D.3a：支付前懒扣库存检查（STOCK_DEDUCT_POLICY=PAY 时）
// 来源：server.js L1022-1050 ensureStockDeductedBeforePay（逐字搬迁）
// 调用方：/api/order/pay（D.3a-2 搬走）+ handleWechatPaymentCallback（D.4 territory，import 即可）
export function ensureStockDeductedBeforePay(orderId) {
  const order = getOrder(orderId);
  if (!order) {
    return { ok: false, httpStatus: 404, code: "ORDER_NOT_FOUND", message: "订单不存在" };
  }
  if (order.status !== "PENDING_PAYMENT") {
    return { ok: true };
  }
  if (order.stockDeductPolicy !== "PAY" || order.stockDeducted) {
    return { ok: true };
  }
  if (order.payExpireAt <= Date.now()) {
    return { ok: false, httpStatus: 400, code: "PAYMENT_EXPIRED", message: "支付超时，请重新下单" };
  }

  const deductResult = deductStockForOrder(order);
  if (!deductResult.ok) {
    return {
      ok: false,
      httpStatus: 409,
      code: deductResult.code,
      message: deductResult.message
    };
  }
  order.stockDeducted = true;
  order.stockDeductedAt = Date.now();
  releaseStockLock(orderId);
  return { ok: true };
}
