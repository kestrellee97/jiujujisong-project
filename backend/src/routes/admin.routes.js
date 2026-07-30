import { Router } from "express";
import {
  canAccessWarehouse,
  deleteAccount,
  listAccounts,
  loginAdminAccount,
  requireAdminRole,
  resolveAdminSession,
  upsertAccount
} from "../services/admin/admin-auth.service.js";
import {
  deleteShopBanner,
  deleteShopCategory,
  getShopProductDetailRecord,
  listShopBanners,
  listShopCategories,
  upsertShopBanner,
  upsertShopCategory,
} from "../services/shop/shop.service.js";
import { getWarehouseCatalogItems } from "../services/catalog/catalog.service.js";
import { getOrder, listOrders } from "../services/order/order.service.js";
import { markOrderCompleted, markOrderFulfilling } from "../services/order/state-machine.service.js";
import { acceptDispatch, issueMemberRewardForCompletedOrder, updateDeliveryStage } from "../services/order/fulfillment.service.js";
import { broadcastOrderUpdate, toOrderResponse } from "../services/order/presenter.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import { deleteStore, getStoreById, listStores, upsertStore } from "../services/store/store-admin.service.js";
import {
  deleteGlobalProductDetail,
  listGlobalProductDetails,
  upsertGlobalProductDetail
} from "../services/product/product-admin.service.js";
import {
  deleteStoreInventory,
  getStoreInventoryItem,
  listStoreInventory,
  listStoreInventoryAcrossStores,
  upsertStoreInventory
} from "../services/inventory/store-inventory.service.js";

const router = Router();

function requireSession(allowedRoles = []) {
  return (req, res, next) => {
    const result = requireAdminRole(req, allowedRoles);
    if (!result.ok) {
      return res.status(result.statusCode).json(result.body);
    }
    return next();
  };
}

function parsePolygon(value) {
  if (Array.isArray(value)) return value;
  const text = String(value || "").trim();
  if (!text) return [];
  return text
    .split(";")
    .map((part) => part.split(",").map((num) => Number(num.trim())))
    .filter((point) => point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]));
}

function scopedWarehouseIds(session) {
  if (session.account.role === "admin") {
    return listStores().map((item) => item.id);
  }
  return session.account.warehouseIds;
}

function skuExistsInWarehouse(skuId = "", warehouseId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedSkuId || !normalizedWarehouseId) return false;
  return Boolean(getStoreInventoryItem(normalizedWarehouseId, normalizedSkuId));
}

function canViewSku(session, skuId = "", warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (session.account.role === "admin") {
    return normalizedWarehouseId ? skuExistsInWarehouse(skuId, normalizedWarehouseId) : true;
  }
  return canMaintainSku(session, skuId, normalizedWarehouseId);
}

function canMaintainSku(session, skuId = "", warehouseId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (session.account.role === "admin") {
    return true;
  }
  const warehouseIds = normalizedWarehouseId ? [normalizedWarehouseId] : session.account.warehouseIds;
  return warehouseIds.some((id) =>
    canAccessWarehouse(session, id) &&
    skuExistsInWarehouse(normalizedSkuId, id)
  );
}

function canUpsertProductForWarehouse(session, warehouseId = "") {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (session.account.role === "admin") {
    return true;
  }
  return Boolean(normalizedWarehouseId && canAccessWarehouse(session, normalizedWarehouseId));
}

function pickCatalogValue(nextValue, currentValue, fallback = "") {
  const text = String(nextValue ?? "").trim();
  if (text) return nextValue;
  if (currentValue !== undefined && currentValue !== null && String(currentValue).trim() !== "") {
    return currentValue;
  }
  return fallback;
}

function emptyProductDetailPayload(catalogItem = {}) {
  return {
    skuId: String(catalogItem.skuId || ""),
    merchantCode: String(catalogItem.merchantCode || ""),
    brand: "",
    origin: "",
    shortTitle: String(catalogItem.name || catalogItem.skuId || ""),
    subtitle: "",
    homeImage: "",
    mainImage: "",
    images: [],
    detailImages: [],
    sellingPoints: [],
    serviceTags: [],
    guarantee: "",
    details: [],
    parameters: []
  };
}

