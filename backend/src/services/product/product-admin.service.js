import { randomUUID } from "node:crypto";
import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();
const DEFAULT_CATEGORY_ID = "default-liquor";

function now() {
  return Date.now();
}

function moneyToScaled(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.round(num * 100)) : 0;
}

function scaledToMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Number((num / 100).toFixed(2)) : 0;
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function boolValue(value) {
  if (typeof value === "boolean") return value;
  return ["1", "true", "yes", "on"].includes(String(value || "").trim().toLowerCase());
}

function splitLines(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  return String(value || "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeParameters(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => ({
        name: String(item?.name || "").trim(),
        value: String(item?.value || "").trim()
      }))
      .filter((item) => item.name || item.value);
  }
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => {
      const [name = "", ...rest] = String(line || "").split(":");
      return { name: name.trim(), value: rest.join(":").trim() };
    })
    .filter((item) => item.name || item.value);
}

function ensureDefaultCategory() {
  const currentTs = now();
  db.prepare(
    `
    INSERT INTO product_category (
      id, category_name, merchant_code, icon, sort_order, status, created_at, updated_at
    ) VALUES (?, ?, '', '', 0, 'ON', ?, ?)
    ON CONFLICT(id) DO NOTHING
  `
  ).run(DEFAULT_CATEGORY_ID, "未分类", currentTs, currentTs);
}

function getProductDetailRowBySku(skuId = "") {
  return db
    .prepare(
      `
      SELECT
        pm.id AS product_main_info_id,
        ps.id AS product_spec_price_info_id,
        pm.merchant_code,
        pm.product_name,
        pm.short_title,
        pm.subtitle,
        pm.brand,
        pm.origin,
        pm.abv,
        pm.is_flash_sale,
        pm.status AS main_status,
        ps.sku_id,
        ps.spec_name,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        ps.status AS spec_status
      FROM product_spec_price_info ps
      INNER JOIN product_main_info pm ON pm.id = ps.product_main_info_id
      WHERE ps.sku_id = ?
      LIMIT 1
    `
    )
    .get(String(skuId || "").trim());
}

