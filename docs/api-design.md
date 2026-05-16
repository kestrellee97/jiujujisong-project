# 酒局急送接口设计文档（V2）

## 1. 接口总体规范

## 1.1 协议与风格

1. 协议：HTTP/HTTPS（生产通过云托管域名）。
2. 风格：REST + JSON。
3. 编码：UTF-8。
4. 契约源：`backend/openapi/openapi.v1.yaml`（OpenAPI 3.0.3）。

## 1.2 认证与上下文头

当前采用角色头模拟权限上下文（后续可接 JWT/会话）：

1. `x-role`: `customer | ops | warehouse | finance | admin`
2. `x-operator`: 操作人标识（用于审计）

## 1.3 返回格式

### 成功

```json
{
  "ok": true,
  "...": "业务字段"
}
```

### 失败

```json
{
  "code": "ERROR_CODE",
  "message": "可读错误信息"
}
```

## 1.4 错误码约定（示例）

1. `INVALID_ITEM`：商品不存在
2. `OUT_OF_STOCK`：库存不足
3. `OUT_OF_MAX_DISTANCE`：超 10km 不可履约
4. `FORBIDDEN`：角色权限不足
5. `INTERNAL_ERROR`：系统异常

---

## 2. 核心领域接口

## 2.0 C 端页面接口边界（2026-05-12）

消费者小程序只直接调用 C 端所需接口：

1. 首页/分类/搜索：`GET /api/catalog`、`GET /api/catalog/spu`、`GET /api/catalog/skus`
2. 地址与履约：`POST /api/dispatch/match`、`POST /api/address/check`、`POST /api/address/reverse`
3. 购物车：`GET /api/cart`、`POST /api/cart/item`、`POST /api/cart/item/update`、`POST /api/cart/item/remove`
4. 下单：`POST /api/order/preview`、`POST /api/order/reserve`、`POST /api/order/create`
5. 支付：`POST /api/order/pay`（开发阶段 mock，生产切微信支付）
6. 订单：`GET /api/orders`、`GET /api/order/:orderId`、`POST /api/order/cancel`
7. 售后：`POST /api/aftersale/apply`、`GET /api/aftersale/list`
8. 会员：`GET /api/member/profile`、`GET /api/member/coupons`

`/api/ops/*`、履约看板、审计日志、验收中心相关接口只允许后台端调用，不进入 C 端页面入口。

## 2.1 健康与系统

### `GET /health`

用途：服务健康检查、运行配置摘要。

关键字段：

1. `ok`
2. `storage.dbPath`
3. `dispatch.*`
4. `wechatOpenApiSecurity.ready`

---

## 2.2 LBS 与履约匹配

### `POST /api/dispatch/match`

请求：

```json
{
  "lat": 31.22395,
  "lng": 121.44511
}
```

响应（可履约）：

```json
{
  "serviceable": true,
  "warehouse": {
    "id": "wh-sh-jg-002",
    "name": "静安 2 号前置仓",
    "distanceKm": 1.73,
    "etaMinutes": 14
  }
}
```

响应（不可履约）：

```json
{
  "serviceable": false,
  "message": "当前位置暂无可配送前置仓"
}
```

---

## 2.3 商品与库存

### `GET /api/catalog?warehouseId={id}`

用途：获取指定仓可售商品（含动态库存）。

响应字段：

1. `warehouseId`
2. `items[].skuId/name/price/availableStock/abv/status`

### `GET /api/catalog/spu?status=&limit=`

用途：SPU 列表查询。

### `GET /api/catalog/skus?warehouseId=&status=&limit=`

用途：SKU 规则查询（区域价、活动价、限购等）。

### `GET /api/inventory/batches?warehouseId=&skuId=`

用途：按仓+SKU 查询批次库存。

### `POST /api/ops/inventory/batch/upsert`

用途：更新批次库存并同步可售库存。

---

## 2.4 交易链路

### `POST /api/order/preview`

用途：预检定价、履约校验、可售校验。

### `POST /api/order/reserve`

用途：库存预占（含 TTL）。

### `POST /api/order/create`

用途：生成订单。

### `POST /api/order/pay`

用途：支付确认（当前支持 mock / 可扩展真实支付）。

### `POST /api/order/cancel`

用途：用户取消订单，回滚库存与状态。

---

## 2.5 售后与逆向

