# M1 — 基础设施层落地

> 里程碑：M1
> 范围：bootstrap / middlewares / utils / config / realtime / jobs
> 业务代码改动：**不改业务逻辑**，仅做物理位置迁移与启动顺序显式化
> 估时：1 天（约 8 小时）
> 前置：M0 三个 commit 已合入 `refactor/v2-layered`
> 解锁：M2（路由层骨架）

---

## 一、M1 目的

把「跨业务的基础设施代码」从 `server.js` 与几个 god-files 中物理抽离，落到目标目录。**不动业务规则、不动数据库 schema 内容、不动接口契约**。

完成后预期：
- `server.js` 从 6524 行 → 约 5800 行
- `data.js + migrations.js + state-store.js` 三处 DDL 全部归并到 `bootstrap/schema.js`
- 14 条 baseline 违规全部清零（`npm run lint:baseline:init` 后总数应为 0）
- 启动顺序变成显式编排：`bootstrap() → app 装配 → ws 挂载 → listen → jobs.start()`
- 既有 9 个测试脚本全绿，零回归

---

## 二、产出文件清单

### 2.1 新增（共 14 个）

| 文件 | 行数预估 | 来源 |
|---|---|---|
| `backend/src/bootstrap/index.js` | ~80 | 重写：env 加载 + db 初始化 + schema + seeds 编排 |
| `backend/src/bootstrap/schema.js` | ~600 | 合并：`migrations.js` + `data.js#ensureCatalogSchema` + `state-store.js` 内 state_kv DDL + 14 个 repo 的 schemaSql |
| `backend/src/bootstrap/seeds.js` | ~150 | 提取：`data.js#loadBootstrapSeed` + 仓库/SKU 初始化 |
| `backend/src/middlewares/trace.js` | ~50 | 提取：`server.js` 776-803 的 trace+metric+log 中间件 |
| `backend/src/middlewares/error-handler.js` | ~25 | 提取：`server.js` 6475-6490 的全局 error handler |
| `backend/src/realtime/ws-server.js` | ~120 | 提取：`server.js` 1200-1306 的 WS 相关（含 wsClients、safeWsSend、broadcastOrderUpdate、attachRealtimeServer） |
| `backend/src/jobs/order-timeout.sweeper.js` | ~25 | 提取：`server.js` 3353-3357 |
| `backend/src/jobs/dispatch-reassign.sweeper.js` | ~25 | 提取：`server.js` 3359-3368 |
| `backend/src/jobs/refund-reconcile.sweeper.js` | ~30 | 提取：`server.js` 3370-3386 |
| `backend/src/jobs/aftersale-sla.sweeper.js` | ~30 | 提取：`server.js` 3388-3403 |
| `backend/src/jobs/ops-monitor.sweeper.js` | ~30 | 提取：`server.js` 3405-3417 |
| `backend/src/utils/monitoring.js` | ~100 | 移动：`backend/src/monitoring.js` 整体迁入 |
| `backend/src/config/constants.js` | ~80 | 提取：`server.js` 头部的 `MAX_DELIVERY_DISTANCE_KM`、`MEMBER_POINTS_PER_CNY`、`DELIVERY_DELAY_*`、超时阈值等所有业务常量 |
| `backend/src/config/env.js` | ~40 | 提取：env 默认值集中定义（不含业务规则） |

### 2.2 修改（共 18 个）

