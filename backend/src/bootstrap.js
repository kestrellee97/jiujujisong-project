import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function parseEnvFile(content = "") {
  const output = {};
  const lines = String(content || "").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    if (!key) {
      continue;
    }
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    output[key] = value;
  }
  return output;
}

function loadEnvFiles() {
  const candidates = [".env", ".env.local"];
  for (const fileName of candidates) {
    const fullPath = resolve(process.cwd(), fileName);
    if (!existsSync(fullPath)) {
      continue;
    }
    try {
      const parsed = parseEnvFile(readFileSync(fullPath, "utf8"));
      for (const [key, value] of Object.entries(parsed)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
    } catch (_err) {
      // ignore malformed local env file in dev mode
    }
  }
}

loadEnvFiles();

// post-v2 #4: WECHAT_REFUND_MODE prod 默认是 MOCK 等于退款全自动通过；prod 启动时必须显式覆盖。
function assertProductionConfigSafety() {
  if (String(process.env.NODE_ENV || "").toLowerCase() !== "production") {
    return;
  }
  const refundMode = String(process.env.WECHAT_REFUND_MODE || "MOCK").toUpperCase();
  if (refundMode === "MOCK") {
    process.stderr.write(
      "[bootstrap] FATAL: NODE_ENV=production but WECHAT_REFUND_MODE=MOCK; " +
      "all refunds would auto-succeed without real payout. " +
      "Set WECHAT_REFUND_MODE to V2 or V3 explicitly.\n"
    );
    process.exit(1);
  }
}
assertProductionConfigSafety();

if (process.getMaxListeners() < 64) {
  process.setMaxListeners(64);
}

// V2 重构 M1 Round 2：先跑 bootstrap/index.js（建表 + 灌种子），再加载 server.js
await import("./bootstrap/index.js");
await import("./server.js");
