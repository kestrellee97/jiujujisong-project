// V2 重构 M2 Round B + M4.4：实迁 shop 域路由（4 条 / 共 4 条）
// M2 Round B 实迁了 3 条（categories / products / product/:skuId）；
// M4.4 补上 /api/shop/home（M2 时依赖 buildDispatchDecision 暂留 server.js，
// M4.1 抽 services/warehouse/warehouse.service.js 后解除阻塞）

import { Router } from "express";
import { parseLatLng } from "../utils/lbs.js";
import {
  buildShopHome,
  getShopProduct,
  listShopCategories,
  listShopProducts
} from "../services/shop/shop.service.js";
import { buildDispatchDecision } from "../services/warehouse/warehouse.service.js";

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


router.get("/api/shop/home", async (req, res) => {
  const position = parseLatLng(req.query);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }
  const decision = await buildDispatchDecision(position.lat, position.lng);
  if (!decision?.serviceable || !decision?.warehouse?.id) {
    return res.json({
      ...buildShopHome({ serviceable: false }),
      ...decision
    });
  }
  return res.json({
    ...buildShopHome({
      serviceable: true,
      warehouseId: decision.warehouse.id,
      warehouse: decision.warehouse
    }),
    warehouseSwitched: false
  });
});

export default router;
