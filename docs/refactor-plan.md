# 酒局急送 — 整体重构计划（V2）

> 编制：2026-05-14
> 状态：待评审 → 拍板后按里程碑执行
> 依据：`项目结构设计文档(1).md`、`接口设计文档(1).md`、`页面设计文档(1).md`、`数据库设计文档(1).md`
> 现状评估：见本文「附录 A：现状摘要」

---

## 一、目标与原则

### 1.1 三个目标
1. **后端**：把 `backend/src/server.js`（6524 行）按文档要求拆成 `routes/services/repositories/utils/jobs/middlewares/bootstrap` 七层；每层内部按业务领域分子目录；零跨层穿透。
2. **C 端小程序**：把 `ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts` 5 个运营/履约页面整体搬到独立的「酒局急送-后台」小程序项目；C 端纯净到只剩页面设计文档列出的购物链路。
3. **接口契约对齐**：以 `接口设计文档(1).md` 为准，重写后所有 dispatch 接口的路径、参数、返回结构、错误码逐字段一致；其余 16 个领域的接口契约同步固化到 `backend/openapi/openapi.v1.yaml`。

### 1.2 三条红线（执行期间不得违反）
- **不破坏现有线上行为**：每个里程碑结束都必须跑通 `contract → smoke → e2e-regression → c-end-api-contract` 四个脚本，并补跑下文 §5 的 Tier-1 补测脚本。
- **不混库**：重构期间 `backend/data/mall.db` schema 不动；如需新增表/字段，走 migration 走灰度，不直接改 seed。
- **不混仓**：C 端剥离前后都用同一个 git 仓库的不同子目录（`miniprogram/` 与 `admin-miniprogram/`），不强行拆 monorepo；保留可回滚的单 commit 原子性。

### 1.3 风险偏好
- 用户已明确选择「**整块重写一次到位**」——后端按层级一次性切到新结构，原文件物理删除（不留对照）。
- 风险缓解依赖：分支隔离 + 完整测试网（既有 4 脚本 + 补 Tier-1）+ 手动回归验收。

---

## 二、目标后端架构

完全对齐项目结构设计文档第 §一 节，落地形态如下：

