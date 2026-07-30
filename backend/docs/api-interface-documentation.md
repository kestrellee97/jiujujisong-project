# 后端接口文档与项目评估

生成时间：2026-05-27  
代码依据：`src/routes/*.routes.js`、`src/bootstrap/schema.js`、`src/repositories/*`、`src/services/*`  
服务基址：本地默认 `http://127.0.0.1:3100`  
数据库：SQLite，`process.env.MALL_DB_PATH || <project>/data/mall.db`

## 目录结构概览

```text
backend/
  config/                 环境与种子配置
  data/                   SQLite 数据库文件
  docs/                   人工生成文档
  openapi/                现有 OpenAPI 契约，当前只覆盖核心接口
  scripts/                smoke、contract、regression 脚本
  secrets/                微信支付/开放平台密钥材料
  src/
    bootstrap/            schema migration 与 seed
    config/               常量
    jobs/                 定时 sweeper
    middlewares/          auth、trace、error、idempotency
    realtime/             WebSocket
    repositories/         SQLite 表持久化仓储
    routes/               Express API 路由
    services/             业务服务
    utils/                LBS、日志、监控、安全等工具
```

## 公共约定

- 认证与角色：多数接口通过 `middlewares/auth.js` 读取请求头解析 actor，后台接口常要求 `x-role=ops|warehouse|finance|admin`。
- 幂等：下单、取消、支付、售后申请、退款申请等接口使用 `runWithIdempotency`，落表 `idempotency_records`。
- 通用错误结构：`{ code: string, message: string, hint?: string }`。
- 通用成功结构：多数接口返回 `{ ok: true, ...payload }`。
- 时间：代码中主要使用毫秒级 Unix timestamp。
- 表字段中大量使用 `payload_json` 保存完整业务对象，结构体以响应对象为准。

## 接口矩阵

### 健康与元数据

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /health` | 服务健康、存储、风控、新人礼、退款、安全配置状态 | `HealthQuery {}` | `HealthResponse` | `mall.db`: `risk_policy_config`, `marketing_new_user_gift_config` |
| `GET /api/meta/permissions` | 当前用户权限快照 | `PermissionSnapshotQuery {}` + actor headers | `PermissionSnapshotResponse` | `mall.db`: `permission_policy_config` |

### 地址

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `POST /api/address/reverse` | 经纬度反解析地址 | `GeoBody { lat, lng }` | `AddressReverseResponse` | 无本地表，调用 geocoder |
| `GET /api/address/list` | 当前用户地址列表 | `AddressListQuery {}` | `AddressListResponse` | `mall.db`: `user_addresses` |
| `POST /api/address/upsert` | 新增或更新用户地址 | `AddressUpsertBody` | `AddressMutationResponse` | `mall.db`: `user_addresses` |
| `POST /api/address/default` | 设置默认地址 | `AddressIdBody { addressId\|id }` | `AddressMutationResponse` | `mall.db`: `user_addresses` |
| `POST /api/address/delete` | 删除地址 | `AddressIdBody { addressId\|id }` | `AddressDeleteResponse` | `mall.db`: `user_addresses` |
| `POST /api/address/check` | 检查地址是否可配送并匹配仓 | `GeoBody { lat, lng }` | `DispatchDecisionResponse` | `mall.db`: `warehouses`, `warehouse_service_area_points` |

### 店铺与商品

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/shop/categories` | 店铺分类列表 | `ShopCategoriesQuery {}` | `ShopCategoriesResponse` | `mall.db`: `shop_categories` |
| `GET /api/shop/products` | 店铺商品列表 | `ShopProductsQuery { warehouseId, categoryId?, keyword?, includeOffShelf?, limit? }` | `ShopProductsResponse` | `mall.db`: `warehouse_catalog_items`, `pc_sku_rules`, `pc_spus`, `pc_inventory_batches` |
| `GET /api/shop/product/:skuId` | 商品详情（含主图、轮播图、详情图、卖点、规格参数、推荐商品） | `ShopProductQuery { warehouseId }`, path `{ skuId }` | `ShopProductResponse` | `mall.db`: `warehouse_catalog_items`, `pc_sku_rules`, `pc_spus`, `pc_inventory_batches`, `shop_product_details` |
| `GET /api/shop/home` | 根据定位生成商城首页 | `ShopHomeQuery { lat, lng }` | `ShopHomeResponse` | `mall.db`: `warehouses`, `warehouse_service_area_points`, `shop_categories`, `shop_banners`, `warehouse_catalog_items`, `pc_*` |
| `GET /api/catalog` | 仓商品目录 | `CatalogQuery { warehouseId, includeOffShelf? }` | `CatalogResponse` | `mall.db`: `warehouse_catalog_items`, `pc_sku_rules`, `pc_spus`, `pc_inventory_batches`, `order_reservations` |
| `GET /api/catalog/spu` | SPU 后台列表 | `ListStatusQuery { status?, limit? }` | `SpuListResponse` | `mall.db`: `pc_spus` |
| `GET /api/catalog/skus` | SKU 规则列表 | `SkuListQuery { warehouseId?, status?, limit? }` | `SkuListResponse` | `mall.db`: `pc_sku_rules`, `warehouse_catalog_items` |
| `POST /api/ops/catalog/spu/upsert` | 新增/更新 SPU | `SpuUpsertBody` | `SpuUpsertResponse` | `mall.db`: `pc_spus` |
| `POST /api/ops/catalog/sku/upsert` | 新增/更新 SKU 规则 | `SkuUpsertBody` | `SkuUpsertResponse` | `mall.db`: `pc_sku_rules` |
| `GET /api/inventory/batches` | 库存批次查询 | `InventoryBatchQuery { warehouseId, skuId }` | `InventoryBatchListResponse` | `mall.db`: `pc_inventory_batches` |
| `POST /api/ops/inventory/batch/upsert` | 新增/更新库存批次 | `InventoryBatchUpsertBody` | `InventoryBatchUpsertResponse` | `mall.db`: `pc_inventory_batches` |

