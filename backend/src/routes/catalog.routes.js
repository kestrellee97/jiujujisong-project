import { Router } from "express";
import {
  listSkuCatalog,
  listSpuCatalog,
  upsertSkuRule,
  upsertSpu
} from "../services/catalog/catalog.service.js";
import { listInventoryBatches, upsertInventoryBatch } from "../services/catalog/inventory.service.js";
import { requireRoles } from "../middlewares/auth.js";

const router = Router();

router.get("/api/catalog", (_req, res) => {
  return res.status(410).json({
    code: "API_DEPRECATED",
    message: "请使用 /api/customer/v2/catalog"
  });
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
      message: "warehouseId 和 skuId 必填"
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

router.post("/api/ops/inventory/batch/upsert", requireRoles(["ops", "warehouse", "admin"]), (req, res) => {
  const result = upsertInventoryBatch(req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

export default router;
