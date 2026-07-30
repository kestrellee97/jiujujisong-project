// V2 閲嶆瀯 M8.5锛歴hop 鍩熸娊鍑?// 鏉ユ簮锛歜ackend/src/c-end-shop.js shop 灞曠ず閮ㄥ垎锛圡8.5 鎷嗗垎锛?// 鑱岃矗锛氬晢鍝?鍒嗙被/banner 灞曠ず缁勮 + cart enrichment
// Data source: product_category, home_banner_info and product detail tables.
import { randomUUID } from "node:crypto";
import { getStateDb } from "../../repositories/state-store.js";
import { listStores } from "../store/store-admin.service.js";
import { getWarehouseCatalogItems } from "../catalog/catalog.service.js";;
import { getAvailableStock } from "../order/reservation.service.js";
import {
  deleteGlobalProductDetail,
  getGlobalProductDetail,
  listGlobalProductDetails,
  upsertGlobalProductDetail
} from "../product/product-admin.service.js";

const db = getStateDb();
const ENABLE_DEFAULT_SHOP_SEED = String(process.env.MALL_ENABLE_DEFAULT_SHOP_SEED ?? "true")
  .trim()
  .toLowerCase() !== "false";

const DEFAULT_CATEGORIES = [
  { id: "beer", name: "Beer", icon: "beer", sortOrder: 10 },
  { id: "baijiu", name: "Baijiu", icon: "baijiu", sortOrder: 20 },
  { id: "wine", name: "Wine", icon: "wine", sortOrder: 30 },
  { id: "whisky", name: "Whisky", icon: "whisky", sortOrder: 40 },
  { id: "snack", name: "More", icon: "more", sortOrder: 90 }
];

const DEFAULT_BANNERS = [
  {
    id: "banner_default",
    title: "Default Banner",
    subtitle: "Managed in admin",
    sortOrder: 10
  }
];

const DEFAULT_PRODUCT_DETAILS = [];

