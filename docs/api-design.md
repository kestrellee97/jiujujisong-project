# 酒局急送接口设计文档（V2 终态）

> 版本：V2（M10 收口，对齐 backend/src/routes/ 18 文件 110 routes）  
> 契约源：`backend/openapi/openapi.v1.yaml`（OpenAPI 3.0.3）
> 实现源：`backend/src/routes/*.routes.js` + `backend/src/services/<domain>/*.service.js`

---

## 1. 接口总体规范

### 1.1 协议与风格

1. 协议：HTTP/HTTPS（生产通过云托管域名）
2. 风格：REST + JSON
3. 编码：UTF-8
4. 契约源：`backend/openapi/openapi.v1.yaml`

### 1.2 认证与上下文头

当前采用角色头模拟权限上下文（后续可接 JWT/会话）：

1. `x-role`: `customer | ops | warehouse | finance | admin`
2. `x-operator`: 操作人标识（用于审计）

### 1.3 返回格式

成功：

```json
{
  "ok": true,
  "...": "业务字段"
}
```

失败：

```json
{
  "code": "ERROR_CODE",
  "message": "可读错误信息"
}
```

### 1.4 错误码约定

- `INVALID_INPUT` / `INVALID_ITEM`：参数/商品不存在
- `OUT_OF_STOCK`：库存不足
- `OUT_OF_MAX_DISTANCE`：超 10km 不可履约
- `FORBIDDEN`：角色权限不足
- `IDEMPOTENT_CONFLICT`：幂等键冲突
- `STATE_TRANSITION_INVALID`：订单/售后状态机非法跃迁
- `INTERNAL_ERROR`：系统异常

---

## 2. 路由域分布（109 routes）

V2 重构（M3-M9）后路由按 18 文件分布：

| 文件 | 路由数 | 章节 |
|---|---|---|
| `routes/health.routes.js`      |  1 | §3.1 |
| `routes/meta.routes.js`        |  1 | §3.2 |
| `routes/shop.routes.js`        |  4 | §3.3 |
| `routes/catalog.routes.js`     |  7 | §3.4 |
| `routes/address.routes.js`     |  6 | §3.5 |
| `routes/cart.routes.js`        |  6 | §3.6 |
| `routes/order.routes.js`       | 11 | §3.7 |
| `routes/payment.routes.js`     |  6 | §3.8 |
| `routes/trade.routes.js`       |  3 | §3.9 |
| `routes/dispatch.routes.js`    | 11 | §3.10 |
| `routes/aftersale.routes.js`   | 10 | §3.11 |
| `routes/member.routes.js`      |  5 | §3.12 |
| `routes/coupon.routes.js`      |  2 | §3.13 |
| `routes/marketing.routes.js`   | 10 | §3.14 |
| `routes/risk.routes.js`        | 10 | §3.15 |
| `routes/audit.routes.js`       |  1 | §3.16 |
| `routes/finance.routes.js`     |  3 | §3.17 |
| `routes/ops.routes.js`         | 13 | §3.18 |
| **合计** | **110** | |

### 2.1 C 端 vs admin 物理边界（M9 落地）

M9 后双小程序架构：

- **`miniprogram/`（C 端）**：customer 角色，6 页面（index / member-center / order-list / order-detail / aftersale / aftersale-list），调用 §3.3-3.7、§3.11（部分）、§3.12 等 C 端契约
- **`admin-miniprogram/`（后台）**：ops/warehouse/finance/admin 角色，5 页面（ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts），调用 §3.10、§3.14-3.18 等 admin 契约

C 端路径前缀：`/api/{catalog,address,cart,order,payment,trade,aftersale,member,shop,marketing/new-user,marketing/full-reduction,marketing/ab/assign}`。
admin 路径前缀：`/api/ops/*` 全部 + `/api/dispatch/*`（除 `/match`）+ `/api/risk/evaluate` + `/api/finance/*` + `/api/riders` + `/api/aftersale/{review,progress,refund/request}`。