| 文件 | 修改类型 | 说明 |
|---|---|---|
| `backend/src/bootstrap.js` | 简化 | 删除 env 解析，改为 `await import("./bootstrap/index.js")` 然后 `await import("./server.js")`；或直接合入 bootstrap/index.js |
| `backend/src/server.js` | 大瘦身 | 删除 776-803 中间件段、1200-1306 WS 段、3353-3417 sweeper 段、6475-6490 error handler、6520-6524 sweeper 启动；改为 import 新模块 |
| `backend/src/state-store.js` | 移位 + 瘦身 | 移到 `repositories/state-store.js`；删除内部 CREATE TABLE state_kv 与 runMigrations；保留 loadStateEntries / saveStateSnapshot / getStateStoreMeta / getStateDb；新增 initDb() 由 bootstrap 显式调用 |
| `backend/src/data.js` | 拆解 | 把 `ensureCatalogSchema` 移到 `bootstrap/schema.js`，把 seed 加载移到 `bootstrap/seeds.js`，剩余的 catalog 内存缓存逻辑暂留，由 M2-M6 各自分流 |
| `backend/src/migrations.js` | 删除 | 内容并入 `bootstrap/schema.js` |
| `backend/src/relational-map-store.js` | 微调 | `createMapStoreRepository` 不再要求 `schemaSql`（移除该参数或改为可选忽略） |
| `backend/src/repositories/audit-repository.js` | 删 schemaSql 字段 | （以下 14 个文件同此处理） |
| `backend/src/repositories/aftersale-sla-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/cart-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/coupon-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/finance-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/idempotency-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/marketing-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/member-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/order-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/payment-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/permission-policy-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/product-center-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/risk-control-repository.js` | 删 schemaSql 字段 | |
| `backend/src/repositories/trade-repository.js` | 删 schemaSql 字段 | |
| `backend/src/monitoring.js` | 删除 | 整体移到 utils/monitoring.js |
| `backend/.eslint-layer-baseline.json` | 重新生成 | M1 收尾跑 `lint:baseline:init`，应得 0 条 |

### 2.3 不修改（明确切割，避免 scope creep）

- 任何 `repositories/*.repository.js` 的业务逻辑（仅删 schemaSql 字段）
- 任何 services-tier 文件：`order.js`、`payment.js`、`product-center.js` 等
- `server.js` 的路由段（109 条 app.get/post 全部保留在原位，M2 才拆）
- `server.js` 的 require 列表中的业务模块 import
- 所有测试脚本
- OpenAPI、文档、miniprogram

---

## 三、目标目录结构（M1 完工时）

```
backend/src/
├── bootstrap/
│   ├── index.js          ← bootstrap() 入口
│   ├── schema.js         ← 全部 CREATE TABLE / INDEX / ALTER
│   └── seeds.js          ← 仓库 / SKU JSON seed 加载
│
├── repositories/
│   ├── state-store.js    ← 从 src/ 移入；含 initDb / getStateDb / loadStateEntries / saveStateSnapshot
│   ├── (15 个领域 repo 不动)
│   └── ...
│
├── middlewares/
│   ├── trace.js          ← traceId + recordHttpMetric + logInfo
│   └── error-handler.js  ← 全局 500 兜底
│
├── realtime/
│   └── ws-server.js      ← attachRealtimeServer + wsClients + broadcastOrderUpdate
│
├── jobs/
│   ├── order-timeout.sweeper.js
│   ├── dispatch-reassign.sweeper.js
│   ├── refund-reconcile.sweeper.js
│   ├── aftersale-sla.sweeper.js
│   └── ops-monitor.sweeper.js
│
├── utils/
│   ├── monitoring.js     ← 从 src/ 移入
│   ├── (geo, geocoder, lbs, route, logger, alerts 已在外圈)
│   └── ...
│
├── config/
│   ├── constants.js      ← 业务阈值集中
│   └── env.js            ← env 默认值集中
│
├── data.js               ← M1 内瘦身（移走 DDL 和 seed），剩余的 catalog 缓存等 M4 处理
├── relational-map-store.js  ← 微调（不再吃 schemaSql）
├── server.js             ← 瘦到约 5800 行
└── （所有现有业务模块文件保留原位，M2-M7 再处理）
```

---

## 四、关键迁移设计

### 4.1 启动流程（新）