function detailWithCatalog(detail = {}, catalogItem = null) {
  if (!catalogItem) return detail;
  return {
    ...detail,
    catalog: catalogItem,
    payload: {
      ...emptyProductDetailPayload(catalogItem),
      ...(detail.payload || {}),
      skuId: detail.skuId || catalogItem.skuId,
      merchantCode: detail.payload?.merchantCode || catalogItem.merchantCode || ""
    }
  };
}

function boolValue(value) {
  if (value === undefined || value === null || value === "") {
    return false;
  }
  if (typeof value === "boolean") {
    return value;
  }
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function normalizeProductMaster(detail = {}, inventoryRows = []) {
  const payload = detail.payload || {};
  const sampleRow = inventoryRows[0] || {};
  const skuId = String(detail.skuId || payload.skuId || sampleRow.skuId || "").trim();
  return {
    skuId,
    status: String(detail.status || payload.status || sampleRow.status || "ON").toUpperCase() === "OFF" ? "OFF" : "ON",
    payload: {
      skuId,
      name: String(payload.name || sampleRow.name || payload.shortTitle || skuId),
      merchantCode: String(payload.merchantCode || sampleRow.merchantCode || ""),
      salePrice: Number(payload.salePrice ?? sampleRow.salePrice ?? sampleRow.price ?? 0),
      originalPrice: Number(payload.originalPrice ?? sampleRow.originalPrice ?? sampleRow.price ?? payload.salePrice ?? 0),
      isFlashSale: payload.isFlashSale ?? sampleRow.isFlashSale ?? false,
      abv: String(payload.abv || sampleRow.abv || ""),
      brand: String(payload.brand || ""),
      origin: String(payload.origin || ""),
      shortTitle: String(payload.shortTitle || payload.name || sampleRow.name || ""),
      subtitle: String(payload.subtitle || ""),
      homeImage: String(payload.homeImage || payload.homeDisplayImage || ""),
      mainImage: String(payload.mainImage || ""),
      images: Array.isArray(payload.images) ? payload.images : [],
      detailImages: Array.isArray(payload.detailImages) ? payload.detailImages : [],
      sellingPoints: Array.isArray(payload.sellingPoints) ? payload.sellingPoints : [],
      serviceTags: Array.isArray(payload.serviceTags) ? payload.serviceTags : [],
      guarantee: String(payload.guarantee || ""),
      details: Array.isArray(payload.details) ? payload.details : [],
      parameters: Array.isArray(payload.parameters) ? payload.parameters : []
    },
    inventorySummary: {
      storeCount: inventoryRows.length,
      storeIds: inventoryRows.map((item) => item.warehouseId)
    }
  };
}

function buildCatalogItemFromMaster({ skuId = "", storeId = "" } = {}) {
  const detail = getShopProductDetailRecord(skuId, { includeOffShelf: true });
  const payload = detail?.payload || {};
  if (!payload || (!payload.name && !payload.shortTitle && !skuId)) {
    return null;
  }
  return {
    warehouseId: String(storeId || "").trim(),
    skuId: String(skuId || payload.skuId || "").trim(),
    name: String(payload.name || payload.shortTitle || skuId).trim(),
    price: payload.salePrice ?? 0,
    salePrice: payload.salePrice ?? 0,
    originalPrice: payload.originalPrice ?? payload.salePrice ?? 0,
    isFlashSale: boolValue(payload.isFlashSale),
    stock: 0,
    abv: String(payload.abv || "").trim(),
    merchantCode: String(payload.merchantCode || "").trim(),
    status: String(detail?.status || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON"
  };
}

function buildCatalogViewItem(inventoryItem = {}, detailRecord = null) {
  const payload = detailRecord?.payload || {};
  return {
    ...inventoryItem,
    name: String(payload.name || payload.shortTitle || inventoryItem.name || inventoryItem.skuId || ""),
    merchantCode: String(payload.merchantCode || inventoryItem.merchantCode || ""),
    salePrice: Number(payload.salePrice ?? inventoryItem.salePrice ?? inventoryItem.price ?? 0),
    price: Number(payload.salePrice ?? inventoryItem.salePrice ?? inventoryItem.price ?? 0),
    originalPrice: Number(
      payload.originalPrice ?? inventoryItem.originalPrice ?? inventoryItem.price ?? payload.salePrice ?? 0
    ),
    isFlashSale: boolValue(payload.isFlashSale ?? inventoryItem.isFlashSale),
    abv: String(payload.abv || inventoryItem.abv || ""),
    homeImage: String(payload.homeImage || payload.homeDisplayImage || ""),
    mainImage: String(payload.mainImage || ""),
    status:
      String(inventoryItem.status || "ON").trim().toUpperCase() === "OFF"
        ? "OFF"
        : String(detailRecord?.status || "ON").trim().toUpperCase() === "OFF"
          ? "OFF"
          : "ON"
  };
}

router.post("/api/admin/auth/login", (req, res) => {
  const result = loginAdminAccount(req.body || {});
  if (!result.ok) {
    return res.status(401).json({ code: result.code, message: result.message });
  }
  return res.json(result);
});

router.get("/api/admin/auth/me", (req, res) => {
  const session = resolveAdminSession(String(req.headers["x-admin-token"] || ""));
  if (!session) {
    return res.status(401).json({ code: "ADMIN_UNAUTHENTICATED", message: "请先登录后台账号" });
  }
  return res.json({ ok: true, account: session.account, expiresAt: session.expiresAt });
});

router.get("/api/admin/accounts", requireSession(["admin"]), (_req, res) => {
  return res.json({ ok: true, accounts: listAccounts() });
});

router.post("/api/admin/accounts/upsert", requireSession(["admin"]), (req, res) => {
  const result = upsertAccount(req.body || {});
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: req.adminSession.account.username,
    role: "admin",
    action: "ADMIN_ACCOUNT_UPSERT",
    targetType: "adminAccount",
    targetId: result.account.accountId,
    result: "SUCCESS",
    after: result.account
  });
  return res.json(result);
});

