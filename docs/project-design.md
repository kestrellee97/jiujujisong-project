# 酒局急送小程序项目设计文档（V2）

## 1. 目标与范围

本版本聚焦以下工程问题的系统化修复：

1. 仓库与商品数据从 `data.js` 硬编码迁移到关系型数据库。
2. 后端数据模型按关系型设计，不再以 `key/value` 承载主业务实体。
3. 前端页面开发阶段按真实产品结构组织，保持模块化与可替换性。
4. 明确“待开发模块硬编码替代”的边界，保障联调效率与可回收性。

## 2. 总体架构

### 2.1 架构分层

1. `miniprogram`：小程序客户端（页面、组件、权限、请求层）。
2. `backend/src/server.js`：HTTP 网关与领域编排层。
3. 领域模块：订单、支付、会员、营销、风控、售后、看板等。
4. 存储层：
   - 关系型业务表（SQLite，V2 终态使用 node:sqlite；详 post-v2 #24 关于 MySQL 迁移路径的评估）。
   - `state_kv` 仅作为历史兼容层（非主业务实体）。
5. 数据迁移层：
   - `schema_migrations` 版本化迁移（`backend/src/migrations.js`）。

### 2.2 运行链路

1. 小程序调用统一 API（云托管 `callContainer` 或 HTTP fallback）。
2. API 网关根据角色/数据域做权限与范围控制。
3. 领域服务执行业务规则（LBS 匹配、库存预占、支付、售后、看板）。
4. 关系型表读写主数据，返回结构化响应给前端。

## 3. 数据库设计（关系型）

本次已落地仓库与商品主数据关系型建模，替代 `data.js` 硬编码源。

### 3.1 核心表

1. `warehouses`
   - `id` (PK)
   - `name`
   - `city`
   - `lat`, `lng`
   - `service_radius_km`
   - `business_hours`
   - `created_at`, `updated_at`

2. `warehouse_service_area_points`
   - `warehouse_id` (FK -> `warehouses.id`)
   - `point_order`
   - `lat`, `lng`
   - 复合主键：`(warehouse_id, point_order)`

3. `warehouse_catalog_items`
   - `warehouse_id` (FK -> `warehouses.id`)
   - `sku_id`
   - `name`
   - `price`
   - `stock`
   - `abv`
   - `status`
   - `created_at`, `updated_at`
   - 复合主键：`(warehouse_id, sku_id)`

### 3.2 初始化与迁移策略

1. 启动时自动建表（幂等）。
2. 当目标表为空时，自动读取 `backend/config/bootstrap.seed.json` 并灌入关系型表。
3. 运行态库存变更写回 `warehouse_catalog_items.stock`，保证数据库一致性。

### 3.3 新增订单/支付/售后关系表

1. `order_reservations`
2. `orders`
3. `order_payment_locks`
4. `after_sale_tickets`
5. `refund_reconcile_runs`
6. `payment_callbacks`
7. `payment_refund_requests`
8. `payment_refund_callbacks`

### 3.3 兼容策略

1. 对外仍保持现有接口字段形态，避免影响前端联调。
2. 历史模块仍可读取兼容数据结构，逐步分批迁移。

## 4. 后端模块化设计

### 4.1 模块边界

1. `server.js`：路由、鉴权、编排，不承载复杂存储细节。
2. `data.js`：仓库/商品主数据关系型读写与缓存视图。
3. `product-center.js`：SPU/SKU 规则、批次库存、定价规则计算。
4. 其他领域模块（订单/支付/售后/风控/营销）独立演进。

### 4.2 V2 重构终态目录树（M3-M10 收口）

V2 重构（M3-M9）后 `backend/src/` 完全分层；详细执行日志见 `docs/refactor/M{3..10}-execution-log.md`。

```
backend/src/
├── bootstrap.js              ← entrypoint（保留）
├── server.js                 ← 73 行 infrastructure wiring（M8 终态）
├── .eslint-layer-baseline.json  ← 0 violations
│
├── bootstrap/                ← M1 R2（DB / schema / seeds）
├── config/                   ← M1 R1（constants.js + 28 constants）
├── jobs/                     ← M1 R3（5 sweeper schedulers）
├── middlewares/              ← M1-M3（auth / trace / error-handler / idempotency-wrapper）
├── realtime/                 ← M1 R3（ws-server）
├── repositories/             ← 17 文件（domain repos + state-store + map-store + relational-map-store）
├── routes/                   ← 18 文件，109 routes（M2-M7）
├── services/                 ← 19 子域（M3-M8）
└── utils/                    ← 9 文件（M1 + M8）
```

**services/ 19 子域**（M8 终态）：

- 核心域：`order`（7）/ `aftersale`（5）/ `payment`（3）/ `trade`（1）
- 物理域：`dispatch`（1）/ `warehouse`（2）/ `inventory`（1）
- 商品域：`catalog`（3）/ `shop`（1）/ `address`（1）/ `cart`（1）/ `coupon`（2）/ `member`（1）/ `marketing`（6）
- Meta：`risk`（2）/ `permission`（1）/ `audit`（1）/ `finance`（1）/ `ops`（1）