### 购物车与交易

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/cart` | 获取当前用户购物车 | `CartQuery { warehouseId? }` | `CartResponse` | `mall.db`: `trade_carts`, `warehouse_catalog_items`, `pc_*` |
| `POST /api/cart/address` | 设置购物车收货地址 | `CartAddressBody { selectedAddressText, selectedCoords? }` | `CartMutationResponse` | `mall.db`: `trade_carts` |
| `POST /api/cart/item` | 添加购物车商品 | `CartItemBody { skuId, qty, checked?, warehouseId? }` | `CartMutationResponse` | `mall.db`: `trade_carts` |
| `POST /api/cart/item/update` | 更新购物车商品 | `CartItemUpdateBody { skuId, qty?, checked?, warehouseId? }` | `CartMutationResponse` | `mall.db`: `trade_carts` |
| `POST /api/cart/item/remove` | 移除购物车商品 | `CartItemRemoveBody { skuId, warehouseId? }` | `CartMutationResponse` | `mall.db`: `trade_carts` |
| `POST /api/cart/clear` | 清空购物车 | `CartClearBody { warehouseId? }` | `CartMutationResponse` | `mall.db`: `trade_carts` |
| `POST /api/trade/order/create-from-cart` | 从购物车创建交易单并按仓拆单 | `TradeCreateFromCartBody` | `TradeCreateResponse` | `mall.db`: `trade_carts`, `order_reservations`, `orders`, `order_payment_locks`, `trade_orders`, `warehouse_catalog_items`, `risk_*`, `coupons`, `coupon_usages`, `marketing_*`, `idempotency_records` |
| `GET /api/trade/:tradeNo` | 交易单详情及子订单 | path `{ tradeNo }` | `TradeDetailResponse` | `mall.db`: `trade_orders`, `orders` |
| `GET /api/trades` | 当前用户交易单列表 | `TradeListQuery { limit? }` | `TradeListResponse` | `mall.db`: `trade_orders` |

### 下单与订单

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `POST /api/order/preview` | 下单预检、风控、计价，不占库存 | `OrderPreviewBody` | `OrderPreviewResponse` | `mall.db`: `warehouses`, `warehouse_catalog_items`, `risk_*`, `coupons`, `coupon_claims`, `marketing_full_reduction_rules`, `marketing_ab_assignments` |
| `POST /api/order/reserve` | 下单预检并创建库存预占 | `OrderPreviewBody` | `OrderReserveResponse` | 同上 + `order_reservations` |
| `POST /api/order/create` | 基于预占 token 创建订单 | `OrderCreateBody { reservationToken }` | `OrderMutationResponse` | `mall.db`: `order_reservations`, `orders`, `order_payment_locks`, `idempotency_records` |
| `POST /api/order/cancel` | 取消订单并释放库存 | `OrderCancelBody { orderId, reason? }` | `OrderMutationResponse` | `mall.db`: `orders`, `order_payment_locks`, `order_reservations`, `idempotency_records` |
| `GET /api/order/:orderId` | 订单详情 | path `{ orderId }` | `OrderDetailResponse` | `mall.db`: `orders` |
| `GET /api/orders` | 订单列表 | `OrderListQuery { status?, limit? }` | `OrderListResponse` | `mall.db`: `orders` |
| `POST /api/order/address/update` | 待支付订单修改收货地址并刷新预计送达时间 | `OrderAddressUpdateBody` | `OrderMutationResponse` | `mall.db`: `orders`, `warehouses` |
| `POST /api/order/pay` | 模拟/手动支付订单 | `OrderPayBody { orderId }` | `OrderMutationResponse` | `mall.db`: `orders`, `order_payment_locks`, `finance_ledger_entries`, `finance_ledger_event_index`, `marketing_channel_events`, `marketing_channel_stats`, `idempotency_records` |
| `POST /api/order/fulfill/start` | 开始履约 | `OrderIdBody { orderId }` | `OrderMutationResponse` | `mall.db`: `orders` |
| `POST /api/order/fulfill/complete` | 完成履约并发放会员积分 | `OrderIdBody { orderId }` | `OrderMutationResponse` | `mall.db`: `orders`, `members`, `member_points_ledger`, `member_order_stats` |
| `POST /api/order/expire/run` | 手动触发订单超时清理 | `{}` | `OrderExpireRunResponse` | `mall.db`: `orders`, `order_payment_locks`, `order_reservations` |

### 配送

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/dispatch/capacity/status` | 仓配送容量状态 | `WarehouseQuery { warehouseId }` | `DispatchCapacityResponse` | `mall.db`: `warehouses`, `orders`, `riders` |
| `POST /api/dispatch/match` | LBS 匹配仓库 | `GeoBody { lat, lng }` | `DispatchDecisionResponse` | `mall.db`: `warehouses`, `warehouse_service_area_points` |
| `GET /api/riders` | 骑手列表与负载 | `{}` | `RiderListResponse` | `mall.db`: `riders`, `orders` |
| `GET /api/dispatch/riders/workload` | 骑手负载 | `RiderWorkloadQuery { includeInactive? }` | `RiderWorkloadResponse` | `mall.db`: `riders`, `orders` |
| `GET /api/dispatch/board` | 派单看板 | `{}` | `DispatchBoardResponse` | `mall.db`: `orders` |
| `POST /api/dispatch/accept` | 接单/派单 | `DispatchAssignBody { orderId, riderId, riderName }` | `OrderMutationResponse` | `mall.db`: `orders`, `riders` |
| `POST /api/dispatch/reassign` | 改派骑手 | `DispatchReassignBody { orderId, riderId, riderName, reason? }` | `OrderMutationResponse` | `mall.db`: `orders`, `riders` |
| `POST /api/dispatch/timeout/reassign/run` | 手动触发超时改派 | `DispatchTimeoutRunBody { timeoutMinutes?, limit?, dryRun? }` | `DispatchTimeoutRunResponse` | `mall.db`: `orders`, `riders`, `audit_logs` |
| `POST /api/dispatch/stage` | 推进配送阶段 | `DispatchStageBody { orderId, deliveryStage }` | `OrderMutationResponse` | `mall.db`: `orders`, `members`, `member_points_ledger`, `member_order_stats` |
| `POST /api/dispatch/rider/location` | 上报骑手位置 | `RiderLocationBody { orderId, lat, lng, speedKmh? }` | `OrderMutationResponse` | `mall.db`: `orders` |
| `GET /api/dispatch/track/:orderId` | 查询配送轨迹 | path `{ orderId }` | `DispatchTrackResponse` | `mall.db`: `orders` |