router.post("/api/admin/accounts/delete", requireSession(["admin"]), (req, res) => {
  const accountId = String(req.body?.accountId || "").trim();
  if (accountId && accountId === req.adminSession.account.accountId) {
    return res.status(400).json({ code: "CANNOT_DELETE_SELF", message: "不能删除当前登录账号" });
  }
  const result = deleteAccount(accountId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: req.adminSession.account.username,
    role: "admin",
    action: "ADMIN_ACCOUNT_DELETE",
    targetType: "adminAccount",
    targetId: accountId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/warehouses", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const allowed = new Set(scopedWarehouseIds(session));
  const warehouses = listStores().filter(
    (item) => session.account.role === "admin" || allowed.has(item.id)
  );
  return res.json({ ok: true, warehouses });
});

router.post("/api/admin/warehouses/upsert", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const payload = req.body || {};
  const warehouseId = String(payload.id || payload.warehouseId || "").trim();
  const existing = getStoreById(warehouseId);
  if (session.account.role !== "admin" && (!existing || !canAccessWarehouse(session, warehouseId))) {
    return res.status(403).json({ code: "WAREHOUSE_FORBIDDEN", message: "只能维护已授权仓库" });
  }
  if (session.account.role !== "admin" && !existing) {
    return res.status(403).json({ code: "MERCHANT_CANNOT_CREATE_WAREHOUSE", message: "商家不能新增仓库" });
  }
  const result = upsertStore({
    id: warehouseId,
    name: payload.name,
    city: payload.city,
    lat: payload.lat,
    lng: payload.lng,
    serviceRadiusKm: payload.serviceRadiusKm,
    businessHours: payload.businessHours,
    serviceAreaPolygon: parsePolygon(payload.serviceAreaPolygon)
  });
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "WAREHOUSE_UPSERT",
    targetType: "warehouse",
    targetId: result.warehouse.id,
    result: "SUCCESS",
    after: result.warehouse
  });
  return res.json(result);
});

