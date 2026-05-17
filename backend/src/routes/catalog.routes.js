// V2 重构 M2 Round C：实迁 catalog 域路由（7 条）
// 来源：原 server.js 4126-4222
// attachAvailableStock 11 行 helper 临时驻留本文件（M3+ catalog service 抽离时迁出）

import { Router } from "express";
import { catalogByWarehouse } from "../services/warehouse/data.service.js";
import { getWarehouseCatalogItems, listSkuCatalog, listSpuCatalog, upsertSkuRule, upsertSpu } from "../services/catalog/catalog.service.js";
import { listInventoryBatches, upsertInventoryBatch } from "../services/catalog/inventory.service.js";;
import { getAvailableStock } from "../services/order/reservation.service.js";
import { requireRoles } from "../middlewares/auth.js";

const router = Router();

// 临时 helper（M3+ 抽至 services/catalog/inventory.service.js）
function attachAvailableStock(warehouseId, rawItems) {
  const enrichedCatalog = getWarehouseCatalogItems(warehouseId, {
    includeOffShelf: true
  });
  const detailBySkuId = new Map(enrichedCatalog.map((item) => [item.skuId, item]));
  return rawItems.map((item) => {
    const availableStock = getAvailableStock(warehouseId, item.skuId, item.stock);
    const detail = detailBySkuId.get(item.skuId) || {};
    return { ...item, ...detail, availableStock };
  });
}

router.get("/api/catalog", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const includeOffShelf = String(req.query.includeOffShelf || "") === "1";
  if (!warehouseId) {
    return res.status(400).json({ code: "MISSING_WAREHOUSE_ID", message: "缺少 warehouseId" });
  }

  const items = catalogByWarehouse[warehouseId];
  if (!items) {
    return res.status(404).json({ code: "WAREHOUSE_NOT_FOUND", message: "仓库不存在" });
  }
  const mergedItems = attachAvailableStock(warehouseId, items).filter((item) =>
    includeOffShelf ? true : String(item.status || "ON") === "ON"
  );
  return res.json({ warehouseId, items: mergedItems });
});

router.get("/api/catalog/spu", (req, res) => {
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 500);
  const spus = listSpuCatalog({ status, limit });
  return res.json({
    ok: true,
    count: spus.length,
    spus
  });
});

router.get("/api/catalog/skus", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const status = String(req.query.status || "");
  const limit = Number(req.query.limit || 500);
  const skus = listSkuCatalog({ warehouseId, status, limit });
  return res.json({
    ok: true,
    count: skus.length,
    skus
  });
});

router.post("/api/ops/catalog/spu/upsert", requireRoles(["admin"]), (req, res) => {
  const result = upsertSpu(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    spu: result.spu
  });
});

router.post("/api/ops/catalog/sku/upsert", requireRoles(["admin"]), (req, res) => {
  const result = upsertSkuRule(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json({
    ok: true,
    sku: result.sku
  });
});

router.get("/api/inventory/batches", (req, res) => {
  const warehouseId = String(req.query.warehouseId || "");
  const skuId = String(req.query.skuId || "");
  if (!warehouseId || !skuId) {
    return res.status(400).json({
      code: "INVALID_BATCH_QUERY",
      message: "warehouseId、skuId 必填"
    });
  }
  const batches = listInventoryBatches({ warehouseId, skuId });
  return res.json({
    ok: true,
    warehouseId,
    skuId,
    count: batches.length,
    batches
  });
});

router.post(
  "/api/ops/inventory/batch/upsert",
  requireRoles(["ops", "warehouse", "admin"]),
  (req, res) => {
    const result = upsertInventoryBatch(req.body || {});
    if (!result.ok) {
      return res.status(400).json({
        code: result.code,
        message: result.message
      });
    }
    return res.json(result);
  }
);

export default router;
