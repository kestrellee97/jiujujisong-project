// V2 重构 M8.5：shop 域抽出
// 来源：backend/src/c-end-shop.js shop 展示部分（M8.5 拆分）
// 职责：商品/分类/banner 展示组装 + cart enrichment
// 共享 state：shop_categories / shop_banners table（DB-backed via state-store）

import { getStateDb } from "../../repositories/state-store.js";
import { warehouses } from "../warehouse/data.service.js";
import { getWarehouseCatalogItems } from "../catalog/catalog.service.js";;
import { getAvailableStock } from "../order/reservation.service.js";

const db = getStateDb();

const DEFAULT_CATEGORIES = [
  { id: "beer", name: "啤酒", icon: "啤", sortOrder: 10 },
  { id: "baijiu", name: "白酒", icon: "白", sortOrder: 20 },
  { id: "wine", name: "红酒", icon: "红", sortOrder: 30 },
  { id: "whisky", name: "洋酒", icon: "洋", sortOrder: 40 },
  { id: "snack", name: "更多", icon: "加", sortOrder: 90 }
];

const DEFAULT_BANNERS = [
  {
    id: "banner_party_tonight",
    title: "今晚酒局",
    subtitle: "啤酒整箱最快 30 分钟达",
    sortOrder: 10
  },
  {
    id: "banner_new_user",
    title: "新人礼",
    subtitle: "满 39 立减 8 元",
    sortOrder: 20
  }
];

function now() {
  return Date.now();
}

function ensureShopSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shop_categories (
      category_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ON',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shop_categories_status_sort
      ON shop_categories(status, sort_order ASC);

    CREATE TABLE IF NOT EXISTS shop_banners (
      banner_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ON',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shop_banners_status_sort
      ON shop_banners(status, sort_order ASC);
  `);
}

ensureShopSchema();

function seedShopData() {
  const categoryCount = Number(db.prepare("SELECT COUNT(*) AS count FROM shop_categories").get()?.count || 0);
  const bannerCount = Number(db.prepare("SELECT COUNT(*) AS count FROM shop_banners").get()?.count || 0);
  const ts = now();
  if (categoryCount === 0) {
    const insertCategory = db.prepare(`
      INSERT INTO shop_categories (category_id, name, icon, sort_order, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'ON', ?, ?)
    `);
    for (const item of DEFAULT_CATEGORIES) {
      insertCategory.run(item.id, item.name, item.icon, item.sortOrder, ts, ts);
    }
  }
  if (bannerCount === 0) {
    const insertBanner = db.prepare(`
      INSERT INTO shop_banners (banner_id, title, subtitle, sort_order, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'ON', ?, ?)
    `);
    for (const item of DEFAULT_BANNERS) {
      insertBanner.run(item.id, item.title, item.subtitle, item.sortOrder, ts, ts);
    }
  }
}

seedShopData();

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

export function inferCategoryId(name = "") {
  const text = String(name || "");
  if (text.includes("白") || text.includes("二锅头") || text.includes("茅台") || text.includes("五粮液")) {
    return "baijiu";
  }
  if (text.includes("红酒") || text.includes("葡萄") || text.includes("干红")) {
    return "wine";
  }
  if (text.includes("杰克") || text.includes("威士忌") || text.toLowerCase().includes("whisky")) {
    return "whisky";
  }
  return "beer";
}

export function listShopCategories({ includeOffShelf = false } = {}) {
  const rows = db
    .prepare(
      `
      SELECT category_id, name, icon, sort_order, status
      FROM shop_categories
      ${includeOffShelf ? "" : "WHERE status = 'ON'"}
      ORDER BY sort_order ASC, category_id ASC
    `
    )
    .all();
  return rows.map((row) => ({
    id: String(row.category_id || ""),
    name: String(row.name || ""),
    icon: String(row.icon || ""),
    sortOrder: Number(row.sort_order || 0),
    status: String(row.status || "ON")
  }));
}

export function listShopBanners({ limit = 5 } = {}) {
  const max = Math.max(1, Math.min(20, Number(limit || 5)));
  return db
    .prepare(
      `
      SELECT banner_id, title, subtitle, sort_order
      FROM shop_banners
      WHERE status = 'ON'
      ORDER BY sort_order ASC, banner_id ASC
      LIMIT ?
    `
    )
    .all(max)
    .map((row) => ({
      id: String(row.banner_id || ""),
      title: String(row.title || ""),
      subtitle: String(row.subtitle || ""),
      sortOrder: Number(row.sort_order || 0)
    }));
}

function toShopGoods(item = {}, { warehouseId = "", index = 0 } = {}) {
  const categoryId = normalizeCategoryId(item.categoryId) || inferCategoryId(item.name);
  const price = toAmount(item.effectivePrice ?? item.price, 0);
  const stock = getAvailableStock(warehouseId, item.skuId, item.stock);
  return {
    skuId: String(item.skuId || ""),
    spuId: String(item.spuId || ""),
    name: String(item.name || ""),
    coverText: String(item.name || "酒局").slice(0, 2) || "酒局",
    categoryId,
    price,
    effectivePrice: price,
    originalPrice: toAmount(item.originalPrice ?? item.price ?? price, price),
    sales: Number(item.sales || 80 + index * 17),
    availableStock: Number(stock || 0),
    stock: Number(item.stock || 0),
    abv: String(item.abv || ""),
    status: String(item.status || "ON"),
    perOrderLimit: Number(item.perOrderLimit || 24),
    specs: item.specs || {},
    tags: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : ["极速达"],
    priceTags: Array.isArray(item.priceTags) ? item.priceTags : [],
    batchCount: Number(item.batchCount || 0),
    nearestExpireAt: item.nearestExpireAt || null,
    warehouseId
  };
}

export function listShopProducts({
  warehouseId = "",
  categoryId = "",
  keyword = "",
  includeOffShelf = false,
  limit = 200
} = {}) {
  const normalizedWarehouseId = String(warehouseId || "").trim();
  if (!normalizedWarehouseId) {
    return [];
  }
  const category = normalizeCategoryId(categoryId);
  const search = String(keyword || "").trim().toLowerCase();
  const max = Math.max(1, Math.min(500, Number(limit || 200)));
  return getWarehouseCatalogItems(normalizedWarehouseId, { includeOffShelf })
    .map((item, index) => toShopGoods(item, { warehouseId: normalizedWarehouseId, index }))
    .filter((item) => (includeOffShelf ? true : item.status === "ON"))
    .filter((item) => (category && category !== "snack" ? item.categoryId === category : true))
    .filter((item) => (search ? item.name.toLowerCase().includes(search) || item.skuId.toLowerCase().includes(search) : true))
    .sort((a, b) => Number(b.availableStock || 0) - Number(a.availableStock || 0))
    .slice(0, max);
}

export function getShopProduct({ warehouseId = "", skuId = "" } = {}) {
  const products = listShopProducts({
    warehouseId,
    includeOffShelf: true,
    limit: 500
  });
  return products.find((item) => item.skuId === String(skuId || "").trim()) || null;
}

export function buildShopHome({ warehouseId = "", serviceable = false, warehouse = null } = {}) {
  const hotGoods = serviceable
    ? listShopProducts({ warehouseId, limit: 10 }).filter((item) => Number(item.availableStock || 0) > 0)
    : [];
  return {
    ok: true,
    serviceable,
    warehouse,
    banners: listShopBanners(),
    categories: listShopCategories(),
    hotGoods
  };
}

export function enrichCartForShop(cart = {}, { warehouseId = "" } = {}) {
  const normalizedWarehouseId =
    String(warehouseId || "").trim() ||
    String(cart.warehouseId || "").trim() ||
    String(warehouses[0]?.id || "");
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

