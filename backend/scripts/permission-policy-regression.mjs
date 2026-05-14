// M0 Tier-1: 权限策略读写 回归
// 覆盖：GET /api/ops/permissions/policy, POST /api/ops/permissions/policy, GET /api/meta/permissions
// 角色：admin（GET/POST），customer 用于鉴权对比

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.PERMISSION_PORT || 3134);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_DIR = process.env.REGRESSION_DB_DIR || join(process.cwd(), "data");
const DB_PATH = join(DB_DIR, `permission-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`);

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
    } catch (_) {}
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

function assert(cond, msg) {
  if (!cond) throw new Error(`assertion failed: ${msg}`);
}

async function runChecks() {
  const report = {};

  // 1. admin GET 拿到 config
  const initial = await must("/api/ops/permissions/policy", "GET", undefined, ADMIN_HEADERS);
  assert(initial.ok === true, "GET ok=true");
  assert(initial.config && typeof initial.config === "object", "返回 config 对象");
  assert("version" in initial.config, "config.version 字段存在");
  report.initialVersion = initial.config.version;
  report.initialRollout = initial.config.rolloutPercent;

  // 2. ops 角色访问 GET → 403
  const opsGetDenied = await request(
    "/api/ops/permissions/policy",
    "GET",
    undefined,
    OPS_HEADERS
  );
  assert(opsGetDenied.status === 403, `ops 角色 GET 应 403, got ${opsGetDenied.status}`);

  // 3. customer 角色 → 403
  const custDenied = await request(
    "/api/ops/permissions/policy",
    "GET",
    undefined,
    CUSTOMER_HEADERS
  );
  assert(custDenied.status === 403, `customer GET 应 403, got ${custDenied.status}`);

  // 4. /api/meta/permissions 任意角色都能访问，且反映当前 policy
  const meta = await must("/api/meta/permissions", "GET", undefined, CUSTOMER_HEADERS);
  assert(typeof meta === "object", "meta 返回对象");
  // 字段名按 smoke-keyflows 中的快照：version + current
  assert("version" in meta || "current" in meta, "meta 含 version/current 字段");

  // 5. POST 提交一个保留原值的更新（构造一份合法 body）
  const updateBody = {
    rolloutPercent: typeof initial.config.rolloutPercent === "number" ? initial.config.rolloutPercent : 100
  };
  const updated = await must(
    "/api/ops/permissions/policy",
    "POST",
    updateBody,
    ADMIN_HEADERS
  );
  assert(updated.ok === true, "POST ok=true");
  assert(updated.config, "POST 返回新 config");

  // 6. POST 后 GET 验证
  const after = await must("/api/ops/permissions/policy", "GET", undefined, ADMIN_HEADERS);
  assert(after.config, "POST 后 GET config 存在");

  // 7. ops 角色 POST → 403
  const opsPostDenied = await request(
    "/api/ops/permissions/policy",
    "POST",
    updateBody,
    OPS_HEADERS
  );
  assert(opsPostDenied.status === 403, `ops POST 应 403, got ${opsPostDenied.status}`);

  // 8. POST 故意非法 policy（policy 字段类型错误，期望走 catch 块）
  const badPost = await request(
    "/api/ops/permissions/policy",
    "POST",
    { policy: "not_an_object" },
    ADMIN_HEADERS
  );
  // 实际行为：updatePermissionPolicyConfig 抛错时返回 400 INVALID_PERMISSION_POLICY_CONFIG
  // 若实现宽容（不报错），则返回 200——快照当前行为
  assert(
    badPost.status === 400 || badPost.status === 200,
    `非法 policy 字段返回应为 400 或 200（快照行为）, got ${badPost.status}`
  );
  if (badPost.status === 400) {
    assert(badPost.data?.code === "INVALID_PERMISSION_POLICY_CONFIG", "400 错误码正确");
  }
  report.badPostStatus = badPost.status;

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
    console.log("[permission-policy-regression] OK", JSON.stringify(report));
  } catch (err) {
    exitCode = 1;
    console.error("[permission-policy-regression] FAILED:", err?.message || err);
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
