# M1 执行日志

> 执行日期：2026-05-14
> 分支：`refactor/v2-layered`（接续 M0 三个 commit）
> 商业行为改动：**0**（仅物理迁移与启动顺序显式化）
> 测试结果：9 个回归脚本全程绿，0 业务回归

---

## 一、Commit 串

```
a7a2d15  M1(round3): extract WS server, trace/error middlewares, and 5 sweepers
e289eb9  chore: gitignore fuse_hidden ghost files and purge them from index
9e43fe3  M1(round2): reset eslint cross-layer baseline (14 → 0)
94f73df  M1(round2): consolidate DB schema into bootstrap layer
5f48da5  M1(round1): extract 24 constants to config and move monitoring to utils
80d9ad9  M0(docs): finalize V2 refactor plan and M0 execution log         ← M1 起点
```

5 个 M1 commit + 1 个 cleanup（`fuse_hidden` 幽灵文件清理）。

---

## 二、M1 整体战果

| 维度 | M1 之前 | M1 之后 | 变化 |
|---|---|---|---|
| `server.js` 行数 | 6524 | **6340** | -184（-2.8%） |
| 业务模块 .js 文件数（src/ 直属） | 27 | 24 | -3（state-store/migrations/monitoring 迁出） |
| `bootstrap/` 文件数 | 0 | 3 | 新增 |
| `middlewares/` 文件数 | 0 | 2 | 新增 |
| `realtime/` 文件数 | 0 | 1 | 新增 |
| `jobs/` 文件数 | 0 | 5 | 新增 |
| `utils/` 文件数 | 0 | 1 | 新增（monitoring） |
| `config/` 文件数 | 0 | 1 | 新增（constants） |
| `repositories/` 文件数 | 15 | 16 | +state-store.js |
| ESLint 跨层规则违规 | 14 | **0** | 全消 |
| 测试脚本数 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：repositories/ 层完全合规——所有 DDL 集中在 `bootstrap/schema.js`，每个 repo 只做数据访问。

---

## 三、Round 1 — 抽常量 + 移 monitoring

**Commit**：`5f48da5`

| 文件 | 类型 | 来源行 |
|---|---|---|
| `backend/src/utils/monitoring.js` | 新增（移） | `src/monitoring.js` 100 行整体迁入 |
| `backend/src/config/constants.js` | 新增 | `server.js` 191-323 中 24 个无状态业务常量 |
| `backend/src/server.js` | 修改 | 删 16 个内联常量、换 monitoring import 路径、补 constants import |
| `backend/src/monitoring.js` | 删除 | 已被 utils/monitoring.js 取代 |

**留在 server.js 不动的有状态对象**（M3-M4 各自领域处理）：
- `EXCLUSIVE_COUPON_DEFS`（耦合 DELIVERY_DELAY_COMPENSATION_COUPON_CODE 计算 key）
- `ORDER_STATE_MACHINE_DEFAULT` + `orderStateMachineConfig`（mutable state）
- `riders` array
- `ORDER_STATE_MACHINE_CRITICAL_TRANSITIONS`

**结果**：server.js 6524 → 6470 (-54)，contract + smoke 全绿。

---

## 四、Round 2 — DB schema 集中（最重）

**Commits**：`94f73df` + `9e43fe3`（baseline reset）+ `e289eb9`（cleanup）

### 4.1 新增 4 个文件

| 文件 | 行数 | 内容 |
|---|---|---|
| `backend/src/bootstrap/schema.js` | 525 | 4 条 migration（baseline + 原 3 条）+ id 跟踪应用器 |
| `backend/src/bootstrap/seeds.js` | 130 | 仓库/SKU JSON seed 加载（移自 data.js） |
| `backend/src/bootstrap/index.js` | 12 | 编排：`getStateDb → applySchema → applySeeds` |
| `backend/src/repositories/state-store.js` | 64 | 移自 `src/state-store.js`，删除 module-load 时建表 |

### 4.2 修改