---

## 3. 接口清单

### 3.1 健康（`routes/health.routes.js`）

#### `GET /health`

服务健康检查 + 运行配置摘要。无需 actor 头。

关键响应字段：`ok` / `storage.dbPath` / `dispatch.*` / `wechatOpenApiSecurity.ready`

---

### 3.2 Meta（`routes/meta.routes.js`）

#### `GET /api/meta/permissions`

权限策略元数据（version / effectiveAt / features / experiments / 4 套 ROLE_* 表）。
C 端登录后拉取，作为 `applyPermissionSnapshot` 入参。

---

### 3.3 Shop 首页 / 详情（`routes/shop.routes.js`）

C 端只读。

| Method | Path | 用途 |
|---|---|---|
| GET | `/api/shop/categories` | 商品分类树（一/二级） |
| GET | `/api/shop/products` | 商品列表（支持分类筛选、分页） |
| GET | `/api/shop/product/:skuId` | 商品详情（SKU + 价格 + 库存 + 主图/轮播图 + 详情图 + 卖点 + 规格参数 + 推荐商品） |
| GET | `/api/shop/home` | 首页聚合（banner + 推荐 + 分类） |

---

### 3.4 Catalog / Inventory（`routes/catalog.routes.js`）

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| GET  | `/api/catalog?warehouseId=` | customer/ops | 仓位商品聚合 |
| GET  | `/api/catalog/spu?status=&limit=` | customer/ops | SPU 列表 |
| GET  | `/api/catalog/skus?warehouseId=&status=&limit=` | customer/ops | SKU 列表 |
| POST | `/api/ops/catalog/spu/upsert` | ops | SPU 编辑 |
| POST | `/api/ops/catalog/sku/upsert` | ops | SKU 编辑 |
| GET  | `/api/inventory/batches?warehouseId=&skuId=` | warehouse/ops | 批次库存 |
| POST | `/api/ops/inventory/batch/upsert` | warehouse/ops | 批次上下架/调整 |

---

### 3.5 Address（`routes/address.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/address/check` | LBS 服务范围校验（10km / 仓位匹配） |
| POST | `/api/address/reverse` | 经纬度 → 文字地址（geocoder） |
| GET  | `/api/address/list` | 用户地址簿 |
| POST | `/api/address/upsert` | 新增/修改地址 |
| POST | `/api/address/default` | 设置默认地址 |
| POST | `/api/address/delete` | 删除地址 |

---

### 3.6 Cart（`routes/cart.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| GET  | `/api/cart` | 用户购物车 |
| POST | `/api/cart/address` | 绑定地址到购物车 |
| POST | `/api/cart/item` | 加购 SKU |
| POST | `/api/cart/item/update` | 改数量 |
| POST | `/api/cart/item/remove` | 移除 SKU |
| POST | `/api/cart/clear` | 清空 |

---

### 3.7 Order（`routes/order.routes.js`）

V2 订单链路：preview → reserve → create → pay → fulfill → complete/cancel。

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/order/preview` | 询价（库存检查、地址校验、优惠预演、风控）|
| POST | `/api/order/reserve` | 预占库存 + 锁价（trade 编号生成） |
| POST | `/api/order/create` | 正式建单（基于 reserve token；返回 orderId） |
| POST | `/api/order/cancel` | 取消订单（请求体 `{orderId, reason}`） |
| GET  | `/api/order/:orderId` | 订单详情 |
| GET  | `/api/orders?status=&limit=` | 用户订单列表 |
| POST | `/api/order/address/update` | 待支付订单修改收货地址并刷新预计送达时间 |
| POST | `/api/order/pay` | 发起支付（mock 或微信支付） |
| POST | `/api/order/fulfill/start` | 履约开始（ops/warehouse） |
| POST | `/api/order/fulfill/complete` | 履约完成（ops/warehouse） |
| POST | `/api/order/expire/run` | 订单超时扫描（sweeper 触发或手动 ops） |

请求体核心字段（preview/reserve/create）：`addressId` / `cartItems[{skuId, qty}]` / `couponCode?` / `idempotencyKey?`。
响应核心字段：`orderId` / `tradeNo` / `subtotal` / `discounts[]` / `payable` / `etaMinutes`。

---

### 3.8 Payment（`routes/payment.routes.js`）

微信支付回调链路（mock + v3 两份）：

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/payment/wechat/callback` | 支付回调（默认入口，按 env 路由到 mock 或 v3） |
| POST | `/api/payment/wechat/callback/mock` | 支付回调 mock 通道 |
| POST | `/api/payment/wechat/callback/v3` | 支付回调微信 V3 通道（验签） |
| POST | `/api/payment/wechat/refund/callback` | 退款回调（默认入口） |
| POST | `/api/payment/wechat/refund/callback/mock` | 退款回调 mock 通道 |
| POST | `/api/payment/wechat/refund/callback/v3` | 退款回调微信 V3 通道（验签） |

