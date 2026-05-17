// V2 重构 M3 Round D.2：trade 路由实迁
// 来源：原 server.js L3055-3250（3 条路由：POST /api/trade/order/create-from-cart、
//                                   GET /api/trade/:tradeNo、GET /api/trades）

import { Router } from "express";
import { runWithIdempotency } from "../middlewares/idempotency-wrapper.js";
import { resolveActor } from "../middlewares/auth.js";
import { parseLatLng } from "../utils/lbs.js";
import {
  clearUserCart,
  getUserCart,
  listCheckedCartItems
} from "../services/cart/cart.service.js";
import {
  createTradeRecord,
  getTradeRecord,
  listTradeRecords,
  nextTradeNo,
  splitCartItemsByWarehouse
} from "../services/trade/trade.service.js";
import {
  createOrderByReservationToken,
  getOrder,
  normalizeItems,
  quoteOrderForAssignedWarehouse
} from "../services/order/order.service.js";
import { createReservation } from "../services/order/reservation.service.js";
import { toOrderResponse } from "../services/order/presenter.js";

const router = Router();

router.post("/api/trade/order/create-from-cart", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "trade:create_from_cart",
    handler: async () => {
      const actor = resolveActor(req);
      const userAgeConfirmed = Boolean(req.body?.userAgeConfirmed);
      if (!userAgeConfirmed) {
        return {
          statusCode: 400,
          body: {
            code: "AGE_CONFIRM_REQUIRED",
            message: "请先确认已满 18 周岁"
          }
        };
      }
      const cart = getUserCart(actor.operator);
      const inputItems = Array.isArray(req.body?.items) && req.body.items.length > 0
        ? req.body.items
        : listCheckedCartItems(actor.operator);
      if (!Array.isArray(inputItems) || inputItems.length === 0) {
        return {
          statusCode: 400,
          body: {
            code: "EMPTY_CART",
            message: "购物车为空或未选择商品"
          }
        };
      }
      const selectedAddressText = String(
        req.body?.selectedAddressText || cart?.selectedAddressText || ""
      ).trim();
      const channelCode = String(req.body?.channelCode || cart?.channelCode || "DIRECT");
      const realNameVerified = req.body?.realNameVerified === true || String(req.body?.realNameVerified || "") === "1";
      const deviceFingerprint = String(req.body?.deviceFingerprint || cart?.deviceFingerprint || "").trim();
      const userAge = Number(req.body?.userAge || 0);
      const position = parseLatLng(req.body) ||
        (cart?.selectedCoords &&
        Number.isFinite(Number(cart.selectedCoords.lat)) &&
        Number.isFinite(Number(cart.selectedCoords.lng))
          ? {
              lat: Number(cart.selectedCoords.lat),
              lng: Number(cart.selectedCoords.lng)
            }
          : null);
      if (!position) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_LBS",
            message: "缺少有效下单坐标"
          }
        };
      }

      const split = await splitCartItemsByWarehouse({
        items: inputItems,
        position
      });
      if (!split.ok) {
        return {
          statusCode: 400,
          body: {
            code: split.code,
            message: split.message
          }
        };
      }
      const tradeNo = nextTradeNo();
      const orders = [];
      const reservedTokens = [];
      for (const group of split.groups) {
        const priced = await quoteOrderForAssignedWarehouse({
          warehouseId: group.warehouseId,
          items: group.items,
          position,
          userAgeConfirmed,
          userAge,
          realNameVerified,
          deviceFingerprint,
          selectedAddressText,
          channelCode,
          userId: actor.operator
        });
        if (!priced.ok) {
          return {
            statusCode: priced.httpStatus,
            body: priced.error
          };
        }
        const reservation = createReservation({
          warehouseId: priced.payload.warehouse.id,
          items: priced.payload.pricedItems,
          summary: priced.payload.summary,
          position,
          selectedAddressText
        });
        reservedTokens.push(reservation.token);
      }
      for (let i = 0; i < reservedTokens.length; i += 1) {
        const token = reservedTokens[i];
        const created = await createOrderByReservationToken({
          actor,
          reservationToken: token,
          orderExt: {
            parentTradeNo: tradeNo,
            splitIndex: i + 1
          }
        });
        if (!created.ok) {
          return {
            statusCode: created.httpStatus,
            body: {
              ...created.body,
              tradeNo,
              partialOrderIds: orders.map((item) => item.orderId)
            }
          };
        }
        orders.push(created.order);
      }
      const summary = orders.reduce(
        (acc, item) => {
          acc.goodsAmount += Number(item.summary?.goodsAmount || 0);
          acc.deliveryFee += Number(item.summary?.deliveryFee || 0);
          acc.discountAmount += Number(item.summary?.discountAmount || 0);
          acc.totalAmount += Number(item.summary?.totalAmount || 0);
          return acc;
        },
        {
          goodsAmount: 0,
          deliveryFee: 0,
          discountAmount: 0,
          totalAmount: 0
        }
      );
      createTradeRecord({
        tradeNo,
        userId: actor.operator,
        status: "CREATED",
        splitType: orders.length > 1 ? "MULTI_WAREHOUSE" : "SINGLE",
        selectedAddressText,
        position,
        items: normalizeItems(inputItems),
        childOrderIds: orders.map((item) => item.orderId),
        summary: {
          ...summary,
          orderCount: orders.length
        }
      });
      if (req.body?.clearCartAfterCreate !== false) {
        clearUserCart(actor.operator);
      }
      return {
        statusCode: 200,
        body: {
          ok: true,
          tradeNo,
          splitType: orders.length > 1 ? "MULTI_WAREHOUSE" : "SINGLE",
          orders: orders.map(toOrderResponse),
          summary: {
            ...summary,
            orderCount: orders.length
          }
        }
      };
    }
  })
);

router.get("/api/trade/:tradeNo", (req, res) => {
  const tradeNo = String(req.params.tradeNo || "");
  const trade = getTradeRecord(tradeNo);
  if (!trade) {
    return res.status(404).json({
      code: "TRADE_NOT_FOUND",
      message: "交易单不存在"
    });
  }
  const orders = (trade.childOrderIds || []).map((orderId) => getOrder(orderId)).filter(Boolean);
  return res.json({
    ok: true,
    trade,
    orders: orders.map(toOrderResponse)
  });
});

router.get("/api/trades", (req, res) => {
  const actor = resolveActor(req);
  const limit = Number(req.query.limit || 50);
  const list = listTradeRecords({ userId: actor.operator, limit });
  return res.json({
    ok: true,
    count: list.length,
    trades: list
  });
});

export default router;