### 支付回调与退款回调

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `POST /api/payment/wechat/refund/callback/mock` | 微信退款回调 mock | `WechatRefundCallbackBody` | `WechatRefundCallbackResponse` | `mall.db`: `payment_refund_callbacks`, `payment_refund_requests`, `after_sale_tickets`, `finance_ledger_entries`, `finance_ledger_event_index`, `audit_logs` |
| `POST /api/payment/wechat/refund/callback` | 微信退款 V2 签名回调 | `WechatRefundCallbackBody` + `x-wechat-*` headers | `WechatRefundCallbackResponse` | 同上 |
| `POST /api/payment/wechat/refund/callback/v3` | 微信退款 V3 回调 | `WechatRefundCallbackBody` + `wechatpay-*` headers | `WechatRefundCallbackResponse` | 同上 |
| `POST /api/payment/wechat/callback` | 微信支付 V2 签名回调 | `WechatPayCallbackBody` + `x-wechat-*` headers | `WechatPayCallbackResponse` | `mall.db`: `payment_callbacks`, `orders`, `order_payment_locks`, `finance_ledger_entries`, `finance_ledger_event_index`, `marketing_channel_events`, `marketing_channel_stats` |
| `POST /api/payment/wechat/callback/v3` | 微信支付 V3 回调 | `WechatPayCallbackBody` + `wechatpay-*` headers | `WechatPayCallbackResponse` | 同上 |
| `POST /api/payment/wechat/callback/mock` | 微信支付回调 mock | `WechatPayCallbackBody` | `WechatPayCallbackResponse` | 同上 |

### 售后、退款对账、SLA

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/aftersale/list` | 售后单列表 | `AfterSaleListQuery { orderId?, status?, type?, limit? }` | `AfterSaleListResponse` | `mall.db`: `after_sale_tickets` |
| `GET /api/aftersale/:afterSaleId` | 售后单详情 | path `{ afterSaleId }` | `AfterSaleDetailResponse` | `mall.db`: `after_sale_tickets` |
| `POST /api/aftersale/apply` | 客户申请售后 | `AfterSaleApplyBody` | `AfterSaleMutationResponse` | `mall.db`: `after_sale_tickets`, `orders`, `idempotency_records` |
| `POST /api/aftersale/review` | 后台审核售后 | `AfterSaleReviewBody` | `AfterSaleMutationResponse` | `mall.db`: `after_sale_tickets`, `audit_logs` |
| `POST /api/aftersale/progress` | 推进售后流程 | `AfterSaleProgressBody` | `AfterSaleMutationResponse` | `mall.db`: `after_sale_tickets`, `audit_logs`, `finance_ledger_entries`, `finance_ledger_event_index` |
| `POST /api/aftersale/refund/request` | 发起微信退款 | `AfterSaleRefundRequestBody` | `AfterSaleRefundRequestResponse` | `mall.db`: `after_sale_tickets`, `orders`, `payment_refund_requests`, `audit_logs`, `idempotency_records` |
| `POST /api/ops/refund/reconcile/run` | 手动退款对账 | `RefundReconcileRunBody { limit?, minAgeMs? }` | `RefundReconcileRunResponse` | `mall.db`: `payment_refund_requests`, `payment_refund_callbacks`, `after_sale_tickets`, `refund_reconcile_runs`, `audit_logs` |
| `GET /api/ops/refund/reconcile/report/daily` | 退款对账日报 | `DailyDateQuery { date? }` | `RefundReconcileDailyResponse` | `mall.db`: `refund_reconcile_runs` |
| `POST /api/ops/aftersale/sla/run` | 手动售后 SLA 扫描 | `SlaRunBody { limit? }` | `AfterSaleSlaRunResponse` | `mall.db`: `after_sale_tickets`, `aftersale_sla_alert_state`, `aftersale_sla_runs`, `audit_logs` |
| `GET /api/ops/aftersale/sla/report/daily` | 售后 SLA 日报 | `DailyDateQuery { date? }` | `AfterSaleSlaDailyResponse` | `mall.db`: `aftersale_sla_runs` |

### 会员与优惠券

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/member/profile` | 会员资料与积分流水 | `MemberProfileQuery { limit? }` | `MemberProfileResponse` | `mall.db`: `members`, `member_points_ledger` |
| `GET /api/member/benefits` | 会员权益快照 | `{}` | `MemberBenefitsResponse` | `mall.db`: `members` |
| `POST /api/member/coupon/claim` | 当前用户领券 | `CouponClaimBody { couponCode }` | `CouponClaimResponse` | `mall.db`: `coupons`, `coupon_claims` |
| `GET /api/member/coupons` | 我的优惠券 | `{}` | `MemberCouponsResponse` | `mall.db`: `coupon_claims`, `coupons` |
| `POST /api/ops/member/points/adjust` | 后台调整积分并可能发专属券 | `MemberPointsAdjustBody` | `MemberPointsAdjustResponse` | `mall.db`: `members`, `member_points_ledger`, `coupon_claims`, `audit_logs` |
| `GET /api/ops/coupons` | 后台优惠券列表 | `ListStatusQuery { status?, limit? }` | `CouponListResponse` | `mall.db`: `coupons` |
| `POST /api/ops/coupons/upsert` | 后台新增/更新优惠券 | `CouponUpsertBody` | `CouponUpsertResponse` | `mall.db`: `coupons`, `audit_logs` |

