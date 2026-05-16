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
   - 关系型业务表（SQLite，后续可平滑迁移 MySQL）。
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

### 4.2 本次代码改动要点

1. `backend/src/data.js`
   - 从静态常量改为关系型存储驱动（种子文件外置）。
   - 新增建表、种子灌库、主数据读写能力。
2. `backend/src/state-store.js`
   - 暴露统一 DB 连接供关系型模块复用。
   - 启动执行 `schema_migrations`。
3. `backend/src/product-center.js`
   - 批次库存更新时同步回写关系型商品库存。
4. `backend/src/order.js` / `backend/src/payment.js`
   - 订单/支付/售后持久化由 `state_kv` 迁移到关系型表。
5. `backend/src/repositories/*`
   - 已抽离平台支撑仓储层（`product-center`、`risk-control`、`finance`、`audit`、`idempotency`、`aftersale-sla`、`permission-policy`）。
   - 业务模块仅保留领域逻辑与流程编排，SQL/持久化细节下沉到 repository。
6. 仓储层覆盖扩展（2026-05-08）：
   - 交易主链路：`order`、`payment`、`trade-center`、`cart-service`
   - 用户增长链路：`member`、`coupon`、`marketing`
   - 当前 `backend/src/*.js` 业务模块已不直接读取 `state_kv`，兼容读取统一收敛在 `backend/src/repositories/*`。

## 5. 前端模块化约束（开发阶段）

### 5.0 C 端与后台隔离（2026-05-12）

1. 消费者小程序只注册真实 C 端页面：
   - 首页、分类、购物车、订单、我的、商品详情、确认订单、搜索、地址、用户售后入口。
2. 开发/后台页面不再注册到 C 端 `app.json`：
   - `qa-center`
   - `ops-console`
   - `dispatch-board`
   - `audit-logs`
   - `order-state-alerts`
3. 后台和验收能力代码暂时保留，后续应迁移到独立后台小程序或 Web Admin。
4. C 端页面禁止展示调试、验收、运营、履约看板等内部信息。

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
