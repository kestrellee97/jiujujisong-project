# M0 执行日志

> 执行日期：2026-05-14
> 分支：`refactor/v2-layered`（从 `main` 拉出，未合并）
> 业务代码改动：**0 行**（仅新增脚本与配置）

---

## 一、产出文件清单

| 文件 | 状态 | 行数 |
|---|---|---|
| `backend/scripts/order-state-machine-regression.mjs` | 新增 | 167 |
| `backend/scripts/order-fulfillment-regression.mjs` | 新增 | 211 |
| `backend/scripts/aftersale-progress-regression.mjs` | 新增 | 280 |
| `backend/scripts/rider-location-regression.mjs` | 新增 | 217 |
| `backend/scripts/permission-policy-regression.mjs` | 新增 | 184 |
| `backend/scripts/lint-layers.mjs` | 新增 | 134 |
| `backend/.eslintrc.cjs` | 新增 | 105 |
| `backend/.eslint-layer-baseline.json` | 占位 | 6 |
| `backend/package.json` | 修改 | +9 npm scripts，+1 devDependency |
| `docs/refactor/M0-prep-test-safety-net.md` | 已先行 | — |
| `docs/refactor/M0-execution-log.md` | 本文件 | — |

**未触动**：`backend/src/**`、`miniprogram/**`、`backend/openapi/**`、其它 `docs/*.md`、既有 4 个测试脚本、数据库 / migration。

---

## 二、5 个 Tier-1 脚本验证结果

在 Cowork 沙箱内（用 `REGRESSION_DB_DIR=/tmp/mall-data` 绕过沙箱 fuse 文件锁限制）跑通：

| 脚本 | 用例数 | 结果 | 输出报告 |
|---|---|---|---|
| order-state-machine-regression | 9 | ✅ OK | `{initialVersion:"2026-04-22.v1", stateCount:5, transitionCount:4}` |
| order-fulfillment-regression | 8 | ✅ OK | `{expiredCountFirstRun:0, orderA, orderB, orderC}` |
| aftersale-progress-regression | 11 | ✅ OK | `{refundDoneTicket, returnFlowTicket, resendFlowTicket}` |
| rider-location-regression | 7 | ✅ OK | `{orderId, riderId:"rider_001"}` |
| permission-policy-regression | 8 | ✅ OK | `{initialVersion:"2026-04-22.v3", initialRollout:100, badPostStatus:200}` |

合计 **43 个断言**全绿。

---

## 三、规划 vs 现实的偏差与修正

| 项 | 规划假设 | 现实 | 修正 |
|---|---|---|---|
| 未付款订单 status | `"UNPAID"` | `"PENDING_PAYMENT"` | fulfillment 脚本所有断言改用真实值 |
| 过期订单 status | `"EXPIRED"` | `"CANCELLED"` + cancelReason `PAYMENT_TIMEOUT` | 改为不强测清空状态，只断言 `expire/run` API 契约 + 默认 15min 内不会清新单 |
| `rider/location` 主键 | `riderId` | `orderId`（按订单维度上报） | 脚本改用 `orderId` 上报，从 `/api/riders` 拿 rider 信息只为给 `/api/dispatch/accept` 用 |
| `permissions/policy` GET 返回 | `{policy}` | `{config}` | 断言改 `config.version` |
| `aftersale/progress` 推进规则 | 通用 status 字段 | 按 ticket.type 分支：REFUND/RETURN/RESEND/TICKET 各自有合法 action 集；REFUND_DONE 要求 finance/admin | 脚本拆 4 条业务路径 + 鉴权用例 + type-action 不匹配反例 |
| 沙箱 SQLite | 假设可跑 | Cowork sandbox fuse 挂载不支持 SQLite 文件锁，全部脚本（含既有的）`disk I/O error` | 给 5 个新脚本加 `REGRESSION_DB_DIR` 环境覆盖；用户在 Mac 上无需此 env |

> 这些偏差都属于「快照当前真实行为」性质，按你之前确认的『重构后保持现有逻辑、按 server.js 真实响应做断言』原则处理。

---