### 营销

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/marketing/full-reduction/rules` | 满减规则列表 | `FullReductionRuleQuery { status?, city?, warehouseId?, limit? }` | `FullReductionRuleListResponse` | `mall.db`: `marketing_full_reduction_rules` |
| `POST /api/ops/marketing/full-reduction/upsert` | 新增/更新满减规则 | `FullReductionRuleUpsertBody` | `FullReductionRuleUpsertResponse` | `mall.db`: `marketing_full_reduction_rules`, `audit_logs` |
| `GET /api/ops/marketing/ab/experiments` | AB 实验列表 | `ListStatusQuery { status?, limit? }` | `AbExperimentListResponse` | `mall.db`: `marketing_ab_experiments` |
| `POST /api/ops/marketing/ab/upsert` | 新增/更新 AB 实验 | `AbExperimentUpsertBody` | `AbExperimentUpsertResponse` | `mall.db`: `marketing_ab_experiments`, `audit_logs` |
| `POST /api/marketing/ab/assign` | 为当前用户分配 AB variant 并记录曝光 | `AbAssignBody { experimentId, stableSeed? }` | `AbAssignResponse` | `mall.db`: `marketing_ab_experiments`, `marketing_ab_assignments`, `marketing_ab_exposure_events`, `marketing_ab_stats` |
| `GET /api/ops/marketing/ab/report` | AB 实验报表 | `AbReportQuery { experimentId?, fromDate?, toDate?, limit? }` | `RowsResponse` | `mall.db`: `marketing_ab_stats` |
| `GET /api/ops/marketing/channel/report` | 渠道归因报表 | `ChannelReportQuery { fromDate?, toDate?, channelCode?, limit? }` | `RowsResponse` | `mall.db`: `marketing_channel_stats` |
| `GET /api/marketing/new-user/gift/config` | 新人礼配置 | `{}` | `NewUserGiftConfigResponse` | `mall.db`: `marketing_new_user_gift_config` |
| `POST /api/ops/marketing/new-user/gift/config` | 更新新人礼配置 | `NewUserGiftConfigBody` | `NewUserGiftConfigResponse` | `mall.db`: `marketing_new_user_gift_config`, `audit_logs` |
| `POST /api/marketing/new-user/gift/claim` | 当前用户领取新人礼 | `NewUserGiftClaimBody { campaignId? }` | `NewUserGiftClaimResponse` | `mall.db`: `marketing_new_user_gift_claims`, `coupons`, `coupon_claims`, `members`, `member_points_ledger`, `orders` |

### 风控与合规

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/ops/risk/policy` | 风控策略读取 | `{}` | `RiskPolicyResponse` | `mall.db`: `risk_policy_config` |
| `POST /api/ops/risk/policy` | 风控策略更新 | `RiskPolicyBody` | `RiskPolicyResponse` | `mall.db`: `risk_policy_config`, `audit_logs` |
| `GET /api/ops/risk/users` | 风险用户标签列表 | `RiskUsersQuery { label?, limit? }` | `RiskUsersResponse` | `mall.db`: `risk_user_labels` |
| `POST /api/ops/risk/user/upsert` | 新增/更新风险用户标签 | `RiskUserUpsertBody` | `RiskUserUpsertResponse` | `mall.db`: `risk_user_labels` |
| `GET /api/ops/risk/devices` | 风险设备列表 | `LimitQuery { limit? }` | `RiskDevicesResponse` | `mall.db`: `risk_device_profiles` |
| `POST /api/ops/risk/device/upsert` | 新增/更新风险设备画像 | `RiskDeviceUpsertBody` | `RiskDeviceUpsertResponse` | `mall.db`: `risk_device_profiles` |
| `GET /api/ops/compliance/city-policies` | 城市合规策略列表 | `CityPolicyQuery { city?, limit? }` | `CityPolicyListResponse` | `mall.db`: `risk_city_compliance_policies` |
| `POST /api/ops/compliance/city-policy/upsert` | 更新城市合规策略 | `CityPolicyUpsertBody` | `CityPolicyUpsertResponse` | `mall.db`: `risk_city_compliance_policies` |
| `POST /api/risk/evaluate` | 订单风控评估 | `RiskEvaluateBody` | `RiskEvaluateResponse` | `mall.db`: `risk_policy_config`, `risk_user_labels`, `risk_device_profiles`, `risk_city_compliance_policies`, `risk_evaluation_logs` |
| `GET /api/ops/risk/evaluations` | 风控评估历史 | `RiskEvaluationQuery { allowed?, code?, userId?, city?, limit? }` | `RiskEvaluationsResponse` | `mall.db`: `risk_evaluation_logs` |