**Store 单例 pattern**（M3 / M6 / M8 三处确立）：
- `services/order/order-store.js` —— 跨 order 子 service 共享状态
- `services/marketing/marketing-store.js` —— 跨 marketing 4 子 service 共享配置
- `services/catalog/catalog-store.js` —— 跨 catalog / inventory 共享商品索引

**关键文件 V2 终态行数**（V1 god-files 全部物理删除）：
- `server.js`：6001 → 73（-98.8%）
- `backend/src/` 根目录 .js 文件数：27 → 2
- 路由迁移：109 条（18 个 routes/*.routes.js 文件）
- god-files 删除/拆分：20 个（M3 + M5-M8）
- ESLint 0 violations 持续：M3-M9 共 7 个里程碑

## 5. 前端模块化约束（开发阶段）

### 5.0 C 端与后台物理边界（M9 终态）

M9 落地双小程序架构，C 端 / admin 物理剥离：

**`miniprogram/`（C 端，customer 角色独占）** —— 6 页面：
- `index`：首页（仓位匹配 + 商品聚合 + 下单入口）
- `member-center`：会员中心（档案 + 权益 + 优惠券）
- `order-list`：订单列表
- `order-detail`：订单详情
- `aftersale`：售后申请入口
- `aftersale-list`：售后工单列表（C 端 read-only；admin 操作通过 wx:if canReview 门禁）

API 端点：`api.js` 仅 28 个 export，对应 C 端必需契约（订单 / 会员 / 售后 / 地址 / 商品 / 仓位匹配）。
权限：`permission.js` 仅 customer 角色定义。

**`admin-miniprogram/`（后台，4 admin 角色）** —— 5 页面：
- `ops-console`：运营控制台（仪表板 + 配置中心 + 状态机）
- `dispatch-board`：履约看板（订单 + 骑手 + 超时聚合）
- `qa-center`：验收中心（全链路 mock）
- `audit-logs`：审计日志查询
- `order-state-alerts`：状态机告警

API 端点：`api.js` 32 个 export，对应 ops/dispatch/risk/admin-marketing 等 admin 契约。
权限：`permission.js` 含 ops / warehouse / finance / admin 4 角色。

两个小程序 appid 独立，发布渠道分离。详 M9 execution log `docs/refactor/M9-execution-log.md`。

### 5.1 页面结构规范

每个页面按以下结构组织：

1. `index.js`：页面生命周期与 UI 编排。
2. `index.wxml` / `index.wxss`：视图层。
3. `modules/`：页面内业务子模块（校验、格式化、流程状态机）。
4. `services/`：页面专属 API 组合层（可复用到同域页面）。
5. `config/feature-flags.js`：开发阶段能力开关集中管理。

### 5.2 开发阶段硬编码替代策略

1. 允许使用硬编码替代“未就绪下游能力”（例如第三方支付沙箱、风控外部服务）。
2. 必须集中在 `miniprogram/services/mock/*` 或 `miniprogram/config/feature-flags.js`，不得散落在页面事件中。
3. 每个硬编码点需附注：
   - 替代对象（将来由哪个真实服务替换）
   - 删除条件（何时回收）
   - 风险影响（是否影响联调真实性）

## 6. 工程质量与调试

### 6.1 验证方式

1. 语法检查：`node --check`。
2. 关键链路冒烟：`npm --prefix backend run smoke`。
3. 契约测试：`npm --prefix backend run contract`（OpenAPI 关键路径 + 响应结构校验）。
4. 线上健康：`/health` 与关键 checks 字段核验。

### 6.2 调试原则

1. 优先用可观测接口（`/health`、看板、审计日志）定位问题。
2. 错误统一结构化输出，避免仅依赖前端 toast 文案。

## 7. 下一阶段建议

1. 第二阶段已完成迁移：
   - 交易与购物车：`trade_orders`、`trade_carts`
   - 会员与积分：`members`、`member_points_ledger`、`member_order_stats`
   - 优惠券：`coupons`、`coupon_usages`、`coupon_claims`
   - 营销：`marketing_*` 全量表
2. 第三阶段已完成迁移（2026-05-08）：
   - `product-center`：`pc_spus`、`pc_sku_rules`、`pc_inventory_batches`
   - `risk-control`：`risk_policy_config`、`risk_user_labels`、`risk_device_profiles`、`risk_city_compliance_policies`、`risk_evaluation_logs`
   - `finance`：`finance_ledger_entries`、`finance_ledger_event_index`
   - `audit`：`audit_logs`
   - `idempotency`：`idempotency_records`
   - `aftersale-sla`：`aftersale_sla_alert_state`、`aftersale_sla_runs`
   - `permission-policy`：`permission_policy_config`
3. 回归验证（2026-05-08）：
   - `npm --prefix backend run contract` 通过
   - `npm --prefix backend run smoke` 通过
   - `npm --prefix backend run regression` 通过
4. 建议下一步抽离 repository 层（`repositories/*`）并按领域拆 migration 文件，减少模块内 SQL 重复。
5. 历史兼容开关：`MALL_ENABLE_LEGACY_STATE_FALLBACK`
   - 默认开启（`true`）：关系表为空时允许从 `state_kv` 承接历史数据。
   - 纯关系型阶段建议关闭（`false`）：禁用 fallback，确保无 key/value 读取依赖。