router.post("/api/admin/warehouses/delete", requireSession(["admin"]), (req, res) => {
  const warehouseId = String(req.body?.warehouseId || req.body?.id || "").trim();
  const result = deleteStore(warehouseId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: req.adminSession.account.username,
    role: "admin",
    action: "WAREHOUSE_DELETE",
    targetType: "warehouse",
    targetId: warehouseId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/catalog", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const warehouseId = String(req.query.warehouseId || "").trim();
  if (!warehouseId) {
    let items = listStoreInventoryAcrossStores(scopedWarehouseIds(session));
    if (items.length === 0) {
      items = scopedWarehouseIds(session).flatMap((currentWarehouseId) =>
        getWarehouseCatalogItems(currentWarehouseId, { includeOffShelf: true }).map((item) =>
          buildCatalogViewItem(
            {
              warehouseId: currentWarehouseId,
              ...item
            },
            getShopProductDetailRecord(item.skuId, { includeOffShelf: true })
          )
        )
      );
    }
    return res.json({ ok: true, warehouseId: "", items, count: items.length });
  }
  if (!warehouseId || !canAccessWarehouse(session, warehouseId)) {
    return res.status(403).json({ code: "WAREHOUSE_FORBIDDEN", message: "无权查看该店铺库存" });
  }
  let items = listStoreInventory(warehouseId);
  if (items.length === 0) {
    items = getWarehouseCatalogItems(warehouseId, { includeOffShelf: true }).map((item) =>
      buildCatalogViewItem(
        {
          warehouseId,
          ...item
        },
        getShopProductDetailRecord(item.skuId, { includeOffShelf: true })
      )
    );
  }
  return res.json({ ok: true, warehouseId, items, count: items.length });
});

router.post("/api/admin/catalog/upsert", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const payload = req.body || {};
  const warehouseId = String(payload.warehouseId || "").trim();
  if (!warehouseId || !canAccessWarehouse(session, warehouseId)) {
    return res.status(403).json({ code: "WAREHOUSE_FORBIDDEN", message: "无权维护该店铺库存" });
  }
  const skuId = String(payload.skuId || "").trim();
  const existing = null;
  const seed = null;
  if (false) {
    return res.status(400).json({ code: "PRODUCT_NOT_FOUND", message: "请先维护全局商品，再给店铺配置库存" });
  }
  const base = existing || seed;
  const result = upsertStoreInventory({
    warehouseId,
    skuId,
    stock: payload.stock,
    status: payload.status
  });
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  const responseItem = result.item;
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "CATALOG_UPSERT",
    targetType: "catalogItem",
    targetId: `${warehouseId}:${result.item?.skuId || skuId}`,
    result: "SUCCESS",
    after: result.item
  });
  return res.json({ ...result, item: responseItem });
});

router.post("/api/admin/catalog/delete", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const warehouseId = String(req.body?.warehouseId || "").trim();
  const skuId = String(req.body?.skuId || "").trim();
  if (!warehouseId || !canAccessWarehouse(session, warehouseId)) {
    return res.status(403).json({ code: "WAREHOUSE_FORBIDDEN", message: "无权维护该店铺库存" });
  }
  const result = deleteStoreInventory(warehouseId, skuId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "CATALOG_DELETE",
    targetType: "catalogItem",
    targetId: `${warehouseId}:${skuId}`,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/product-details", requireSession(["admin", "merchant"]), (req, res) => {
  const details = listGlobalProductDetails();
  return res.json({ ok: true, details, count: details.length });
});

router.post("/api/admin/product-details/upsert", requireSession(["admin"]), (req, res) => {
  const session = req.adminSession;
  const skuId = String(req.body?.skuId || "").trim();
  const result = upsertGlobalProductDetail(req.body || {});
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "PRODUCT_DETAIL_UPSERT",
    targetType: "productDetail",
    targetId: skuId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.post("/api/admin/product-details/delete", requireSession(["admin"]), (req, res) => {
  const session = req.adminSession;
  const skuId = String(req.body?.skuId || "").trim();
  const result = deleteGlobalProductDetail(skuId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "PRODUCT_DETAIL_DELETE",
    targetType: "productDetail",
    targetId: skuId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/v2/stores", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const allowed = new Set(scopedWarehouseIds(session));
  const stores = listStores().filter((item) => session.account.role === "admin" || allowed.has(item.id));
  return res.json({ ok: true, stores, count: stores.length });
});

router.post("/api/admin/v2/stores/upsert", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const payload = req.body || {};
  const storeId = String(payload.id || payload.storeId || payload.warehouseId || "").trim();
  const existing = getStoreById(storeId);
  if (session.account.role !== "admin" && (!existing || !canAccessWarehouse(session, storeId))) {
    return res.status(403).json({ code: "STORE_FORBIDDEN", message: "无权维护该店铺" });
  }
  if (session.account.role !== "admin" && !existing) {
    return res.status(403).json({ code: "MERCHANT_CANNOT_CREATE_STORE", message: "商家不能新增店铺" });
  }
  const result = upsertStore({
    id: storeId,
    name: payload.name,
    city: payload.city,
    lat: payload.lat,
    lng: payload.lng,
    serviceRadiusKm: payload.serviceRadiusKm,
    businessHours: payload.businessHours,
    serviceAreaPolygon: parsePolygon(payload.serviceAreaPolygon)
  });
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "STORE_V2_UPSERT",
    targetType: "store",
    targetId: result.warehouse?.id || storeId,
    result: "SUCCESS",
    after: result.warehouse
  });
  return res.json({
    ok: true,
    store: result.warehouse,
    warehouse: result.warehouse
  });
});

