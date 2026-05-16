# M2 — 路由层骨架 + 简单领域迁移

> 里程碑：M2
> 范围：routes 层骨架 + 5 个简单领域路由迁移
> 业务代码改动：**0**（service/repository 不动，仅把 routes 从 server.js 抽到 `routes/`）
> 估时：1.5 天
> 前置：M1 收口完成（refactor/v2-layered 上 8ef6999）
> 解锁：M3-M7（按领域迁路由）

---

## 一、M2 目的

把 server.js 中 109 条 `app.get/post(...)` 路由的**前 5 个简单领域**（21 条）抽到独立的 `routes/` 文件，建立 19 个 routes 骨架文件作为后续 M3-M7 的着陆点。

**为什么这 5 个领域简单？**
- 路由实现都很薄：参数校验 → 调 service → 返回 JSON
- 不依赖 server.js 中的 mutable state（如 `orderStateMachineConfig`）
- 不依赖 server.js 中复杂 helper（如 `runWithIdempotency`、`broadcastOrderUpdate`）
- 不涉及 WS 广播或定时任务
- 没有跨模块事务

---

## 二、目录结构（M2 完工时）

```
backend/src/
├── routes/
│   ├── index.js                ← 路由聚合入口：app.use(healthRouter); app.use(metaRouter); ...
│   ├── health.routes.js        ← 1 条路由（/health）           ✅ M2 迁移
│   ├── meta.routes.js          ← 1 条（/api/meta/permissions）  ✅ M2 迁移
│   ├── shop.routes.js          ← 4 条（/api/shop/*）            ✅ M2 迁移
│   ├── catalog.routes.js       ← 7 条（/api/catalog/* + /api/inventory/* + ops/catalog/* + ops/inventory/*）  ✅ M2 迁移
│   ├── address.routes.js       ← 6 条（/api/address/*）         ✅ M2 迁移
│   ├── cart.routes.js          ← 6 条（/api/cart/*）            ⏸ 骨架，M2 不迁
│   ├── trade.routes.js         ← 3 条                          ⏸ 骨架
│   ├── order.routes.js         ← 11 条                         ⏸ 骨架（M3 迁）
│   ├── aftersale.routes.js     ← 6 条                          ⏸ 骨架（M5）
│   ├── payment.routes.js       ← 6 条                          ⏸ 骨架（M3）
│   ├── member.routes.js        ← 4 条                          ⏸ 骨架（M6）
│   ├── coupon.routes.js        ← 3 条                          ⏸ 骨架（M6）
│   ├── marketing.routes.js     ← 9 条                          ⏸ 骨架（M6）
│   ├── risk.routes.js          ← 9 条                          ⏸ 骨架（M7）
│   ├── dispatch.routes.js      ← 11 条                         ⏸ 骨架（M4）
│   ├── finance.routes.js       ← 5 条                          ⏸ 骨架（M5）
│   ├── audit.routes.js         ← 1 条                          ⏸ 骨架（M7）
│   └── ops.routes.js           ← 11 条                         ⏸ 骨架（M7）
│
├── middlewares/
│   ├── trace.js                ← 已存在
│   ├── error-handler.js        ← 已存在
│   └── auth.js                 ← 新增（抽 server.js#requireRoles）  ✅ M2
│
├── ... 其它文件不动
```

---

## 三、产出物清单

### 3.1 新增（共 21 个）