### 财务与审计

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/finance/ledger` | 财务流水查询 | `FinanceLedgerQuery` | `FinanceLedgerResponse` | `mall.db`: `finance_ledger_entries` |
| `GET /api/finance/report/daily` | 财务日报 | `DailyDateQuery { date? }` | `FinanceReportResponse` | `mall.db`: `finance_ledger_entries` |
| `GET /api/finance/report/monthly` | 财务月报 | `MonthlyQuery { month? }` | `FinanceReportResponse` | `mall.db`: `finance_ledger_entries` |
| `GET /api/ops/audit/logs` | 审计日志查询 | `AuditLogQuery` | `AuditLogResponse` | `mall.db`: `audit_logs` |

### 运营配置与监控

| 接口 | 功能 | Request 结构体 | Response 结构体 | 最终 database.table |
|---|---|---|---|---|
| `GET /api/ops/wechat-open/security/status` | 微信开放平台安全配置状态 | `{}` | `WechatOpenSecurityResponse` | `mall.db`: `audit_logs` |
| `GET /api/ops/permissions/policy` | 权限策略后台视图 | `{}` | `PermissionPolicyAdminResponse` | `mall.db`: `permission_policy_config`, `audit_logs` |
| `POST /api/ops/permissions/policy` | 更新权限策略 | `PermissionPolicyUpdateBody` | `PermissionPolicyAdminResponse` | `mall.db`: `permission_policy_config`, `audit_logs` |
| `GET /api/ops/dashboard/overview` | 运营首页概览 | `OpsDashboardQuery { warehouseId?, city?, windowDays?, windowMinutes? }` | `OpsDashboardResponse` | `mall.db`: `orders`, `after_sale_tickets`, `risk_evaluation_logs`, `warehouses` |
| `GET /api/ops/config-center` | 配置中心聚合快照 | `{}` | `OpsConfigCenterResponse` | `mall.db`: `permission_policy_config`, `risk_policy_config`, `risk_city_compliance_policies`, `marketing_new_user_gift_config`, `marketing_full_reduction_rules`, `marketing_ab_experiments` |
| `POST /api/ops/config-center/risk-policy` | 配置中心更新风控策略 | `RiskPolicyBody` | `RiskPolicyResponse` | `mall.db`: `risk_policy_config`, `audit_logs` |
| `POST /api/ops/config-center/new-user-gift` | 配置中心更新新人礼 | `NewUserGiftConfigBody` | `NewUserGiftConfigResponse` | `mall.db`: `marketing_new_user_gift_config`, `audit_logs` |
| `POST /api/ops/config-center/permission-policy` | 配置中心更新权限策略 | `PermissionPolicyUpdateBody` | `PermissionPolicyAdminResponse` | `mall.db`: `permission_policy_config`, `audit_logs` |
| `GET /api/ops/order-state-machine` | 订单状态机配置、图与影响分析 | `{}` | `OrderStateMachineResponse` | 内存配置 + `mall.db`: `orders` |
| `POST /api/ops/order-state-machine/preview` | 预演订单状态机配置变更 | `OrderStateMachineConfigBody` | `OrderStateMachinePreviewResponse` | `mall.db`: `orders`, `audit_logs` |
| `POST /api/ops/order-state-machine` | 应用订单状态机配置 | `OrderStateMachineConfigBody` | `OrderStateMachineUpdateResponse` | 内存配置 + `mall.db`: `orders`, `audit_logs` |
| `GET /api/ops/order-state-machine/alerts` | 状态机风险告警列表 | `OrderStateMachineAlertsQuery` | `OrderStateMachineAlertsResponse` | `mall.db`: `audit_logs` |
| `GET /api/ops/metrics/summary` | HTTP 指标窗口摘要 | `MetricsSummaryQuery { windowMinutes? }` | `MetricsSummaryResponse` | 进程内 metrics，无持久表 |

## Request 结构体

```ts
type GeoBody = { lat: number; lng: number };
type ListStatusQuery = { status?: string; limit?: number };
type LimitQuery = { limit?: number };
type DailyDateQuery = { date?: "YYYY-MM-DD" };
type MonthlyQuery = { month?: "YYYY-MM" };
type WarehouseQuery = { warehouseId: string };
type OrderIdBody = { orderId: string };

type AddressUpsertBody = {
  addressId?: string;
  id?: string;
  name?: string;
  phone?: string;
  province?: string;
  city?: string;
  district?: string;
  detail?: string;
  addressText?: string;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
};

type CartItemBody = { skuId: string; qty?: number; checked?: boolean; warehouseId?: string };
type CartItemUpdateBody = { skuId: string; qty?: number; checked?: boolean; warehouseId?: string };
type CartAddressBody = { selectedAddressText: string; selectedCoords?: { lat: number; lng: number } };

type OrderLineInput = { skuId: string; qty: number };
type OrderPreviewBody = {
  warehouseId: string;
  items: OrderLineInput[];
  lat: number;
  lng: number;
  userAgeConfirmed: boolean;
  userAge?: number;
  realNameVerified?: boolean;
  deviceFingerprint?: string;
  selectedAddressText: string;
  couponCode?: string;
  channelCode?: string;
};
type OrderCreateBody = { reservationToken: string };
type OrderCancelBody = { orderId: string; reason?: string };
type OrderPayBody = { orderId: string };
type OrderAddressUpdateBody = {
  orderId: string;
  selectedAddressText: string;
  lat: number;
  lng: number;
};

type TradeCreateFromCartBody = {
  userAgeConfirmed: boolean;
  items?: OrderLineInput[];
  lat?: number;
  lng?: number;
  selectedAddressText?: string;
  channelCode?: string;
  realNameVerified?: boolean;
  deviceFingerprint?: string;
  userAge?: number;
  clearCartAfterCreate?: boolean;
};

