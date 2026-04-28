import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.SMOKE_PORT || 3120);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SMOKE_DB_PATH = join(
  process.cwd(),
  "data",
  `smoke-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

const CUSTOMER_HEADERS = {
  "x-role": "customer",
  "x-operator": "smoke_customer"
};
const OPS_HEADERS = {
  "x-role": "ops",
  "x-operator": "smoke_ops"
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

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) {
        return out.data;
      }
    } catch (_err) {
      // server may still be starting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

async function runSmokeChecks() {
  const location = { lat: 31.2304, lng: 121.4737 };
  const report = {};

  const permissions = await must("/api/meta/permissions", "GET", undefined, CUSTOMER_HEADERS);
  if (!permissions?.version || !permissions?.current) {
    throw new Error("permission snapshot invalid");
  }
  report.permissionVersion = permissions.version;

  const match = await must("/api/dispatch/match", "POST", location, CUSTOMER_HEADERS);
  if (!match?.serviceable || !match?.warehouse?.id) {
    throw new Error(`warehouse match invalid: ${JSON.stringify(match)}`);
  }
  report.warehouseId = match.warehouse.id;
  report.warehouseName = match.warehouse.name;

  const catalog = await must(
    `/api/catalog?warehouseId=${encodeURIComponent(report.warehouseId)}`,
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  const sku = (catalog.items || []).find((item) => Number(item.availableStock || 0) > 0);
  if (!sku) {
    throw new Error("catalog has no in-stock sku");
  }
  report.skuId = sku.skuId;

  const preview = await must(
    "/api/order/preview",
    "POST",
    {
      warehouseId: report.warehouseId,
      ...location,
      userAgeConfirmed: true,
      selectedAddressText: "SMOKE 自动地址",
      items: [{ skuId: report.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );
  if (!preview?.summary) {
    throw new Error("preview summary missing");
  }
  report.previewTotalAmount = Number(preview.summary.totalAmount || 0);

  const reserveForCancel = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: report.warehouseId,
      ...location,
      userAgeConfirmed: true,
      selectedAddressText: "SMOKE 自动地址",
      items: [{ skuId: report.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );
  const createdForCancel = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserveForCancel.reservation.token },
    CUSTOMER_HEADERS
  );
  report.cancelledOrderId = createdForCancel.order.orderId;
  await must(
    "/api/order/cancel",
    "POST",
    {
      orderId: report.cancelledOrderId,
      reason: "SMOKE_CANCEL"
    },
    CUSTOMER_HEADERS
  );
  const cancelledDetail = await must(
    `/api/order/${encodeURIComponent(report.cancelledOrderId)}`,
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  if (String(cancelledDetail.order?.status || "") !== "CANCELLED") {
    throw new Error("cancel flow status mismatch");
  }

  const reserveForPay = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: report.warehouseId,
      ...location,
      userAgeConfirmed: true,
      selectedAddressText: "SMOKE 自动地址",
      items: [{ skuId: report.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );
  const createdForPay = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserveForPay.reservation.token },
    CUSTOMER_HEADERS
  );
  report.paidOrderId = createdForPay.order.orderId;
  await must(
    "/api/order/pay",
    "POST",
    {
      orderId: report.paidOrderId
    },
    CUSTOMER_HEADERS
  );
  const paidDetail = await must(
    `/api/order/${encodeURIComponent(report.paidOrderId)}`,
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  if (String(paidDetail.order?.status || "") !== "PAID") {
    throw new Error("pay flow status mismatch");
  }

  const aftersale = await must(
    "/api/aftersale/apply",
    "POST",
    {
      orderId: report.paidOrderId,
      type: "TICKET",
      reason: "SMOKE_AFTERSALE",
      description: "smoke automation ticket"
    },
    CUSTOMER_HEADERS
  );
  report.afterSaleId = aftersale.ticket?.afterSaleId || "";
  if (!report.afterSaleId) {
    throw new Error("aftersale apply missing afterSaleId");
  }
  const aftersaleList = await must(
    `/api/aftersale/list?orderId=${encodeURIComponent(report.paidOrderId)}&limit=20`,
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  const aftersaleExists = Array.isArray(aftersaleList.tickets)
    ? aftersaleList.tickets.some((item) => item.afterSaleId === report.afterSaleId)
    : false;
  if (!aftersaleExists) {
    throw new Error("aftersale list missing target ticket");
  }

  const dashboard = await must("/api/ops/dashboard/overview?windowDays=7", "GET", undefined, OPS_HEADERS);
  if (!dashboard?.business?.summary) {
    throw new Error("ops dashboard summary missing");
  }
  report.opsGmv = Number(dashboard.business.summary.gmv || 0);

  const metrics = await must("/api/ops/metrics/summary?windowMinutes=5", "GET", undefined, OPS_HEADERS);
  if (!metrics?.summary) {
    throw new Error("ops metrics summary missing");
  }
  report.opsRequestTotal = Number(metrics.summary.total || 0);

  const board = await must("/api/dispatch/board", "GET", undefined, OPS_HEADERS);
  if (!Array.isArray(board?.orders)) {
    throw new Error("dispatch board invalid");
  }
  report.dispatchBoardOrderCount = board.orders.length;

  return report;
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const keepDb = String(process.env.SMOKE_KEEP_DB || "").trim() === "1";
  const startedAt = Date.now();

  const serverProc = spawn("node", ["src/bootstrap.js"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(PORT),
      MALL_DB_PATH: SMOKE_DB_PATH,
      WECHAT_REFUND_MODE: process.env.WECHAT_REFUND_MODE || "MOCK"
    }
  });

  try {
    await waitForHealth();
    const report = await runSmokeChecks();
    report.elapsedMs = Date.now() - startedAt;
    report.port = PORT;
    report.dbPath = SMOKE_DB_PATH;
    console.log("SMOKE_OK", JSON.stringify(report, null, 2));
  } catch (err) {
    console.error("SMOKE_FAILED", err?.stack || err?.message || err);
    process.exitCode = 1;
  } finally {
    serverProc.kill("SIGTERM");
    await sleep(300);
    if (!keepDb) {
      rmSync(SMOKE_DB_PATH, { force: true });
    }
  }
}

main();
