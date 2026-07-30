import { Router } from "express";
import { runWithIdempotency } from "../middlewares/idempotency-wrapper.js";
import { resolveActor } from "../middlewares/auth.js";
import { parseLatLng } from "../utils/lbs.js";
import { listUserAddresses } from "../services/address/address.service.js";
import { getOrder, listOrders } from "../services/order/order.service.js";
import { toOrderResponse } from "../services/order/presenter.js";
import {
  buildCustomerHome,
  createDraftOrderV2,
  getCustomerProductDetail,
  listCustomerProducts,
  listDraftOrderAddressOptionsV2,
  quoteCustomerOrderV2,
  reserveCustomerOrderV2,
  updateDraftOrderAddressV2
} from "../services/customer/customer-v2.service.js";
import { createOrderByReservationToken } from "../services/order/order.service.js";
import { cancelOrder, markOrderPaid } from "../services/order/state-machine.service.js";
import {
  ensureStockDeductedBeforePay,
  settleInventoryForCancelledOrder
} from "../services/inventory/stock-settle.service.js";
import { broadcastOrderUpdate } from "../services/order/presenter.js";
import {
  recordPaidChannelEvent,
  recordPaymentFinanceLedger
} from "../services/payment/payment-ledger.service.js";
import { logWarn } from "../utils/logger.js";

const router = Router();

function canAccessCustomerOrder(req, order) {
  const actor = resolveActor(req);
  if (actor.role !== "customer") return true;
  return String(order?.customerId || "").trim() === String(actor.operator || "").trim();
}

router.get("/api/customer/v2/home", (_req, res) => {
  return res.json(buildCustomerHome());
});

router.get("/api/customer/v2/catalog", (req, res) => {
  const items = listCustomerProducts({
    keyword: req.query.keyword,
    categoryId: req.query.categoryId,
    limit: req.query.limit
  });
  return res.json({
    ok: true,
    warehouseId: "",
    items,
    count: items.length
  });
});

router.get("/api/customer/v2/product/:skuId", (req, res) => {
  const skuId = String(req.params.skuId || "").trim();
  if (!skuId) {
    return res.status(400).json({ code: "INVALID_PRODUCT_QUERY", message: "skuId 必填" });
  }
  const detail = getCustomerProductDetail(skuId);
  if (!detail) {
    return res.status(404).json({ code: "PRODUCT_NOT_FOUND", message: "商品不存在或已下架" });
  }
  return res.json({
    ok: true,
    warehouseId: "",
    goods: detail.goods,
    item: detail.goods,
    detail: detail.detail,
    recommendations: detail.recommendations
  });
});

router.post("/api/customer/v2/order/draft", (req, res) => {
  const actor = resolveActor(req);
  const created = createDraftOrderV2({
    actor,
    items: req.body?.items,
    couponCode: req.body?.couponCode
  });
  if (!created.ok) {
    return res.status(created.httpStatus || 400).json(created.body || { code: created.code, message: created.message });
  }
  return res.json({
    ok: true,
    order: toOrderResponse(created.order)
  });
});