```
backend/src/
├── bootstrap/
│   ├── index.js                ← 启动入口编排（schema → seeds → repo.loadIntoMemory → 路由注册 → listen → jobs）
│   ├── schema.js               ← 全部 CREATE TABLE / INDEX / ALTER（来自 migrations.js + data.js）
│   └── seeds.js                ← 仓库/SKU/活动/权限/风控等 seed JSON 加载
│
├── repositories/               ← 已有的 15 个 repo 文件按领域归入子目录
│   ├── warehouse/              ← warehouses + warehouse_service_area_points
│   │   ├── warehouse.repository.js
│   │   └── service-area.repository.js
│   ├── catalog/                ← SPU / SKU / 库存批次
│   │   ├── catalog.repository.js
│   │   └── inventory.repository.js
│   ├── order/                  ← orders / order_reservations / order_payment_locks
│   │   ├── order.repository.js
│   │   ├── reservation.repository.js
│   │   └── payment-lock.repository.js
│   ├── aftersale/
│   │   ├── aftersale.repository.js
│   │   └── refund-reconcile.repository.js
│   ├── cart/   coupon/   member/   finance/   trade/
│   ├── risk/
│   │   ├── risk-control.repository.js
│   │   └── device-profile.repository.js
│   ├── audit/
│   ├── marketing/
│   │   ├── ab-experiment.repository.js
│   │   ├── full-reduction.repository.js
│   │   └── channel-event.repository.js
│   ├── permission-policy.repository.js
│   ├── idempotency.repository.js
│   ├── map-store.repository.js
│   └── state-store.js          ← SQLite 连接实例
│
├── services/                   ← 业务逻辑（从 server.js 路由内联段 + 现有 17 个业务模块抽取）
│   ├── dispatch/               ← 仓库匹配、运力、骑手调度
│   │   ├── dispatch.service.js
│   │   └── capacity.service.js
│   ├── order/
│   │   ├── order.service.js
│   │   ├── pricing.service.js
│   │   ├── reservation.service.js
│   │   ├── state-machine.service.js     ← 当前裸奔，必须强化
│   │   └── fulfillment.service.js       ← 当前裸奔，必须强化
│   ├── aftersale/
│   │   ├── aftersale.service.js
│   │   └── refund.service.js
│   ├── catalog/
│   ├── cart/
│   ├── payment/
│   │   ├── payment.service.js
│   │   ├── wechat-callback.service.js
│   │   └── gateways/wechat-pay-gateway.js  ← 新增：微信 V2/V3 HTTP 调用与签名隔离
│   ├── member/
│   ├── marketing/
│   │   ├── coupon.service.js
│   │   ├── full-reduction.service.js
│   │   ├── ab-experiment.service.js
│   │   ├── channel-attribution.service.js
│   │   └── new-user-gift.service.js
│   ├── finance/
│   ├── trade/
│   ├── risk/
│   ├── warehouse/                       ← 新增：从 c-end-shop.js 抽取选址逻辑
│   ├── shop/                            ← 瘦身后的 c-end-shop（仅展示组装）
│   ├── permission/
│   ├── audit/
│   ├── ops/
│   │   ├── dashboard.service.js
│   │   └── config-center.service.js
│   └── alerts/
│       └── alert.service.js
│
├── routes/
│   ├── index.js                ← 聚合注册（按领域 use）
│   ├── health.routes.js
│   ├── meta.routes.js          ← /api/meta/permissions
│   ├── dispatch.routes.js
│   ├── order.routes.js
│   ├── trade.routes.js
│   ├── aftersale.routes.js
│   ├── catalog.routes.js       ← 含 inventory
│   ├── shop.routes.js          ← C 端 /api/shop/*
│   ├── address.routes.js       ← /api/address/*
│   ├── cart.routes.js
│   ├── payment.routes.js       ← 含三套回调
│   ├── member.routes.js
│   ├── coupon.routes.js
│   ├── marketing.routes.js
│   ├── finance.routes.js
│   ├── risk.routes.js          ← 含 ops/risk + ops/compliance
│   ├── audit.routes.js
│   └── ops.routes.js           ← dashboard / metrics / config-center / order-state-machine / refund-reconcile / aftersale-sla / wechat-open security
│
├── middlewares/
│   ├── auth.js                 ← x-role / x-operator 鉴权
│   ├── trace.js                ← traceId + 计时 + monitoring.recordHttpMetric
│   ├── audit.js                ← 写操作落审计日志
│   └── error-handler.js        ← 统一错误响应
│
├── jobs/                       ← 5 个 sweeper 一一拆出
│   ├── order-timeout.sweeper.js
│   ├── dispatch-reassign.sweeper.js
│   ├── refund-reconcile.sweeper.js
│   ├── aftersale-sla.sweeper.js
│   └── ops-monitor.sweeper.js
│
├── realtime/
│   └── ws-server.js            ← 从 server.js 1254-1306 抽出
│
├── utils/
│   ├── geo.js   lbs.js   route.js   geocoder.js
│   ├── logger.js
│   ├── monitoring.js           ← 改为纯函数 + 事件总线，无副作用
│   ├── alerts.js
│   └── helpers.js              ← toDayKey / normalizeItems 等
│
├── config/
│   ├── constants.js            ← 业务阈值（MAX_DELIVERY_DISTANCE_KM、超时、SLA 小时数等）
│   └── env.js                  ← 集中读 process.env，其它层只能读 config/env
│
├── app.js                      ← Express 装配（middlewares + routes/index）
└── server.js                   ← ≤ 80 行，只做：bootstrap.init → app 装配 → ws 挂载 → listen → jobs.start
```