### `POST /api/aftersale/apply`

用途：用户发起售后申请（退款/退货/补发）。

### `GET /api/aftersale/list`

用途：售后工单列表。

### `POST /api/aftersale/review`

用途：运营审核售后。

### `POST /api/aftersale/progress`

用途：推进售后状态机。

---

## 2.6 运营后台

### `GET /api/ops/dashboard/overview`

用途：GMV、转化、履约、退款等指标总览。

### `GET /api/ops/config-center`

用途：配置中心读取（风控、权限、营销配置）。

### `POST /api/ops/config-center/risk-policy`

用途：更新风控策略。

### `POST /api/ops/config-center/new-user-gift`

用途：更新新人礼策略。

### `GET /api/ops/order-state-machine`

用途：读取订单状态机。

### `POST /api/ops/order-state-machine`

用途：更新订单状态机（管理员）。

### `GET /api/ops/order-state-machine/alerts`

用途：状态机告警记录查询（ops/finance/admin）。

---

## 2.7 C 端商城数据接口（2026-05-13）

### `GET /api/shop/home?lat=&lng=`

用途：C 端首页聚合接口，返回当前地址是否可配送、命中仓库、banner、分类与首页热卖商品。

### `GET /api/shop/categories`

用途：读取前台分类。页面不再使用本地硬编码作为主数据源。

### `GET /api/shop/products?warehouseId=&categoryId=&keyword=`

用途：按仓、分类、关键词读取商品列表，返回前台商品卡片需要的价格、库存、规格、标签字段。

### `GET /api/shop/product/:skuId?warehouseId=`

用途：读取商品详情。详情页优先使用该接口，失败时才回落本地缓存。

### `GET /api/address/list`

用途：读取当前用户地址簿。

### `POST /api/address/upsert`

用途：新增或更新当前用户地址，支持设置默认地址。

### `POST /api/address/default`

用途：设置默认收货地址。

### `POST /api/address/delete`

用途：删除当前用户地址。

### `GET /api/cart?warehouseId=`

用途：读取当前用户购物车，并按当前仓库补齐商品名、价格、库存与结算汇总。

### `POST /api/cart/item` / `POST /api/cart/item/update` / `POST /api/cart/item/remove` / `POST /api/cart/clear`

用途：购物车增删改清。响应中的 `cart` 返回增强后的购物车结构，便于前端直接渲染。

契约验证：`npm --prefix backend run contract:c-end`。

---

## 3. 接口版本与兼容

1. 当前默认 `v1` 语义（路径不带版本号）。
2. 新增字段采用向后兼容方式，禁止破坏既有字段含义。
3. 废弃字段先灰度、后下线，至少保留一个发布周期。

---

## 4. 观测与联调要求

1. 所有关键接口应记录：
   - `traceId`
   - `method/path/status`
   - `elapsedMs`
   - `role/operator`
2. 联调时至少覆盖：
   - 可配送与不可配送地址
   - 无库存切仓与 >10km 拒单
   - 取消单释放库存
   - 售后申请到完成链路

## 4.1 契约测试

1. 执行命令：`npm --prefix backend run contract`
2. 校验内容：
   - OpenAPI 文档关键路径存在性
   - 核心接口响应结构字段完整性
3. 目标：确保前后端字段契约在迭代中不被破坏。

---

## 5. 后续演进建议

1. 关系型持久化现状（2026-05-08）：
   - 仓库与商品：`warehouses`、`warehouse_service_area_points`、`warehouse_catalog_items`
   - 订单/支付/售后：`orders`、`order_reservations`、`after_sale_tickets`、`payment_*`、`refund_*`
   - 交易/购物车、会员/积分、优惠券、营销：已迁关系型主表
   - 平台支撑：`product-center`、`risk-control`、`finance`、`audit`、`idempotency`、`aftersale-sla`、`permission-policy` 已迁关系型
2. 回归验证现状（2026-05-08）：
   - `npm --prefix backend run contract`：通过
   - `npm --prefix backend run smoke`：通过
   - `npm --prefix backend run regression`：通过
3. 下一步建议：
   - 发布 OpenAPI 3.0（YAML）自动生成前端 SDK。
   - 对支付、退款、风控引入幂等键标准化约定与错误码分层。
   - 在移除历史兼容窗口后，下线 `state_kv` fallback 读取路径。
