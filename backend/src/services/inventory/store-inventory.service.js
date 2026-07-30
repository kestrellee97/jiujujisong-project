import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function scaledToMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Number((num / 100).toFixed(2)) : 0;
}

function buildInventoryList(whereClause = "", params = []) {
  const rows = db
    .prepare(
      `
      SELECT
        spi.store_main_info_id,
        ps.sku_id,
        pm.product_name,
        pm.short_title,
        pm.merchant_code,
        pm.abv,
        pm.is_flash_sale,
        pm.status AS product_status,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        ps.status AS spec_status,
        spi.stock_qty,
        spi.reserved_qty,
        spi.inventory_status,
        (
          SELECT media_url
          FROM product_media_info media
          WHERE media.product_main_info_id = pm.id
            AND media.media_type = 'HOME'
            AND media.status = 'ON'
          ORDER BY media.sort_order ASC, media.created_at ASC
          LIMIT 1
        ) AS home_image,
        (
          SELECT media_url
          FROM product_media_info media
          WHERE media.product_main_info_id = pm.id
            AND media.media_type = 'MAIN'
            AND media.status = 'ON'
          ORDER BY media.sort_order ASC, media.created_at ASC
          LIMIT 1
        ) AS main_image
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      ${whereClause}
      ORDER BY spi.updated_at DESC, spi.store_main_info_id ASC, ps.sku_id ASC
    `
    )
    .all(...params);
  return rows.map((row) => ({
    warehouseId: String(row.store_main_info_id || ""),
    skuId: String(row.sku_id || ""),
    name: String(row.product_name || row.short_title || row.sku_id || ""),
    merchantCode: String(row.merchant_code || ""),
    salePrice: scaledToMoney(row.sale_price_scaled),
    price: scaledToMoney(row.sale_price_scaled),
    originalPrice: scaledToMoney(row.original_price_scaled),
    isFlashSale: Number(row.is_flash_sale || 0) === 1,
    abv: String(row.abv || ""),
    stock: Number(row.stock_qty || 0),
    reservedQty: Number(row.reserved_qty || 0),
    availableStock: Math.max(0, Number(row.stock_qty || 0) - Number(row.reserved_qty || 0)),
    status:
      normalizeStatus(row.inventory_status) === "OFF" ||
      normalizeStatus(row.product_status) === "OFF" ||
      normalizeStatus(row.spec_status) === "OFF"
        ? "OFF"
        : "ON",
    homeImage: String(row.home_image || ""),
    mainImage: String(row.main_image || "")
  }));
}

export function listStoreInventory(storeId = "") {
  const normalizedStoreId = String(storeId || "").trim();
  if (!normalizedStoreId) return [];
  return buildInventoryList("WHERE spi.store_main_info_id = ?", [normalizedStoreId]);
}

export function listStoreInventoryAcrossStores(storeIds = []) {
  const normalizedStoreIds = Array.from(
    new Set((Array.isArray(storeIds) ? storeIds : []).map((item) => String(item || "").trim()).filter(Boolean))
  );
  if (normalizedStoreIds.length === 0) return [];
  const placeholders = normalizedStoreIds.map(() => "?").join(", ");
  return buildInventoryList(`WHERE spi.store_main_info_id IN (${placeholders})`, normalizedStoreIds);
}

export function getStoreInventoryItem(storeId = "", skuId = "") {
  return listStoreInventory(storeId).find((item) => item.skuId === String(skuId || "").trim()) || null;
}

export function upsertStoreInventory(input = {}) {
  const storeId = String(input.storeId || input.warehouseId || "").trim();
  const skuId = String(input.skuId || "").trim();
  const stock = Number(input.stock);
  const status = normalizeStatus(input.status);

  if (!storeId) return { ok: false, code: "INVALID_STORE_ID", message: "缺少店铺ID" };
  if (!skuId) return { ok: false, code: "INVALID_SKU_ID", message: "缺少SKU ID" };
  if (!Number.isFinite(stock) || stock < 0) {
    return { ok: false, code: "INVALID_STOCK_QTY", message: "库存必须是大于等于0的整数" };
  }

  const product = db
    .prepare(
      `
      SELECT pm.id AS product_main_info_id, ps.id AS product_spec_price_info_id
      FROM product_spec_price_info ps
      INNER JOIN product_main_info pm ON pm.id = ps.product_main_info_id
      WHERE ps.sku_id = ?
      LIMIT 1
    `
    )
    .get(skuId);
  if (!product) {
    return { ok: false, code: "PRODUCT_NOT_FOUND", message: "请先维护全局商品，再维护店铺库存" };
  }

  const currentTs = now();
  db.prepare(
    `
    INSERT INTO store_product_inventory (
      id, store_main_info_id, product_main_info_id, product_spec_price_info_id, stock_qty, reserved_qty, inventory_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT(store_main_info_id, product_spec_price_info_id) DO UPDATE SET
      stock_qty = excluded.stock_qty,
      inventory_status = excluded.inventory_status,
      updated_at = excluded.updated_at
  `
  ).run(
    `${storeId}::${product.product_spec_price_info_id}`,
    storeId,
    product.product_main_info_id,
    product.product_spec_price_info_id,
    Math.max(0, Math.floor(stock)),
    status,
    currentTs,
    currentTs
  );
  return { ok: true, item: getStoreInventoryItem(storeId, skuId) };
}

export function deleteStoreInventory(storeId = "", skuId = "") {
  const normalizedStoreId = String(storeId || "").trim();
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedStoreId || !normalizedSkuId) {
    return { ok: false, code: "INVALID_STORE_INVENTORY_ID", message: "缺少店铺或SKU ID" };
  }
  const productSpec = db.prepare("SELECT id FROM product_spec_price_info WHERE sku_id = ? LIMIT 1").get(normalizedSkuId);
  if (!productSpec) {
    return { ok: true, deleted: false };
  }
  const result = db
    .prepare("DELETE FROM store_product_inventory WHERE store_main_info_id = ? AND product_spec_price_info_id = ?")
    .run(normalizedStoreId, productSpec.id);
  return { ok: true, deleted: Number(result.changes || 0) > 0 };
}