---

### 3.9 Trade（`routes/trade.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/trade/order/create-from-cart` | 购物车直创（绕 preview/reserve，组合简化下单） |
| GET  | `/api/trade/:tradeNo` | trade 详情 |
| GET  | `/api/trades?limit=` | trade 列表 |

---

### 3.10 Dispatch / 履约（`routes/dispatch.routes.js`）

`/api/dispatch/match` 是 C 端公共查询（仓位匹配），其余 admin 路径。

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| POST | `/api/dispatch/match` | customer | LBS 匹配仓 |
| GET  | `/api/dispatch/capacity/status?warehouseId=` | customer/ops | 仓容状态 |
| GET  | `/api/riders` | ops | 骑手列表 |
| GET  | `/api/dispatch/riders/workload` | ops | 骑手负荷 |
| GET  | `/api/dispatch/board` | ops | 履约看板（订单/骑手/超时聚合） |
| POST | `/api/dispatch/accept` | ops/warehouse | 接单 |
| POST | `/api/dispatch/reassign` | ops | 改派 |
| POST | `/api/dispatch/timeout/reassign/run` | ops | 超时自动改派（sweeper 触发或手动） |
| POST | `/api/dispatch/stage` | ops/warehouse | 更新履约阶段（picked/in-transit/delivered） |
| POST | `/api/dispatch/rider/location` | rider | 骑手位置上报 |
| GET  | `/api/dispatch/track/:orderId` | customer/ops | 订单轨迹查询 |

请求 `/dispatch/match` 体：`{lat, lng}`。
响应（serviceable）：`{serviceable, warehouse: {id, name, distanceKm, etaMinutes}}`。
响应（!serviceable）：`{serviceable: false, message}`。

---

### 3.11 Aftersale / Refund / SLA（`routes/aftersale.routes.js`）

C 端 customer：apply / list；admin（ops/warehouse/finance/admin）：review / progress / refund / reconcile / SLA。

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| GET  | `/api/aftersale/list` | customer/ops | 售后工单列表 |
| GET  | `/api/aftersale/:afterSaleId` | customer/ops | 售后详情 |
| POST | `/api/aftersale/apply` | customer | 申请售后（REFUND/RETURN/RESEND/TICKET）|
| POST | `/api/aftersale/review` | ops | 审核（APPROVE/REJECT）|
| POST | `/api/aftersale/progress` | ops/warehouse | 推进状态（多 SLA 节点）|
| POST | `/api/aftersale/refund/request` | finance | 发起退款（路由到 payment 退款回调）|
| POST | `/api/ops/refund/reconcile/run` | ops/finance | 退款对账扫描 |
| GET  | `/api/ops/refund/reconcile/report/daily?date=` | ops/finance | 每日对账报告 |
| POST | `/api/ops/aftersale/sla/run` | ops | 售后 SLA 扫描 |
| GET  | `/api/ops/aftersale/sla/report/daily?date=` | ops | 每日 SLA 报告 |