### 2.1 依据「跨层调用规则」的硬性检查
重构完成后用 ESLint + 自定义规则做静态校验：
- `routes/**` 不得 require `repositories/**` 或 `bootstrap/**`
- `services/**` 不得出现 `req`/`res`、不得 `db.prepare`/`db.exec`
- `repositories/**` 不得出现 `CREATE TABLE`/`DROP TABLE`/业务关键字（如「服务范围」「免邮门槛」等中文常量）
- `utils/**` 不得 `require('./repositories/*')`
- `bootstrap/**` 不得被 `routes/services/middlewares` import

---

## 三、文件级映射表（后端）

### 3.1 109 条路由 → 19 个 routes 文件

| 目标 routes 文件 | 路由数 | 路径前缀 | 来源行号区间（server.js） |
|---|---|---|---|
| health.routes.js | 1 | `/health` | 3419 |
| meta.routes.js | 1 | `/api/meta/permissions` | 3471 |
| ops.routes.js | 11 | `/api/ops/permissions/*`、`/api/ops/dashboard/*`、`/api/ops/config-center`、`/api/ops/metrics/*`、`/api/ops/wechat-open/*`、`/api/ops/order-state-machine/*`、`/api/ops/refund/reconcile/*`、`/api/ops/aftersale/sla/*` | 3454-3591, 4706-4872, 5786-5893, 5937 |
| catalog.routes.js | 8 | `/api/catalog/*`、`/api/inventory/*`、`/api/ops/catalog/*`、`/api/ops/inventory/*` | 4514-4609 |
| shop.routes.js | 4 | `/api/shop/*` | 4383-4441 |
| address.routes.js | 6 | `/api/address/*` | 4451-4509 |
| cart.routes.js | 6 | `/api/cart/*` | 4612-4694 |
| trade.routes.js | 3 | `/api/trade/*`、`/api/trades` | 4911, 5080-5104 |
| order.routes.js | 11 | `/api/order/*`、`/api/orders` | 5108-5285, 6231, 6423-6470 |
| aftersale.routes.js | 6 | `/api/aftersale/*` | 5288-5536 |
| payment.routes.js | 6 | `/api/payment/wechat/*` | 5641-5740, 6305-6410 |
| member.routes.js | 4 | `/api/member/*`、`/api/ops/member/*` | 3796-3866 |
| coupon.routes.js | 3 | `/api/member/coupons`、`/api/ops/coupons/*` | 3736-3754, 3842 |
| marketing.routes.js | 9 | `/api/marketing/*`、`/api/ops/marketing/*` | 3916-4072, 4104, 4111 |
| risk.routes.js | 9 | `/api/risk/*`、`/api/ops/risk/*`、`/api/ops/compliance/*` | 4178-4334 |
| dispatch.routes.js | 11 | `/api/dispatch/*`、`/api/riders` | 4350-4378, 6023-6224 |
| finance.routes.js | 5 | `/api/finance/*` | 5977-6020 |
| audit.routes.js | 1 | `/api/ops/audit/*` | 5951 |

合计 105 条业务路由 + 4 条平台路由（health/meta/ops 中的混合）= **109 条**，与摸排一致。

### 3.2 27 个 src 模块 → services / repositories / utils / jobs / bootstrap