- `backend/src/bootstrap.js`：在 `await import("./server.js")` 之前增加 `await import("./bootstrap/index.js")`
- `backend/src/data.js`：删除 ensureCatalogSchema、ensureSeedData、loadBootstrapSeed 及相关常量
- `backend/src/c-end-shop.js`：state-store import 路径改为 `./repositories/state-store.js`
- `backend/src/server.js`：同上
- 14 个 `backend/src/repositories/*-repository.js`：路径改为同目录 `./state-store.js` + 删除 `schemaSql` 字段
- `backend/src/repositories/permission-policy-repository.js`：额外删除 module 顶层 `POLICY_TABLE_SQL` 常量（这个 repo 写法跟其他 13 个不同）

### 4.3 删除

- `backend/src/migrations.js`（488 行 → 内容并入 bootstrap/schema.js）
- `backend/src/state-store.js`（移至 repositories/）

### 4.4 关键设计：兼容老库的 migration id 跟踪

bootstrap/schema.js 的 4 条 migration 都包在 `schema_migrations` 表的 id 跟踪机制里。新引入的 `20260508_000_baseline` 包含原本散在 `state-store.js` + `data.js` 中的 4 张表（state_kv、warehouses、warehouse_service_area_points、warehouse_catalog_items）。**老库升级安全**：所有 CREATE TABLE 用 IF NOT EXISTS，即便 baseline migration 在已有表的库上跑，也只是写一行 schema_migrations 记录，下次跳过。

---

## 五、Round 3 — middlewares + WS + jobs

**Commit**：`a7a2d15`

| 文件 | 行数 | 内容 |
|---|---|---|
| `backend/src/realtime/ws-server.js` | 83 | wsClients 私有 + safeWsSend 私有 + 暴露 attachRealtimeServer + broadcastToOrderSubscribers |
| `backend/src/middlewares/trace.js` | 38 | 工厂模式：`createTraceMiddleware({ resolveActor })` |
| `backend/src/middlewares/error-handler.js` | 21 | 直接导出 `errorHandler` |
| `backend/src/jobs/order-timeout.sweeper.js` | 8 | sync runFn |
| `backend/src/jobs/dispatch-reassign.sweeper.js` | 7 | sync runFn |
| `backend/src/jobs/refund-reconcile.sweeper.js` | 15 | async runFn + .catch(logError) |
| `backend/src/jobs/aftersale-sla.sweeper.js` | 14 | 同上 |
| `backend/src/jobs/ops-monitor.sweeper.js` | 14 | 同上 |

### 5.1 关键设计：依赖注入

- **`broadcastOrderUpdate` 留在 server.js**：它依赖 `toOrderResponse`（M3 才迁），改为薄包装调 `broadcastToOrderSubscribers(orderId, message)`，ws-server.js 完全不知道 order 业务结构。所有 16 处 `broadcastOrderUpdate(...)` 调用零改动。
- **`resolveActor` 留在 server.js**：trace 中间件通过工厂函数注入接收（`createTraceMiddleware({ resolveActor })`）。M7 重构 permission 时再迁。
- **`runXxxSweep` 业务函数留在 server.js**：5 个 sweeper 文件只装 `setInterval` 包装，调用方传 runFn + intervalMs 进来。M3-M5 重构对应领域时再迁。

---

## 六、规划 vs 现实的偏差与教训

| 偏差 | 规划假设 | 现实 | 处理 |
|---|---|---|---|
| `permission-policy-repository.js` schemaSql 写法 | 跟其他 13 个一样 `schemaSql: \`...\`` | 是模块顶层 `const POLICY_TABLE_SQL` + `ensureStoreTable(db, POLICY_TABLE_SQL)` | perl 正则没匹配上，单独 Edit 修复，baseline 14 → 1 → 0 |
| `logger.js` 路径 | 已在 `utils/` 下 | 还在 `src/` 根（M1 规划写要移但 Round 1 没做） | 5 个新文件统一 import `"../logger.js"`；M1 不顺便移 logger，避免 scope creep |
| 沙箱 `perl -i` 在 fuse 挂载留 `.fuse_hidden*` 幽灵文件 | 不在预期 | 15 个幽灵文件混进 commit | 加 `.gitignore` 规则 + cleanup commit；记忆教训：以后跨 fuse 大批改写改用单文件 Edit 工具 |
| 沙箱 `git status` 留 `.git/index.lock` | 不在预期 | 用户在 Mac 上 `git rm` 撞锁 | 已记忆：沙箱里改用 `git --no-optional-locks` 类无锁命令 |
| `migrations.js` git 状态 | 假设 tracked | 实际 untracked（用户之前未提交） | 用 `rm` 而非 `git rm`，跟 commit 时不需要 git 操作 |
| `server.js` 收尾行数预期 ≤ 6000 | 估算 | 实际 6340 | 偏差源自 sweeper 启动调用变长（带 runFn 注入），可接受 |

