import { getStateDb } from "../../repositories/state-store.js";
import { releaseCouponForOrder } from "../coupon/coupon.service.js";
import { getOrder, markOrderStockRestored } from "../order/order.service.js";
import { releaseStockLock } from "../order/reservation.service.js";

const db = getStateDb();

function getNewStoreInventoryRows(order) {
  const warehouseId = String(order?.warehouseId || "").trim();
  const skuIds = Array.isArray(order?.items)
    ? order.items.map((item) => String(item?.skuId || "").trim()).filter(Boolean)
    : [];
  if (!warehouseId || skuIds.length === 0) {
    return [];
  }
  const placeholders = skuIds.map(() => "?").join(", ");
  return db
    .prepare(
      `
      SELECT
        spi.id,
        ps.sku_id,
        spi.stock_qty,
        spi.reserved_qty,
        spi.inventory_status
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      WHERE spi.store_main_info_id = ?
        AND ps.sku_id IN (${placeholders})
    `
    )
    .all(warehouseId, ...skuIds);
}

function buildNewStoreInventoryMap(rows = []) {
  return new Map(rows.map((row) => [String(row.sku_id || ""), row]));
}

function restoreStockForOrderFromNewStore(order) {
  const inventoryMap = buildNewStoreInventoryMap(getNewStoreInventoryRows(order));
  const stmt = db.prepare("UPDATE store_product_inventory SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ?");
  const currentTs = Date.now();
  db.exec("BEGIN");
  try {
    for (const line of order.items || []) {
      const row = inventoryMap.get(String(line.skuId || ""));
      if (!row) continue;
      stmt.run(Number(line.qty || 0), currentTs, row.id);
    }
    db.exec("COMMIT");
  } catch (_error) {
    db.exec("ROLLBACK");
  }
}

function deductStockForOrderFromNewStore(order) {
  const inventoryMap = buildNewStoreInventoryMap(getNewStoreInventoryRows(order));
  for (const line of order.items || []) {
    const row = inventoryMap.get(String(line.skuId || ""));
    const available = Math.max(0, Number(row?.stock_qty || 0) - Number(row?.reserved_qty || 0));
    if (!row || String(row.inventory_status || "OFF").toUpperCase() !== "ON" || available < Number(line.qty || 0)) {
      return {
        ok: false,
        code: "STOCK_CHANGED",
        message: `${line.name} 库存发生变化，请重新下单`
      };
    }
  }
  const stmt = db.prepare("UPDATE store_product_inventory SET stock_qty = stock_qty - ?, updated_at = ? WHERE id = ?");
  const currentTs = Date.now();
  db.exec("BEGIN");
  try {
    for (const line of order.items || []) {
      const row = inventoryMap.get(String(line.skuId || ""));
      stmt.run(Number(line.qty || 0), currentTs, row.id);
    }
    db.exec("COMMIT");
    return { ok: true };
  } catch (error) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      code: "STOCK_DEDUCT_FAILED",
      message: error?.message || "库存扣减失败"
    };
  }
}

function restoreStockForOrder(order) {
  if (!order || order.stockRestored || !order.stockDeducted) {
    return;
  }
  restoreStockForOrderFromNewStore(order);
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
  return deductStockForOrderFromNewStore(order);
}

export function restoreStockForDraft({ warehouseId, items = [] }) {
  restoreStockForOrderFromNewStore({ warehouseId, items });
}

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