| 当前文件 | 拆分动作 | 目标位置 |
|---|---|---|
| `order.js` (1188) | 按职责一拆四 | `services/order/{order,reservation,state-machine,fulfillment}.service.js` |
| `payment.js` (505) | 业务编排留 service，HTTP/签名下沉 | `services/payment/payment.service.js` + `services/payment/gateways/wechat-pay-gateway.js` |
| `product-center.js` (640) | 拆 SPU/SKU 与 inventory | `services/catalog/{catalog,inventory}.service.js` |
| `c-end-shop.js` (430) | 抽出仓库选址 + ETA → 新 warehouse service；展示组装留 shop | `services/warehouse/warehouse.service.js` + `services/shop/shop.service.js` |
| `risk-control.js` (550) | 直接搬迁 | `services/risk/risk-control.service.js` |
| `marketing.js` (832) | 按子领域拆 | `services/marketing/{full-reduction,ab-experiment,channel-attribution,new-user-gift}.service.js` |
| `coupon.js` (421) | 直接搬迁 | `services/marketing/coupon.service.js` |
| `member.js` (311) | 直接搬迁 | `services/member/member.service.js` |
| `cart-service.js` (246) | 直接搬迁 | `services/cart/cart.service.js` |
| `trade-center.js` (88) | 直接搬迁 | `services/trade/trade.service.js` |
| `finance.js` (431) | 直接搬迁 | `services/finance/finance.service.js` |
| `aftersale-sla.js` (92) | 与 order 售后部分合并 | `services/aftersale/{aftersale,refund}.service.js` + 拆出 SLA 检测函数到 `jobs/aftersale-sla.sweeper.js` |
| `permission-policy.js` (441) | 拆功能/菜单/数据范围 3 个 | `services/permission/{permission-policy,menu-policy,role-data-scope}.service.js` |
| `audit.js` (90) | 业务接口留 service，写库走 repo | `services/audit/audit.service.js` |
| `idempotency.js` (151) | 业务侧函数留 service，存储下沉到现有 repo | `services/order/idempotency.service.js`（薄包装） |
| `data.js` (338) | DDL → bootstrap，运行时缓存 → repo | `bootstrap/schema.js` + `bootstrap/seeds.js` + `repositories/{warehouse,catalog}/...` |
| `migrations.js` (488) | 全部并入 bootstrap | `bootstrap/schema.js`（按 migration 顺序保留） |
| `bootstrap.js` (58) | 改名 + 重组 | `bootstrap/index.js` |
| `state-store.js` (67) | 直接迁移 | `repositories/state-store.js` |
| `relational-map-store.js` (43) | 与 map-store-repository 合并 | `repositories/map-store.repository.js` |
| `monitoring.js` (100) | 拆 utils（指标算子）+ middleware（注入 traceId） | `utils/monitoring.js` + `middlewares/trace.js` |
| `alerts.js` (145) | 直接搬迁 | `utils/alerts.js` |
| `logger.js` (41) | 直接搬迁 | `utils/logger.js` |
| `geo.js / geocoder.js / lbs.js / route.js` | 直接搬迁 | `utils/{geo,geocoder,lbs,route}.js` |
| `repositories/*-repository.js` (现有 15 个) | 移入按领域子目录 + 改名为 `*.repository.js` | `repositories/{warehouse,catalog,order,aftersale,cart,coupon,member,finance,trade,risk,audit,marketing,...}/*.repository.js` |

### 3.3 重点修复的 4 个耦合点

| # | 当前问题 | 重构动作 | 影响接口 |
|---|---|---|---|
| 1 | `c-end-shop.js` 直接 import `getAvailableStock(order.js)` | order 暴露 `services/order/order-inventory.service.js#queryAvailableStock`，shop 走 service 调 service（同向） | `/api/shop/*`、`/api/catalog` |
| 2 | `payment.js` 内嵌微信 HTTP/RSA 签名 | 抽出 `gateways/wechat-pay-gateway.js`（纯 HTTP+签名），service 只做编排 | `/api/payment/wechat/*`、`/api/aftersale/refund/request` |
| 3 | `c-end-shop.js` 内嵌 `getRecommendedWarehouse` 选址逻辑 | 新增 `services/warehouse/warehouse.service.js`，dispatch 与 shop 都依赖它 | `/api/dispatch/match`、`/api/address/check`、`/api/shop/home` |
| 4 | 下单流程跨 7 个 service 无补偿事务 | 新增 `services/order/order-creation-orchestrator.js`，按 saga/补偿模型组织 | `/api/trade/order/create-from-cart`、`/api/order/create` |

---

## 四、C 端剥离方案

### 4.1 新建项目骨架
仓库内新增同级目录 `admin-miniprogram/`：