| 文件 | 类型 | 说明 |
|---|---|---|
| `backend/src/middlewares/auth.js` | 新增 | 移自 server.js 759-774 的 `requireRoles` 函数 |
| `backend/src/routes/index.js` | 新增 | 聚合注册：把 19 个 router 用 `app.use(router)` 挂载 |
| `backend/src/routes/health.routes.js` | 新增 + 实迁 | /health (1 条) |
| `backend/src/routes/meta.routes.js` | 新增 + 实迁 | /api/meta/permissions (1 条) |
| `backend/src/routes/shop.routes.js` | 新增 + 实迁 | /api/shop/* (4 条) |
| `backend/src/routes/catalog.routes.js` | 新增 + 实迁 | /api/catalog/*、/api/inventory/*、ops/catalog/*、ops/inventory/* (7 条) |
| `backend/src/routes/address.routes.js` | 新增 + 实迁 | /api/address/* (6 条) |
| `backend/src/routes/cart.routes.js` | 新增（骨架） | 留空 router 导出，等 M3 之后填 |
| `backend/src/routes/trade.routes.js` | 同上 | |
| `backend/src/routes/order.routes.js` | 同上 | |
| `backend/src/routes/aftersale.routes.js` | 同上 | |
| `backend/src/routes/payment.routes.js` | 同上 | |
| `backend/src/routes/member.routes.js` | 同上 | |
| `backend/src/routes/coupon.routes.js` | 同上 | |
| `backend/src/routes/marketing.routes.js` | 同上 | |
| `backend/src/routes/risk.routes.js` | 同上 | |
| `backend/src/routes/dispatch.routes.js` | 同上 | |
| `backend/src/routes/finance.routes.js` | 同上 | |
| `backend/src/routes/audit.routes.js` | 同上 | |
| `backend/src/routes/ops.routes.js` | 同上 | |

### 3.2 修改

| 文件 | 修改类型 | 说明 |
|---|---|---|
| `backend/src/server.js` | 删 21 条 app.get/post + 加 1 行 `import { registerRoutes } from "./routes/index.js"` + 加 1 行调用 |

### 3.3 不修改

- 任何 service / repository / business module
- 既有 4 个 routes 已迁的领域（M1 没动过 routes，M2 是首次迁）
- 测试脚本
- bootstrap / middlewares（除新增 auth.js）

---

## 四、关键设计决策

### 4.1 路由前缀策略：**保留绝对路径**

```js
// routes/shop.routes.js
import { Router } from "express";
const router = Router();
router.get("/api/shop/home", (req, res) => { ... });
router.get("/api/shop/categories", (req, res) => { ... });
export default router;
```

**不**用 `app.use("/api/shop", shopRouter)` + `router.get("/home")` 模式，因为：
- 与 server.js 中现有路径定义完全一致，可逐字 grep 比对
- 单文件查 grep 能找到完整 URL
- 后续可以无痛切换到 prefix 模式（routes/ 文件不变，只动 routes/index.js）

### 4.2 路由文件结构

每个路由文件导出一个 `router` 实例。**routes 不直接调 repository**，只调 services（M2 期 services 仍是 src/ 根下的旧业务模块）。

```js
// routes/health.routes.js（最简形态）
import { Router } from "express";
import { getStateStoreMeta } from "../repositories/state-store.js";
import { analyzeWechatOpenApiSecurityStatus } from "../???";  // ← M2 难点：这函数在 server.js 内
import { getWechatRefundMode } from "../payment.js";
import { getRiskPolicyConfig } from "../risk-control.js";
import { getNewUserGiftConfig } from "../marketing.js";
import {
  RIDER_MAX_ACTIVE_ORDERS,
  DISPATCH_WAITING_TIMEOUT_MINUTES,
  DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
} from "../config/constants.js";

const router = Router();

router.get("/health", (_req, res) => { ... });

export default router;
```

> ⚠️ `analyzeWechatOpenApiSecurityStatus` 当前在 server.js 内定义。M2 方案：**先抽到独立的 `utils/wechat-open-api-security.js`**（小动作），让 health 路由能独立 import。

### 4.3 routes/index.js 聚合

```js
// routes/index.js
import healthRouter from "./health.routes.js";
import metaRouter from "./meta.routes.js";
import shopRouter from "./shop.routes.js";
import catalogRouter from "./catalog.routes.js";
import addressRouter from "./address.routes.js";
// ...其它 14 个骨架（导出空 router）

export function registerRoutes(app) {
  app.use(healthRouter);
  app.use(metaRouter);
  app.use(shopRouter);
  app.use(catalogRouter);
  app.use(addressRouter);
  app.use(cartRouter);
  app.use(tradeRouter);
  app.use(orderRouter);
  app.use(aftersaleRouter);
  app.use(paymentRouter);
  app.use(memberRouter);
  app.use(couponRouter);
  app.use(marketingRouter);
  app.use(riskRouter);
  app.use(dispatchRouter);
  app.use(financeRouter);
  app.use(auditRouter);
  app.use(opsRouter);
}
```

server.js 末尾在 `app.use(errorHandler)` 之前调 `registerRoutes(app)`。

### 4.4 中间件抽离：`middlewares/auth.js`

`requireRoles` 当前定义在 server.js 759-774，被多个路由（包括 5 个迁移领域中的 catalog/ops 路由）使用。M2 顺便抽出：

```js
// middlewares/auth.js
import { appendAuditLog } from "../audit.js";
import { resolveActor } from "../???";  // ← 难点 2

export function requireRoles(allowedRoles) {
  const allowed = new Set((allowedRoles || []).map((r) => String(r).toLowerCase()));
  return (req, res, next) => {
    const actor = resolveActor(req);
    req.actor = actor;
    if (allowed.size > 0 && !allowed.has(actor.role)) {
      appendAuditLog({ ... });
      return res.status(403).json({ ... });
    }
    next();
  };
}
```

> ⚠️ **难点**：`resolveActor` 也在 server.js 内（751-757）。M2 同步抽到 `middlewares/auth.js`：
> ```js
> // middlewares/auth.js
> export function resolveActor(req) {
>   const role = String(req.headers["x-role"] || "customer").trim().toLowerCase();
>   const operator = String(req.headers["x-operator"] || role || "customer").trim();
>   return { role, operator };
> }
> ```
> server.js 内部对 resolveActor 的引用全部改 import；trace.js 已经通过 factory 注入 resolveActor，M2 时改成 `app.use(createTraceMiddleware({ resolveActor }))` 直接传新模块的函数即可。

### 4.5 server.js 内部 helper 共享

5 个迁移领域中，路由实现可能依赖 server.js 中的小 helper（如 `parseLatLng`、`toAmount` 等）。M2 策略：

| Helper | 位置 | 处理 |
|---|---|---|
| `parseLatLng` | server.js | **抽到 utils/lbs.js**（与既有 haversineKm 同域） |
| `analyzeWechatOpenApiSecurityStatus` | server.js | **抽到 utils/wechat-open-api-security.js** |
| `resolveActor` | server.js | **抽到 middlewares/auth.js**（见 §4.4） |
| `requireRoles` | server.js | **抽到 middlewares/auth.js** |
| `toOrderResponse` | server.js | **不动**（M3 迁）——M2 这 5 个领域不需要它 |
| `runWithIdempotency` | server.js | **不动**（M3 迁）——M2 这 5 个领域不需要它 |
| `enrichCartForShop` | c-end-shop.js | 已是独立 export，路由直接 import |
| `getMemberDispatchPriority` | member.js | 已是独立 export |

---

## 五、5 个迁移领域的路由清单

### 5.1 health.routes.js（1 条）

| 方法 | 路径 | 调用模块 | 鉴权 |
|---|---|---|---|
| GET | `/health` | state-store, payment, risk-control, marketing, utils/wechat-open-api-security | 无 |

### 5.2 meta.routes.js（1 条）

| 方法 | 路径 | 调用模块 | 鉴权 |
|---|---|---|---|
| GET | `/api/meta/permissions` | permission-policy | 无 |

### 5.3 shop.routes.js（4 条）

| 方法 | 路径 | 调用模块 | 鉴权 |
|---|---|---|---|
| GET | `/api/shop/home` | c-end-shop | 无 |
| GET | `/api/shop/categories` | c-end-shop | 无 |
| GET | `/api/shop/products` | c-end-shop, product-center | 无 |
| GET | `/api/shop/product/:skuId` | c-end-shop | 无 |

### 5.4 catalog.routes.js（7 条）

| 方法 | 路径 | 调用模块 | 鉴权 |
|---|---|---|---|
| GET | `/api/catalog` | product-center | 无 |
| GET | `/api/catalog/spu` | product-center | 无 |
| GET | `/api/catalog/skus` | product-center | 无 |
| POST | `/api/ops/catalog/spu/upsert` | product-center | requireRoles(["admin"]) |
| POST | `/api/ops/catalog/sku/upsert` | product-center | requireRoles(["admin"]) |
| GET | `/api/inventory/batches` | product-center | 无 |
| POST | `/api/ops/inventory/batch/upsert` | product-center | requireRoles(["ops","warehouse","admin"]) |

### 5.5 address.routes.js（6 条）

| 方法 | 路径 | 调用模块 | 鉴权 |
|---|---|---|---|
| POST | `/api/address/check` | utils/geo, utils/lbs（含 parseLatLng） | 无 |
| POST | `/api/address/reverse` | utils/geocoder | 无 |
| GET | `/api/address/list` | c-end-shop | 无 |
| POST | `/api/address/upsert` | c-end-shop | 无 |
| POST | `/api/address/default` | c-end-shop | 无 |
| POST | `/api/address/delete` | c-end-shop | 无 |

**总计：1 + 1 + 4 + 7 + 6 = 19 条**（最初规划写 21，重数后实际 19；小差异）

---

## 六、迁移步骤（每步独立 commit + 测试）

| 步 | 动作 | 验证 |
|---|---|---|
| 1 | 抽 `parseLatLng` 到 `utils/lbs.js`、`analyzeWechatOpenApiSecurityStatus` 到 `utils/wechat-open-api-security.js`（两个 helper） | `npm run contract && npm run smoke` |
| 2 | 写 `middlewares/auth.js`（resolveActor + requireRoles），server.js 改 import；trace.js 注入仍用 server.js 内的 resolveActor 现在改用新模块 | 全套（5 脚本） |
| 3 | 写 19 个空 router 骨架 + `routes/index.js` 聚合器；server.js 调用 `registerRoutes(app)`（在路由声明之前——但所有路由还在 server.js，新 router 还是空的，运行时无影响） | contract + smoke |
| 4 | 实迁 health.routes.js（1 条）+ 删 server.js 对应路由 | contract + smoke |
| 5 | 实迁 meta.routes.js | smoke |
| 6 | 实迁 shop.routes.js（4 条）| c-end-api-contract（这个脚本测 shop 路由） |
| 7 | 实迁 catalog.routes.js（7 条，含 ops 路由）| regression（覆盖 catalog） |
| 8 | 实迁 address.routes.js（6 条）| c-end-api-contract |
| 9 | 跑全套 + lint:layers | 必须全绿 + 0 违规 |
| 10 | 写 `docs/refactor/M2-execution-log.md` | — |

---

## 七、回归依赖矩阵

| 步骤 | 必跑测试 | 重点关注 |
|---|---|---|
| 1（抽 utils helper） | contract + smoke | health 输出字段不变 |
| 2（抽 auth middleware） | 全套（5 脚本） | regression 中的 403/200 鉴权路径仍按 baseline |
| 3（routes 骨架） | contract + smoke | 启动不报错 |
| 4-8（逐领域实迁） | 该领域相关脚本 | 接口路径、参数、返回字段逐字段一致 |
| 9（收尾） | `npm run test:all && npm run lint:layers` | 9 全绿 + 0 违规 |

---

## 八、回滚预案

| 风险 | 触发 | 缓解 / 回滚 |
|---|---|---|
| `requireRoles` 抽离后鉴权路径偏差 | smoke/regression 出现 403→200 或 200→403 | revert 步骤 2 commit，逐字段对比 actor.role 解析 |
| Express Router 顺序问题 | `app.use(router)` 注册顺序导致路由匹配错乱 | routes/index.js 内 `app.use` 顺序与 server.js 原 app.get/post 出现顺序一致 |
| 路由实迁后参数解析差异 | regression 出现 400 INVALID 错误 | 对比新 router 的参数读取代码与 server.js 旧代码 |
| analyzeWechatOpenApiSecurityStatus 内部依赖 server.js 局部变量 | health 输出字段缺失 | 抽离时一并把所有依赖（如 WECHAT_OPEN_API_*）一起带过去（这些已在 config/constants.js） |

---

## 九、不在本里程碑做（明确切割）

- 不迁 cart / trade / order / payment / aftersale / member / coupon / marketing / risk / dispatch / finance / audit / ops 共 14 个领域的路由实现（M3-M7 各自处理）
- 不动 service 层任何业务逻辑
- 不动 repositories
- 不抽 `toOrderResponse / runWithIdempotency / broadcastOrderUpdate`（M3 处理）
- 不动 miniprogram

---

## 十、需要你确认的点（M2 启动前）

1. **路由前缀策略**：保留绝对路径（`router.get("/api/shop/home")`），还是切成 prefix（`app.use("/api/shop", router)` + `router.get("/home")`）？我推荐**保留绝对路径**，理由见 §4.1。
2. **空骨架 router 是否提前建**：M2 要建 14 个空 router 文件占位（仅导出 `Router()` 实例），还是 M3-M7 各自需要时再建？我推荐**M2 一次建齐**，避免 M3-M7 频繁动 routes/index.js。
3. **`registerRoutes` 命名**：用 `registerRoutes(app)` 还是 `mountRoutes(app)`、`installRoutes(app)`？无所谓，沿用规划文档的 `registerRoutes`。
4. **是否同意现在开始执行 M2**？同意我就按步骤 1 开始：先抽 2 个 helper（parseLatLng / analyzeWechatOpenApiSecurityStatus）到 utils/，跑 contract + smoke 验证。
