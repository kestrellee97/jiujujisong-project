// V2 重构 M1 Round 2：种子数据加载
// 来源：原 data.js#loadBootstrapSeed + ensureSeedData
// 仅在表为空时灌入（幂等）

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BOOTSTRAP_SEED_FILE_RAW = String(process.env.MALL_BOOTSTRAP_SEED_FILE || "").trim();
const BOOTSTRAP_SEED_FILE = BOOTSTRAP_SEED_FILE_RAW || "../../config/bootstrap.seed.json";
const BOOTSTRAP_SEED_PROFILE = String(process.env.MALL_BOOTSTRAP_SEED_PROFILE || "")
  .trim()
  .toLowerCase();

function loadBootstrapSeed() {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [];
  if (BOOTSTRAP_SEED_FILE_RAW) {
    candidates.push(BOOTSTRAP_SEED_FILE);
  }
  if (BOOTSTRAP_SEED_PROFILE) {
    candidates.push(`../../config/bootstrap.seed.${BOOTSTRAP_SEED_PROFILE}.json`);
  }
  if (!candidates.includes("../../config/bootstrap.seed.json")) {
    candidates.push("../../config/bootstrap.seed.json");
  }
  for (const candidate of candidates) {
    const seedPath = join(currentDir, candidate);
    try {
      const raw = readFileSync(seedPath, "utf8");
      const parsed = JSON.parse(raw);
      return {
        warehouses: Array.isArray(parsed?.warehouses) ? parsed.warehouses : [],
        catalogItems: Array.isArray(parsed?.catalogItems) ? parsed.catalogItems : []
      };
    } catch (_err) {
      // try next candidate
    }
  }
  return {
    warehouses: [],
    catalogItems: []
  };
}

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

export function applySeeds(db) {
  const warehouseCount = Number(
    db.prepare("SELECT COUNT(*) AS count FROM warehouses").get()?.count || 0
  );
  const itemCount = Number(
    db.prepare("SELECT COUNT(*) AS count FROM warehouse_catalog_items").get()?.count || 0
  );
  if (warehouseCount > 0 && itemCount > 0) {
    return;
  }

  const seed = loadBootstrapSeed();
  const insertWarehouse = db.prepare(`
    INSERT INTO warehouses (
      id, name, city, lat, lng, service_radius_km, business_hours, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPoint = db.prepare(`
    INSERT INTO warehouse_service_area_points (warehouse_id, point_order, lat, lng)
    VALUES (?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO warehouse_catalog_items (
      warehouse_id, sku_id, name, price, stock, abv, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'ON', ?, ?)
  `);
  const currentTs = Date.now();

  db.exec("BEGIN");
  try {
    for (const wh of seed.warehouses) {
      insertWarehouse.run(
        wh.id,
        wh.name,
        wh.city,
        Number(wh.lat),
        Number(wh.lng),
        Number(wh.serviceRadiusKm),
        wh.businessHours,
        currentTs,
        currentTs
      );
      (wh.serviceAreaPolygon || []).forEach((point, index) => {
        insertPoint.run(wh.id, index + 1, Number(point[0]), Number(point[1]));
      });
    }
    for (const item of seed.catalogItems) {
      insertItem.run(
        item.warehouseId,
        item.skuId,
        item.name,
        toAmount(item.price, 0),
        toStock(item.stock, 0),
        String(item.abv || ""),
        currentTs,
        currentTs
      );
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