router.post("/api/admin/v2/stores/delete", requireSession(["admin"]), (req, res) => {
  const storeId = String(req.body?.storeId || req.body?.warehouseId || req.body?.id || "").trim();
  const result = deleteStore(storeId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: req.adminSession.account.username,
    role: "admin",
    action: "STORE_V2_DELETE",
    targetType: "store",
    targetId: storeId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/v2/store-inventory", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const storeId = String(req.query.storeId || req.query.warehouseId || "").trim();
  if (!storeId) {
    const allowedStoreIds = scopedWarehouseIds(session);
    const items = listStoreInventoryAcrossStores(allowedStoreIds);
    return res.json({ ok: true, storeId: "", warehouseId: "", items, count: items.length });
  }
  if (!canAccessWarehouse(session, storeId)) {
    return res.status(403).json({ code: "STORE_FORBIDDEN", message: "无权查看该店铺库存" });
  }
  const items = listStoreInventory(storeId);
  return res.json({ ok: true, storeId, warehouseId: storeId, items, count: items.length });
});

router.post("/api/admin/v2/store-inventory/upsert", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const payload = req.body || {};
  const storeId = String(payload.storeId || payload.warehouseId || "").trim();
  const skuId = String(payload.skuId || "").trim();
  if (!storeId || !canAccessWarehouse(session, storeId)) {
    return res.status(403).json({ code: "STORE_FORBIDDEN", message: "无权维护该店铺库存" });
  }
  const result = upsertStoreInventory({
    storeId,
    skuId,
    stock: payload.stock,
    status: payload.status
  });
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "STORE_INVENTORY_V2_UPSERT",
    targetType: "storeInventory",
    targetId: `${storeId}:${skuId}`,
    result: "SUCCESS",
    after: result.item
  });
  return res.json(result);
});

router.post("/api/admin/v2/store-inventory/delete", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const storeId = String(req.body?.storeId || req.body?.warehouseId || "").trim();
  const skuId = String(req.body?.skuId || "").trim();
  if (!storeId || !canAccessWarehouse(session, storeId)) {
    return res.status(403).json({ code: "STORE_FORBIDDEN", message: "无权维护该店铺库存" });
  }
  const result = deleteStoreInventory(storeId, skuId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "STORE_INVENTORY_V2_DELETE",
    targetType: "storeInventory",
    targetId: `${storeId}:${skuId}`,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/v2/global-products", requireSession(["admin", "merchant"]), (_req, res) => {
  const details = listGlobalProductDetails();
  return res.json({ ok: true, details, count: details.length });
});

router.post("/api/admin/v2/global-products/upsert", requireSession(["admin"]), (req, res) => {
  const session = req.adminSession;
  const skuId = String(req.body?.skuId || "").trim();
  const result = upsertGlobalProductDetail(req.body || {});
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "GLOBAL_PRODUCT_V2_UPSERT",
    targetType: "globalProduct",
    targetId: skuId,
    result: "SUCCESS",
    after: result.detail
  });
  return res.json(result);
});

router.post("/api/admin/v2/global-products/delete", requireSession(["admin"]), (req, res) => {
  const session = req.adminSession;
  const skuId = String(req.body?.skuId || "").trim();
  const result = deleteGlobalProductDetail(skuId);
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: "GLOBAL_PRODUCT_V2_DELETE",
    targetType: "globalProduct",
    targetId: skuId,
    result: "SUCCESS"
  });
  return res.json(result);
});

router.get("/api/admin/categories", requireSession(["admin"]), (_req, res) => {
  const categories = listShopCategories({ includeOffShelf: true });
  return res.json({ ok: true, categories, count: categories.length });
});