apply 请求核心字段：`{orderId, type, reason, attachments?, refundAmount?}`。
review 请求：`{afterSaleId, decision, reviewer, remark}`。

---

### 3.12 Member（`routes/member.routes.js`）

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| GET  | `/api/member/profile?limit=` | customer | 会员档案 + 等级 + 积分 |
| GET  | `/api/member/benefits` | customer | 权益清单 |
| POST | `/api/member/coupon/claim` | customer | 领券 |
| GET  | `/api/member/coupons` | customer | 我的优惠券 |
| POST | `/api/ops/member/points/adjust` | ops/finance | 积分人工调整 |

---

### 3.13 Coupon admin（`routes/coupon.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| GET  | `/api/ops/coupons?status=&limit=` | 优惠券列表（ops 管理） |
| POST | `/api/ops/coupons/upsert` | 优惠券新增/编辑 |

---

### 3.14 Marketing（`routes/marketing.routes.js`）

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| GET  | `/api/marketing/full-reduction/rules` | customer/ops | 满减规则查询（C 端展示用）|
| POST | `/api/ops/marketing/full-reduction/upsert` | ops | 满减规则维护 |
| GET  | `/api/ops/marketing/ab/experiments` | ops | AB 实验列表 |
| POST | `/api/ops/marketing/ab/upsert` | ops | AB 实验编辑 |
| POST | `/api/marketing/ab/assign` | customer | AB 分组分配（页面打开时调用） |
| GET  | `/api/ops/marketing/ab/report` | ops | AB 实验报告 |
| GET  | `/api/ops/marketing/channel/report` | ops | 渠道效果报告 |
| GET  | `/api/marketing/new-user/gift/config` | customer | 新人礼配置（C 端展示） |
| POST | `/api/ops/marketing/new-user/gift/config` | ops | 新人礼配置编辑 |
| POST | `/api/marketing/new-user/gift/claim` | customer | 新人礼领取 |

---

### 3.15 Risk / Compliance（`routes/risk.routes.js`）

| Method | Path | 角色 | 用途 |
|---|---|---|---|
| GET  | `/api/ops/risk/policy` | ops | 风控策略 |
| POST | `/api/ops/risk/policy` | ops | 风控策略更新 |
| GET  | `/api/ops/risk/users?label=` | ops | 风控用户黑/灰名单 |
| POST | `/api/ops/risk/user/upsert` | ops | 风控用户上下名单 |
| GET  | `/api/ops/risk/devices?label=` | ops | 设备黑/灰名单 |
| POST | `/api/ops/risk/device/upsert` | ops | 设备上下名单 |
| GET  | `/api/ops/compliance/city-policies?city=` | ops | 城市合规策略 |
| POST | `/api/ops/compliance/city-policy/upsert` | ops | 城市合规策略更新 |
| POST | `/api/risk/evaluate` | system/ops | 风控评估（订单链路埋点） |
| GET  | `/api/ops/risk/evaluations?limit=` | ops | 风控评估日志 |

---

### 3.16 Audit（`routes/audit.routes.js`）

#### `GET /api/ops/audit/logs?action=&operator=&result=&targetType=&targetId=&from=&to=&limit=`

审计日志查询（ops/finance）。返回包含 `actor / action / result / targetType / targetId / diffSnapshot / traceId` 等。

---

### 3.17 Finance（`routes/finance.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| GET | `/api/finance/ledger?from=&to=&limit=` | 财务流水 |
| GET | `/api/finance/report/daily?date=` | 每日报表 |
| GET | `/api/finance/report/monthly?month=` | 每月报表 |

---

### 3.18 Ops 控制台 + 状态机 + 仪表板（`routes/ops.routes.js`）

