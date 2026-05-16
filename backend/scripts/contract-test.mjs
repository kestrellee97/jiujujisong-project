import { mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.CONTRACT_PORT || 3121);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CONTRACT_DB_PATH = join(
  process.cwd(),
  "data",
  `contract-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

const CUSTOMER_HEADERS = {
  "x-role": "customer",
  "x-operator": "contract_customer"
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body, headers = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function must(path, method = "GET", body, headers = {}) {
  const out = await request(path, method, body, headers);
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${method} ${path} -> ${out.status} ${JSON.stringify(out.data)}`);
  }
  return out.data;
}

function assertObjectKeys(obj, keys, context) {
  for (const key of keys) {
    if (!(key in (obj || {}))) {
      throw new Error(`contract key missing: ${context}.${key}`);
    }
  }
}

function assertOpenApiDoc() {
  const specPath = join(process.cwd(), "openapi", "openapi.v1.yaml");
  const spec = readFileSync(specPath, "utf8");
  const requiredPathSnippets = [
    "/health:",
    "/api/dispatch/match:",
    "/api/catalog:",
    "/api/order/preview:",
    "/api/order/reserve:",
    "/api/order/create:",
    "/api/order/pay:",
    "/api/aftersale/apply:"
  ];
  for (const snippet of requiredPathSnippets) {
    if (!spec.includes(snippet)) {
      throw new Error(`openapi path missing: ${snippet}`);
    }
  }
}

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) {
        return out.data;
      }
    } catch (_err) {
      // server may still booting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

async function runContractChecks() {
  assertOpenApiDoc();
  const health = await must("/health");
  assertObjectKeys(health, ["ok", "service", "storage"], "health");

  const location = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", location, CUSTOMER_HEADERS);
  assertObjectKeys(match, ["serviceable"], "dispatch.match");
  if (!match.serviceable || !match.warehouse?.id) {
    throw new Error("dispatch.match warehouse missing");
  }
  const warehouseId = match.warehouse.id;

  const catalog = await must(
    `/api/catalog?warehouseId=${encodeURIComponent(warehouseId)}`,
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  assertObjectKeys(catalog, ["warehouseId", "items"], "catalog");
  if (!Array.isArray(catalog.items) || catalog.items.length === 0) {
    throw new Error("catalog.items empty");
  }
  const sku = catalog.items.find((item) => Number(item.availableStock || 0) > 0);
  if (!sku) {
    throw new Error("catalog no in-stock sku");
  }

  const preview = await must(
    "/api/order/preview",
    "POST",
    {
      warehouseId,
      ...location,
      userAgeConfirmed: true,
      selectedAddressText: "CONTRACT 地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );
  assertObjectKeys(preview, ["summary"], "order.preview");

  const reserve = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId,
      ...location,
      userAgeConfirmed: true,
      selectedAddressText: "CONTRACT 地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );
  assertObjectKeys(reserve, ["summary", "reservation"], "order.reserve");
  if (!reserve.reservation?.token) {
    throw new Error("reservation.token missing");
  }

  const created = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserve.reservation.token },
    CUSTOMER_HEADERS
  );
  assertObjectKeys(created, ["order"], "order.create");
  if (!created.order?.orderId) {
    throw new Error("order.create orderId missing");
  }

  const paid = await must(
    "/api/order/pay",
    "POST",
    { orderId: created.order.orderId },
    CUSTOMER_HEADERS
  );
  assertObjectKeys(paid, ["order"], "order.pay");

  const afterSale = await must(
    "/api/aftersale/apply",
    "POST",
    {
      orderId: created.order.orderId,
      type: "TICKET",
      reason: "CONTRACT_AFTERSALE"
    },
    CUSTOMER_HEADERS
  );
  assertObjectKeys(afterSale, ["ticket"], "aftersale.apply");
  if (!afterSale.ticket?.afterSaleId) {
    throw new Error("aftersale.apply afterSaleId missing");
  }
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const keepDb = String(process.env.CONTRACT_KEEP_DB || "").trim() === "1";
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
    await runContractChecks();
    console.log(
      "CONTRACT_OK",
      JSON.stringify(
        {
          port: PORT,
          dbPath: CONTRACT_DB_PATH
        },
        null,
        2
      )
    );
  } catch (err) {
    console.error("CONTRACT_FAILED", err?.stack || err?.message || err);
    process.exitCode = 1;
  } finally {
    serverProc.kill("SIGTERM");
    await sleep(300);
    if (!keepDb) {
      try {
        rmSync(CONTRACT_DB_PATH, { force: true });
      } catch (_err) {
        // ignore cleanup errors
      }
    }
  }
}

main();
