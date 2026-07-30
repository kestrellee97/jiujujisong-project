import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.C_END_CONTRACT_PORT || 3122);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CONTRACT_DB_PATH = join(
  process.cwd(),
  "data",
  `c-end-contract-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

const CUSTOMER_HEADERS = {
  "content-type": "application/json",
  "x-role": "customer",
  "x-operator": "contract_customer"
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: CUSTOMER_HEADERS,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function must(path, method = "GET", body) {
  const out = await request(path, method, body);
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${method} ${path} -> ${out.status} ${JSON.stringify(out.data)}`);
  }
  return out.data;
}

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) {
        return;
      }
    } catch (_err) {
      // server may still be starting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

async function runContract() {
  const location = { lat: 31.23331, lng: 121.4597 };
  const report = {};

  const home = await must(`/api/shop/home?lat=${location.lat}&lng=${location.lng}`);
  if (!home?.serviceable || !home?.warehouse?.id) {
    throw new Error(`home warehouse invalid: ${JSON.stringify(home)}`);
  }
  if (!Array.isArray(home.categories) || home.categories.length < 3) {
    throw new Error("home categories missing");
  }
  if (!Array.isArray(home.hotGoods) || home.hotGoods.length < 1) {
    throw new Error("home hot goods missing");
  }
  report.warehouseId = home.warehouse.id;
  report.firstSkuId = home.hotGoods[0].skuId;

  const categories = await must("/api/shop/categories");
  if (!categories?.categories?.some((item) => item.id === "beer")) {
    throw new Error("beer category missing");
  }

  const productList = await must(
    `/api/shop/products?warehouseId=${encodeURIComponent(report.warehouseId)}&categoryId=beer`
  );
  if (!Array.isArray(productList.items) || productList.items.length < 1) {
    throw new Error("category product list empty");
  }

  const detail = await must(
    `/api/shop/product/${encodeURIComponent(report.firstSkuId)}?warehouseId=${encodeURIComponent(report.warehouseId)}`
  );
  if (detail?.goods?.skuId !== report.firstSkuId) {
    throw new Error("product detail mismatch");
  }
  if (!detail?.goods?.mainImage || !Array.isArray(detail?.detail?.images) || detail.detail.images.length < 1) {
    throw new Error("product detail images missing");
  }
  if (!Array.isArray(detail?.detail?.detailImages) || detail.detail.detailImages.length < 1) {
    throw new Error("product detail content images missing");
  }
  if (!Array.isArray(detail?.detail?.parameters) || detail.detail.parameters.length < 2) {
    throw new Error("product detail parameters missing");
  }

  const address = await must("/api/address/upsert", "POST", {
    receiverName: "接口验收用户",
    phone: "13800000000",
    city: "上海市",
    detail: "南京西路商圈",
    lat: location.lat,
    lng: location.lng,
    isDefault: true
  });
  if (!address?.address?.id) {
    throw new Error("address upsert missing id");
  }
  report.addressId = address.address.id;

  const addressList = await must("/api/address/list");
  if (!addressList?.addresses?.some((item) => item.id === report.addressId && item.isDefault)) {
    throw new Error("address list missing default address");
  }

  await must("/api/cart/clear", "POST");
  await must("/api/cart/item", "POST", {
    warehouseId: report.warehouseId,
    skuId: report.firstSkuId,
    qty: 2
  });
  const cart = await must(`/api/cart?warehouseId=${encodeURIComponent(report.warehouseId)}`);
  if (!cart?.cart?.shopItems?.[0]?.name || Number(cart.cart.summary?.amount || 0) <= 0) {
    throw new Error("cart enriched item/summary missing");
  }
  report.cartAmount = Number(cart.cart.summary.amount || 0);

  return report;
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const keepDb = String(process.env.C_END_CONTRACT_KEEP_DB || "").trim() === "1";
  const startedAt = Date.now();
  const serverProc = spawn("node", ["src/bootstrap.js"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(PORT),
      MALL_DB_PATH: CONTRACT_DB_PATH,
      WECHAT_REFUND_MODE: process.env.WECHAT_REFUND_MODE || "MOCK"
    }
  });

  try {
    await waitForHealth();
    const report = await runContract();
    report.elapsedMs = Date.now() - startedAt;
    report.dbPath = CONTRACT_DB_PATH;
    console.log("C_END_CONTRACT_OK", JSON.stringify(report, null, 2));
  } catch (err) {
    console.error("C_END_CONTRACT_FAILED", err?.stack || err?.message || err);
    process.exitCode = 1;
  } finally {
    serverProc.kill("SIGTERM");
    await sleep(300);
    if (!keepDb) {
      rmSync(CONTRACT_DB_PATH, { force: true });
    }
  }
}

await main();
