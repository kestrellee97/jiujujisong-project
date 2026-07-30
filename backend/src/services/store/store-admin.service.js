import { randomUUID } from "node:crypto";
import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function isValidStoreId(value = "") {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(String(value || "").trim());
}

function isValidBusinessHours(value = "") {
  return /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(String(value || "").trim());
}

function parsePolygonInput(value) {
  if (Array.isArray(value)) {
    return value
      .map((point) => [Number(point?.[0]), Number(point?.[1])])
      .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
  }
  return String(value || "")
    .split(";")
    .map((part) => part.split(",").map((item) => Number(item.trim())))
    .filter((point) => point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]));
}

function loadServiceAreaRows() {
  return db
    .prepare(
      `
      SELECT id, store_main_info_id, is_point_area, service_radius, point_order, lat, lng
      FROM store_service_area
      ORDER BY store_main_info_id ASC, point_order ASC, created_at ASC
    `
    )
    .all();
}

function normalizeStoreRow(row = {}, serviceAreaRows = []) {
  const polygonRows = serviceAreaRows
    .filter((item) => Number(item.is_point_area || 0) === 1)
    .sort((a, b) => Number(a.point_order || 0) - Number(b.point_order || 0));
  const radiusSource = serviceAreaRows[0] || {};
  return {
    id: String(row.id || ""),
    name: String(row.store_name || ""),
    city: String(row.city || ""),
    lat: Number(row.lat || 0),
    lng: Number(row.lng || 0),
    serviceRadiusKm: Number(radiusSource.service_radius || 5),
    businessHours: String(row.business_hours || ""),
    status: String(row.status || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON",
    serviceAreaPolygon: polygonRows.map((item) => [Number(item.lat || 0), Number(item.lng || 0)])
  };
}

export function listStores() {
  const rows = db
    .prepare(
      `
      SELECT id, store_name, city, lat, lng, business_hours, status
      FROM store_main_info
      ORDER BY updated_at DESC, id ASC
    `
    )
    .all();
  const areaRows = loadServiceAreaRows();
  const areaMap = new Map();
  for (const item of areaRows) {
    const storeId = String(item.store_main_info_id || "");
    if (!areaMap.has(storeId)) {
      areaMap.set(storeId, []);
    }
    areaMap.get(storeId).push(item);
  }
  return rows.map((row) => normalizeStoreRow(row, areaMap.get(String(row.id || "")) || []));
}

export function getStoreById(storeId = "") {
  const normalizedStoreId = String(storeId || "").trim();
  if (!normalizedStoreId) return null;
  const row = db
    .prepare(
      `
      SELECT id, store_name, city, lat, lng, business_hours, status
      FROM store_main_info
      WHERE id = ?
      LIMIT 1
    `
    )
    .get(normalizedStoreId);
  if (!row) return null;
  const areaRows = db
    .prepare(
      `
      SELECT id, store_main_info_id, is_point_area, service_radius, point_order, lat, lng
      FROM store_service_area
      WHERE store_main_info_id = ?
      ORDER BY point_order ASC, created_at ASC
    `
    )
    .all(normalizedStoreId);
  return normalizeStoreRow(row, areaRows);
}

export function upsertStore(input = {}) {
  const id = String(input.id || input.storeId || input.warehouseId || "").trim();
  const name = String(input.name || input.storeName || "").trim();
  const city = String(input.city || "").trim();
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  const serviceRadiusKm = Number(input.serviceRadiusKm);
  const businessHours = String(input.businessHours || "09:00-23:00").trim();
  const polygon = parsePolygonInput(input.serviceAreaPolygon);

  if (!isValidStoreId(id)) {
    return { ok: false, code: "INVALID_STORE_ID", message: "店铺ID格式不正确" };
  }
  if (!name || name.length > 80) {
    return { ok: false, code: "INVALID_STORE_NAME", message: "店铺名称不能为空且不能超过80个字符" };
  }
  if (city.length > 40) {
    return { ok: false, code: "INVALID_STORE_CITY", message: "城市不能超过40个字符" };
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, code: "INVALID_STORE_LAT", message: "店铺纬度不合法" };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, code: "INVALID_STORE_LNG", message: "店铺经度不合法" };
  }
  if (!Number.isFinite(serviceRadiusKm) || serviceRadiusKm <= 0 || serviceRadiusKm > 100) {
    return { ok: false, code: "INVALID_STORE_RADIUS", message: "配送半径必须大于0且不超过100km" };
  }
  if (!isValidBusinessHours(businessHours)) {
    return { ok: false, code: "INVALID_BUSINESS_HOURS", message: "营业时间格式应为 HH:mm-HH:mm" };
  }

  const currentTs = now();
  db.exec("BEGIN");
  try {
    const existing = db.prepare("SELECT created_at FROM store_main_info WHERE id = ? LIMIT 1").get(id);
    db.prepare(
      `
      INSERT INTO store_main_info (
        id, store_name, city, lat, lng, business_hours, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'ON', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        store_name = excluded.store_name,
        city = excluded.city,
        lat = excluded.lat,
        lng = excluded.lng,
        business_hours = excluded.business_hours,
        updated_at = excluded.updated_at
    `
    ).run(id, name, city, lat, lng, businessHours, existing?.created_at || currentTs, currentTs);

    db.prepare("DELETE FROM store_service_area WHERE store_main_info_id = ?").run(id);
    if (polygon.length > 0) {
      const insertPoint = db.prepare(
        `
        INSERT INTO store_service_area (
          id, store_main_info_id, is_point_area, service_radius, point_order, lat, lng, created_at, updated_at
        ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)
      `
      );
      polygon.forEach((point, index) => {
        insertPoint.run(randomUUID(), id, serviceRadiusKm, index, point[0], point[1], currentTs, currentTs);
      });
    } else {
      db.prepare(
        `
        INSERT INTO store_service_area (
          id, store_main_info_id, is_point_area, service_radius, point_order, lat, lng, created_at, updated_at
        ) VALUES (?, ?, 0, ?, 0, ?, ?, ?, ?)
      `
      ).run(randomUUID(), id, serviceRadiusKm, lat, lng, currentTs, currentTs);
    }

    db.exec("COMMIT");
    return { ok: true, warehouse: getStoreById(id) };
  } catch (error) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      code: "STORE_UPSERT_FAILED",
      message: error?.message || "店铺保存失败"
    };
  }
}