```
admin-miniprogram/
├── app.js / app.json / app.wxss
├── project.config.json   (appid 与 C 端独立)
├── pages/
│   ├── ops-console/        (整体复制 4 个文件)
│   ├── dispatch-board/
│   ├── qa-center/
│   ├── audit-logs/
│   └── order-state-alerts/
├── utils/
│   ├── api.js              ← 复制后裁剪：删除 C 端专属端点（shop/cart/address 等）
│   ├── permission.js       ← 直接复制
│   ├── runtime.js          ← 直接复制
│   └── shop-state.js       ← 仅当 qa-center 仍要触发下单时保留
├── config/
│   └── feature-flags.js    ← 复制
└── styles/
    └── jjjs-tokens.wxss    ← 直接复制
```

**新 app.json `pages` 列表**（按权限默认入口排序）：
```
pages/ops-console/index
pages/dispatch-board/index
pages/qa-center/index
pages/audit-logs/index
pages/order-state-alerts/index
```
不需要 tabBar（运营页全部从 ops-console 内部菜单进入）。

### 4.2 C 端清理项

| 操作 | 文件 | 行号 |
|---|---|---|
| 删页面目录 | `miniprogram/pages/ops-console/`、`dispatch-board/`、`qa-center/`、`audit-logs/`、`order-state-alerts/` | — |
| 删导航跳转 | `miniprogram/pages/order-list/index.js` | 208/228/238/244 |
| 删导航跳转 | `miniprogram/pages/aftersale-list/index.js` | 381 |
| 检查 `utils/api.js` | 移除「与 C 端无关」的运营端点（grep `/api/ops/*`、`/api/dispatch/board` 等用法） | — |
| 检查 `permission.js` | 角色枚举里只保留 C 端能感知到的角色；运营角色判定移到后台项目 | — |
| 检查 `app.json` | 5 个运营页面**未注册**，无需改动；二次确认 |  — |

### 4.3 切换策略
1. **第一步**：admin-miniprogram 拷贝就位 + 测试启动 → 没问题再删 C 端
2. **第二步**：C 端 5 个页面与 5 处导航跳转**同一个 commit** 删除（避免半成品）
3. **第三步**：跑 c-end-api-contract.mjs 与人工走一次 C 端关键路径，确认没误伤

---

## 五、测试安全网

### 5.1 既有 4 脚本的角色重新定位
- `contract-test.mjs`：每个里程碑结束最先跑（< 60s），失败即回滚
- `smoke-keyflows.mjs`：每个里程碑结束第二跑
- `e2e-regression.mjs`：里程碑提测前必须跑通
- `c-end-api-contract.mjs`：仅在涉及 `/api/shop/*`、`/api/cart/*`、`/api/address/*` 的里程碑跑

### 5.2 必须补的 Tier-1 脚本（重构前先做）

| 脚本 | 覆盖空白 | 阻塞的重构里程碑 |
|---|---|---|
| `scripts/order-state-machine-regression.mjs` | `/api/ops/order-state-machine/{GET,POST,preview,alerts}`、状态合法转移、配置变更告警 | M3（order 域重构） |
| `scripts/order-fulfillment-regression.mjs` | `/api/order/fulfill/{start,complete}`、`/api/order/expire/run`、积分/营销转化触发 | M3（order 域重构） |
| `scripts/aftersale-progress-regression.mjs` | `/api/aftersale/progress`、状态流转完整链 | M5（aftersale 域重构） |
| `scripts/rider-location-regression.mjs` | `/api/dispatch/rider/location`、`/api/dispatch/track/:orderId` | M4（dispatch 域重构） |
| `scripts/permission-policy-regression.mjs` | `/api/ops/permissions/policy`(POST)、灰度更新生效 | M2（routes 拆分） |

### 5.3 验收口径
每个里程碑同时满足才算「完成」：
1. 9 个脚本（4 既有 + 5 新增）全绿
2. 静态规则校验通过（§2.1 ESLint 规则）
3. 用户手动走完关键路径（首页定位 → 商品 → 下单 → 支付 → 履约 → 售后），无回归
4. `git diff --stat` 与本里程碑预设范围一致（不串改其它领域）

---

## 六、里程碑切分

> 总工期估算：**3-4 周**（按一天 6 小时有效编码）。每个里程碑独立可发布、可回滚。

