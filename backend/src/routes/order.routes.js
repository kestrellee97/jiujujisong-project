// V2 重构 M3 Round D.3a-2：10 个 order 路由实迁
// 从 server.js 搬入；逐字复制，handler 体不改业务行为。
// 涉及路径：
//   POST /api/order/preview        预检 + 价格校验，不预占库存
//   POST /api/order/reserve        预检 + 预占库存（reservation token）
//   POST /api/order/create         走幂等包装：reservation -> 订单
//   POST /api/order/cancel         走幂等包装：取消订单 + 释库存 + ws 广播
//   GET  /api/order/:orderId       订单详情
//   GET  /api/orders               订单列表（按 status/limit 过滤）
//   POST /api/order/pay            走幂等包装：扣库存校验 -> markPaid -> 财务 ledger -> ws 广播
//   POST /api/order/fulfill/start  markFulfilling + ws 广播
//   POST /api/order/fulfill/complete markCompleted + 会员积分 + ws 广播
//   POST /api/order/expire/run     批量过期清理（手动触发，配合 sweeper）

import { Router } from "express";

import { runWithIdempotency } from "../middlewares/idempotency-wrapper.js";
import { resolveActor } from "../middlewares/auth.js";
import { parseLatLng } from "../utils/lbs.js";
import { logWarn } from "../utils/logger.js";
import {
  createOrderByReservationToken,
  getOrder,
  listOrders,
  validateAndPriceOrder
} from "../services/order/order.service.js";
import {
  cancelOrder,
  markOrderCompleted,
  markOrderFulfilling,
  markOrderPaid,
  runOrderTimeoutSweep
} from "../services/order/state-machine.service.js";
import { issueMemberRewardForCompletedOrder } from "../services/order/fulfillment.service.js";
import { createReservation } from "../services/order/reservation.service.js";
import { broadcastOrderUpdate, toOrderResponse } from "../services/order/presenter.js";
import {
  ensureStockDeductedBeforePay,
  settleInventoryForCancelledOrder
} from "../services/inventory/stock-settle.service.js";
import {
  recordPaidChannelEvent,
  recordPaymentFinanceLedger
} from "../services/payment/payment-ledger.service.js";

const router = Router();

router.post("/api/order/preview", async (req, res) => {
  const {
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    selectedAddressText,
    couponCode,
    channelCode
  } = req.body || {};
  const position = parseLatLng(req.body);
  const actor = resolveActor(req);

  const result = await validateAndPriceOrder({
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    position,
    selectedAddressText,
    couponCode,
    channelCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(result.httpStatus).json(result.error);
  }

  return res.json({
    ok: true,
    warehouse: {
      id: result.payload.warehouse.id,
      name: result.payload.warehouse.name,
      city: result.payload.warehouse.city,
      businessHours: result.payload.warehouse.businessHours
    },
    warehouseSwitched: result.payload.warehouseSwitched,
    requestedWarehouseId: result.payload.requestedWarehouseId,
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

router.post("/api/order/reserve", async (req, res) => {
  const {
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    selectedAddressText,
    couponCode,
    channelCode
  } = req.body || {};
  const position = parseLatLng(req.body);
  const actor = resolveActor(req);

  const result = await validateAndPriceOrder({
    warehouseId,
    items,
    userAgeConfirmed,
    userAge,
    realNameVerified,
    deviceFingerprint,
    position,
    selectedAddressText,
    couponCode,
    channelCode,
    userId: actor.operator
  });
  if (!result.ok) {
    return res.status(result.httpStatus).json(result.error);
  }

  const reservation = createReservation({
    warehouseId: result.payload.warehouse.id,
    items: result.payload.pricedItems,
    summary: result.payload.summary,
    position,
    selectedAddressText
  });

  return res.json({
    ok: true,
    warehouse: {
      id: result.payload.warehouse.id,
      name: result.payload.warehouse.name,
      city: result.payload.warehouse.city,
      businessHours: result.payload.warehouse.businessHours
    },
    warehouseSwitched: result.payload.warehouseSwitched,
    requestedWarehouseId: result.payload.requestedWarehouseId,
    reservation: {
      token: reservation.token,
      expiresAt: reservation.expiresAt,
      ttlSeconds: Math.floor((reservation.expiresAt - Date.now()) / 1000)
    },
    items: result.payload.pricedItems,
    summary: result.payload.summary
  });
});

router.post("/api/order/create", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:create",
    handler: async () => {
      const actor = resolveActor(req);
      const reservationToken = String(req.body?.reservationToken || "");
      const created = await createOrderByReservationToken({
        actor,
        reservationToken
      });
      if (!created.ok) {
        return {
          statusCode: created.httpStatus,
          body: created.body
        };
      }
      return {
        statusCode: created.httpStatus,
        body: created.body
      };
    }
  })
);

router.post("/api/order/cancel", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:cancel",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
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

router.get("/api/order/:orderId", (req, res) => {
  const orderId = String(req.params.orderId || "");
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  return res.json({ ok: true, order: toOrderResponse(order) });
});

router.get("/api/orders", (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 50);
  const orders = listOrders({ status, limit }).map(toOrderResponse);
  return res.json({ ok: true, orders, count: orders.length });
});

router.post("/api/order/pay", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "order:pay",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      if (!orderId) {
        return {
          statusCode: 400,
          body: { code: "MISSING_ORDER_ID", message: "缺少 orderId" }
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
        source: "order_pay_api"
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
        source: "order_pay_api",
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

router.post("/api/order/fulfill/start", (req, res) => {
  const orderId = String(req.body?.orderId || "");
  if (!orderId) {
    return res.status(400).json({ code: "MISSING_ORDER_ID", message: "缺少 orderId" });
  }
  const result = markOrderFulfilling(orderId);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  broadcastOrderUpdate(result.order, "order_fulfilling");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

router.post("/api/order/fulfill/complete", (req, res) => {
  const actor = resolveActor(req);
  const orderId = String(req.body?.orderId || "");
  if (!orderId) {
    return res.status(400).json({ code: "MISSING_ORDER_ID", message: "缺少 orderId" });
  }
  const result = markOrderCompleted(orderId);
  if (!result.ok) {
    return res.status(result.code === "ORDER_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  const reward = issueMemberRewardForCompletedOrder(result.order, actor.operator);
  if (reward.rewarded) {
    result.order = reward.order;
  } else if (!reward.idempotent && reward.reason !== "NO_CUSTOMER" && reward.reason !== "ZERO_POINTS") {
    logWarn("member.reward_issue_failed", {
      traceId: String(req.traceId || ""),
      orderId,
      reason: reward.reason
    });
  }
  broadcastOrderUpdate(result.order, "order_completed");
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

router.post("/api/order/expire/run", (_req, res) => {
  const expired = runOrderTimeoutSweep();
  return res.json({
    ok: true,
    expiredOrderIds: expired.map((order) => order.orderId),
    count: expired.length
  });
});

export default router;
