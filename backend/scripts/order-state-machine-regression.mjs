// M0 Tier-1: 订单状态机配置 / 预演 / 提交 / 告警 回归
// 覆盖：GET /api/ops/order-state-machine, POST /preview, POST 提交, GET /alerts
// 角色：admin（preview/提交），ops/admin（GET），ops/finance/admin（alerts）

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.STATE_MACHINE_PORT || 3130);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_DIR = process.env.REGRESSION_DB_DIR || join(process.cwd(), "data");
const DB_PATH = join(DB_DIR, `state-machine-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`);

const ADMIN_HEADERS = { "x-role": "admin", "x-operator": "regression_admin" };
const OPS_HEADERS = { "x-role": "ops", "x-operator": "regression_ops" };
const CUSTOMER_HEADERS = { "x-role": "customer", "x-operator": "regression_customer" };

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
    } catch (_err) {
      // booting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

function assert(cond, msg) {
  if (!cond) throw new Error(`assertion failed: ${msg}`);
}

async function runChecks() {
  const report = {};

  // 1. GET 拿到当前状态机定义
  const initial = await must("/api/ops/order-state-machine", "GET", undefined, OPS_HEADERS);
  assert(initial.ok === true, "GET state-machine ok=true");
  assert(initial.config && typeof initial.config === "object", "GET 返回 config 对象");
  assert(Array.isArray(initial.config.states) && initial.config.states.length > 0, "config.states 非空");
  assert(Array.isArray(initial.config.transitions), "config.transitions 是数组");
  assert(initial.graph && typeof initial.graph === "object", "返回 graph");
  assert(initial.impact && typeof initial.impact === "object", "返回 impact");
  report.initialVersion = initial.config.version;
  report.stateCount = initial.config.states.length;
  report.transitionCount = initial.config.transitions.length;

  // 2. 鉴权：customer 角色访问 GET → 403
  const denied = await request("/api/ops/order-state-machine", "GET", undefined, CUSTOMER_HEADERS);
  assert(denied.status === 403, `customer 角色访问 GET 应 403, got ${denied.status}`);

  // 3. 鉴权：ops 角色访问 POST → 403
  const opsPostDenied = await request(
    "/api/ops/order-state-machine",
    "POST",
    initial.config,
    OPS_HEADERS
  );
  assert(opsPostDenied.status === 403, `ops 角色访问 POST 应 403, got ${opsPostDenied.status}`);

  // 4. POST preview 合法配置（直接拿当前 config 重新提交，应 ok）
  const preview = await must(
    "/api/ops/order-state-machine/preview",
    "POST",
    initial.config,
    ADMIN_HEADERS
  );
  assert(preview.ok === true, "preview ok=true");
  assert(preview.config && Array.isArray(preview.config.states), "preview 返回 normalized config");
  assert(preview.diff !== undefined, "preview 返回 diff");
  assert(preview.impactBefore && preview.impactAfter, "preview 返回 impactBefore/impactAfter");

  // 5. POST preview 非法配置（空 body）→ 400
  const previewBad = await request(
    "/api/ops/order-state-machine/preview",
    "POST",
    {},
    ADMIN_HEADERS
  );
  assert(previewBad.status === 400, `空 body preview 应 400, got ${previewBad.status}`);
  assert(typeof previewBad.data?.code === "string", "400 含错误码");

  // 6. POST 提交配置（与当前一致，幂等更新 version 时间戳）
  const submitted = await must(
    "/api/ops/order-state-machine",
    "POST",
    initial.config,
    ADMIN_HEADERS
  );
  assert(submitted.ok === true, "POST submit ok=true");
  assert(submitted.config && Array.isArray(submitted.config.states), "submit 返回新 config");

  // 7. POST 提交非法配置 → 400
  const submitBad = await request(
    "/api/ops/order-state-machine",
    "POST",
    { states: [], transitions: [] },
    ADMIN_HEADERS
  );
  assert(submitBad.status === 400, `非法 submit 应 400, got ${submitBad.status}`);

  // 8. GET alerts 正常返回
  const alerts = await must(
    "/api/ops/order-state-machine/alerts",
    "GET",
    undefined,
    OPS_HEADERS
  );
  assert(alerts.ok === true, "alerts ok=true");
  assert("alerts" in alerts || "items" in alerts || typeof alerts === "object", "alerts 结构存在");

  // 9. 再次 GET 验证 POST 后状态读出一致
  const after = await must("/api/ops/order-state-machine", "GET", undefined, ADMIN_HEADERS);
  assert(after.config.states.length === report.stateCount, "POST 后 state 数不变");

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
    console.log("[state-machine-regression] OK", JSON.stringify(report));
  } catch (err) {
    exitCode = 1;
    console.error("[state-machine-regression] FAILED:", err?.message || err);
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