```
bootstrap.js                          (旧入口，只做 env 加载 + 转发)
  ↓
bootstrap/index.js
  ├─ loadEnvFiles()                   (从旧 bootstrap.js 提取)
  ├─ initDb(MALL_DB_PATH)             (打开 SQLite 连接)
  ├─ applySchema(db)                  (建所有表 / 索引)
  ├─ applySeeds(db)                   (仓库 / SKU JSON 灌入)
  └─ return { db, dbPath }
  ↓
server.js
  ├─ import bootstrap()
  ├─ const { dbPath } = await bootstrap()
  ├─ const app = express()
  ├─ app.use(cors())
  ├─ app.use(express.json({...}))
  ├─ app.use(traceMiddleware)         (← middlewares/trace.js)
  ├─ ... 所有路由保留 ...
  ├─ app.use(errorHandler)            (← middlewares/error-handler.js)
  ├─ const server = createServer(app)
  ├─ attachRealtimeServer(server)     (← realtime/ws-server.js)
  ├─ server.listen(port)
  └─ startScheduledJobs({...})        (← 5 个 jobs/*.sweeper.js)
```

### 4.2 `state-store.js` 双 export 设计

```js
// repositories/state-store.js
import { DatabaseSync } from "node:sqlite";

let db = null;
let dbPath = "";

export function initDb(path) {
  if (db) return db;
  dbPath = String(path);
  db = new DatabaseSync(dbPath);
  return db;
}

export function getStateDb() {
  if (!db) {
    throw new Error("state-store: db not initialized — call initDb() in bootstrap first");
  }
  return db;
}

export function getStateStoreMeta() {
  return { dbPath };
}

// loadStateEntries / saveStateSnapshot 保持不变（用 getStateDb() 取实例）
```

> 注：相比旧版的 module-level 副作用建表，现在 db 创建是显式的。
> 任何文件 `import { getStateDb }` 时，只要 bootstrap() 已跑完就能拿到。
> server.js 的 import 顺序保证：先 `await bootstrap()`，再 `import` 其它业务模块（它们调用 getStateDb 时已就绪）。
> **关键约束**：业务模块（order.js 等）顶层 `import` 时不能立即调 getStateDb，必须放进函数体内（懒求值）。这一条要在 M1 验证：grep 查所有 `getStateDb()` 调用是否都在函数内。

### 4.3 `bootstrap/schema.js` 组织

按领域分段，每段是一个有名的 const 字符串，文件末尾导出 `applySchema(db)` 一次性 exec：

```js
// bootstrap/schema.js
const STATE_KV_SCHEMA = `
  CREATE TABLE IF NOT EXISTS state_kv (...);
`;

const CATALOG_SCHEMA = `
  CREATE TABLE IF NOT EXISTS warehouses (...);
  CREATE TABLE IF NOT EXISTS warehouse_service_area_points (...);
`;

const ORDER_PAYMENT_SCHEMA = `
  CREATE TABLE IF NOT EXISTS order_reservations (...);
  CREATE TABLE IF NOT EXISTS orders (...);
  CREATE TABLE IF NOT EXISTS order_payment_locks (...);
  CREATE TABLE IF NOT EXISTS after_sale_tickets (...);
  ...
`;

const AUDIT_SCHEMA = `...`;
const CART_SCHEMA = `...`;
const COUPON_SCHEMA = `...`;
const FINANCE_SCHEMA = `...`;
const IDEMPOTENCY_SCHEMA = `...`;
const MARKETING_SCHEMA = `...`;
const MEMBER_SCHEMA = `...`;
const PAYMENT_SCHEMA = `...`;
const PERMISSION_POLICY_SCHEMA = `...`;
const PRODUCT_CENTER_SCHEMA = `...`;
const RISK_CONTROL_SCHEMA = `...`;
const TRADE_SCHEMA = `...`;
const AFTERSALE_SLA_SCHEMA = `...`;

const ALL_SCHEMAS = [
  STATE_KV_SCHEMA,
  CATALOG_SCHEMA,
  ORDER_PAYMENT_SCHEMA,
  // ... 所有领域
];

export function applySchema(db) {
  for (const sql of ALL_SCHEMAS) {
    db.exec(sql);
  }
  // 兼容 migrations.js 的 id 跟踪（如果有 migration 历史表，原样保留运行）
  applyMigrationLog(db);
}
```

