// V2 重构 M7.3：6 个 cart 路由实迁（M2-M6 一直未碰，M7 一并清完）
//   GET  /api/cart                  getUserCart + enrichCartForShop
//   POST /api/cart/address          setUserCartAddress
//   POST /api/cart/item             addUserCartItem
//   POST /api/cart/item/update      updateUserCartItem
//   POST /api/cart/item/remove      removeUserCartItem
//   POST /api/cart/clear            clearUserCart

import { Router } from "express";

import { resolveActor } from "../middlewares/auth.js";
import {
  addUserCartItem,
  clearUserCart,
  getUserCart,
  removeUserCartItem,
  setUserCartAddress,
  updateUserCartItem
} from "../services/cart/cart.service.js";
import { enrichCartForShop } from "../services/shop/shop.service.js";

const router = Router();

router.get("/api/cart", (req, res) => {
  const actor = resolveActor(req);
  const cart = getUserCart(actor.operator);
  return res.json({
    ok: true,
    cart: enrichCartForShop(cart, {
      warehouseId: req.query.warehouseId
    })
  });
});

router.post("/api/cart/address", (req, res) => {
  const actor = resolveActor(req);
  const result = setUserCartAddress(actor.operator, {
    selectedAddressText: req.body?.selectedAddressText,
    selectedCoords: req.body?.selectedCoords
  });
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

router.post("/api/cart/item", (req, res) => {
  const actor = resolveActor(req);
  const result = addUserCartItem(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

router.post("/api/cart/item/update", (req, res) => {
  const actor = resolveActor(req);
  const result = updateUserCartItem(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

router.post("/api/cart/item/remove", (req, res) => {
  const actor = resolveActor(req);
  const result = removeUserCartItem(actor.operator, req.body?.skuId);
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});

router.post("/api/cart/clear", (req, res) => {
  const actor = resolveActor(req);
  const result = clearUserCart(actor.operator);
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ...result,
    cart: enrichCartForShop(result.cart, {
      warehouseId: req.body?.warehouseId
    })
  });
});


export default router;