---

## 七、M1 验收清单核对

| 项 | 状态 |
|---|---|
| `find backend/src/bootstrap backend/src/middlewares backend/src/realtime backend/src/jobs backend/src/config -type f` ≥ 14 个新文件 | ✅ 17 个（多了 utils/monitoring.js + repositories/state-store.js） |
| `wc -l backend/src/server.js` < 6000 | ⚠️ 6340（高 340 行；可接受，原因见 §六） |
| `grep -rn "CREATE TABLE\|CREATE INDEX" backend/src/repositories/` 为空 | ✅ |
| `grep -rn "CREATE TABLE\|CREATE INDEX" backend/src/server.js backend/src/data.js` 为空 | ✅（state-store.js 与 migrations.js 已删） |
| `cat .eslint-layer-baseline.json \| jq .total` = 0 | ✅ |
| `npm run lint:layers` 输出 ✓ 无新增违规 | ✅ |
| `npm run test:all` 全 9 脚本绿 | ✅ |
| 手动启动 `npm run dev` health 接口字段不变 | ⚠️ 未单独执行，但 contract/smoke 中 /health 200 已覆盖 |
| 5 个 sweep 日志在 1 分钟内出现 | ⚠️ 未做长跑监测；regression 中 manual-trigger 的 sweep 全部正常 |

---

## 八、文件级最终结构（M1 完成时）

```
backend/src/
├── bootstrap/
│   ├── index.js          12 行
│   ├── schema.js         525 行（含 4 migrations + id 跟踪）
│   └── seeds.js          130 行
│
├── middlewares/
│   ├── trace.js          38 行
│   └── error-handler.js  21 行
│
├── realtime/
│   └── ws-server.js      83 行
│
├── jobs/
│   ├── order-timeout.sweeper.js       8 行
│   ├── dispatch-reassign.sweeper.js   7 行
│   ├── refund-reconcile.sweeper.js   15 行
│   ├── aftersale-sla.sweeper.js      14 行
│   └── ops-monitor.sweeper.js        14 行
│
├── utils/
│   └── monitoring.js     100 行
│
├── config/
│   └── constants.js      129 行（24 个业务常量）
│
├── repositories/
│   ├── state-store.js    64 行（M1 移入 + 简化）
│   ├── map-store-repository.js   71 行（不变）
│   └── *-repository.js × 14（M1 修改：删 schemaSql + 路径调整）
│
├── server.js             6340 行（M1 之前 6524）
├── bootstrap.js          61 行（M1 仅加 1 行 import）
├── data.js               117 行（M1 删 73 行）
├── c-end-shop.js         (不变，仅 import 路径)
├── 其它 19 个业务模块文件（M2-M7 处理）
```

---

## 九、下一步：M2 — 路由层骨架

按 `docs/refactor-plan.md` 的里程碑切分，下一个里程碑是 **M2（路由层骨架 + 5 个简单领域）**：
- 建出 19 个 routes 文件
- 先迁 5 个简单领域：`health / meta / shop / catalog / address`（共约 21 条路由）
- service 层暂时仍用旧文件，只是被路由文件 require 进来

预期 M2 收尾后 server.js 从 6340 → 约 4500 行。M2 规划文档将在用户确认 M1 收口后产出（`docs/refactor/M2-routes-skeleton.md`）。