### M0 — 准备（0.5 天）
> **状态**：✓ 已完成 2026-05-14，HEAD `80d9ad9`，详见 [`refactor/M0-execution-log.md`](refactor/M0-execution-log.md)
>
- 拉重构分支 `refactor/v2-layered`
- 补 5 个 Tier-1 测试脚本（先让它们对着**当前 server.js** 跑通——就是把当前行为快照下来）
- 配 ESLint 跨层规则 + npm script `npm run lint:layers`
- 验收：5 个新脚本全绿、规则跑通（此时旧代码会被规则全报红，先用 baseline 文件白名单）

### M1 — 基础设施层落地（1 天）
> **状态**：✓ 已完成 2026-05-15，HEAD `8ef6999`（server.js 6524 → 6340，baseline 14 → 0），详见 [`refactor/M1-execution-log.md`](refactor/M1-execution-log.md)
>
范围：`bootstrap/` `middlewares/` `utils/` `config/` `realtime/` `jobs/`
- 把 `data.js + migrations.js + bootstrap.js` → `bootstrap/{index,schema,seeds}.js`
- 把 `monitoring.js` 拆 `utils/monitoring.js` + `middlewares/trace.js`
- 把 5 个 sweeper 从 server.js 抽到 `jobs/*.sweeper.js`，由 server.js 启动
- 把 ws 服务抽到 `realtime/ws-server.js`
- 验收：`contract + smoke` 全绿；server.js 行数从 6524 → 约 5800

### M2 — 路由层骨架 + 简单领域（1.5 天）
> **状态**：✓ 已完成 2026-05-15，HEAD `7217033`（server.js 6340 → 6001，17/21 路由迁出），详见 [`refactor/M2-execution-log.md`](refactor/M2-execution-log.md)
>
范围：把 19 个 routes 文件建出来，先迁移 5 个简单领域：`health / meta / shop / catalog / address`
- 服务层暂时仍用旧文件，只是被路由文件 require 进来
- 移除 server.js 里这 5 个领域对应的 app.get/post 调用
- 验收：5 脚本全绿；server.js 减到约 4500

### M3 — Order / Trade / Payment 域重构（4 天，最重）
> **状态**：✓ 已完成 2026-05-17，HEAD `cd4b44b`（server.js 6001 → **2585**，25 条路由全部迁出，order.js/payment.js/trade-center.js 全部删除），详见 [`refactor/M3-execution-log.md`](refactor/M3-execution-log.md)
>
范围：`order.js + payment.js + trade-center.js` + 11+3+6 = 20 条路由
- 按 §3.2 拆 order 为 4 个 service，新增 `wechat-pay-gateway.js`
- 新增 `order-creation-orchestrator.js`（saga 补偿）
- routes/order, routes/trade, routes/payment 全量替换
- 验收：5 脚本全绿 + 新增的 state-machine / fulfillment 脚本全绿；手动走支付链路

### M4 — Dispatch / Warehouse 域重构（2 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `271de11`（server.js 2585 → 2244，13 路由实迁到 routes/{dispatch,shop,address}，新增 services/warehouse/warehouse.service.js），详见 [`refactor/M4-execution-log.md`](refactor/M4-execution-log.md)
>
范围：抽出 warehouse service、dispatch 11 条路由
- 落实 §3.3 #3：c-end-shop 的选址逻辑迁出
- routes/dispatch、routes/shop（再清一遍）替换
- 验收：5 脚本全绿 + rider-location 脚本绿；接口路径与「接口设计文档(1).md」逐字段对账

### M5 — Aftersale / Refund / Finance 域重构（2 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `0c8f170`（server.js 2244 → 2031；aftersale.service 拆 review/refund/sla 三子；aftersale-sla.js + finance.js 全部物理删除；7 路由实迁到 routes/{finance,aftersale}），详见 [`refactor/M5-execution-log.md`](refactor/M5-execution-log.md)
>
范围：`aftersale-sla.js` + 售后/退款相关 12 条路由
- 拆 aftersale.service / refund.service / refund reconciliation
- 验收：5 脚本全绿 + aftersale-progress 脚本绿