> **migrations.js 的 id 跟踪**：原 `runMigrations(db)` 用 `MIGRATIONS` 数组带 id 字段，可能有「已跑过的不重跑」逻辑。M1 内保留这个兼容性——把 migration 的 id 表与 idempotent 跑法移到 `bootstrap/schema.js#applyMigrationLog`，而不是直接 dump 所有 SQL 一遍。**M1 执行第一步必须读完 migrations.js 488 行确认这一点**。

### 4.4 14 个 repo 的 schemaSql 删除

每个 repo 现在长这样：
```js
const repository = createMapStoreRepository({
  db,
  loadLegacyEntries: loadStateEntries,
  schemaSql: `CREATE TABLE IF NOT EXISTS audit_logs (...);`,
  stores: [...]
});
```

M1 后变成：
```js
const repository = createMapStoreRepository({
  db,
  loadLegacyEntries: loadStateEntries,
  // schemaSql 字段删除
  stores: [...]
});
```

`relational-map-store.js#createMapStoreRepository` 内若仍调用 `ensureStoreTable(db, schemaSql)`，改为：若 schemaSql 为空则跳过。

### 4.5 5 个 sweeper 抽离设计

每个 sweeper 文件极简：
```js
// jobs/order-timeout.sweeper.js
import { logError } from "../utils/logger.js";

export function startOrderTimeoutSweeper({ runFn, intervalMs = 15 * 1000 }) {
  return setInterval(() => {
    try {
      runFn();
    } catch (err) {
      logError("order.timeout_sweeper_error", { message: err?.message || "unknown_error" });
    }
  }, intervalMs);
}
```

server.js 末尾：
```js
import { startOrderTimeoutSweeper } from "./jobs/order-timeout.sweeper.js";
import { startDispatchReassignSweeper } from "./jobs/dispatch-reassign.sweeper.js";
// ...

startOrderTimeoutSweeper({ runFn: runOrderTimeoutSweep });
startDispatchReassignSweeper({
  runFn: () => runDispatchTimeoutReassignSweep({...}),
  intervalMs: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS * 1000
});
// ...
```

**关键不动点**：`runOrderTimeoutSweep` 等业务函数仍在 server.js 内。M1 不动它们，M3 重构 order 域时再迁到 `services/order/`。

### 4.6 WS 抽离设计

`realtime/ws-server.js` 需要：
- `wsClients` Set（私有）
- `safeWsSend(socket, message)`（私有）
- `attachRealtimeServer(httpServer)`（导出）
- `broadcastOrderUpdate(order, event)`（导出，因 server.js 多处调用）
- `broadcastToAllClients(message)`（导出，如有）

server.js 旧的 `function broadcastOrderUpdate(...)` 改为 `import { broadcastOrderUpdate } from "./realtime/ws-server.js"`。需要全文 grep 替换。

### 4.7 trace 中间件抽离

```js
// middlewares/trace.js
import { recordHttpMetric } from "../utils/monitoring.js";
import { createTraceId, logInfo } from "../utils/logger.js";

export function traceMiddleware(resolveActor) {
  // resolveActor 由 server.js 传入（它依赖 req.headers，是 HTTP 概念，可以留在 middleware 层）
  return (req, res, next) => {
    const traceId = String(req.headers["x-trace-id"] || "").trim() || createTraceId();
    req.traceId = traceId;
    req.requestAt = Date.now();
    res.setHeader("x-trace-id", traceId);
    res.on("finish", () => {
      const elapsedMs = Math.max(0, Date.now() - Number(req.requestAt || Date.now()));
      const actor = req.actor || resolveActor(req);
      recordHttpMetric({ ts: Date.now(), method: req.method, path: req.path, statusCode: res.statusCode, elapsedMs });
      logInfo("http.request", {
        traceId, method: req.method, path: req.path,
        statusCode: res.statusCode, elapsedMs,
        role: actor.role, operator: actor.operator, ip: req.ip
      });
    });
    next();
  };
}
```

server.js 调：`app.use(traceMiddleware(resolveActor));`

> **`resolveActor` 暂留 server.js**：它在 805 行定义，目前耦合 permission-policy 模块。M1 不抽它，传 callback 进来即可。M7 重构 permission 时再考虑。

---

## 五、迁移步骤（执行顺序，每步都可独立验证）

