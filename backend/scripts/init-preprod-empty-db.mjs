import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath = resolve(process.env.PREPROD_DB_PATH || join(process.cwd(), "data", "preprod.db"));

mkdirSync(dirname(dbPath), { recursive: true });
if (existsSync(dbPath)) {
  rmSync(dbPath, { force: true });
}

process.env.MALL_DB_PATH = dbPath;
process.env.MALL_BOOTSTRAP_SEED_PROFILE = "preprod";
process.env.MALL_ENABLE_DEFAULT_SHOP_SEED = "false";
process.env.MALL_ENABLE_DEFAULT_RIDER_SEED = "false";
process.env.WECHAT_REFUND_MODE = process.env.WECHAT_REFUND_MODE || "MOCK";

await import("../src/bootstrap/index.js");

const db = new DatabaseSync(dbPath);
function countTable(table) {
  try {
    return Number(db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()?.count || 0);
  } catch (err) {
    if (String(err?.message || "").includes("no such table")) {
      return 0;
    }
    throw err;
  }
}

const tables = [
  "store_main_info",
  "store_service_area",
  "product_category",
  "product_main_info",
  "product_spec_price_info",
  "product_media_info",
  "product_text_info",
  "product_parameter_info",
  "store_product_inventory",
  "home_banner_info",
  "riders",
  "order_main_info",
  "order_item_info",
  "order_payment_info",
  "order_inventory_reservation",
  "user_addresses",
  "after_sale_main_info",
  "after_sale_item_info",
  "refund_info",
  "state_kv"
];
const counts = Object.fromEntries(
  tables.map((table) => [table, countTable(table)])
);
db.close();

const nonEmpty = Object.entries(counts).filter(([, count]) => count !== 0);
if (nonEmpty.length > 0) {
  console.error("PREPROD_EMPTY_DB_FAILED", JSON.stringify({ dbPath, counts }, null, 2));
  process.exit(1);
}

console.log("PREPROD_EMPTY_DB_READY", JSON.stringify({ dbPath, counts }, null, 2));
