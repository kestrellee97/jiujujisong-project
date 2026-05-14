// M0 Tier-1: 订单履约/过期 回归
// 覆盖：POST /api/order/fulfill/start, POST /api/order/fulfill/complete, POST /api/order/expire/run
// 关注：状态流转 PAID→FULFILLING→COMPLETED；UNPAID 订单被 expire 清；幂等

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.FULFILLMENT_PORT || 3131);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_DIR = process.env.REGRESSION_DB_DIR || join(process.cwd(), "data");
const DB_PATH = join(DB_DIR, `fulfillment-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`);

const CUSTOMER_HEADERS = { "x-role": "customer", "x-operator": "regression_customer" };
const OPS_HEADERS = { "x-role": "ops", "x-operator": "regression_ops" };

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body, headers = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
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
      if (out.status === 200 && out.data?.ok) return out.data;
    } catch (_) {}
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

function assert(cond, msg) {
  if (!cond) throw new Error(`assertion failed: ${msg}`);
}

async function createOrder({ paid }) {
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos, CUSTOMER_HEADERS);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`, "GET", undefined, CUSTOMER_HEADERS);
  const sku = (catalog.items || [])[0];
  if (!sku) throw new Error("catalog empty");

  const reserve = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      selectedAddressText: "M0 履约回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    CUSTOMER_HEADERS
  );

  const created = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserve.reservation.token },
    CUSTOMER_HEADERS
  );

  const orderId = created.order.orderId;
  if (paid) {
    await must("/api/order/pay", "POST", { orderId }, CUSTOMER_HEADERS);
  }
  return orderId;
}

async function getOrderStatus(orderId) {
  const detail = await must(`/api/order/${orderId}`, "GET", undefined, CUSTOMER_HEADERS);
  return detail.order?.status;
}

async function runChecks() {
  const report = {};

  // === 路径 A：PAID → FULFILLING → COMPLETED ===
  const orderA = await createOrder({ paid: true });
  assert((await getOrderStatus(orderA)) === "PAID", "新订单付款后应为 PAID");

  // 1. fulfill/start
  const startResp = await must("/api/order/fulfill/start", "POST", { orderId: orderA }, OPS_HEADERS);
  assert(startResp.ok === true, "fulfill/start ok=true");
  assert(startResp.order?.status === "FULFILLING", "fulfill/start 后状态 FULFILLING");

  // 2. fulfill/start 缺 orderId → 400
  const startMissing = await request("/api/order/fulfill/start", "POST", {}, OPS_HEADERS);
  assert(startMissing.status === 400, `fulfill/start 缺 orderId 应 400, got ${startMissing.status}`);
  assert(startMissing.data?.code === "MISSING_ORDER_ID", "错误码 MISSING_ORDER_ID");

  // 3. fulfill/start 不存在订单 → 404
  const startNotFound = await request(
    "/api/order/fulfill/start",
    "POST",
    { orderId: "nonexistent_xxx" },
    OPS_HEADERS
  );
  assert(startNotFound.status === 404, `不存在订单 fulfill/start 应 404, got ${startNotFound.status}`);

  // 4. fulfill/complete
  const completeResp = await must(
    "/api/order/fulfill/complete",
    "POST",
    { orderId: orderA },
    OPS_HEADERS
  );
  assert(completeResp.ok === true, "fulfill/complete ok=true");
  assert(completeResp.order?.status === "COMPLETED", "fulfill/complete 后状态 COMPLETED");

  // 5. COMPLETED 订单再次 fulfill/complete → 400（不应再次推进）
  const completeAgain = await request(
    "/api/order/fulfill/complete",
    "POST",
    { orderId: orderA },
    OPS_HEADERS
  );
  assert(completeAgain.status === 400, `COMPLETED 重复 complete 应 400, got ${completeAgain.status}`);

  // === 路径 B：PENDING_PAYMENT 订单 expire ===
  // 注：默认 payExpireAt = createdAt + 15min，新建订单不会立即被清——
  // 只断言接口契约（ok / 数组），不强制清空本订单
  const orderB = await createOrder({ paid: false });
  assert(
    (await getOrderStatus(orderB)) === "PENDING_PAYMENT",
    "未付款订单应为 PENDING_PAYMENT"
  );

  // 6. expire/run（无 body）
  const expired = await must("/api/order/expire/run", "POST", {}, OPS_HEADERS);
  assert(expired.ok === true, "expire/run ok=true");
  assert(Array.isArray(expired.expiredOrderIds), "expiredOrderIds 是数组");
  report.expiredCountFirstRun = expired.expiredOrderIds.length;

  // 7. expire/run 幂等：再跑一次不报错
  const expiredAgain = await must("/api/order/expire/run", "POST", {}, OPS_HEADERS);
  assert(expiredAgain.ok === true, "expire/run 重复调用 ok");

  // 8. orderB 因为 payExpireAt 还没到，status 仍应是 PENDING_PAYMENT
  assert(
    (await getOrderStatus(orderB)) === "PENDING_PAYMENT",
    "未到 payExpireAt 的订单不应被清"
  );

  // === 路径 C：PAID 订单不被 expire 误清 ===
  const orderC = await createOrder({ paid: true });
  await must("/api/order/expire/run", "POST", {}, OPS_HEADERS);
  const cStatus = await getOrderStatus(orderC);
  assert(cStatus === "PAID", `PAID 订单不应被 expire 清，状态 ${cStatus}`);

  report.orderA = orderA;
  report.orderB = orderB;
  report.orderC = orderC;
  return report;
}

async function main() {
  mkdirSync(DB_DIR, { recursive: true });

  const child = spawn("node", ["src/bootstrap.js"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      MALL_DB_PATH: DB_PATH,
      WECHAT_REFUND_MODE: "MOCK",
      WECHAT_CALLBACK_SIGN_SECRET: "regression_secret"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stderr = "";
  child.stdout.on("data", () => {});
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  let exitCode = 0;
  try {
    await waitForHealth();
    const report = await runChecks();
    console.log("[fulfillment-regression] OK", JSON.stringify(report));
  } catch (err) {
    exitCode = 1;
    console.error("[fulfillment-regression] FAILED:", err?.message || err);
    if (stderr) console.error("--- server stderr ---\n" + stderr);
  } finally {
    child.kill("SIGTERM");
    await sleep(200);
    if (!process.env.KEEP_DB) {
      try {
        rmSync(DB_PATH);
        rmSync(`${DB_PATH}-wal`, { force: true });
        rmSync(`${DB_PATH}-shm`, { force: true });
      } catch (_) {}
    }
  }
  process.exit(exitCode);
}

main();