| 步 | 动作 | 验证 |
|---|---|---|
| 1 | 读完 `migrations.js` 488 行，确认 migration id 跟踪机制；落到 `bootstrap/schema.js#applyMigrationLog` 设计稿 | 设计稿评审（自评） |
| 2 | 创建目录骨架：`bootstrap/` `middlewares/` `realtime/` `jobs/` `utils/` `config/` | `find backend/src -type d` 列出 |
| 3 | 写 `config/constants.js` + `config/env.js`，把业务常量从 server.js 头部抽出（**保持值不变**） | server.js 头部保留 import，跑一次 contract 确认无回归 |
| 4 | 把 `monitoring.js` 整体复制到 `utils/monitoring.js`，server.js 改 import 路径 | contract + smoke |
| 5 | 写 `bootstrap/schema.js`：把 `migrations.js` 全部 + `data.js#ensureCatalogSchema` + `state-store.js` 内 state_kv DDL + 14 个 repo 的 schemaSql 字符串**逐一搬迁**（保留原始 SQL 字面量，不优化 SQL） | 单独跑 schema.js 在空 db 上能建出与原来完全一致的表（用 `sqlite3 .schema` 对比） |
| 6 | 写 `bootstrap/seeds.js`：把 `data.js#loadBootstrapSeed` + 仓库/SKU 初始化搬迁 | seed 后 `SELECT count(*) FROM warehouses` 与原来一致 |
| 7 | 把 `state-store.js` 移到 `repositories/state-store.js`；删除内部 CREATE TABLE 与 runMigrations；新增 `initDb(path)` | grep 全部 `from "./state-store"` 改成 `from "./repositories/state-store"` |
| 8 | 写 `bootstrap/index.js`：编排 loadEnv → initDb → applySchema → applySeeds | 单独跑 `node -e "import('./src/bootstrap/index.js').then(m => m.bootstrap())"` 应建出完整 db |
| 9 | 删除 `migrations.js`、`data.js#ensureCatalogSchema`、14 个 repo 的 schemaSql 字段 | grep 验证：`grep -r "CREATE TABLE" backend/src/repositories/` 应为空 |
| 10 | 修改 `relational-map-store.js`：移除 schemaSql 参数支持 | 跑 contract + smoke + regression 确保业务功能不变 |
| 11 | 写 `middlewares/trace.js` + `middlewares/error-handler.js`，server.js 改 use | trace 行为：`x-trace-id` 透传、`http.request` 日志结构不变 |
| 12 | 写 `realtime/ws-server.js`，server.js 改 import；全文替换 `broadcastOrderUpdate` 调用点（仍是同名导入） | 跑 regression（含 dispatch/rider 路径，会触发 broadcastOrderUpdate） |
| 13 | 写 5 个 `jobs/*.sweeper.js`，server.js 改用新 import 启动 | smoke 中触发的 sweep（refund_reconcile_sweep / aftersale.sla_sweep）日志结构应与原来一致 |
| 14 | 改 `bootstrap.js`：删除 env 解析（已挪到 bootstrap/index.js），改为 `await import('./bootstrap/index.js').then(m => m.bootstrap()); await import('./server.js')` | `npm run dev` 能起 |
| 15 | 跑 `npm run lint:baseline:init`，预期 0 条违规；提交新 baseline | `cat backend/.eslint-layer-baseline.json \| jq .total` 应为 0 |
| 16 | 跑 `npm run test:all`，全 9 脚本全绿 | OK 标记齐全 |

---

## 六、回归验证矩阵

每完成上面一步必须跑：

| 步骤 | 必跑测试 |
|---|---|
| 1-3（无代码变化或 import 路径换位） | `npm run contract` |
| 4-5（schema 抽离） | `npm run contract && npm run smoke` |
| 6-7（state-store 移位 + seeds） | + `npm run regression` |
| 8-9（bootstrap + 删除 migration.js） | + `npm run regression:state-machine && npm run regression:fulfillment` |
| 10（map-store 改造） | + `npm run regression:aftersale && npm run regression:rider` |
| 11-13（middleware/ws/jobs） | `npm run test:all`（全套） |
| 14-16（最后收尾） | `npm run test:all && npm run lint:layers` |