router.post("/api/admin/categories/upsert", requireSession(["admin"]), (req, res) => {
  const result = upsertShopCategory(req.body || {});
  if (!result.ok) return res.status(400).json({ code: result.code, message: result.message });
  return res.json(result);
});

router.post("/api/admin/categories/delete", requireSession(["admin"]), (req, res) => {
  const result = deleteShopCategory(req.body?.categoryId || req.body?.id);
  if (!result.ok) return res.status(400).json({ code: result.code, message: result.message });
  return res.json(result);
});

router.get("/api/admin/banners", requireSession(["admin"]), (_req, res) => {
  const banners = listShopBanners({ includeOffShelf: true, limit: 200 });
  return res.json({ ok: true, banners, count: banners.length });
});

router.post("/api/admin/banners/upsert", requireSession(["admin"]), (req, res) => {
  const result = upsertShopBanner(req.body || {});
  if (!result.ok) return res.status(400).json({ code: result.code, message: result.message });
  return res.json(result);
});

router.post("/api/admin/banners/delete", requireSession(["admin"]), (req, res) => {
  const result = deleteShopBanner(req.body?.bannerId || req.body?.id);
  if (!result.ok) return res.status(400).json({ code: result.code, message: result.message });
  return res.json(result);
});

router.get("/api/admin/orders", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const warehouseId = String(req.query.warehouseId || "").trim();
  const allowedIds = new Set(scopedWarehouseIds(session));
  const status = String(req.query.status || "");
  const orders = listOrders({ status, limit: Number(req.query.limit || 200) })
    .filter((order) => {
      if (warehouseId) return order.warehouseId === warehouseId && allowedIds.has(order.warehouseId);
      return session.account.role === "admin" || allowedIds.has(order.warehouseId);
    })
    .map(toOrderResponse);
  return res.json({ ok: true, orders, count: orders.length });
});

router.get("/api/admin/orders/:orderId", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const orderId = String(req.params.orderId || "").trim();
  const order = getOrder(orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  if (!canAccessWarehouse(session, order.warehouseId)) {
    return res.status(403).json({ code: "ORDER_FORBIDDEN", message: "无权查看该店铺订单" });
  }
  return res.json({ ok: true, order: toOrderResponse(order) });
});

router.post("/api/admin/orders/progress", requireSession(["admin", "merchant"]), (req, res) => {
  const session = req.adminSession;
  const orderId = String(req.body?.orderId || "").trim();
  const action = String(req.body?.action || "").trim().toUpperCase();
  const order = listOrders({ limit: 500 }).find((item) => item.orderId === orderId);
  if (!order) {
    return res.status(404).json({ code: "ORDER_NOT_FOUND", message: "订单不存在" });
  }
  if (!canAccessWarehouse(session, order.warehouseId)) {
    return res.status(403).json({ code: "ORDER_FORBIDDEN", message: "无权处理该仓库订单" });
  }
  let result = null;
  if (action === "ACCEPT") {
    result = acceptDispatch(orderId, {
      riderId: `self_${session.account.accountId}`,
      riderName: session.account.displayName || session.account.username
    });
  } else if (action === "START_DELIVERY") {
    result = markOrderFulfilling(orderId);
  } else if (action === "DELIVERED") {
    result = updateDeliveryStage(orderId, "DELIVERED");
    if (result.ok) {
      const reward = issueMemberRewardForCompletedOrder(result.order, session.account.username);
      if (reward.rewarded) result.order = reward.order;
    }
  } else if (action === "COMPLETE") {
    result = markOrderCompleted(orderId);
  } else {
    return res.status(400).json({ code: "INVALID_ORDER_ACTION", message: "不支持的订单操作" });
  }
  if (!result.ok) {
    return res.status(400).json({ code: result.code, message: result.message });
  }
  broadcastOrderUpdate(result.order, `admin_${action.toLowerCase()}`);
  appendAuditLog({
    operator: session.account.username,
    role: session.account.role,
    action: `ADMIN_ORDER_${action}`,
    targetType: "order",
    targetId: orderId,
    result: "SUCCESS",
    after: { status: result.order.status, dispatchStatus: result.order.dispatchStatus }
  });
  return res.json({ ok: true, order: toOrderResponse(result.order) });
});

export default router;