### M6 — Marketing / Coupon / Member 域重构（1.5 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `7fa38b5`（server.js 2031 → 1570；marketing.js 拆 4 子 service + marketing-store 单例；coupon.js + member.js 直搬；3 个 god-file 删除 1564 行；17 路由实迁到 routes/{marketing,coupon,member}），详见 [`refactor/M6-execution-log.md`](refactor/M6-execution-log.md)
>
- `marketing.js` 拆 4 个 service
- 验收：5 脚本全绿；运营后台跑一次满减/AB 配置

### M7 — Risk / Permission / Audit / Ops 域重构（1.5 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `783e7db`（server.js 1570 → 221，30 路由实迁到 routes/{risk,audit,cart,ops}，4 个 god-file 删除 1327 行，新建 5 个 services 子域：risk-control / permission / audit / cart / ops；runOpsMonitorSweep 抽出 services/ops/monitor.service.js，V2 重构 5 个 sweeper runFn 全部就位），详见 [`refactor/M7-execution-log.md`](refactor/M7-execution-log.md)
>
- 拆 permission-policy 为 3 个 service
- ops.routes.js 是大文件（11 条），按子模块组织
- 验收：5 脚本全绿 + permission-policy 脚本绿

### M8 — 老代码清理（0.5 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `f0142d0`（server.js 221 → **73 行**，backend/src/ 根目录只剩 server.js + bootstrap.js，6 utility → utils/，4 god-file 整搬 + c-end-shop 拆 shop+address + product-center 拆 catalog+inventory；新增 3 个 services 子域，ESLint baseline 元数据 finalize 为 V2 完成态），详见 [`refactor/M8-execution-log.md`](refactor/M8-execution-log.md)
>
- 删除 `backend/src/` 下所有未迁移的旧文件
- server.js 瘦到 ≤ 80 行
- ESLint baseline 白名单清空
- 验收：`find backend/src -maxdepth 2 -name '*.js' | wc -l` 在新结构预期范围内

### M9 — C 端剥离 + 后台小程序（1.5 天）
> **状态**：✓ 已完成 2026-05-17，HEAD `dd76895`（admin-miniprogram/ 新建 29 文件含 5 ops 页 + utils + app/config；C 端 miniprogram/ pages 11→6，api.js 755→266 行 / 96→28 exports，permission.js 343→225 行 / 5→1 角色；删除 10 处 ops 页导航跳转 —— plan 漏点 5 处），详见 [`refactor/M9-execution-log.md`](refactor/M9-execution-log.md)
>
- 按 §四 落地 admin-miniprogram
- 删 C 端 5 个页面 + 5 处导航
- 跑 c-end-api-contract + 手动 C 端关键路径
- 验收：admin-miniprogram 在微信开发者工具能加载、5 页面能进入；C 端 `pages/` 只剩页面设计文档列出的 14 个目录

### M10 — 文档对齐与 OpenAPI 固化（0.5 天）
> **状态**：✓ 已完成 2026-05-17（V2 总收官），HEAD = M10.F（api-design.md 33 → 109 routes 全覆盖；openapi.v1.yaml info v1.1.0 + 13 paths + Error schema；project-design.md §4.2/§5.0 V2 终态；next-milestones V2 完成标记；docs/refactor/M3-M9-deviations.md 新建汇总 50 项偏离），详见 [`refactor/M10-execution-log.md`](refactor/M10-execution-log.md)
>
- 重写 `docs/api-design.md` 与 `backend/openapi/openapi.v1.yaml`
- 更新 `docs/project-design.md` 的目录结构图
- 在 `docs/next-milestones.md` 标记 V2 完成

---