**任何一步红，立即在 commit 内 revert 该步，分析后再继续。**

---

## 七、回滚预案

| 触发 | 回滚动作 |
|---|---|
| 步骤 5（schema 搬迁）后 contract 红：表结构有差异 | revert 该 commit，对照 `sqlite3 .schema` 输出 diff，找出遗漏的 CREATE INDEX 或 ALTER 语句 |
| 步骤 7（state-store 移位）后启动失败：循环 import 或 lazy 调用问题 | revert；问题点八成在「业务模块顶层 `import { getStateDb }` 后立即在模块作用域调用」——M1 步骤 0 必须 grep 此类调用点并先改为函数内调用 |
| 步骤 12（WS 抽离）后 dispatch/rider 测试红：广播未触发 | revert；通常是 `broadcastOrderUpdate` 还有调用点没改 import |
| 步骤 13（jobs 抽离）后 smoke 触发的 sweep 日志缺失 | revert；通常是 setInterval 没启动或 runFn 没传对 |
| baseline 步骤 15 还有违规 | 不 revert，按违规清单逐一查找漏抽的 schemaSql；M1 不收尾 |

每个步骤建议一个 commit，方便细粒度 revert。M1 完工应有 16 个 commit（或合并相邻无关步骤后 ≤ 12 个）。

---

## 八、验收标准（M1 完成必须同时满足）

- [ ] `find backend/src/bootstrap backend/src/middlewares backend/src/realtime backend/src/jobs backend/src/config -type f` 列出 14 个新文件
- [ ] `wc -l backend/src/server.js` 输出 < 6000
- [ ] `grep -rn "CREATE TABLE\|CREATE INDEX" backend/src/repositories/` 输出为空
- [ ] `grep -rn "CREATE TABLE\|CREATE INDEX" backend/src/server.js backend/src/data.js backend/src/state-store.js` 输出为空（或文件不存在）
- [ ] `cat backend/.eslint-layer-baseline.json | jq .total` 等于 0
- [ ] `npm run lint:layers` 输出 `✓ 无新增违规`
- [ ] `npm run test:all` 全 9 脚本绿
- [ ] 手动启动 `npm run dev`，访问 `http://127.0.0.1:3100/health` 返回 200 且字段不变
- [ ] 手动启动后等 1 分钟，确认 5 个 sweep 日志都至少出现 1 次（`order.timeout_sweep` 不一定，`refund.reconcile_sweep` 间隔 5min 太长可手动触发 `/api/ops/refund/reconcile/run`）

---

## 九、不在本里程碑做（明确切割）

- 不动任何 service-tier 业务文件（order.js / payment.js / product-center.js 等）
- 不抽 server.js 中的路由（M2）
- 不抽 server.js 中的 `runOrderTimeoutSweep`、`runRefundReconcileSweep` 等业务编排函数（保持在 server.js，M3-M5 处理）
- 不抽 `resolveActor` 函数（M7）
- 不动 `data.js` 中除 schema 与 seed 外的 catalog 缓存（M4）
- 不重写 OpenAPI（M10）
- 不动 miniprogram

---

## 十、需要你确认的点（M1 启动前）

1. **`migrations.js` 的 id 跟踪机制**：M1 步骤 5 要先读它确认。如果它有「跑过的 migration 不重跑」逻辑（很可能有），M1 必须保留同样的 id 跟踪表与跳过逻辑——否则 M1 后第一次启动会重跑所有 migration，可能在某些 ALTER TABLE 上报错。**这一条是 M1 最大风险点**。我准备读完 migrations.js 后，在执行日志里附一段「migration id 兼容方案」决策记录。你同意这个做法吗？
2. **commit 粒度**：步骤 1-16 大约 12-16 个 commit，每个都跑测试。你 OK 这个粒度，还是希望我按里程碑级别（M1 一个大 commit）来？建议保持细粒度，方便单步 revert。
3. **是否同意现在开始执行 M1**？同意我就动手。