function now() {
  return Date.now();
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function listShopSourceWarehouses() {
  return listStores()
    .filter((store) => normalizeStatus(store.status) === "ON")
    .map((store) => ({
      id: String(store.id || ""),
      name: String(store.name || ""),
      city: String(store.city || ""),
      lat: Number(store.lat || 0),
      lng: Number(store.lng || 0),
      serviceRadiusKm: Number(store.serviceRadiusKm || 0),
      businessHours: String(store.businessHours || ""),
      serviceAreaPolygon: Array.isArray(store.serviceAreaPolygon) ? store.serviceAreaPolygon : []
    }));
}

function ensureShopSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS home_banner_info (
      banner_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      link_type TEXT NOT NULL DEFAULT 'NONE',
      link_value TEXT NOT NULL DEFAULT '',
      merchant_code TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ON',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_home_banner_info_status_sort
      ON home_banner_info(status, sort_order ASC);
  `);
  ensureColumn("home_banner_info", "merchant_code", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("home_banner_info", "image_url", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("home_banner_info", "link_type", "TEXT NOT NULL DEFAULT 'NONE'");
  ensureColumn("home_banner_info", "link_value", "TEXT NOT NULL DEFAULT ''");
}

ensureShopSchema();

function ensureColumn(tableName, columnName, definition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (columns.some((column) => String(column.name || "") === columnName)) {
    return;
  }
  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
}

function seedShopData() {
  const categoryCount = Number(db.prepare("SELECT COUNT(*) AS count FROM product_category").get()?.count || 0);
  const bannerCount = Number(db.prepare("SELECT COUNT(*) AS count FROM home_banner_info").get()?.count || 0);
  const ts = now();
  if (categoryCount === 0) {
    const insertCategory = db.prepare(`
      INSERT INTO product_category (id, category_name, icon, sort_order, status, merchant_code, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'ON', '', ?, ?)
    `);
    for (const item of DEFAULT_CATEGORIES) {
      insertCategory.run(item.id, item.name, item.icon, item.sortOrder, ts, ts);
    }
  }
  if (bannerCount === 0) {
    const insertBanner = db.prepare(`
      INSERT INTO home_banner_info (banner_id, title, subtitle, sort_order, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'ON', ?, ?)
    `);
    for (const item of DEFAULT_BANNERS) {
      insertBanner.run(item.id, item.title, item.subtitle, item.sortOrder, ts, ts);
    }
  }
  for (const item of DEFAULT_PRODUCT_DETAILS) {
    upsertGlobalProductDetail({
      ...item,
      name: item.shortTitle,
      merchantCode: item.skuId,
      salePrice: 0,
      originalPrice: 0
    });
  }
}

if (ENABLE_DEFAULT_SHOP_SEED) {
  seedShopData();
}

function toAmount(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return Number(fallback || 0);
  }
  return Number(num.toFixed(2));
}

function normalizeCategoryId(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized;
}

function parseJsonObject(raw, fallback = {}) {
  try {
    const parsed = JSON.parse(String(raw || ""));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch (_err) {
    return fallback;
  }
}

function splitList(value) {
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
      const [name = "", ...rest] = line.split(/:/);
      return { name: name.trim(), value: rest.join(":").trim() };
    })
    .filter((item) => item.name || item.value);
}

function getProductDetailPayload(skuId) {
  return getGlobalProductDetail(String(skuId || ""))?.payload || {};
}

export function listShopProductDetails({ includeOffShelf = true } = {}) {
  return listGlobalProductDetails().filter((item) => (includeOffShelf ? true : item.status === "ON"));
}

export function getShopProductDetailRecord(skuId = "", { includeOffShelf = true } = {}) {
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedSkuId) {
    return null;
  }
  const detail = getGlobalProductDetail(normalizedSkuId);
  if (!detail || (!includeOffShelf && detail.status !== "ON")) {
    return null;
  }
  return detail;
}

export function upsertShopProductDetail(payload = {}) {
  const skuId = String(payload.skuId || "").trim();
  if (!skuId) {
    return { ok: false, code: "INVALID_PRODUCT_DETAIL", message: "skuId is required" };
  }
  const images = splitList(payload.images);
  const detail = {
    skuId,
    name: String(payload.name || payload.shortTitle || "").trim(),
    merchantCode: String(payload.merchantCode || "").trim(),
    salePrice: toAmount(payload.salePrice ?? payload.price, 0),
    originalPrice: toAmount(
      payload.originalPrice ?? payload.salePrice ?? payload.price,
      payload.salePrice ?? payload.price ?? 0
    ),
    isFlashSale:
      payload.isFlashSale === true || String(payload.isFlashSale ?? "").trim().toLowerCase() === "true",
    abv: String(payload.abv || "").trim(),
    brand: String(payload.brand || "").trim(),
    origin: String(payload.origin || "").trim(),
    shortTitle: String(payload.shortTitle || "").trim(),
    subtitle: String(payload.subtitle || "").trim(),
    homeImage: String(payload.homeImage || payload.homeDisplayImage || "").trim(),
    mainImage: String(payload.mainImage || images[0] || "").trim(),
    images,
    detailImages: splitList(payload.detailImages),
    sellingPoints: splitList(payload.sellingPoints),
    serviceTags: splitList(payload.serviceTags),
    guarantee: String(payload.guarantee || "").trim(),
    details: splitList(payload.details),
    parameters: normalizeParameters(payload.parameters)
  };
  return upsertGlobalProductDetail({
    ...detail,
    status: payload.status || "ON"
  });
}

export function deleteShopProductDetail(skuId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedSkuId) {
    return { ok: false, code: "INVALID_PRODUCT_DETAIL", message: "skuId is required" };
  }
  return deleteGlobalProductDetail(normalizedSkuId);
}

function buildFallbackDetail(goods = {}) {
  const name = String(goods.name || "Liquor product");
  const text = encodeURIComponent(name).replaceAll("%20", "+");
  return {
    skuId: goods.skuId,
    brand: "",
    origin: "See package",
    shortTitle: name,
    subtitle: "Nearby store delivery",
    homeImage: "",
    mainImage: `https://dummyimage.com/750x750/e5e7eb/111827.png&text=${text}`,
    images: [`https://dummyimage.com/750x750/e5e7eb/111827.png&text=${text}`],
    detailImages: [],
    sellingPoints: ["Nearby stock", "Authentic product", "After-sales support"],
    serviceTags: ["Fast delivery", "Authentic guarantee"],
    guarantee: "Product information is subject to package labeling.",
    details: ["Specifications, batch and shelf life are subject to the physical package."],
    parameters: [
      { name: "Spec", value: String(goods.specs?.spec || goods.spec || "See package") },
      { name: "ABV", value: String(goods.abv || "See package") }
    ]
  };
}