## 七、风险与回滚预案

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **支付回调签名不一致** | M3 抽出 wechat-pay-gateway 后签名顺序/编码改变 | 上线前用 `payment-callback-replay.mjs` 重放最近 7 天的真实回调日志（仅在 staging）；失败立即 revert M3 |
| **订单状态机灰度风险** | M3 改写 state-machine.service 后状态字段含义偏差 | 新增的 state-machine 脚本必须包含每一种合法/非法迁移的断言；线上先开关位 `STATE_MACHINE_V2_SHADOW=true` 双跑对比 |
| **库存预占内存索引失真** | M3 引入倒排索引 `whSkuReservationIndex` | 新增 invariant 检查任务，每分钟比对 `Σ reservations.qty` 与 索引求和；不一致触发告警并回退 |
| **C 端误删跳转** | M9 删除导航跳转时漏改 | 用 `grep -rn 'navigateTo.*\(ops-console\|dispatch-board\|qa-center\|audit-logs\|order-state-alerts\)' miniprogram/` 在 commit 前 grep 二次确认 |
| **重构期间业务紧急修复** | 线上 P0 需要 hotfix | hotfix 在 main 分支做，每个里程碑结束 rebase 一次 refactor 分支 |
| **Cowork 编辑误覆盖** | AI 多步编辑期间打断 | 每个里程碑首尾各 commit 一次；里程碑内不超过 90 分钟无 commit |

---

## 八、已确认的执行决策（2026-05-14 拍板）

1. **新后台小程序 appid**：**复用** C 端现有 appid，通过 `project.private.config.json` 切换，不另注册。后台与 C 端**不能同时上线**到同一 appid 的同一环境，发布时通过版本控制错峰。
2. **微信支付证书**：**保留 V2/V3 双轨**。M3 抽 `wechat-pay-gateway.js` 时维持双协议入口，gateway 内按订单创建时间或 env 切换，不强制升级。
3. **OpenAPI 强约束**：**不接入 CI**。`openapi.v1.yaml` 仅作文档参考，不阻断 contract-test。M10 文档对齐时同步更新即可。
4. **新接口冻结**：重构期间（M0-M10）**不接任何新接口/新页面**，业务紧急 hotfix 走 main 分支并约定 rebase 节奏；新需求统一排在 M10 之后。
5. **每个里程碑独立规划文档**：每个 M-x 开工前必须先产出 `docs/refactor/M{n}-plan.md`，内容含：本里程碑范围、文件级 diff 预期、新增/修改/删除清单、验收标准、回滚步骤。**用户拍板后才动代码**。

## 九、里程碑文档目录

```
docs/refactor/
├── M0-prep-test-safety-net.md       ← 准备：补 5 个 Tier-1 测试 + ESLint 规则
├── M1-infrastructure.md             ← bootstrap/middlewares/utils/jobs/realtime
├── M2-routes-skeleton.md            ← 19 个 routes 骨架 + 5 个简单领域
├── M3-order-trade-payment.md        ← 最重的一块
├── M4-dispatch-warehouse.md
├── M5-aftersale-refund-finance.md
├── M6-marketing-coupon-member.md
├── M7-risk-permission-audit-ops.md
├── M8-cleanup.md                    ← 删旧文件 + server.js 瘦身
├── M9-c-end-extract-admin-mp.md     ← C 端剥离 + admin-miniprogram
└── M10-docs-openapi-finalize.md
```

---

## 附录 A：现状摘要

- **后端**：109 路由 / 16 业务领域，0 处直接 SQL；最复杂路由 `/api/trade/order/create-from-cart`(行 4911) 跨 6 个模块；5 个 sweeper 与 1 个 ws 服务全在 server.js
- **业务模块**：27 个 .js / 16041 行；70% 已合规，4 个硬耦合点（见 §3.3）
- **小程序**：19 页面 / 5458 行 JS；其中 5 个运营/履约页 = 3171 行需搬走
- **测试**：4 脚本覆盖 73% / 71-of-97 路由；订单状态机 / 履约 / 过期 / 售后进度 / 骑手定位 5 个关键空白
- **文档**：9 份 docs + 1 份 openapi；C 端页面设计文档与现状最大冲突点是「绝对禁止混入运营/履约页」这条红线已破