export function deleteStore(storeId = "") {
  const normalizedStoreId = String(storeId || "").trim();
  if (!normalizedStoreId) {
    return { ok: false, code: "INVALID_STORE_ID", message: "缺少店铺ID" };
  }
  const inventoryCount = Number(
    db
      .prepare("SELECT COUNT(*) AS count FROM store_product_inventory WHERE store_main_info_id = ?")
      .get(normalizedStoreId)?.count || 0
  );
  if (inventoryCount > 0) {
    return {
      ok: false,
      code: "STORE_HAS_INVENTORY",
      message: "该店铺下仍有库存记录，不能删除"
    };
  }
  const orderCount = Number(
    db.prepare("SELECT COUNT(*) AS count FROM order_main_info WHERE store_main_info_id = ?").get(normalizedStoreId)
      ?.count || 0
  );
  if (orderCount > 0) {
    return {
      ok: false,
      code: "STORE_HAS_ORDERS",
      message: "该店铺下仍有关联订单，不能删除"
    };
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM store_service_area WHERE store_main_info_id = ?").run(normalizedStoreId);
    db.prepare("DELETE FROM admin_account_store WHERE store_main_info_id = ?").run(normalizedStoreId);
    const result = db.prepare("DELETE FROM store_main_info WHERE id = ?").run(normalizedStoreId);
    db.exec("COMMIT");
    return { ok: true, deleted: Number(result.changes || 0) > 0 };
  } catch (error) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      code: "STORE_DELETE_FAILED",
      message: error?.message || "店铺删除失败"
    };
  }
}