function normalizeDetailPayload(goods = {}, payload = {}) {
  const fallback = buildFallbackDetail(goods);
  const images = Array.isArray(payload.images) && payload.images.length > 0 ? payload.images : fallback.images;
  const mainImage = String(payload.mainImage || images[0] || fallback.mainImage);
  const homeImage = String(
    payload.homeImage || payload.homeDisplayImage || payload.coverImage || payload.image || fallback.homeImage || ""
  ).trim();
  return {
    ...fallback,
    ...payload,
    skuId: String(goods.skuId || payload.skuId || ""),
    homeImage,
    homeDisplayImage: homeImage,
    mainImage,
    image: mainImage,
    coverImage: mainImage,
    images: images.map((url) => String(url || "")).filter(Boolean),
    detailImages: Array.isArray(payload.detailImages)
      ? payload.detailImages.map((url) => String(url || "")).filter(Boolean)
      : fallback.detailImages,
    sellingPoints: Array.isArray(payload.sellingPoints) ? payload.sellingPoints : fallback.sellingPoints,
    serviceTags: Array.isArray(payload.serviceTags) ? payload.serviceTags : fallback.serviceTags,
    details: Array.isArray(payload.details) ? payload.details : fallback.details,
    parameters: Array.isArray(payload.parameters) ? payload.parameters : fallback.parameters
  };
}

export function inferCategoryId(name = "") {
  const text = String(name || "");
  if (text.toLowerCase().includes("baijiu")) {
    return "baijiu";
  }
  if (text.toLowerCase().includes("wine")) {
    return "wine";
  }
  if (text.toLowerCase().includes("whisky")) {
    return "whisky";
  }
  return "beer";
}

export function listShopCategories({ includeOffShelf = false } = {}) {
  const rows = db
    .prepare(
      `
      SELECT id AS category_id, category_name AS name, icon, merchant_code, sort_order, status
      FROM product_category
      ${includeOffShelf ? "" : "WHERE status = 'ON'"}
      ORDER BY sort_order ASC, id ASC
    `
    )
    .all();
  return rows.map((row) => ({
    id: String(row.category_id || ""),
    name: String(row.name || ""),
    icon: String(row.icon || ""),
    merchantCode: String(row.merchant_code || ""),
    sortOrder: Number(row.sort_order || 0),
    status: String(row.status || "ON")
  }));
}

export function upsertShopCategory(payload = {}) {
  const id = normalizeCategoryId(payload.id || payload.categoryId) || randomUUID();
  if (!id) {
    return { ok: false, code: "INVALID_CATEGORY", message: "category id is required" };
  }
  const ts = now();
  const item = {
    id,
    name: String(payload.name || id).trim(),
    icon: String(payload.icon || "").trim(),
    merchantCode: String(payload.merchantCode || "").trim(),
    sortOrder: Number(payload.sortOrder || 0),
    status: String(payload.status || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON"
  };
  db.prepare(
    `
    INSERT INTO product_category (id, category_name, icon, merchant_code, sort_order, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      category_name = excluded.category_name,
      icon = excluded.icon,
      merchant_code = excluded.merchant_code,
      sort_order = excluded.sort_order,
      status = excluded.status,
      updated_at = excluded.updated_at
  `
  ).run(item.id, item.name, item.icon, item.merchantCode, item.sortOrder, item.status, ts, ts);
  return { ok: true, category: item };
}

export function deleteShopCategory(categoryId = "") {
  const id = normalizeCategoryId(categoryId);
  if (!id) {
    return { ok: false, code: "INVALID_CATEGORY", message: "category id is required" };
  }
  const result = db.prepare("DELETE FROM product_category WHERE id = ?").run(id);
  return { ok: true, deleted: Number(result.changes || 0) > 0 };
}

export function listShopBanners({ limit = 5, includeOffShelf = false } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit || 5)));
  return db
    .prepare(
      `
      SELECT banner_id, title, subtitle, image_url, link_type, link_value, merchant_code, sort_order, status
      FROM home_banner_info
      ${includeOffShelf ? "" : "WHERE status = 'ON'"}
      ORDER BY sort_order ASC, banner_id ASC
      LIMIT ?
    `
    )
    .all(max)
    .map((row) => ({
      id: String(row.banner_id || ""),
      title: String(row.title || ""),
      subtitle: String(row.subtitle || ""),
      imageUrl: String(row.image_url || ""),
      linkType: String(row.link_type || "NONE"),
      linkValue: String(row.link_value || ""),
      merchantCode: String(row.merchant_code || ""),
      sortOrder: Number(row.sort_order || 0),
      status: String(row.status || "ON")
    }));
}

