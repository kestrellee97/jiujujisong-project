// V2 重构：跨层 ESLint 规则 + baseline 比对器
//
// 用法：
//   node scripts/lint-layers.mjs            ← 默认模式：跑 eslint，对比 baseline，只报新增违规
//   node scripts/lint-layers.mjs --init     ← 初始化模式：把当前所有违规存成 baseline
//   node scripts/lint-layers.mjs --report   ← 只打印当前违规清单，不退出失败
//
// 设计意图：M0 时存量违规一次性入 baseline；每个里程碑结束 baseline 单调下降，
// 直到清零即层级合规完成（M8 验收标准）。

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = join(__dirname, "..");
const BASELINE_PATH = join(BACKEND_ROOT, ".eslint-layer-baseline.json");

const args = new Set(process.argv.slice(2));
const INIT = args.has("--init");
const REPORT = args.has("--report");

function runEslint() {
  const result = spawnSync(
    "npx",
    ["--no-install", "eslint", "--no-eslintrc", "-c", ".eslintrc.cjs", "--format", "json", "src"],
    {
      cwd: BACKEND_ROOT,
      encoding: "utf8",
      // eslint exits 1 on lint errors, that's expected — we'll still parse stdout
      stdio: ["ignore", "pipe", "pipe"]
    }
  );

  if (result.error) {
    console.error("[lint-layers] failed to spawn eslint:", result.error.message);
    console.error("提示：请先在 backend/ 目录下 `npm install`");
    process.exit(2);
  }

  let parsed;
  try {
    parsed = JSON.parse(result.stdout || "[]");
  } catch (err) {
    console.error("[lint-layers] eslint 输出解析失败:", err.message);
    console.error("--- stdout ---\n" + result.stdout);
    console.error("--- stderr ---\n" + result.stderr);
    process.exit(2);
  }

  const violations = [];
  for (const file of parsed) {
    const relPath = file.filePath.replace(BACKEND_ROOT + "/", "");
    for (const msg of file.messages || []) {
      if (msg.severity !== 2) continue;
      violations.push({
        file: relPath,
        rule: msg.ruleId || "unknown",
        message: msg.message
      });
    }
  }
  return violations;
}

function violationKey(v) {
  return `${v.file}::${v.rule}::${v.message}`;
}

function summarize(violations) {
  const byFile = new Map();
  for (const v of violations) {
    byFile.set(v.file, (byFile.get(v.file) || 0) + 1);
  }
  return Array.from(byFile.entries())
    .map(([f, n]) => `  ${n.toString().padStart(4)}  ${f}`)
    .sort()
    .join("\n");
}

function main() {
  const current = runEslint();

  if (INIT) {
    const baseline = {
      generatedAt: new Date().toISOString(),
      note: "M0 一次性快照存量违规；M1-M8 期间应单调下降至 0。",
      total: current.length,
      violations: current
    };
    writeFileSync(BASELINE_PATH, JSON.stringify(baseline, null, 2));
    console.log(`[lint-layers] baseline 已生成：${current.length} 条违规`);
    console.log(summarize(current));
    return;
  }

  if (REPORT) {
    console.log(`[lint-layers] 当前违规：${current.length} 条`);
    console.log(summarize(current));
    return;
  }

  if (!existsSync(BASELINE_PATH)) {
    console.error(`[lint-layers] baseline 不存在：${BASELINE_PATH}`);
    console.error("首次使用请跑：node scripts/lint-layers.mjs --init");
    process.exit(2);
  }

  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  const baselineKeys = new Set((baseline.violations || []).map(violationKey));
  const newViolations = current.filter((v) => !baselineKeys.has(violationKey(v)));
  const fixedCount = (baseline.violations || []).filter((v) => !current.some((c) => violationKey(c) === violationKey(v))).length;

  console.log(
    `[lint-layers] baseline=${baseline.total ?? baseline.violations?.length ?? 0}, current=${current.length}, new=${newViolations.length}, fixed=${fixedCount}`
  );

  if (newViolations.length > 0) {
    console.error("\n新增的跨层违规（必须修复或显式更新 baseline）：");
    for (const v of newViolations) {
      console.error(`  ${v.file}  [${v.rule}]  ${v.message}`);
    }
    process.exit(1);
  }

  if (fixedCount > 0) {
    console.log(`✓ 修复了 ${fixedCount} 条违规——记得跑 \`node scripts/lint-layers.mjs --init\` 更新 baseline`);
  } else {
    console.log("✓ 无新增违规");
  }
}

main();
