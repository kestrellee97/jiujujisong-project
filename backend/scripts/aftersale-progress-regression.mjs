// M0 Tier-1: 售后 progress 推进 回归
// 覆盖：POST /api/aftersale/progress
// 行为：根据 ticket.type 匹配 action：
//   REFUND  → REFUND_DONE（要求 finance/admin 角色）
//   RETURN  → RETURN_PICKED → RETURN_RECEIVED → RETURN_RESTOCKED
//   RESEND  → RESEND_SHIPPED → RESEND_DELIVERED
//   TICKET  → TICKET_RESOLVED
// 推进前 ticket 必须先 review APPROVED

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.AFTERSALE_PORT || 3132);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_DIR = process.env.REGRESSION_DB_DIR || join(process.cwd(), "data");
const DB_PATH = join(DB_DIR, `aftersale-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`);

const CUSTOMER_HEADERS = { "x-role": "customer", "x-operator": "regression_customer" };
const OPS_HEADERS = { "x-role": "ops", "x-operator": "regression_ops" };
const FINANCE_HEADERS = { "x-role": "finance", "x-operator": "regression_finance" };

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
      selectedAddressText: "M0 售后回归地址",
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

async function applyAndApprove(orderId, type, requestedAmount) {
  const apply = await must(
    "/api/aftersale/apply",
    "POST",
    {
      orderId,
      type,
      reason: `M0 ${type} 测试`,
      description: "regression",
      requestedAmount
    },
    CUSTOMER_HEADERS
  );
  const afterSaleId = apply.ticket.afterSaleId;
  await must(
    "/api/aftersale/review",
    "POST",
    { afterSaleId, decision: "APPROVE", approvedAmount: requestedAmount },
    OPS_HEADERS
  );
  const detail = await must(`/api/aftersale/${afterSaleId}`, "GET", undefined, CUSTOMER_HEADERS);
  assert(detail.ticket.status === "APPROVED", `${type} 单 review 后应 APPROVED`);
  return afterSaleId;
}

async function runChecks() {
  const report = {};

  // === REFUND 类型 ===
  const orderRefund = await createPaidOrder();
  const refundId = await applyAndApprove(orderRefund, "REFUND", 1);

  // 1. ops 角色推进 REFUND_DONE → 403（需 finance/admin）
  const opsTry = await request(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: refundId, action: "REFUND_DONE" },
    OPS_HEADERS
  );
  assert(opsTry.status === 403, `ops 推进 REFUND_DONE 应 403, got ${opsTry.status}`);

  // 2. finance 角色推进 REFUND_DONE → 200
  const refundDone = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: refundId, action: "REFUND_DONE" },
    FINANCE_HEADERS
  );
  assert(refundDone.ok === true, "REFUND_DONE ok=true");
  assert(refundDone.ticket.status === "COMPLETED", "REFUND_DONE 后状态 COMPLETED");

  // === RETURN 类型 ===
  const orderReturn = await createPaidOrder();
  const returnId = await applyAndApprove(orderReturn, "RETURN", 1);

  // 3. RETURN_PICKED
  const picked = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: returnId, action: "RETURN_PICKED", reverseWaybillNo: "RW-001" },
    OPS_HEADERS
  );
  assert(picked.ticket.status === "PROCESSING", "RETURN_PICKED 后状态 PROCESSING");

  // 4. RETURN_RECEIVED
  const received = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: returnId, action: "RETURN_RECEIVED" },
    OPS_HEADERS
  );
  assert(received.ticket.status === "PROCESSING", "RETURN_RECEIVED 后状态 PROCESSING");

  // 5. RETURN_RESTOCKED
  const restocked = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: returnId, action: "RETURN_RESTOCKED" },
    OPS_HEADERS
  );
  assert(restocked.ticket.status === "COMPLETED", "RETURN_RESTOCKED 后状态 COMPLETED");

  // === RESEND 类型 ===
  const orderResend = await createPaidOrder();
  const resendId = await applyAndApprove(orderResend, "RESEND", 1);

  // 6. RESEND_SHIPPED
  const shipped = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: resendId, action: "RESEND_SHIPPED", logisticsNo: "SF-001" },
    OPS_HEADERS
  );
  assert(shipped.ticket.status === "PROCESSING", "RESEND_SHIPPED 后状态 PROCESSING");

  // 7. RESEND_DELIVERED
  const delivered = await must(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: resendId, action: "RESEND_DELIVERED" },
    OPS_HEADERS
  );
  assert(delivered.ticket.status === "COMPLETED", "RESEND_DELIVERED 后状态 COMPLETED");

  // === 异常路径 ===
  // 8. 空 body → 400
  const empty = await request("/api/aftersale/progress", "POST", {}, OPS_HEADERS);
  assert(empty.status === 400, `空 body 应 400, got ${empty.status}`);

  // 9. 不存在 afterSaleId → 404
  const notFound = await request(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: "as_not_exist", action: "REFUND_DONE" },
    FINANCE_HEADERS
  );
  assert(notFound.status === 404, `不存在 afterSaleId 应 404, got ${notFound.status}`);

  // 10. customer 角色 → 403
  const customerDenied = await request(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: refundId, action: "REFUND_DONE" },
    CUSTOMER_HEADERS
  );
  assert(customerDenied.status === 403, `customer 应 403, got ${customerDenied.status}`);

  // 11. type 与 action 不匹配 → 400（用 RETURN_PICKED 推 REFUND 单）
  const orderMismatch = await createPaidOrder();
  const mismatchId = await applyAndApprove(orderMismatch, "REFUND", 1);
  const mismatch = await request(
    "/api/aftersale/progress",
    "POST",
    { afterSaleId: mismatchId, action: "RETURN_PICKED" },
    FINANCE_HEADERS
  );
  assert(mismatch.status === 400, `REFUND 单推 RETURN action 应 400, got ${mismatch.status}`);

  report.refundDoneTicket = refundId;
  report.returnFlowTicket = returnId;
  report.resendFlowTicket = resendId;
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
    console.log("[aftersale-progress-regression] OK", JSON.stringify(report));
  } catch (err) {
    exitCode = 1;
    console.error("[aftersale-progress-regression] FAILED:", err?.message || err);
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