type DispatchAssignBody = { orderId: string; riderId: string; riderName: string };
type DispatchReassignBody = DispatchAssignBody & { reason?: string };
type DispatchStageBody = { orderId: string; deliveryStage: string };
type RiderLocationBody = { orderId: string; lat: number; lng: number; speedKmh?: number };
type DispatchTimeoutRunBody = { timeoutMinutes?: number; limit?: number; dryRun?: boolean | "1" };

type AfterSaleApplyBody = {
  orderId: string;
  type: "REFUND" | "RETURN" | "RESEND" | "TICKET" | string;
  reason: string;
  description?: string;
  requestedAmount?: number;
  applicant?: string;
};
type AfterSaleReviewBody = {
  afterSaleId: string;
  decision: "APPROVE" | "REJECT" | string;
  reviewer?: string;
  remark?: string;
  approvedAmount?: number;
};
type AfterSaleProgressBody = {
  afterSaleId: string;
  action: string;
  operator?: string;
  remark?: string;
  logisticsNo?: string;
  reverseWaybillNo?: string;
};
type AfterSaleRefundRequestBody = { afterSaleId: string; operator?: string; reason?: string };
type WechatRefundCallbackBody = {
  afterSaleId: string;
  refundId: string;
  success: boolean | 1 | "true";
  channelRefundNo?: string;
  failReason?: string;
};
type WechatPayCallbackBody = { orderId: string; transactionId: string };

type CouponClaimBody = { couponCode: string };
type CouponUpsertBody = {
  couponCode: string;
  name?: string;
  status?: string;
  discountAmount: number;
  minSpendAmount?: number;
  perUserLimit?: number;
  claimRequired?: boolean;
  totalLimit?: number;
  validFrom?: number;
  validTo?: number;
  remark?: string;
};

type MemberPointsAdjustBody = {
  userId: string;
  delta: number;
  reason?: string;
  sourceId?: string;
};

type FullReductionRuleUpsertBody = {
  ruleId?: string;
  name?: string;
  status?: string;
  city?: string;
  warehouseId?: string;
  minSpendAmount: number;
  discountAmount: number;
  stackableWithCoupon?: boolean;
  startAt?: number;
  endAt?: number;
};
type AbExperimentUpsertBody = {
  experimentId?: string;
  name?: string;
  status?: string;
  variants?: Array<{ variant: string; weight?: number }>;
  startAt?: number;
  endAt?: number;
};
type AbAssignBody = { experimentId: string; stableSeed?: string };
type NewUserGiftConfigBody = {
  campaignId?: string;
  enabled?: boolean;
  couponCode?: string;
  couponName?: string;
  discountAmount?: number;
  minSpendAmount?: number;
  validDays?: number;
  pointsReward?: number;
};

type RiskPolicyBody = {
  version?: string;
  requireRealName?: boolean;
  enabled?: boolean;
  whitelistBypass?: boolean;
  blockScoreThreshold?: number;
  reviewScoreThreshold?: number;
  unknownDeviceScore?: number;
};
type RiskUserUpsertBody = { userId: string; label: string; reason?: string };
type RiskDeviceUpsertBody = { deviceFingerprint: string; score: number; label: string; reason?: string };
type CityPolicyUpsertBody = {
  city: string;
  enabled?: boolean;
  allowSale?: boolean;
  minAge?: number;
  saleStartHour?: number;
  saleEndHour?: number;
  remark?: string;
};
type RiskEvaluateBody = {
  userId?: string;
  deviceFingerprint?: string;
  realNameVerified?: boolean;
  userAge?: number;
  city?: string;
  currentHour?: number;
};

type FinanceLedgerQuery = {
  from?: number;
  to?: number;
  type?: string;
  channel?: string;
  orderId?: string;
  afterSaleId?: string;
  refundId?: string;
  limit?: number;
};
type AuditLogQuery = {
  action?: string;
  operator?: string;
  result?: string;
  targetType?: string;
  targetId?: string;
  from?: number;
  to?: number;
  limit?: number;
};
type PermissionPolicyUpdateBody = {
  version?: string;
  effectiveAt?: string;
  policy?: object;
  menuPolicy?: object;
  buttonPolicy?: object;
  dataScopePolicy?: object;
  features?: object;
  rolloutPercent?: number;
};
type OrderStateMachineConfigBody = {
  version?: string;
  states?: string[];
  transitions?: Array<{ from: string; to: string; action?: string }>;
};
```

## Response 结构体

```ts
type ErrorResponse = { code: string; message: string; hint?: string };
type Ok = { ok: true };

type WarehouseInfo = {
  id: string;
  name: string;
  city: string;
  distanceKm?: number;
  etaMinutes?: number;
  businessHours?: unknown;
};
type DispatchDecisionResponse = {
  serviceable: boolean;
  warehouse?: WarehouseInfo;
  message?: string;
  reason?: string;
};

type CatalogItem = {
  skuId: string;
  name: string;
  price: number;
  stock?: number;
  availableStock?: number;
  abv?: string;
  status?: string;
  [key: string]: unknown;
};
type CatalogResponse = { warehouseId: string; items: CatalogItem[] };
type ShopCategoriesResponse = Ok & { count: number; categories: unknown[] };
type ShopProductsResponse = Ok & { warehouseId: string; count: number; items: CatalogItem[] };
type ShopProductDetail = {
  skuId: string;
  brand?: string;
  origin?: string;
  shortTitle?: string;
  subtitle?: string;
  mainImage: string;
  image: string;
  coverImage: string;
  images: string[];
  detailImages: string[];
  sellingPoints: string[];
  serviceTags: string[];
  guarantee: string;
  details: string[];
  parameters: Array<{ name: string; value: string }>;
};
type ShopProductResponse = Ok & {
  warehouseId: string;
  goods: CatalogItem & ShopProductDetail & {
    categoryId?: string;
    originalPrice?: number;
    effectivePrice?: number;
    sales?: number;
    perOrderLimit?: number;
    recommendations?: CatalogItem[];
  };
  detail: ShopProductDetail;
  recommendations: CatalogItem[];
};
type ShopHomeResponse = Ok & {
  serviceable?: boolean;
  warehouse?: WarehouseInfo;
  categories?: unknown[];
  banners?: unknown[];
  items?: CatalogItem[];
};