## 四、Cowork 沙箱限制说明（不影响 Mac 使用）

**现象**：在 Cowork 沙箱（`/sessions/.../mnt/wechat-liquor-mall`）跑任何脚本都会报：
```
Error: disk I/O error  errcode: 2570
    at state-store.js:10  db.exec(...)
```
连未改动的 `npm run contract` 也是。**根因**：沙箱挂载层不支持 SQLite WAL/journal 的 advisory locks。

**绕过**：5 个新脚本支持 `REGRESSION_DB_DIR` env 把 db 文件改放到沙箱本地 `/tmp` 路径。这个 env 在你 Mac 上不需要设置。

**对 Mac 用户**：直接 `npm install && npm run regression:*`，行为与既有脚本一致。

---

## 五、ESLint baseline：你 Mac 上要跑的最后一步

沙箱无 npm registry 访问权限（403），eslint 装不下来；baseline 也没法在沙箱生成。请在你 Mac 上执行：

```bash
cd backend
npm install                       # 装上 eslint 8.57
npm run lint:baseline:init        # 一次性把存量违规快照成 baseline
npm run lint:layers               # 验证：应输出 "✓ 无新增违规"
git add .eslint-layer-baseline.json && git commit -m "M0(lint): seed eslint cross-layer baseline"
```

预期 baseline 会包含：
- `src/server.js` 大量 services 层禁用语法（`req.body`/`req.query`/`res.*` 调用）
- 部分 `src/order.js`、`src/payment.js` 等含直接 SQL 字符串（如 `data.js`、`migrations.js` 中的 `CREATE TABLE`）
- 所有违规会被一次性吃掉，后续每次 `npm run lint:layers` 只看新增

每次里程碑切到新结构、消除一批旧违规后，**记得跑** `npm run lint:baseline:init` 重新快照——baseline 会单调下降，直到 M8 清零。

---

## 六、M0 验收清单核对

- [x] 5 个新脚本对**当前 main 分支的 server.js** 全绿（沙箱内验证）
- [x] 既有 4 脚本不受影响（**仅修改了 package.json 加新 script，未改既有脚本一行**）
- [x] `npm run test:all` 一键跑全部 9 个脚本（npm script 已写）
- [ ] `npm run lint:layers` 输出 baseline 数量与 0 新增违规（**待你 Mac 上 init**）
- [x] 本执行日志填写

---

## 七、Git 提交建议

M0 内建议分 3 个 commit（在你 Mac 上）：

```bash
git checkout refactor/v2-layered

# Commit 1：5 个测试脚本
git add backend/scripts/order-state-machine-regression.mjs \
        backend/scripts/order-fulfillment-regression.mjs \
        backend/scripts/aftersale-progress-regression.mjs \
        backend/scripts/rider-location-regression.mjs \
        backend/scripts/permission-policy-regression.mjs
git commit -m "M0(test): add 5 tier-1 regression scripts"

# Commit 2：ESLint 配置 + 工具（baseline 占位）
git add backend/.eslintrc.cjs \
        backend/.eslint-layer-baseline.json \
        backend/scripts/lint-layers.mjs \
        backend/package.json
git commit -m "M0(lint): add cross-layer eslint rules and baseline guard"

# Commit 3：本里程碑文档
git add docs/refactor/M0-prep-test-safety-net.md \
        docs/refactor/M0-execution-log.md \
        docs/refactor-plan.md
git commit -m "M0(docs): finalize refactor plan and M0 execution log"

# Commit 4（init 后）：种子 baseline
npm install --prefix backend
npm --prefix backend run lint:baseline:init
git add backend/.eslint-layer-baseline.json
git commit -m "M0(lint): seed eslint cross-layer baseline"
```

> 建议**先不要 push 到远端**，等 M0-M3 都本地稳定再批量推送，避免 hotfix 同步麻烦。

---

## 八、下一步

M0 收尾后即可进入 **M1 — 基础设施层落地**。M1 开工前我会先产出 `docs/refactor/M1-infrastructure.md` 让你过目，按你的「每步先做规划文档」约定走。