function getMediaRows(productMainInfoId = "") {
  return db
    .prepare(
      `
      SELECT media_type, media_url, sort_order
      FROM product_media_info
      WHERE product_main_info_id = ? AND status = 'ON'
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(productMainInfoId);
}

function getTextRows(productMainInfoId = "") {
  return db
    .prepare(
      `
      SELECT text_type, content, sort_order
      FROM product_text_info
      WHERE product_main_info_id = ? AND status = 'ON'
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(productMainInfoId);
}

function getParameterRows(productMainInfoId = "") {
  return db
    .prepare(
      `
      SELECT param_name, param_value, sort_order
      FROM product_parameter_info
      WHERE product_main_info_id = ?
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(productMainInfoId);
}

function buildPayload(row = {}) {
  const mediaRows = getMediaRows(row.product_main_info_id);
  const textRows = getTextRows(row.product_main_info_id);
  const parameterRows = getParameterRows(row.product_main_info_id);
  const pickSingleMedia = (mediaType) =>
    String(mediaRows.find((item) => String(item.media_type || "") === mediaType)?.media_url || "");
  const pickMediaList = (mediaType) =>
    mediaRows
      .filter((item) => String(item.media_type || "") === mediaType)
      .map((item) => String(item.media_url || "").trim())
      .filter(Boolean);
  const pickTextList = (textType) =>
    textRows
      .filter((item) => String(item.text_type || "") === textType)
      .map((item) => String(item.content || "").trim())
      .filter(Boolean);

  return {
    skuId: String(row.sku_id || ""),
    name: String(row.product_name || ""),
    merchantCode: String(row.merchant_code || ""),
    salePrice: scaledToMoney(row.sale_price_scaled),
    originalPrice: scaledToMoney(row.original_price_scaled),
    isFlashSale: Number(row.is_flash_sale || 0) === 1,
    abv: String(row.abv || ""),
    brand: String(row.brand || ""),
    origin: String(row.origin || ""),
    shortTitle: String(row.short_title || ""),
    subtitle: String(row.subtitle || ""),
    homeImage: pickSingleMedia("HOME"),
    mainImage: pickSingleMedia("MAIN"),
    images: pickMediaList("GALLERY"),
    detailImages: pickMediaList("DETAIL"),
    sellingPoints: pickTextList("SELLING_POINT"),
    serviceTags: pickTextList("SERVICE_TAG"),
    guarantee: String(textRows.find((item) => String(item.text_type || "") === "GUARANTEE")?.content || ""),
    details: pickTextList("DETAIL_TEXT"),
    parameters: parameterRows.map((item) => ({
      name: String(item.param_name || ""),
      value: String(item.param_value || "")
    }))
  };
}

function buildInventorySummary(productSpecPriceInfoId = "") {
  const rows = db
    .prepare(
      `
      SELECT store_main_info_id
      FROM store_product_inventory
      WHERE product_spec_price_info_id = ?
      ORDER BY store_main_info_id ASC
    `
    )
    .all(productSpecPriceInfoId);
  const storeIds = Array.from(new Set(rows.map((item) => String(item.store_main_info_id || "")).filter(Boolean)));
  return {
    storeCount: storeIds.length,
    storeIds
  };
}

function normalizeDetail(row = {}) {
  return {
    skuId: String(row.sku_id || ""),
    status: normalizeStatus(row.main_status === "OFF" || row.spec_status === "OFF" ? "OFF" : "ON"),
    payload: buildPayload(row),
    inventorySummary: buildInventorySummary(row.product_spec_price_info_id)
  };
}

function replaceMediaRows(productMainInfoId, payload) {
  db.prepare("DELETE FROM product_media_info WHERE product_main_info_id = ?").run(productMainInfoId);
  const currentTs = now();
  const insertStmt = db.prepare(
    `
    INSERT INTO product_media_info (
      id, product_main_info_id, media_type, media_url, sort_order, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'ON', ?, ?)
  `
  );
  const pushSingle = (mediaType, value) => {
    const url = String(value || "").trim();
    if (!url) return;
    insertStmt.run(randomUUID(), productMainInfoId, mediaType, url, 0, currentTs, currentTs);
  };
  const pushList = (mediaType, values = []) => {
    splitLines(values).forEach((value, index) => {
      insertStmt.run(randomUUID(), productMainInfoId, mediaType, value, index, currentTs, currentTs);
    });
  };
  pushSingle("HOME", payload.homeImage);
  pushSingle("MAIN", payload.mainImage);
  pushList("GALLERY", payload.images);
  pushList("DETAIL", payload.detailImages);
}

function replaceTextRows(productMainInfoId, payload) {
  db.prepare("DELETE FROM product_text_info WHERE product_main_info_id = ?").run(productMainInfoId);
  const currentTs = now();
  const insertStmt = db.prepare(
    `
    INSERT INTO product_text_info (
      id, product_main_info_id, text_type, content, sort_order, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'ON', ?, ?)
  `
  );
  const pushList = (textType, values = []) => {
    splitLines(values).forEach((value, index) => {
      insertStmt.run(randomUUID(), productMainInfoId, textType, value, index, currentTs, currentTs);
    });
  };
  pushList("SELLING_POINT", payload.sellingPoints);
  pushList("SERVICE_TAG", payload.serviceTags);
  const guarantee = String(payload.guarantee || "").trim();
  if (guarantee) {
    insertStmt.run(randomUUID(), productMainInfoId, "GUARANTEE", guarantee, 0, currentTs, currentTs);
  }
  pushList("DETAIL_TEXT", payload.details);
}

function replaceParameterRows(productMainInfoId, payload) {
  db.prepare("DELETE FROM product_parameter_info WHERE product_main_info_id = ?").run(productMainInfoId);
  const currentTs = now();
  const insertStmt = db.prepare(
    `
    INSERT INTO product_parameter_info (
      id, product_main_info_id, param_name, param_value, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `
  );
  normalizeParameters(payload.parameters).forEach((item, index) => {
    insertStmt.run(randomUUID(), productMainInfoId, item.name, item.value, index, currentTs, currentTs);
  });
}

export function getGlobalProductDetail(skuId = "") {
  const row = getProductDetailRowBySku(skuId);
  return row ? normalizeDetail(row) : null;
}

export function listGlobalProductDetails() {
  const rows = db
    .prepare(
      `
      SELECT
        pm.id AS product_main_info_id,
        ps.id AS product_spec_price_info_id,
        pm.merchant_code,
        pm.product_name,
        pm.short_title,
        pm.subtitle,
        pm.brand,
        pm.origin,
        pm.abv,
        pm.is_flash_sale,
        pm.status AS main_status,
        ps.sku_id,
        ps.spec_name,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        ps.status AS spec_status
      FROM product_spec_price_info ps
      INNER JOIN product_main_info pm ON pm.id = ps.product_main_info_id
      ORDER BY pm.updated_at DESC, ps.updated_at DESC, ps.sku_id ASC
    `
    )
    .all();
  return rows.map(normalizeDetail);
}

export function upsertGlobalProductDetail(input = {}) {
  ensureDefaultCategory();

  const skuId = String(input.skuId || "").trim();
  const name = String(input.name || input.shortTitle || "").trim();
  const merchantCode = String(input.merchantCode || skuId).trim();
  const salePrice = Number(input.salePrice ?? input.price);
  const originalPrice = Number(input.originalPrice ?? salePrice);
  const status = normalizeStatus(input.status);

  if (!skuId) return { ok: false, code: "INVALID_SKU_ID", message: "SKU ID不能为空" };
  if (!name) return { ok: false, code: "INVALID_PRODUCT_NAME", message: "商品名称不能为空" };
  if (!Number.isFinite(salePrice) || salePrice < 0) {
    return { ok: false, code: "INVALID_SALE_PRICE", message: "到手价必须大于等于0" };
  }
  if (!Number.isFinite(originalPrice) || originalPrice < salePrice) {
    return { ok: false, code: "INVALID_ORIGINAL_PRICE", message: "原价必须大于等于到手价" };
  }

  const existing = getProductDetailRowBySku(skuId);
  const productMainInfoId = existing?.product_main_info_id || randomUUID();
  const productSpecPriceInfoId = existing?.product_spec_price_info_id || randomUUID();
  const shortTitle = String(input.shortTitle || name).trim();
  const subtitle = String(input.subtitle || "").trim();
  const brand = String(input.brand || "").trim();
  const origin = String(input.origin || "").trim();
  const abv = String(input.abv || "").trim();
  const isFlashSale = boolValue(input.isFlashSale);
  const specName = abv || shortTitle || skuId;
  const currentTs = now();

  db.exec("BEGIN");
  try {
    const conflict = db
      .prepare(
        `
        SELECT ps.sku_id
        FROM product_main_info pm
        INNER JOIN product_spec_price_info ps ON ps.product_main_info_id = pm.id
        WHERE pm.merchant_code = ? AND ps.sku_id != ?
        LIMIT 1
      `
      )
      .get(merchantCode, skuId);
    if (conflict) {
      throw new Error("商家编码已被其他SKU占用");
    }

    db.prepare(
      `
      INSERT INTO product_main_info (
        id, merchant_code, product_name, short_title, subtitle, category_id, brand, origin, abv, is_flash_sale, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        merchant_code = excluded.merchant_code,
        product_name = excluded.product_name,
        short_title = excluded.short_title,
        subtitle = excluded.subtitle,
        category_id = excluded.category_id,
        brand = excluded.brand,
        origin = excluded.origin,
        abv = excluded.abv,
        is_flash_sale = excluded.is_flash_sale,
        status = excluded.status,
        updated_at = excluded.updated_at
    `
    ).run(
      productMainInfoId,
      merchantCode,
      name,
      shortTitle,
      subtitle,
      DEFAULT_CATEGORY_ID,
      brand,
      origin,
      abv,
      isFlashSale ? 1 : 0,
      status,
      currentTs,
      currentTs
    );

    db.prepare(
      `
      INSERT INTO product_spec_price_info (
        id, product_main_info_id, sku_id, spec_name, sale_price_scaled, original_price_scaled, per_order_limit, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      ON CONFLICT(sku_id) DO UPDATE SET
        product_main_info_id = excluded.product_main_info_id,
        spec_name = excluded.spec_name,
        sale_price_scaled = excluded.sale_price_scaled,
        original_price_scaled = excluded.original_price_scaled,
        status = excluded.status,
        updated_at = excluded.updated_at
    `
    ).run(
      productSpecPriceInfoId,
      productMainInfoId,
      skuId,
      specName,
      moneyToScaled(salePrice),
      moneyToScaled(originalPrice),
      status,
      currentTs,
      currentTs
    );

    replaceMediaRows(productMainInfoId, input);
    replaceTextRows(productMainInfoId, input);
    replaceParameterRows(productMainInfoId, input);

    db.exec("COMMIT");
    return { ok: true, detail: getGlobalProductDetail(skuId) };
  } catch (error) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      code: "PRODUCT_UPSERT_FAILED",
      message: error?.message || "全局商品保存失败"
    };
  }
}

export function deleteGlobalProductDetail(skuId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedSkuId) {
    return { ok: false, code: "INVALID_SKU_ID", message: "缺少SKU ID" };
  }
  const existing = getProductDetailRowBySku(normalizedSkuId);
  if (!existing) {
    return { ok: false, code: "PRODUCT_NOT_FOUND", message: "全局商品不存在" };
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM store_product_inventory WHERE product_spec_price_info_id = ?").run(
      existing.product_spec_price_info_id
    );
    db.prepare("DELETE FROM product_media_info WHERE product_main_info_id = ?").run(existing.product_main_info_id);
    db.prepare("DELETE FROM product_text_info WHERE product_main_info_id = ?").run(existing.product_main_info_id);
    db.prepare("DELETE FROM product_parameter_info WHERE product_main_info_id = ?").run(
      existing.product_main_info_id
    );
    db.prepare("DELETE FROM product_spec_price_info WHERE id = ?").run(existing.product_spec_price_info_id);
    db.prepare("DELETE FROM product_main_info WHERE id = ?").run(existing.product_main_info_id);
    db.exec("COMMIT");
    return { ok: true, deleted: true };
  } catch (error) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      code: "PRODUCT_DELETE_FAILED",
      message: error?.message || "全局商品删除失败"
    };
  }
}