router.post("/api/customer/v2/order/preview", async (req, res) => {
  const position = parseLatLng(req.body);
  const result = await quoteCustomerOrderV2({
    items: req.body?.items,
    selectedAddressText: req.body?.selectedAddressText,
    lat: position?.lat,
    lng: position?.lng
  });
  if (!result.ok) {
    return res.status(result.httpStatus || 400).json(result.error);
  }
  return res.json({
    ok: true,
    warehouse: result.payload.warehouse,
    warehouseSwitched: Boolean(result.payload.warehouseSwitched),
    requestedWarehouseId: result.payload.requestedWarehouseId,
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

router.post("/api/customer/v2/order/reserve", async (req, res) => {
  const position = parseLatLng(req.body);
  const result = await reserveCustomerOrderV2({
    items: req.body?.items,
    selectedAddressText: req.body?.selectedAddressText,
    lat: position?.lat,
    lng: position?.lng
  });
  if (!result.ok) {
    return res.status(result.httpStatus || 400).json(result.error);
  }
  return res.json({
    ok: true,
    warehouse: result.payload.warehouse,
    warehouseSwitched: Boolean(result.payload.warehouseSwitched),
    requestedWarehouseId: result.payload.requestedWarehouseId,
    reservation: result.payload.reservation,
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

router.post("/api/customer/v2/order/create", async (req, res) => {
  const actor = resolveActor(req);
  const created = await createOrderByReservationToken({
    actor,
    reservationToken: String(req.body?.reservationToken || "")
  });
  if (!created.ok) {
    return res.status(created.httpStatus || 400).json(created.body);
  }
  return res.json(created.body);
});

router.get("/api/customer/v2/order/:orderId", (req, res) => {
  const orderId = String(req.params.orderId || "");
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  if (!canAccessCustomerOrder(req, order)) {
    return res.status(403).json({ code: "ORDER_FORBIDDEN", message: "无权查看该订单" });
  }
  return res.json({ ok: true, order: toOrderResponse(order) });
});

router.get("/api/customer/v2/orders", (req, res) => {
  const actor = resolveActor(req);
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 50);
  const orders = listOrders({
    status,
    limit,
    customerId: actor.role === "customer" ? actor.operator : ""
  }).map(toOrderResponse);
  return res.json({ ok: true, orders, count: orders.length });
});

router.post("/api/customer/v2/order/cancel", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "customer-v2:order:cancel",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
        };
      }
      const order = getOrder(orderId);
      if (!order) {
        return {
          statusCode: 404,
          body: { code: "ORDER_NOT_FOUND", message: "订单不存在" }
        };
      }
      if (!canAccessCustomerOrder(req, order)) {
        return {
          statusCode: 403,
          body: { code: "ORDER_FORBIDDEN", message: "无权取消该订单" }
        };
      }
      const reason = String(req.body?.reason || "USER_CANCELLED");
      const result = cancelOrder(orderId, reason);
      if (!result.ok) {
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }
      settleInventoryForCancelledOrder(result.order);
      broadcastOrderUpdate(result.order, "order_cancelled");
      return {
        statusCode: 200,
        body: { ok: true, order: toOrderResponse(result.order) }
      };
    }
  })
);

router.post("/api/customer/v2/order/pay", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "customer-v2:order:pay",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
        };
      }
      const order = getOrder(orderId);
      if (!order) {
        return {
          statusCode: 404,
          body: { code: "ORDER_NOT_FOUND", message: "订单不存在" }
        };
      }
      if (!canAccessCustomerOrder(req, order)) {
        return {
          statusCode: 403,
          body: { code: "ORDER_FORBIDDEN", message: "无权支付该订单" }
        };
      }

      const deductCheck = ensureStockDeductedBeforePay(orderId);
      if (!deductCheck.ok) {
        if (deductCheck.code === "PAYMENT_EXPIRED") {
          const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
          if (cancelResult.ok) {
            settleInventoryForCancelledOrder(cancelResult.order);
            broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
          }
        }
        return {
          statusCode: deductCheck.httpStatus,
          body: {
            code: deductCheck.code,
            message: deductCheck.message
          }
        };
      }

      const result = markOrderPaid(orderId);
      if (!result.ok) {
        if (result.code === "PAYMENT_EXPIRED") {
          const cancelResult = cancelOrder(orderId, "PAYMENT_TIMEOUT");
          if (cancelResult.ok) {
            settleInventoryForCancelledOrder(cancelResult.order);
            broadcastOrderUpdate(cancelResult.order, "payment_timeout_cancelled");
          }
        }
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }
      const ledger = recordPaymentFinanceLedger({
        order: result.order,
        transactionId: `manual_${result.order.orderId}`,
        source: "customer_v2_order_pay_api"
      });
      if (!ledger.ok) {
        logWarn("finance.payment_ledger_failed", {
          traceId: String(req.traceId || ""),
          orderId,
          transactionId: `manual_${result.order.orderId}`,
          code: ledger.code
        });
      }
      recordPaidChannelEvent(result.order, {
        source: "customer_v2_order_pay_api",
        traceId: String(req.traceId || ""),
        transactionId: `manual_${result.order.orderId}`
      });
      broadcastOrderUpdate(result.order, "order_paid");
      return {
        statusCode: 200,
        body: { ok: true, order: toOrderResponse(result.order) }
      };
    }
  })
);

router.post("/api/customer/v2/order/address/options", async (req, res) => {
  const actor = resolveActor(req);
  const orderId = String(req.body?.orderId || "");
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  if (!canAccessCustomerOrder(req, order)) {
    return res.status(403).json({ code: "ORDER_FORBIDDEN", message: "无权查看该订单" });
  }
  const addresses = listUserAddresses(actor.operator);
  const result = await listDraftOrderAddressOptionsV2({ orderId, addresses });
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

router.post("/api/customer/v2/order/address/update", async (req, res) => {
  const order = getOrder(String(req.body?.orderId || ""));
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  if (!canAccessCustomerOrder(req, order)) {
    return res.status(403).json({ code: "ORDER_FORBIDDEN", message: "无权修改该订单" });
  }
  const result = await updateDraftOrderAddressV2({
    orderId: req.body?.orderId,
    selectedAddressText: req.body?.selectedAddressText,
    lat: req.body?.lat,
    lng: req.body?.lng
  });
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message,
      stockAdjustments: result.stockAdjustments || [],
      adjustedItems: result.adjustedItems || []
    });
  }
  return res.json({
    ok: true,
    order: toOrderResponse(result.order),
    warehouseSwitched: Boolean(result.warehouseSwitched),
    stockAdjusted: Boolean(result.stockAdjusted),
    stockAdjustments: result.stockAdjustments || []
  });
});

export default router;
