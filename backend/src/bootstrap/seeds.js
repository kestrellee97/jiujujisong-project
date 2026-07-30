import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const BOOTSTRAP_SEED_FILE_RAW = String(process.env.MALL_BOOTSTRAP_SEED_FILE || "").trim();
const BOOTSTRAP_SEED_FILE = BOOTSTRAP_SEED_FILE_RAW || "../../config/bootstrap.seed.json";
const BOOTSTRAP_SEED_PROFILE = String(process.env.MALL_BOOTSTRAP_SEED_PROFILE || "")
  .trim()
  .toLowerCase();

function loadBootstrapSeed() {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [];
  if (BOOTSTRAP_SEED_FILE_RAW) candidates.push(BOOTSTRAP_SEED_FILE);
  if (BOOTSTRAP_SEED_PROFILE) candidates.push(`../../config/bootstrap.seed.${BOOTSTRAP_SEED_PROFILE}.json`);
  if (!candidates.includes("../../config/bootstrap.seed.json")) candidates.push("../../config/bootstrap.seed.json");
  for (const candidate of candidates) {
    try {
      const raw = readFileSync(join(currentDir, candidate), "utf8");
      const parsed = JSON.parse(raw);
      return {
        stores: Array.isArray(parsed?.stores) ? parsed.stores : [],
        products: Array.isArray(parsed?.products) ? parsed.products : [],
        inventory: Array.isArray(parsed?.inventory) ? parsed.inventory : []
      };
    } catch (_err) {
      // try next candidate
    }
  }
  return { stores: [], products: [], inventory: [] };
}

function toCents(value) {
  return Math.max(0, Math.round(Number(value || 0) * 100));
}

function toStock(value) {
  return Math.max(0, Math.floor(Number(value || 0)));
}

function ensureDefaultCategory(db, ts) {
  db.prepare(
    `
    INSERT INTO product_category (id, category_name, merchant_code, icon, sort_order, status, created_at, updated_at)
    VALUES ('default-liquor', '默认酒类', '', '', 0, 'ON', ?, ?)
    ON CONFLICT(id) DO NOTHING
  `
  ).run(ts, ts);
}

export function applySeeds(db) {
  const seed = loadBootstrapSeed();
  if (seed.stores.length === 0 && seed.products.length === 0 && seed.inventory.length === 0) {
    return;
  }

  const ts = Date.now();
  ensureDefaultCategory(db, ts);
  const insertStore = db.prepare(`
    INSERT INTO store_main_info (id, store_name, city, lat, lng, business_hours, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'ON', ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  const insertArea = db.prepare(`
    INSERT INTO store_service_area (
      id, store_main_info_id, is_point_area, service_radius, point_order, lat, lng, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertProduct = db.prepare(`
    INSERT INTO product_main_info (
      id, merchant_code, product_name, short_title, subtitle, category_id, brand, origin, abv,
      is_flash_sale, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'default-liquor', ?, ?, ?, ?, 'ON', ?, ?)
    ON CONFLICT(merchant_code) DO NOTHING
  `);
  const insertSpec = db.prepare(`
    INSERT INTO product_spec_price_info (
      id, product_main_info_id, sku_id, spec_name, sale_price_scaled, original_price_scaled,
      per_order_limit, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 'ON', ?, ?)
    ON CONFLICT(sku_id) DO NOTHING
  `);
  const insertInventory = db.prepare(`
    INSERT INTO store_product_inventory (
      id, store_main_info_id, product_main_info_id, product_spec_price_info_id, stock_qty,
      reserved_qty, inventory_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 'ON', ?, ?)
    ON CONFLICT(store_main_info_id, product_spec_price_info_id) DO NOTHING
  `);

  db.exec("BEGIN");
  try {
    for (const store of seed.stores) {
      const storeId = String(store.id || store.storeId || store.warehouseId || "").trim();
      if (!storeId) continue;
      insertStore.run(
        storeId,
        String(store.name || store.storeName || ""),
        String(store.city || ""),
        Number(store.lat || 0),
        Number(store.lng || 0),
        String(store.businessHours || "09:00-23:00"),
        ts,
        ts
      );
      const polygon = Array.isArray(store.serviceAreaPolygon) ? store.serviceAreaPolygon : [];
      if (polygon.length > 0) {
        polygon.forEach((point, index) => {
          insertArea.run(randomUUID(), storeId, 1, Number(store.serviceRadiusKm || 5), index, Number(point[0]), Number(point[1]), ts, ts);
        });
      } else {
        insertArea.run(randomUUID(), storeId, 0, Number(store.serviceRadiusKm || 5), 0, Number(store.lat || 0), Number(store.lng || 0), ts, ts);
      }
    }

    const productBySku = new Map();
    for (const product of seed.products) {
      const skuId = String(product.skuId || "").trim();
      if (!skuId) continue;
      const productId = String(product.productId || product.id || randomUUID());
      const specId = String(product.specId || randomUUID());
      insertProduct.run(
        productId,
        String(product.merchantCode || skuId),
        String(product.name || product.productName || skuId),
        String(product.shortTitle || product.name || skuId),
        String(product.subtitle || ""),
        String(product.brand || ""),
        String(product.origin || ""),
        String(product.abv || ""),
        product.isFlashSale ? 1 : 0,
        ts,
        ts
      );
      insertSpec.run(
        specId,
        productId,
        skuId,
        String(product.specName || product.abv || skuId),
        toCents(product.salePrice ?? product.price),
        toCents(product.originalPrice ?? product.salePrice ?? product.price),
        ts,
        ts
      );
      productBySku.set(skuId, { productId, specId });
    }

    for (const item of seed.inventory) {
      const skuId = String(item.skuId || "").trim();
      const storeId = String(item.storeId || item.warehouseId || "").trim();
      if (!skuId || !storeId) continue;
      let product = productBySku.get(skuId);
      if (!product) {
        const productId = randomUUID();
        const specId = randomUUID();
        insertProduct.run(productId, skuId, String(item.name || skuId), String(item.name || skuId), "", "", "", String(item.abv || ""), 0, ts, ts);
        insertSpec.run(specId, productId, skuId, String(item.abv || skuId), toCents(item.salePrice ?? item.price), toCents(item.originalPrice ?? item.price), ts, ts);
        product = { productId, specId };
        productBySku.set(skuId, product);
      }
      insertInventory.run(randomUUID(), storeId, product.productId, product.specId, toStock(item.stock), ts, ts);
    }
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_rollbackErr) {
      // ignore rollback failure
    }
    throw err;
  }
}
