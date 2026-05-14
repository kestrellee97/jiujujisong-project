// M0 Tier-1: 骑手位置上报 + 配送追踪 回归
// 覆盖：POST /api/dispatch/rider/location, GET /api/dispatch/track/:orderId
// 注意：rider/location 用 orderId（订单维度上报），不是 riderId

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.RIDER_PORT || 3133);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_DIR = process.env.REGRESSION_DB_DIR || join(process.cwd(), "data");
const DB_PATH = join(DB_DIR, `rider-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`);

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

async function createPaidOrder() {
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
      selectedAddressText: "M0 骑手回归地址",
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
  await must("/api/order/pay", "POST", { orderId: created.order.orderId }, CUSTOMER_HEADERS);
  return created.order.orderId;
}

async function pickRider() {
  const list = await must("/api/riders", "GET", undefined, OPS_HEADERS);
  const riders = list.riders || [];
  if (riders.length === 0) throw new Error("无可用 riders");
  return riders[0];
}

async function runChecks() {
  const report = {};

  // 准备：创建已支付订单 + 派单
  const orderId = await createPaidOrder();
  const rider = await pickRider();
  await must(
    "/api/dispatch/accept",
    "POST",
    { orderId, riderId: rider.riderId, riderName: rider.riderName || "骑手测试" },
    OPS_HEADERS
  );
  report.orderId = orderId;
  report.riderId = rider.riderId;

  // 1. 上报第一个位置
  const upd1 = await must(
    "/api/dispatch/rider/location",
    "POST",
    { orderId, lat: 31.2305, lng: 121.4738, speedKmh: 25 },
    OPS_HEADERS
  );
  assert(upd1.ok === true, "上报 1 ok=true");
  assert(upd1.order?.riderLastLocation, "order.riderLastLocation 存在");

  // 2. track 查询
  const track1 = await must(`/api/dispatch/track/${orderId}`, "GET", undefined, CUSTOMER_HEADERS);
  assert(track1.ok === true, "track ok=true");
  assert(track1.orderId === orderId, "track 返回 orderId");
  assert(Array.isArray(track1.riderTrack), "riderTrack 是数组");
  assert(track1.riderTrack.length >= 1, "riderTrack 至少 1 个点");

  // 3. 连续上报 2 个点
  await must(
    "/api/dispatch/rider/location",
    "POST",
    { orderId, lat: 31.2310, lng: 121.4745, speedKmh: 28 },
    OPS_HEADERS
  );
  await must(
    "/api/dispatch/rider/location",
    "POST",
    { orderId, lat: 31.2315, lng: 121.4750, speedKmh: 30 },
    OPS_HEADERS
  );

  const track2 = await must(`/api/dispatch/track/${orderId}`, "GET", undefined, CUSTOMER_HEADERS);
  assert(track2.riderTrack.length >= 3, `多次上报后 track 至少 3 点, got ${track2.riderTrack.length}`);
  // 最后一次坐标应反映出来
  assert(
    track2.riderLastLocation && Math.abs(track2.riderLastLocation.lat - 31.2315) < 1e-6,
    "riderLastLocation 反映最新上报"
  );

  // 4. 缺 orderId → 400
  const missing = await request(
    "/api/dispatch/rider/location",
    "POST",
    { lat: 31, lng: 121 },
    OPS_HEADERS
  );
  assert(missing.status === 400, `缺 orderId 应 400, got ${missing.status}`);

  // 5. 不存在订单 → 404
  const notFound = await request(
    "/api/dispatch/rider/location",
    "POST",
    { orderId: "order_not_exist", lat: 31, lng: 121 },
    OPS_HEADERS
  );
  assert(notFound.status === 404, `不存在订单 应 404, got ${notFound.status}`);

  // 6. customer 角色上报 → 403
  const denied = await request(
    "/api/dispatch/rider/location",
    "POST",
    { orderId, lat: 31, lng: 121 },
    CUSTOMER_HEADERS
  );
  assert(denied.status === 403, `customer 应 403, got ${denied.status}`);

  // 7. track 不存在订单 → 404
  const trackNotFound = await request(`/api/dispatch/track/order_not_exist`, "GET");
  assert(trackNotFound.status === 404, `track 不存在订单 应 404, got ${trackNotFound.status}`);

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
    console.log("[rider-location-regression] OK", JSON.stringify(report));
  } catch (err) {
    exitCode = 1;
    console.error("[rider-location-regression] FAILED:", err?.message || err);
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
