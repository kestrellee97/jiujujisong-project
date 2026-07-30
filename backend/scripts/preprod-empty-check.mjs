import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const PORT = Number(process.env.PREPROD_CHECK_PORT || 3130);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(
  process.cwd(),
  "data",
  `preprod-check-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

const CUSTOMER_HEADERS = {
  "content-type": "application/json",
  "x-role": "customer",
  "x-operator": "preprod_check_customer"
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body, headers = CUSTOMER_HEADERS) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function expect2xx(path, method = "GET", body) {
  const out = await request(path, method, body);
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${method} ${path} -> ${out.status} ${JSON.stringify(out.data)}`);
  }
  return out.data;
}

async function expectStatus(path, expectedStatus, method = "GET", body) {
  const out = await request(path, method, body);
  if (out.status !== expectedStatus) {
    throw new Error(
      `${method} ${path} expected ${expectedStatus}, got ${out.status} ${JSON.stringify(out.data)}`
    );
  }
  return out.data;
}

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) return out.data;
    } catch (_err) {
      // server may still be starting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

function countTables() {
  const db = new DatabaseSync(DB_PATH);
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
    tables.map((table) => [
      table,
      Number(db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()?.count || 0)
    ])
  );
  db.close();
  return counts;
}

function assertEmptyCounts(counts) {
  const nonEmpty = Object.entries(counts).filter(([, count]) => count !== 0);
  if (nonEmpty.length > 0) {
    throw new Error(`preprod db is not empty: ${JSON.stringify(counts)}`);
  }
}

async function runChecks() {
  const location = { lat: 39.9219, lng: 116.44355 };
  const report = {};

  const health = await waitForHealth();
  report.health = health.ok === true;

  const initialCounts = countTables();
  assertEmptyCounts(initialCounts);
  report.emptyCounts = initialCounts;

  const home = await expect2xx("/api/customer/v2/home");
  if (!home.ok || !Array.isArray(home.hotGoods) || home.hotGoods.length !== 0) {
    throw new Error(`customer v2 home should be empty: ${JSON.stringify(home)}`);
  }

  if (!Array.isArray(home.categories) || home.categories.length !== 0) {
    throw new Error(`categories should be empty: ${JSON.stringify(home)}`);
  }

  const products = await expect2xx("/api/customer/v2/catalog");
  if (!Array.isArray(products.items) || products.items.length !== 0) {
    throw new Error(`products should be empty: ${JSON.stringify(products)}`);
  }

  await expectStatus("/api/customer/v2/product/preprod-empty-sku", 404);
  await expectStatus("/api/catalog?warehouseId=preprod-empty-wh", 410);

  const dispatch = await expect2xx("/api/dispatch/match", "POST", location);
  if (dispatch.serviceable !== false) {
    throw new Error(`dispatch should be unserviceable with empty warehouse table: ${JSON.stringify(dispatch)}`);
  }

  const addressCheck = await expect2xx("/api/address/check", "POST", location);
  if (addressCheck.serviceable !== false) {
    throw new Error(`address check should be unserviceable with empty warehouse table: ${JSON.stringify(addressCheck)}`);
  }

  const addresses = await expect2xx("/api/address/list");
  if (!Array.isArray(addresses.addresses) || addresses.addresses.length !== 0) {
    throw new Error(`address list should be empty: ${JSON.stringify(addresses)}`);
  }

  const cart = await expect2xx("/api/cart");
  if (!cart.cart || !Array.isArray(cart.cart.shopItems) || cart.cart.shopItems.length !== 0) {
    throw new Error(`cart should be empty: ${JSON.stringify(cart)}`);
  }

  const orders = await expect2xx("/api/customer/v2/orders?limit=100");
  if (!Array.isArray(orders.orders) || orders.orders.length !== 0) {
    throw new Error(`orders should be empty: ${JSON.stringify(orders)}`);
  }

  const aftersale = await expect2xx("/api/aftersale/list?limit=100");
  if (!Array.isArray(aftersale.tickets) || aftersale.tickets.length !== 0) {
    throw new Error(`aftersale list should be empty: ${JSON.stringify(aftersale)}`);
  }

  await expect2xx("/api/meta/permissions");
  await expect2xx("/api/member/coupons");

  await expectStatus("/api/order/preprod-missing-order", 404);
  await expectStatus("/api/order/pay", 404, "POST", { orderId: "preprod-missing-order" });
  await expectStatus("/api/order/cancel", 404, "POST", { orderId: "preprod-missing-order" });
  await expectStatus("/api/aftersale/apply", 404, "POST", {
    orderId: "preprod-missing-order",
    type: "REFUND",
    reason: "preprod empty check",
    requestedAmount: 1
  });

  report.routes = {
    shop: true,
    dispatch: true,
    address: true,
    cart: true,
    order: true,
    aftersale: true,
    member: true,
    meta: true
  };
  return report;
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const startedAt = Date.now();
  const serverProc = spawn("node", ["src/bootstrap.js"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "staging",
      PORT: String(PORT),
      MALL_DB_PATH: DB_PATH,
      MALL_BOOTSTRAP_SEED_PROFILE: "preprod",
      MALL_ENABLE_DEFAULT_SHOP_SEED: "false",
      MALL_ENABLE_DEFAULT_RIDER_SEED: "false",
      WECHAT_REFUND_MODE: process.env.WECHAT_REFUND_MODE || "MOCK"
    }
  });

  try {
    const report = await runChecks();
    report.elapsedMs = Date.now() - startedAt;
    report.dbPath = DB_PATH;
    console.log("PREPROD_EMPTY_CHECK_OK", JSON.stringify(report, null, 2));
  } catch (err) {
    console.error("PREPROD_EMPTY_CHECK_FAILED", err?.stack || err?.message || err);
    process.exitCode = 1;
  } finally {
    serverProc.kill("SIGTERM");
    await sleep(300);
    rmSync(DB_PATH, { force: true });
  }
}

await main();