| Method | Path | 用途 |
|---|---|---|
| GET  | `/api/ops/wechat-open/security/status` | 微信 Open API 安全状态 |
| GET  | `/api/ops/permissions/policy` | 权限策略管理视图（含历史） |
| POST | `/api/ops/permissions/policy` | 权限策略更新（admin） |
| GET  | `/api/ops/dashboard/overview?windowDays=&windowMinutes=&warehouseId=&city=` | 运营仪表板聚合 |
| GET  | `/api/ops/config-center` | 配置中心总览（风控/新人礼/权限）|
| POST | `/api/ops/config-center/risk-policy` | 配置中心 - 风控策略更新 |
| POST | `/api/ops/config-center/new-user-gift` | 配置中心 - 新人礼更新 |
| POST | `/api/ops/config-center/permission-policy` | 配置中心 - 权限策略更新 |
| GET  | `/api/ops/order-state-machine` | 订单状态机配置查询 |
| POST | `/api/ops/order-state-machine/preview` | 状态机配置预演 |
| POST | `/api/ops/order-state-machine` | 状态机配置正式更新 |
| GET  | `/api/ops/order-state-machine/alerts?trigger=&sendResult=&riskLevel=&limit=` | 状态机告警列表 |
| GET  | `/api/ops/metrics/summary?windowMinutes=` | 指标摘要 |

---

## 4. 重点流程

### 4.1 下单链路（C 端核心）

```
preview     → 验证地址 + 库存 + 优惠 + 风控
  ↓
reserve     → 预占库存 + 锁价 + 生成 tradeNo（5 分钟有效）
  ↓
create      → 基于 reserve token 正式建单 → 返回 orderId
  ↓
pay         → 调起微信支付（或 mock）
  ↓
(callback)  → /api/payment/wechat/callback 通知后端
  ↓
fulfill/start → ops 接单
  ↓
fulfill/complete → 完成履约
  或
cancel       → 任意阶段取消
```

幂等：`preview` 不写库，`reserve/create/pay/fulfill/cancel` 全部支持 `idempotencyKey` 头部去重（`middlewares/idempotency-wrapper.js` 自动包装）。

### 4.2 售后链路

```
apply (customer)  → 创建工单 (状态 APPLIED)
  ↓
review (ops)      → APPROVED / REJECTED
  ↓
progress (ops)    → PROCESSING → COMPLETED（多 SLA 节点）
  ↓
refund/request (finance) → 路由到 /api/payment/wechat/refund/callback
  ↓
退款回调 → 完成态
```

### 4.3 退款对账

`runRefundReconcileSweep`（手动 `POST /api/ops/refund/reconcile/run` 或 sweeper 触发）扫描 `aftersale_refund_pending` 状态工单，对账微信端退款单号；MOCK 模式下退款回调自动；V3 模式下查询微信退款状态决定推进。

---

## 5. 与历史 V1 doc 偏差

V1 时代（M0 之前）的本文档列了约 33 个路由（含 1 个 ghost `POST /api/ops/inventory/batch/upsert` —— M10 摸底证实该路由实际存在于 `routes/catalog.routes.js`，doc 本身没错；之前 M10 plan §二误判为 ghost，实际只是 doc 路由数未覆盖 76 个 backend 实际路由）。

V2 重构（M3-M9）期间 32 项 doc 偏离（详 `docs/refactor/M3-M9-deviations.md`）已在本次 M10 收口时全部勘误。

---

## 6. 后续运营事项（M10 之后）

- **openapi.v1.yaml 渐进完善**：当前覆盖核心 c-end 8 path（`/health` / `/api/dispatch/match` / `/api/catalog` / `/api/order/{preview,reserve,create,pay}` / `/api/aftersale/apply`）。M10.2 扩展了 components.schemas 但未扩展全部 109 path —— 每个新增 c-end 路径 PR 时按需补 spec section
- **SDK 生成 / Postman 集合导出**：openapi 全量覆盖后再启动
- **错误码完整登记**：当前 §1.4 列举常见 7 项，全量 ~30 项错误码散落于 service 层；后续可抽到 `backend/src/errors/` + 自动从 enum 反向生成此文档章节