type CartResponse = Ok & { cart: unknown };
type CartMutationResponse = Ok & { cart: unknown; [key: string]: unknown };

type OrderCore = {
  orderId: string;
  tradeNo?: string;
  parentTradeNo?: string;
  status: string;
  warehouseId: string;
  customerId?: string;
  items?: CatalogItem[];
  summary?: {
    goodsAmount?: number;
    deliveryFee?: number;
    discountAmount?: number;
    totalAmount?: number;
    payable?: number;
    [key: string]: unknown;
  };
  dispatchStatus?: string;
  riderId?: string;
  riderName?: string;
  deliveryStage?: string;
  createdAt?: number;
  updatedAt?: number;
  [key: string]: unknown;
};
type OrderPreviewResponse = Ok & {
  warehouse: WarehouseInfo;
  warehouseSwitched?: boolean;
  requestedWarehouseId?: string;
  items: CatalogItem[];
  summary: OrderCore["summary"];
};
type OrderReserveResponse = OrderPreviewResponse & {
  reservation: { token: string; expiresAt: number; ttlSeconds: number };
};
type OrderMutationResponse = Ok & { order: OrderCore };
type OrderDetailResponse = Ok & { order: OrderCore };
type OrderListResponse = Ok & { orders: OrderCore[]; count: number };
type OrderExpireRunResponse = Ok & { expiredOrderIds: string[]; count: number };

type TradeCreateResponse = Ok & {
  tradeNo: string;
  splitType: "SINGLE" | "MULTI_WAREHOUSE";
  orders: OrderCore[];
  summary: object;
};
type TradeDetailResponse = Ok & { trade: unknown; orders: OrderCore[] };
type TradeListResponse = Ok & { count: number; trades: unknown[] };

type DispatchCapacityResponse = Ok & { warehouseId: string; capacity: unknown };
type RiderListResponse = Ok & { riders: unknown[] };
type RiderWorkloadResponse = Ok & { count: number; riders: unknown[] };
type DispatchBoardResponse = Ok & { orders: OrderCore[]; count: number };
type DispatchTimeoutRunResponse = Ok & { summary: object; [key: string]: unknown };
type DispatchTrackResponse = Ok & {
  orderId: string;
  deliveryStage?: string;
  riderId?: string;
  riderName?: string;
  riderLastLocation?: unknown;
  riderTrack: unknown[];
};

type AfterSaleTicket = {
  afterSaleId: string;
  orderId: string;
  type: string;
  status: string;
  reason?: string;
  description?: string;
  requestedAmount?: number;
  approvedAmount?: number;
  refundStatus?: string;
  reverseStatus?: string;
  resendStatus?: string;
  createdAt?: number;
  updatedAt?: number;
  [key: string]: unknown;
};
type AfterSaleListResponse = Ok & { tickets: AfterSaleTicket[]; count: number };
type AfterSaleDetailResponse = Ok & { ticket: AfterSaleTicket };
type AfterSaleMutationResponse = Ok & { ticket: AfterSaleTicket };
type AfterSaleRefundRequestResponse = Ok & { refund: unknown; ticket: AfterSaleTicket };
type WechatRefundCallbackResponse = Ok & { duplicate?: boolean; ticket: AfterSaleTicket; mock?: boolean; mode?: "v3" };
type WechatPayCallbackResponse = Ok & {
  idempotent: boolean;
  payment: { channel: "WECHAT_PAY"; transactionId: string };
  order: OrderCore;
  mock?: boolean;
  mode?: "v3";
};

type MemberProfileResponse = Ok & { profile: unknown; pointsLedger: unknown[] };
type MemberBenefitsResponse = Ok & { snapshot: unknown };
type CouponClaimResponse = Ok & { claimed: true; idempotent: boolean; claim: unknown };
type MemberCouponsResponse = Ok & { coupons: unknown[]; count: number };
type CouponListResponse = Ok & { count: number; coupons: unknown[] };
type CouponUpsertResponse = Ok & { coupon: unknown };

type RowsResponse = Ok & { count: number; rows: unknown[] };
type FullReductionRuleListResponse = Ok & { count: number; rules: unknown[] };
type FullReductionRuleUpsertResponse = Ok & { rule: unknown };
type AbExperimentListResponse = Ok & { count: number; experiments: unknown[] };
type AbExperimentUpsertResponse = Ok & { experiment: unknown };
type AbAssignResponse = Ok & { idempotent: boolean; assignment: unknown; experiment: unknown; exposure: unknown };
type NewUserGiftConfigResponse = Ok & { config: unknown };
type NewUserGiftClaimResponse = Ok & {
  idempotent: boolean;
  claim: unknown;
  couponCode: string;
  couponClaim: unknown;
  pointsLedger?: unknown;
};

type RiskPolicyResponse = Ok & { config: unknown };
type RiskUsersResponse = Ok & { count: number; users: unknown[] };
type RiskDevicesResponse = Ok & { count: number; devices: unknown[] };
type CityPolicyListResponse = Ok & { count: number; policies: unknown[] };
type RiskEvaluateResponse = Ok & { risk: unknown };
type RiskEvaluationsResponse = Ok & { count: number; evaluations: unknown[] };

