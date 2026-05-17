// V2 重构 M1 Round 2：
//   - schema 与 seed 已抽至 bootstrap/{schema,seeds}.js；本文件不再做 DDL/seed 初始化
//   - state-store 已移至 repositories/state-store.js
import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();

const now = () => Date.now();

function toAmount(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return Number(fallback || 0);
  }
  return Number(num.toFixed(2));
}

function toStock(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return Math.max(0, Math.floor(Number(fallback || 0)));
  }
  return Math.max(0, Math.floor(num));
}

// ensureCatalogSchema / ensureSeedData 已移至 bootstrap/{schema,seeds}.js（M1 Round 2）

function loadWarehouses() {
  const rows = db
    .prepare(
      `
      SELECT id, name, city, lat, lng, service_radius_km, business_hours
      FROM warehouses
      ORDER BY id ASC
    `
    )
    .all();
  const points = db
    .prepare(
      `
      SELECT warehouse_id, point_order, lat, lng
      FROM warehouse_service_area_points
      ORDER BY warehouse_id ASC, point_order ASC
    `
    )
    .all();
  const pointMap = new Map();
  for (const row of points) {
    const warehouseId = String(row.warehouse_id || "");
    if (!pointMap.has(warehouseId)) {
      pointMap.set(warehouseId, []);
    }
    pointMap.get(warehouseId).push([Number(row.lat), Number(row.lng)]);
  }
  return rows.map((row) => ({
    id: String(row.id || ""),
    name: String(row.name || ""),
    city: String(row.city || ""),
    lat: Number(row.lat || 0),
    lng: Number(row.lng || 0),
    serviceRadiusKm: Number(row.service_radius_km || 0),
    businessHours: String(row.business_hours || ""),
    serviceAreaPolygon: pointMap.get(String(row.id || "")) || []
  }));
}

function loadCatalogByWarehouse() {
  const rows = db
    .prepare(
      `
      SELECT warehouse_id, sku_id, name, price, stock, abv, status
      FROM warehouse_catalog_items
      ORDER BY warehouse_id ASC, sku_id ASC
    `
    )
    .all();
  const result = {};
  for (const row of rows) {
    const warehouseId = String(row.warehouse_id || "");
    if (!result[warehouseId]) {
      result[warehouseId] = [];
    }
    result[warehouseId].push({
      skuId: String(row.sku_id || ""),
      name: String(row.name || ""),
      price: toAmount(row.price, 0),
      stock: toStock(row.stock, 0),
      abv: String(row.abv || ""),
      status: String(row.status || "ON").toUpperCase()
    });
  }
  return result;
}

function findCatalogItem(warehouseId, skuId) {
  const list = catalogByWarehouse[String(warehouseId || "").trim()] || [];
  return list.find((item) => item.skuId === String(skuId || "").trim()) || null;
}

// ensureCatalogSchema() + ensureSeedData() 调用移除——由 bootstrap/index.js 统一负责
const upsertCatalogItemStmt = db.prepare(`
  INSERT INTO warehouse_catalog_items (
    warehouse_id, sku_id, name, price, stock, abv, status, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (warehouse_id, sku_id) DO UPDATE SET
    name = excluded.name,
    price = excluded.price,
    stock = excluded.stock,
    abv = excluded.abv,
    status = excluded.status,
    updated_at = excluded.updated_at
`);

export const warehouses = loadWarehouses();
export const catalogByWarehouse = loadCatalogByWarehouse();

export function upsertCatalogItem({
  warehouseId = "",
  skuId = "",
  name = "",
  price = 0,
  stock = 0,
  abv = "",
  status = "ON"
} = {}) {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedWarehouseId || !normalizedSkuId) {
    return {
      ok: false,
      code: "INVALID_CATALOG_ITEM",
      message: "warehouseId 和 skuId 不能为空"
    };
  }
  const currentTs = now();
  const normalizedName = String(name || normalizedSkuId).trim();
  const normalizedPrice = toAmount(price, 0);
  const normalizedStock = toStock(stock, 0);
  const normalizedAbv = String(abv || "").trim();
  const normalizedStatus = String(status || "ON")
    .trim()
    .toUpperCase();

  upsertCatalogItemStmt.run(
    normalizedWarehouseId,
    normalizedSkuId,
    normalizedName,
    normalizedPrice,
    normalizedStock,
    normalizedAbv,
    normalizedStatus === "OFF" ? "OFF" : "ON",
    currentTs,
    currentTs
  );

  if (!catalogByWarehouse[normalizedWarehouseId]) {
    catalogByWarehouse[normalizedWarehouseId] = [];
  }
  const local = findCatalogItem(normalizedWarehouseId, normalizedSkuId);
  const next = {
    skuId: normalizedSkuId,
    name: normalizedName,
    price: normalizedPrice,
    stock: normalizedStock,
    abv: normalizedAbv,
    status: normalizedStatus === "OFF" ? "OFF" : "ON"
  };
  if (!local) {
    catalogByWarehouse[normalizedWarehouseId].push(next);
  } else {
    Object.assign(local, next);
  }

  return {
    ok: true,
    item: next
  };
}

export function updateCatalogStock(warehouseId, skuId, stock) {
  const existing = findCatalogItem(warehouseId, skuId);
  return upsertCatalogItem({
    warehouseId,
    skuId,
    stock,
    name: existing?.name || skuId,
    price: existing?.price || 0,
    abv: existing?.abv || "",
    status: existing?.status || "ON"
  });
}
