// V2 重构 M2 Round B：实迁 shop 域路由（3 条 / 共 4 条）
// 来源：原 server.js 4104-4148
// 注：/api/shop/home 仍留 server.js（依赖 buildDispatchDecision，dispatch 域 M4 抽离时一并迁移）

import { Router } from "express";
import {
  getShopProduct,
  listShopCategories,
  listShopProducts
} from "../c-end-shop.js";

const router = Router();

router.get("/api/shop/categories", (_req, res) => {
  const categories = listShopCategories();
  return res.json({
    ok: true,
    count: categories.length,
    categories
  });
});

router.get("/api/shop/products", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "").trim();
  if (!warehouseId) {
    return res.status(400).json({ code: "MISSING_WAREHOUSE_ID", message: "缺少 warehouseId" });
  }
  const items = listShopProducts({
    warehouseId,
    categoryId: req.query.categoryId,
    keyword: req.query.keyword,
    includeOffShelf: String(req.query.includeOffShelf || "") === "1",
    limit: req.query.limit
  });
  return res.json({
    ok: true,
    warehouseId,
    count: items.length,
    items
  });
});

router.get("/api/shop/product/:skuId", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "").trim();
  const skuId = String(req.params.skuId || "").trim();
  if (!warehouseId || !skuId) {
    return res.status(400).json({ code: "INVALID_PRODUCT_QUERY", message: "warehouseId、skuId 必填" });
  }
  const goods = getShopProduct({ warehouseId, skuId });
  if (!goods) {
    return res.status(404).json({ code: "PRODUCT_NOT_FOUND", message: "商品不存在或已下架" });
  }
  return res.json({
    ok: true,
    warehouseId,
    goods
  });
});

export default router;