type FinanceLedgerResponse = Ok & { count: number; entries: unknown[] };
type FinanceReportResponse = Ok & { report: unknown; entries: unknown[] };
type AuditLogResponse = Ok & { count: number; logs: unknown[] };
type HealthResponse = Ok & {
  service: "wechat-liquor-backend";
  realtime: { wsPath: "/ws" };
  storage: { dbPath: string };
  dispatch: object;
  risk: object;
  marketing: object;
  refund: object;
  wechatOpenApiSecurity: object;
};
type PermissionSnapshotResponse = Ok & {
  version: string;
  effectiveAt: string;
  features: object;
  experiments?: object;
  policy?: object;
  menuPolicy?: object;
  buttonPolicy?: object;
  dataScopePolicy?: object;
  [key: string]: unknown;
};
type OpsDashboardResponse = Ok & {
  generatedAt: number;
  actor: object;
  dataScope: object;
  business: object;
  platform: { httpMetrics: object };
};
type OpsConfigCenterResponse = Ok & {
  generatedAt: number;
  actor: object;
  permission: object;
  risk: object;
  marketing: object;
  dispatch: object;
  monitoring: object;
  orderStateMachine: object;
};
```

## 数据库表清单

| 表 | 主要用途 |
|---|---|
| `schema_migrations` | schema migration 记录 |
| `state_kv` | 兼容旧状态快照 |
| `warehouses`, `warehouse_service_area_points`, `warehouse_catalog_items` | 仓、配送范围、仓商品 |
| `shop_categories`, `shop_banners` | 店铺首页分类和 banner，服务启动时由 shop service 确保建表 |
| `user_addresses` | 用户地址，服务启动/调用时由 address service 确保建表 |
| `order_reservations`, `orders`, `order_payment_locks` | 预占、订单、支付锁 |
| `trade_carts`, `trade_orders` | 购物车、交易单 |
| `after_sale_tickets` | 售后单 |
| `refund_reconcile_runs` | 退款对账运行记录 |
| `payment_callbacks`, `payment_refund_requests`, `payment_refund_callbacks` | 支付/退款回调与退款请求 |
| `members`, `member_points_ledger`, `member_order_stats` | 会员、积分流水、会员订单统计 |
| `coupons`, `coupon_usages`, `coupon_claims` | 优惠券、订单占用、用户领取 |
| `marketing_full_reduction_rules` | 满减规则 |
| `marketing_ab_experiments`, `marketing_ab_assignments`, `marketing_ab_stats`, `marketing_ab_exposure_events`, `marketing_ab_conversion_events` | AB 实验 |
| `marketing_channel_stats`, `marketing_channel_events` | 渠道归因 |
| `marketing_new_user_gift_config`, `marketing_new_user_gift_claims` | 新人礼 |
| `pc_spus`, `pc_sku_rules`, `pc_inventory_batches` | 商品中心与批次库存 |
| `risk_policy_config`, `risk_user_labels`, `risk_device_profiles`, `risk_city_compliance_policies`, `risk_evaluation_logs` | 风控与合规 |
| `finance_ledger_entries`, `finance_ledger_event_index` | 财务流水与幂等索引 |
| `audit_logs` | 后台审计 |
| `idempotency_records` | API 幂等 |
| `aftersale_sla_alert_state`, `aftersale_sla_runs` | 售后 SLA |
| `permission_policy_config` | 权限策略 |
| `riders` | 骑手 |

## 项目评估

### 优点

- 业务域拆分比较清楚：`routes -> services -> repositories` 的层次基本成型，订单、售后、支付、营销、风控、会员、配送等域都有独立文件。
- SQLite schema 已集中到 migration，核心业务表也从纯内存/kv 逐步迁到了关系表，便于后续排查和恢复。
- 关键链路考虑了幂等、审计、财务 ledger、SLA sweeper、支付回调重复处理，这些是交易系统里比较重要的工程意识。
- 脚本比较完整：contract、smoke、regression、状态机、履约、售后、骑手、权限都有专项脚本。
- OpenAPI 已经有雏形，虽然覆盖不完整，但至少说明团队有契约测试意识。

### 风险与问题

- `openapi/openapi.v1.yaml` 只覆盖部分接口，和真实 `routes` 差距很大，且文件内容出现编码乱码；前后端联调容易以过期契约为准。
- `.env.local` 当前包含真实形态的微信 App Secret / AES key 等敏感配置，建议立即从仓库或共享目录中移除，改用本机环境变量或密钥管理。
- 代码注释和部分中文错误文案出现乱码，说明文件编码或历史迁移有问题；这会影响排障、日志检索和用户可读性。
- 当前很多表用 `payload_json` 承载核心业务字段，短期迭代快，但长期会影响查询、约束、索引和数据治理。
- `storage-meta.js` 在模块加载时打印调试信息，还尝试动态 import `dotenv`；生产环境建议去掉这类启动噪声。
- 订单状态机配置目前看起来主要是进程内配置，`POST /api/ops/order-state-machine` 更新后如果进程重启可能丢失，需要确认是否应落表。
- 支付/售后回调编排逻辑放在 route 文件中，虽然注释解释了分层原因，但文件会越来越重；后续可考虑引入 application/use-case 层避免 route 过胖。

### 建议优先级

1. 先补齐并修复 OpenAPI：以本文档的接口矩阵为清单，把所有接口写入机器可验证的契约。
2. 处理密钥泄露风险：移除 `.env.local` 中敏感值，轮换已暴露密钥。
3. 修复中文编码：统一 UTF-8，保证注释、错误文案、OpenAPI 可读。
4. 梳理 `payload_json` 中稳定字段，逐步关系化高频查询字段。
5. 给配置类接口补持久化和版本审计，尤其订单状态机。
6. 将跨域编排从 route 下沉到 use-case/service orchestration 层，降低路由文件复杂度。