export function upsertShopBanner(payload = {}) {
  const id = String(payload.id || payload.bannerId || "").trim() || randomUUID();
  if (!id) {
    return { ok: false, code: "INVALID_BANNER", message: "Banner ID 涓嶈兘涓虹┖" };
  }
  const ts = now();
  const item = {
    id,
    title: String(payload.title || "").trim(),
    subtitle: String(payload.subtitle || "").trim(),
    imageUrl: String(payload.imageUrl || payload.image_url || "").trim(),
    linkType: String(payload.linkType || payload.link_type || "NONE").trim().toUpperCase() || "NONE",
    linkValue: String(payload.linkValue || payload.link_value || "").trim(),
    merchantCode: String(payload.merchantCode || "").trim(),
    sortOrder: Number(payload.sortOrder || 0),
    status: String(payload.status || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON"
  };
  db.prepare(
    `
    INSERT INTO home_banner_info (banner_id, title, subtitle, image_url, link_type, link_value, merchant_code, sort_order, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (banner_id) DO UPDATE SET
      title = excluded.title,
      subtitle = excluded.subtitle,
      image_url = excluded.image_url,
      link_type = excluded.link_type,
      link_value = excluded.link_value,
      merchant_code = excluded.merchant_code,
      sort_order = excluded.sort_order,
      status = excluded.status,
      updated_at = excluded.updated_at
  `
  ).run(item.id, item.title, item.subtitle, item.imageUrl, item.linkType, item.linkValue, item.merchantCode, item.sortOrder, item.status, ts, ts);
  return { ok: true, banner: item };
}

export function deleteShopBanner(bannerId = "") {
  const id = String(bannerId || "").trim();
  if (!id) {
    return { ok: false, code: "INVALID_BANNER", message: "Banner ID 涓嶈兘涓虹┖" };
  }
  const result = db.prepare("DELETE FROM home_banner_info WHERE banner_id = ?").run(id);
  return { ok: true, deleted: Number(result.changes || 0) > 0 };
}

function toShopGoods(item = {}, { warehouseId = "", index = 0 } = {}) {
  const categoryId = normalizeCategoryId(item.categoryId) || inferCategoryId(item.name);
  const price = toAmount(item.effectivePrice ?? item.price, 0);
  const stock = getAvailableStock(warehouseId, item.skuId, item.stock);
  const detail = normalizeDetailPayload({ ...item, price, availableStock: stock }, getProductDetailPayload(item.skuId));
  return {
    skuId: String(item.skuId || ""),
    spuId: String(item.spuId || ""),
    name: String(item.name || ""),
    merchantCode: String(item.merchantCode || detail.merchantCode || ""),
    coverText: String(item.name || "閰掑眬").slice(0, 2) || "閰掑眬",
    categoryId,
    price,
    salePrice: toAmount(item.salePrice ?? price, price),
    effectivePrice: price,
    originalPrice: toAmount(item.originalPrice ?? item.price ?? price, price),
    isFlashSale: Boolean(item.isFlashSale),
    sales: Number(item.sales || 80 + index * 17),
    availableStock: Number(stock || 0),
    stock: Number(item.stock || 0),
    abv: String(item.abv || ""),
    status: String(item.status || "ON"),
    perOrderLimit: Number(item.perOrderLimit || 24),
    specs: item.specs || {},
    tags: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : ["鏋侀€熻揪"],
    priceTags: Array.isArray(item.priceTags) ? item.priceTags : [],
    batchCount: Number(item.batchCount || 0),
    nearestExpireAt: item.nearestExpireAt || null,
    mainImage: detail.mainImage,
    homeImage: detail.homeImage,
    homeDisplayImage: detail.homeDisplayImage || detail.homeImage,
    coverImage: detail.homeImage || detail.coverImage,
    image: detail.homeImage || detail.image,
    warehouseId
  };
}

function mergeShopGoodsAcrossWarehouses(items = []) {
  const merged = new Map();
  for (const item of items) {
    const skuId = String(item.skuId || "").trim();
    if (!skuId) {
      continue;
    }
    const existing = merged.get(skuId);
    if (!existing) {
      merged.set(skuId, {
        ...item,
        warehouseId: "",
        sourceWarehouseIds: item.warehouseId ? [item.warehouseId] : [],
        availableStock: Number(item.availableStock || 0),
        stock: Number(item.stock || 0)
      });
      continue;
    }
    const currentPrice = Number(existing.price || 0);
    const nextPrice = Number(item.price || 0);
    const preferred = nextPrice > 0 && (currentPrice <= 0 || nextPrice < currentPrice) ? item : existing;
    merged.set(skuId, {
      ...existing,
      ...preferred,
      warehouseId: "",
      sourceWarehouseIds: Array.from(
        new Set([...(existing.sourceWarehouseIds || []), item.warehouseId].filter(Boolean))
      ),
      availableStock: Number(existing.availableStock || 0) + Number(item.availableStock || 0),
      stock: Number(existing.stock || 0) + Number(item.stock || 0)
    });
  }
  return Array.from(merged.values());
}

function buildAggregatedWarehouseGoods({ includeOffShelf = false } = {}) {
  return mergeShopGoodsAcrossWarehouses(
    listShopSourceWarehouses().flatMap((warehouse, warehouseIndex) =>
      getWarehouseCatalogItems(warehouse.id, { includeOffShelf }).map((item, index) =>
        toShopGoods(item, { warehouseId: warehouse.id, index: warehouseIndex * 1000 + index })
      )
    )
  );
}

function buildGlobalShopGoodsFromDetails({ includeOffShelf = false } = {}) {
  const aggregatedGoods = buildAggregatedWarehouseGoods({ includeOffShelf: true });
  const aggregatedMap = new Map(
    aggregatedGoods.map((item) => [String(item.skuId || "").trim(), item])
  );
  const detailGoods = listShopProductDetails({ includeOffShelf: true })
    .filter((record) => (includeOffShelf ? true : record.status === "ON"))
    .map((record, index) => {
      const payload = normalizeDetailPayload(
        {
          skuId: record.skuId,
          name: record.payload?.name || record.payload?.shortTitle || record.skuId,
          stock: Number(aggregatedMap.get(record.skuId)?.stock || 0),
          availableStock: Number(aggregatedMap.get(record.skuId)?.availableStock || 0)
        },
        record.payload
      );
      const inventory = aggregatedMap.get(record.skuId) || {};
      const price = toAmount(
        payload.salePrice ??
          payload.price ??
          inventory.salePrice ??
          inventory.price,
        0
      );
      const originalPrice = toAmount(
        payload.originalPrice ??
          inventory.originalPrice ??
          price,
        price
      );
      const categoryId =
        normalizeCategoryId(payload.categoryId) ||
        normalizeCategoryId(inventory.categoryId) ||
        inferCategoryId(payload.name || payload.shortTitle || inventory.name || record.skuId);
      return {
        skuId: String(record.skuId || ""),
        spuId: String(inventory.spuId || payload.spuId || ""),
        name: String(payload.name || payload.shortTitle || inventory.name || record.skuId),
        merchantCode: String(payload.merchantCode || inventory.merchantCode || ""),
        coverText:
          String(payload.coverText || payload.name || payload.shortTitle || record.skuId).slice(0, 2) || "閰掑眬",
        categoryId,
        price,
        salePrice: price,
        effectivePrice: price,
        originalPrice,
        isFlashSale: Boolean(payload.isFlashSale || inventory.isFlashSale),
        sales: Number(inventory.sales || 80 + index * 17),
        availableStock: Number(inventory.availableStock || 0),
        stock: Number(inventory.stock || 0),
        abv: String(payload.abv || inventory.abv || ""),
        status: String(record.status || inventory.status || "ON"),
        perOrderLimit: Number(inventory.perOrderLimit || payload.perOrderLimit || 24),
        specs: inventory.specs || payload.specs || {},
        tags:
          Array.isArray(inventory.tags) && inventory.tags.length > 0
            ? inventory.tags
            : ["鏋侀€熻揪"],
        priceTags: Array.isArray(inventory.priceTags) ? inventory.priceTags : [],
        batchCount: Number(inventory.batchCount || 0),
        nearestExpireAt: inventory.nearestExpireAt || null,
        mainImage: payload.mainImage,
        homeImage: payload.homeImage,
        homeDisplayImage: payload.homeDisplayImage || payload.homeImage,
        coverImage: payload.homeImage || payload.coverImage,
        image: payload.homeImage || payload.image,
        warehouseId: "",
        sourceWarehouseIds: Array.isArray(inventory.sourceWarehouseIds) ? inventory.sourceWarehouseIds : [],
        detail: payload
      };
    });

  const merged = new Map(detailGoods.map((item) => [item.skuId, item]));
  for (const item of aggregatedGoods) {
    if (!merged.has(item.skuId)) {
      merged.set(item.skuId, item);
    }
  }
  return Array.from(merged.values());
}

export function listShopProducts({
  warehouseId = "",
  categoryId = "",
  keyword = "",
  includeOffShelf = false,
  limit = 200,
  sortBy = "stock"
} = {}) {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  const category = normalizeCategoryId(categoryId);
  const search = String(keyword || "").trim().toLowerCase();
  const max = Math.max(1, Math.min(500, Number(limit || 200)));
  const rawItems = normalizedWarehouseId
    ? getWarehouseCatalogItems(normalizedWarehouseId, { includeOffShelf }).map((item, index) =>
        toShopGoods(item, { warehouseId: normalizedWarehouseId, index })
      )
    : buildGlobalShopGoodsFromDetails({ includeOffShelf });
  const items = rawItems
    .filter((item) => (includeOffShelf ? true : item.status === "ON"))
    .filter((item) => (category && category !== "snack" ? item.categoryId === category : true))
    .filter((item) => (search ? item.name.toLowerCase().includes(search) || item.skuId.toLowerCase().includes(search) : true));
  if (sortBy === "stock") {
    items.sort((a, b) => Number(b.availableStock || 0) - Number(a.availableStock || 0));
  }
  return items.slice(0, max);
}

export function getShopProduct({ warehouseId = "", skuId = "" } = {}) {
  const products = listShopProducts({
    warehouseId,
    includeOffShelf: true,
    limit: 500
  });
  const goods = products.find((item) => item.skuId === String(skuId || "").trim()) || null;
  if (!goods) {
    return null;
  }
  const detail = normalizeDetailPayload(goods, getProductDetailPayload(goods.skuId));
  const sameCategoryRecommendations = products.filter(
    (item) => item.skuId !== goods.skuId && item.categoryId === goods.categoryId
  );
  const fallbackRecommendations = products.filter(
    (item) =>
      item.skuId !== goods.skuId &&
      !sameCategoryRecommendations.some((candidate) => candidate.skuId === item.skuId)
  );
  const recommendations = [...sameCategoryRecommendations, ...fallbackRecommendations].slice(0, 6);
  return {
    ...goods,
    ...detail,
    detail,
    recommendations
  };
}

export function buildShopHome({ warehouseId = "", serviceable = false, warehouse = null } = {}) {
  const hotGoods = listShopProducts({ warehouseId, limit: 10 });
  const flashGoods = listShopProducts({ warehouseId, limit: 500, sortBy: "catalog" })
    .filter((item) => Boolean(item.isFlashSale))
    .slice(0, 4);
  return {
    ok: true,
    serviceable,
    browseMode: !String(warehouseId || "").trim(),
    warehouse,
    banners: listShopBanners(),
    categories: listShopCategories(),
    flashGoods,
    hotGoods
  };
}

export function enrichCartForShop(cart = {}, { warehouseId = "" } = {}) {
  const normalizedWarehouseId =
    String(warehouseId || "").trim() ||
    String(cart.warehouseId || "").trim() ||
    String(listShopSourceWarehouses()[0]?.id || "");
  const products = new Map(
    listShopProducts({
      warehouseId: normalizedWarehouseId,
      includeOffShelf: true,
      limit: 500
    }).map((item) => [item.skuId, item])
  );
  const rawItems = Array.isArray(cart.items) ? cart.items : [];
  const shopItems = rawItems
    .map((item) => {
      const goods = products.get(String(item.skuId || ""));
      if (!goods) {
        return null;
      }
      const qty = Math.max(1, Math.floor(Number(item.qty || 1)));
      return {
        ...goods,
        qty,
        checked: item.checked !== false,
        selected: item.checked !== false,
        lineAmount: toAmount(Number(goods.price || 0) * qty, 0)
      };
    })
    .filter(Boolean);
  const selectedItems = shopItems.filter((item) => item.selected !== false);
  const count = selectedItems.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const amount = selectedItems.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0);
  return {
    ...cart,
    warehouseId: normalizedWarehouseId,
    items: rawItems,
    shopItems,
    enrichedItems: shopItems,
    summary: {
      count,
      amount: toAmount(amount, 0),
      selectedSkuIds: selectedItems.map((item) => item.skuId)
    }
  };
}

