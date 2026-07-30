# 新库表 DDL 补充清单 + 旧表到新表迁移映射表

## 1. 文档目的

本文档承接两份已有文档：

- [现有接口 -> 新库表字段映射清单](E:\酒局小程序迭代\0520-M10\docs\interface-to-new-schema-mapping.md)
- [新 service 层拆分方案](E:\酒局小程序迭代\0520-M10\docs\service-layer-splitting-plan.md)

本文件只回答两件事：

1. 现有新关系型数据库主干之外，还需要补哪些表、字段、索引。
2. 当前旧表中的数据，应该如何迁移到新表。

本文档暂不改代码，不直接给出 migration SQL 成品，而是给出迁移设计蓝图。

---

## 2. 当前数据库所处阶段判断

基于：

- [backend/src/bootstrap/schema.js](E:\酒局小程序迭代\0520-M10\backend\src\bootstrap\schema.js)

可以确认当前数据库处于 **“新旧并存期”**，而不是“只有旧库”或“只有新库”。

### 2.1 已存在的旧表

当前仍然存在并被旧逻辑使用的典型表：

- `warehouses`
- `warehouse_service_area_points`
- `warehouse_catalog_items`
- `orders`
- `order_reservations`
- `order_payment_locks`
- `after_sale_tickets`
- `trade_carts`
- `members`
- `member_points_ledger`
- `coupons`
- `coupon_usages`
- `coupon_claims`
- `wechat_users`
- `shop_categories`
- `shop_banners`
- `shop_product_details`
- `user_addresses`

其中很多表都带有 `payload_json`。

### 2.2 已存在的新关系型主干表

`20260622_001_relational_business_redesign` 已经创建了这些新表：

- `product_category`
- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_text_info`
- `product_parameter_info`
- `store_main_info`
- `store_service_area`
- `store_product_inventory`
- `admin_account`
- `admin_account_store`
- `order_status_dict`
- `order_main_info`
- `order_item_info`
- `order_payment_info`
- `order_inventory_reservation`
- `after_sale_main_info`
- `after_sale_item_info`
- `refund_info`

### 2.3 当前真正的问题

问题不是“新表没建”，而是：

1. 新表还不完整
2. 旧业务逻辑大多仍在读旧表
3. 有些重要能力没有对应新表
4. 缺少正式的数据迁移脚本与迁移顺序

---

## 3. 新库 DDL 补充总览

## 3.1 需要新增的表

建议新增以下表：

1. `content_banner_info`
2. `user_main_info`
3. `user_wechat_auth`
4. `user_address_info`
5. `member_profile`
6. `coupon_main_info`
7. `coupon_user_claim`
8. `coupon_order_usage`
9. `order_status_log`
10. `order_dispatch_info`
11. `order_dispatch_track`
12. `after_sale_progress_log`

## 3.2 需要补字段的已存在新表

建议在现有新表基础上补字段：

### `order_main_info`

建议追加：

- `actual_paid_amount_scaled`
- `selected_address_id`
- `receiver_lat`
- `receiver_lng`
- `dispatch_eta_minutes`
- `accepted_by_admin_account_id`
- `accepted_at`
- `delivering_at`

### `order_item_info`

建议追加：

- `actual_paid_amount_scaled_snapshot`
- `original_price_scaled_snapshot`

### `after_sale_main_info`

建议追加：

- `description`
- `remind_count`
- `last_reminded_at`
- `review_remark`
- `complete_remark`

### `product_main_info`

视业务可补：

- `selling_sort_order`
- `recommend_weight`

### `store_main_info`

建议追加：

- `merchant_code`
- `contact_phone`

---

## 4. 新增表 DDL 补充建议

以下为“应补充到 schema 设计中的表结构建议”，不是最终 SQL 文件。

## 4.1 Banner 内容表

### 表名：`content_banner_info`

用途：

- 首页广告 Banner
- 点单页广告 Banner
- 后续可扩展活动页 Banner

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `banner_key` | 业务唯一键 |
| `banner_group` | 展示分组，如 `HOME_TOP` / `MENU_TOP` |
| `title` | 标题 |
| `subtitle` | 副标题 |
| `image_url` | 图片地址 |
| `link_type` | 跳转类型 |
| `link_value` | 跳转值 |
| `sort_order` | 排序 |
| `status` | `ON/OFF` |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

索引建议：

- `(banner_group, status, sort_order)`

---

## 4.2 用户主表

### 表名：`user_main_info`

用途：

- 平台统一用户主键
- 后续支持不只微信一种登录方式

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 用户主键 |
| `nickname` | 昵称 |
| `avatar_url` | 头像 |
| `status` | 状态 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

---

## 4.3 微信授权表

### 表名：`user_wechat_auth`

用途：

- 保存 openid / unionid / session_key
- 将微信授权与平台用户解耦

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `user_main_info_id` | 用户ID |
| `openid` | 微信 openid，唯一 |
| `unionid` | 微信 unionid |
| `session_key` | 当前 session_key |
| `last_login_at` | 最近登录时间 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

唯一约束建议：

- `openid`

---

## 4.4 用户地址表

### 表名：`user_address_info`

用途：

- 用户地址库
- 支付页选地址
- 逆解析参考地址保存

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `user_main_info_id` | 用户ID |
| `receiver_name` | 收件人 |
| `receiver_phone` | 手机号 |
| `province` | 省 |
| `city` | 市 |
| `district` | 区 |
| `reference_address` | 逆解析参考地址 |
| `detail_address` | 用户完善后的详细地址 |
| `full_address` | 最终展示地址 |
| `lat` | 纬度 |
| `lng` | 经度 |
| `is_default` | 默认地址 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

索引建议：

- `(user_main_info_id, is_default, updated_at desc)`

---

## 4.5 会员主表

### 表名：`member_profile`

用途：

- 用户会员等级
- 积分汇总
- 订单汇总

建议字段：

| 字段名 | 含义 |
|---|---|
| `user_main_info_id` | 用户ID，主键 |
| `level` | 会员等级 |
| `points` | 当前积分 |
| `total_spent_amount_scaled` | 累计消费 |
| `total_order_count` | 累计订单数 |
| `last_order_at` | 最近下单时间 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

说明：

原 `member_points_ledger` 可继续沿用，也可后续统一重命名为 `member_points_ledger_info`，但不是这次迁移第一优先级。

---

## 4.6 优惠券主表

### 表名：`coupon_main_info`

建议字段：

- `id`
- `coupon_code`
- `coupon_name`
- `discount_amount_scaled`
- `min_spend_amount_scaled`
- `valid_from`
- `valid_to`
- `status`
- `created_at`
- `updated_at`

---

## 4.7 用户领券表

### 表名：`coupon_user_claim`

建议字段：

- `id`
- `user_main_info_id`
- `coupon_main_info_id`
- `claim_status`
- `claimed_at`
- `used_at`
- `expired_at`
- `updated_at`

---

## 4.8 订单用券表

### 表名：`coupon_order_usage`

建议字段：

- `id`
- `order_main_info_id`
- `coupon_main_info_id`
- `user_main_info_id`
- `usage_status`
- `discount_amount_scaled`
- `used_at`
- `released_at`
- `created_at`
- `updated_at`

---

## 4.9 订单状态日志表

### 表名：`order_status_log`

用途：

- 订单详情时间轴
- 管理后台状态追踪

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `order_main_info_id` | 订单ID |
| `status_code` | 状态码 |
| `title` | 节点标题 |
| `description` | 节点说明 |
| `operator_type` | 操作人类型 |
| `operator_id` | 操作人ID |
| `created_at` | 节点时间 |

索引建议：

- `(order_main_info_id, created_at asc)`

---

## 4.10 配送信息表

### 表名：`order_dispatch_info`

用途：

- 接单
- 派单
- 配送状态
- 当前负责后台账号

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `order_main_info_id` | 订单ID，唯一 |
| `dispatch_status` | `WAITING_ACCEPT / ACCEPTED / PICKING / DELIVERING / DELIVERED / REASSIGNED` |
| `accepted_by_admin_account_id` | 接单账号 |
| `accepted_at` | 接单时间 |
| `picking_at` | 开始拣货时间 |
| `delivering_at` | 开始配送时间 |
| `delivered_at` | 送达时间 |
| `reassign_reason` | 改派原因 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

---

## 4.11 配送轨迹表

### 表名：`order_dispatch_track`

用途：

- 管理端查看当前订单路线
- C 端查看配送轨迹

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `order_main_info_id` | 订单ID |
| `lat` | 纬度 |
| `lng` | 经度 |
| `speed_kmh` | 速度 |
| `reported_by_admin_account_id` | 上报账号 |
| `created_at` | 上报时间 |

索引建议：

- `(order_main_info_id, created_at asc)`

---

## 4.12 售后进度日志表

### 表名：`after_sale_progress_log`

用途：

- C 端展示售后进度时间轴
- 记录审核、退款、催办、完成等节点

建议字段：

| 字段名 | 含义 |
|---|---|
| `id` | 主键 |
| `after_sale_main_info_id` | 售后单ID |
| `node_code` | 节点编码 |
| `title` | 节点标题 |
| `description` | 节点说明 |
| `operator_type` | 操作人类型 |
| `operator_id` | 操作人ID |
| `created_at` | 节点时间 |

索引建议：

- `(after_sale_main_info_id, created_at asc)`

---

## 5. 已存在新表的字段补充建议

## 5.1 `order_main_info`

当前已有：

- 总额
- 优惠金额
- 应付金额
- 收件人/手机号/地址

还缺：

| 字段 | 作用 |
|---|---|
| `actual_paid_amount_scaled` | 支撑售后按实付退款 |
| `selected_address_id` | 关联用户地址库 |
| `receiver_lat` | 路线规划与配送 |
| `receiver_lng` | 路线规划与配送 |
| `dispatch_eta_minutes` | 支付页、订单详情页预计送达 |

## 5.2 `order_item_info`

还缺：

| 字段 | 作用 |
|---|---|
| `actual_paid_amount_scaled_snapshot` | 售后按行实付退款 |
| `original_price_scaled_snapshot` | 前端展示划线价历史快照 |

## 5.3 `after_sale_main_info`

还缺：

| 字段 | 作用 |
|---|---|
| `description` | 用户售后说明 |
| `remind_count` | 催售后次数 |
| `last_reminded_at` | 最后催办时间 |
| `review_remark` | 审核备注 |
| `complete_remark` | 完成备注 |

---

## 6. 旧表 -> 新表迁移策略总览

迁移建议分成 4 类：

### A 类：结构接近，可直接搬迁

- `warehouses` -> `store_main_info`
- `warehouse_service_area_points` -> `store_service_area`
- `admin_accounts` -> `admin_account`
- `admin_account_warehouses` -> `admin_account_store`

### B 类：结构接近，但需字段拆分或类型转换

- `warehouse_catalog_items` -> `store_product_inventory` + 商品域部分
- `wechat_users` -> `user_main_info` + `user_wechat_auth`
- `user_addresses` -> `user_address_info`
- `members` -> `member_profile`
- `coupons` -> `coupon_main_info`
- `coupon_claims` -> `coupon_user_claim`
- `coupon_usages` -> `coupon_order_usage`

### C 类：旧表里关键信息在 `payload_json` 内，必须解析搬迁

- `shop_product_details` -> `product_main_info` / `product_spec_price_info` / `product_media_info` / `product_text_info` / `product_parameter_info`
- `orders` -> `order_main_info` / `order_item_info` / `order_dispatch_info` / `order_dispatch_track`
- `order_reservations` -> `order_inventory_reservation`
- `after_sale_tickets` -> `after_sale_main_info` / `after_sale_item_info` / `after_sale_progress_log`
- `payment_refund_requests` / `payment_refund_callbacks` -> `refund_info`

### D 类：可先保留，不作为首批迁移重点

- 风控表
- 财务流水表
- 营销 AB 表
- 活动表
- 审计日志表

这些可暂时继续保留旧结构，等核心交易链路平稳后再整理。

---

## 7. 逐表迁移映射

## 7.1 店铺主表

### 旧表：`warehouses`
### 新表：`store_main_info`

| 旧字段 | 新字段 |
|---|---|
| `id` | `id` |
| `name` | `store_name` |
| `city` | `city` |
| `lat` | `lat` |
| `lng` | `lng` |
| `business_hours` | `business_hours` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 迁移说明

- 新表 `status` 可统一初始化为 `ON`
- 旧表 `service_radius_km` 不落在主表，而迁到 `store_service_area`

---

## 7.2 店铺服务范围

### 旧表：`warehouse_service_area_points`
### 新表：`store_service_area`

#### 多边形点迁移

| 旧字段 | 新字段 |
|---|---|
| `warehouse_id` | `store_main_info_id` |
| `point_order` | `point_order` |
| `lat` | `lat` |
| `lng` | `lng` |

#### 半径模式迁移

半径模式来自旧 `warehouses.service_radius_km`，需额外生成一条或多条记录：

- `is_point_area = 0`
- `service_radius = warehouses.service_radius_km`
- `point_order = 0`

#### 迁移策略

建议：

- 如果旧店铺存在多边形点，则迁成 `is_point_area = 1`
- 如果没有多边形点，则迁成 `is_point_area = 0`

---

## 7.3 后台账号

### 旧表：`admin_accounts`
### 新表：`admin_account`

| 旧字段 | 新字段 |
|---|---|
| `id` | `id` |
| `username` | `username` |
| `password_hash` | `password_hash` |
| `salt` | `salt` |
| `role` | `role` |
| `display_name` | `display_name` |
| `status` | `status` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 旧表：`admin_account_warehouses`
### 新表：`admin_account_store`

| 旧字段 | 新字段 |
|---|---|
| `id` | `id` |
| `admin_account_id` | `admin_account_id` |
| `warehouse_id` | `store_main_info_id` |
| `created_at` | `created_at` |

---

## 7.4 微信用户

### 旧表：`wechat_users`
### 新表：`user_main_info` + `user_wechat_auth`

#### `user_main_info`

建议映射：

| 旧字段 | 新字段 |
|---|---|
| `openid` | `id`（首版可直接复用，后续可再去耦） |
| `nickname` | `nickname` |
| `avatar_url` | `avatar_url` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

#### `user_wechat_auth`

| 旧字段 | 新字段 |
|---|---|
| `openid` | `openid` |
| `unionid` | `unionid` |
| `session_key` | `session_key` |
| `last_login_at` | `last_login_at` |

### 迁移说明

首版可采用保守方案：

- `user_main_info.id = wechat_users.openid`
- `user_wechat_auth.user_main_info_id = wechat_users.openid`

这样最容易与现有业务兼容。

---

## 7.5 用户地址

### 旧表：`user_addresses`
### 新表：`user_address_info`

| 旧字段 | 新字段 |
|---|---|
| `address_id` | `id` |
| `user_id` | `user_main_info_id` |
| `receiver_name` | `receiver_name` |
| `phone` | `receiver_phone` |
| `city` | `city` |
| `detail` | `full_address` / `detail_address` |
| `lat` | `lat` |
| `lng` | `lng` |
| `is_default` | `is_default` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 迁移说明

- 旧表没有 `province` / `district` / `reference_address`
- 首次迁移时可：
  - `reference_address = ''`
  - `detail_address = detail`
  - `full_address = detail`

如果后续需要更细化地址层级，可再跑逆解析补数脚本。

---

## 7.6 Banner

### 旧表：`shop_banners`
### 新表：`content_banner_info`

| 旧字段 | 新字段 |
|---|---|
| `banner_id` | `id` 或 `banner_key` |
| `title` | `title` |
| `subtitle` | `subtitle` |
| `image_url` | `image_url` |
| `link_type` | `link_type` |
| `link_value` | `link_value` |
| `sort_order` | `sort_order` |
| `status` | `status` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 迁移说明

建议默认：

- `banner_group = 'HOME_TOP'`

后续如果点单页也要广告，再按业务新增分组。

---

## 7.7 商品分类

### 旧表：`shop_categories`
### 新表：`product_category`

| 旧字段 | 新字段 |
|---|---|
| `category_id` | `id` |
| `name` | `category_name` |
| `merchant_code` | `merchant_code` |
| `icon` | `icon` |
| `sort_order` | `sort_order` |
| `status` | `status` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

---

## 7.8 商品详情 JSON 拆表迁移

### 旧表：`shop_product_details`
### 新表：

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_text_info`
- `product_parameter_info`

### 旧数据结构来源

`shop_product_details.payload_json` 当前通常包含：

- `skuId`
- `brand`
- `origin`
- `shortTitle`
- `subtitle`
- `homeImage`
- `mainImage`
- `images`
- `detailImages`
- `sellingPoints`
- `serviceTags`
- `guarantee`
- `details`
- `parameters`

### 迁移原则

#### 一条旧 `sku` 记录 = 一条商品 + 一条规格

由于旧结构以 `skuId` 为核心，没有标准 SPU/SKU 拆层。  
首版迁移建议采用保守方案：

- 每个旧 `skuId` 直接生成一条 `product_main_info`
- 再生成一条对应的 `product_spec_price_info`

也就是说，首版先不强行自动推断多个 SKU 是否属于同一商品。

### 映射建议

#### `product_main_info`

| 旧来源 | 新字段 |
|---|---|
| `skuId` | `merchant_code` 或衍生编码 |
| `payload.shortTitle` / `warehouse_catalog_items.name` | `product_name` |
| `payload.shortTitle` | `short_title` |
| `payload.subtitle` | `subtitle` |
| `category` 推断或旧分类映射 | `category_id` |
| `payload.brand` | `brand` |
| `payload.origin` | `origin` |
| `warehouse_catalog_items.abv` / `payload.abv` | `abv` |
| `warehouse_catalog_items.is_flash_sale` | `is_flash_sale` |
| 旧状态 | `status` |

#### `product_spec_price_info`

| 旧来源 | 新字段 |
|---|---|
| 生成UUID | `id` |
| 对应商品ID | `product_main_info_id` |
| `skuId` | `sku_id` |
| 可先用 `skuId` 或从名称推断 | `spec_name` |
| `warehouse_catalog_items.sale_price` / `price` | `sale_price_scaled` |
| `warehouse_catalog_items.original_price` / `price` | `original_price_scaled` |
| 默认 `0` | `per_order_limit` |
| 旧状态 | `status` |

#### `product_media_info`

| 旧来源 | 新字段 |
|---|---|
| `payload.homeImage` | `HOME_IMAGE` |
| `payload.mainImage` | `MAIN_IMAGE` |
| `payload.images[]` | `GALLERY_IMAGE` |
| `payload.detailImages[]` | `DETAIL_IMAGE` |

#### `product_text_info`

| 旧来源 | 新字段 |
|---|---|
| `payload.sellingPoints[]` | `SELLING_POINT` |
| `payload.serviceTags[]` | `SERVICE_TAG` |
| `payload.guarantee` | `GUARANTEE` |
| `payload.details[]` | `DETAIL_TEXT` |

#### `product_parameter_info`

| 旧来源 | 新字段 |
|---|---|
| `payload.parameters[]` | `param_name` / `param_value` |

### 额外补数来源

为补价格、库存、状态，需要联合旧表：

- `warehouse_catalog_items`

用于提供：

- `name`
- `sale_price`
- `original_price`
- `is_flash_sale`
- `status`
- `abv`

---

## 7.9 店铺库存

### 旧表：`warehouse_catalog_items`
### 新表：`store_product_inventory`

### 迁移前提

必须先完成：

1. `warehouses -> store_main_info`
2. `shop_product_details -> product_main_info + product_spec_price_info`

才能建立外键关系。

### 映射建议

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `warehouse_id` | `store_main_info_id` |
| 通过 `sku_id` 找到商品 | `product_main_info_id` |
| 通过 `sku_id` 找到规格 | `product_spec_price_info_id` |
| `stock` | `stock_qty` |
| 默认 `0` | `reserved_qty` |
| `status` | `inventory_status` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 不再迁入的字段

这些字段不应再进入库存表：

- `name`
- `price`
- `sale_price`
- `original_price`
- `abv`
- `merchant_code`
- `is_flash_sale`

这些都属于商品主数据。

---

## 7.10 订单预占

### 旧表：`order_reservations`
### 新表：`order_inventory_reservation`

### 旧表问题

旧表大量信息在 `payload_json` 中。

### 迁移建议

| 旧字段/旧payload | 新字段 |
|---|---|
| 生成UUID | `id` |
| `reservation_token` | `reservation_token` |
| payload 或主字段中的 `orderId` | `order_main_info_id` |
| `warehouse_id` | `store_main_info_id` |
| payload 中商品对应关系 | `product_main_info_id` |
| payload 中规格对应关系 | `product_spec_price_info_id` |
| payload `skuId` | `sku_id_snapshot` |
| payload `qty` | `reserved_qty` |
| `status` | `reservation_status` |
| `expires_at` | `expires_at` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### 迁移说明

因为旧表可能一条 reservation 对应多个商品行，因此很可能需要：

- 一条旧 reservation
- 拆成多条新 `order_inventory_reservation`

这是典型的“1 -> N”迁移。

---

## 7.11 订单主表与订单明细

### 旧表：`orders`
### 新表：

- `order_main_info`
- `order_item_info`
- `order_dispatch_info`
- `order_dispatch_track`

### 旧表问题

`orders` 表虽然有一些主字段，但大量详情在 `payload_json` 中，包括：

- summary
- items
- position
- riderTrack
- selectedAddressText
- dispatch info

### `order_main_info` 映射建议

| 旧字段/旧payload | 新字段 |
|---|---|
| `order_id` | `id` |
| payload/order response 中订单号 | `order_no` |
| `customer_id` | `user_id` |
| `warehouse_id` | `store_main_info_id` |
| payload 收件人 | `receiver_name` |
| payload 手机号 | `receiver_phone` |
| `selectedAddressText` / payload 地址 | `receiver_address` |
| 状态映射 | `order_status` |
| payload `summary.totalAmount` | `total_amount_scaled` |
| payload `summary.discountAmount` | `discount_amount_scaled` |
| payload `summary.payableAmount` | `payable_amount_scaled` |
| payload `actualPaidAmount` | `actual_paid_amount_scaled` |
| `pay_expire_at` | `pay_expire_at` |
| `paid_at` | `paid_at` |
| `completed_at` | `completed_at` |
| `cancelled_at` | `cancelled_at` |
| payload `position.lat` | `receiver_lat` |
| payload `position.lng` | `receiver_lng` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### `order_item_info` 映射建议

来自 `orders.payload_json.items[]`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `order_id` | `order_main_info_id` |
| sku映射商品 | `product_main_info_id` |
| sku映射规格 | `product_spec_price_info_id` |
| `skuId` | `sku_id_snapshot` |
| `name` | `product_name_snapshot` |
| `specName` | `spec_name_snapshot` |
| `price` | `unit_price_scaled_snapshot` |
| `actualPaidAmount` | `actual_paid_amount_scaled_snapshot` |
| `qty` | `qty` |
| `lineAmount` | `line_amount_scaled` |
| `created_at` | `created_at` |

### `order_dispatch_info` 映射建议

| 旧字段/旧payload | 新字段 |
|---|---|
| `order_id` | `order_main_info_id` |
| `dispatch_status` | `dispatch_status` |
| `rider_id` | `accepted_by_admin_account_id` 或临时兼容字段 |
| `dispatchAcceptedAt` | `accepted_at` |
| `pickingAt` | `picking_at` |
| `deliveringAt` | `delivering_at` |
| `deliveredAt` | `delivered_at` |
| `dispatchReassignReason` | `reassign_reason` |

### `order_dispatch_track` 映射建议

来自 `orders.payload_json.riderTrack[]`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `order_id` | `order_main_info_id` |
| `lat` | `lat` |
| `lng` | `lng` |
| `speedKmh` | `speed_kmh` |
| `riderId` 或空 | `reported_by_admin_account_id` |
| `ts` | `created_at` |

---

## 7.12 订单支付

### 旧表：`order_payment_locks` + `payment_callbacks`
### 新表：`order_payment_info`

### 迁移说明

旧 `order_payment_locks` 更像支付互斥控制表，不是正式支付记录表。  
迁移时正式支付结果应优先参考：

- `orders`
- `payment_callbacks`

### 映射建议

| 旧来源 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `order_id` | `order_main_info_id` |
| 生成支付单号 | `payment_no` |
| `payment_callbacks.transaction_id` | `transaction_id` |
| 订单状态推导 | `payment_status` |
| payload 实付金额 | `paid_amount_scaled` |
| `orders.paid_at` | `paid_at` |
| `payment_callbacks.callback_at` | `callback_at` |
| 订单创建时间 | `created_at` |
| 订单更新时间 | `updated_at` |

---

## 7.13 售后主单与售后商品行

### 旧表：`after_sale_tickets`
### 新表：

- `after_sale_main_info`
- `after_sale_item_info`
- `after_sale_progress_log`

### 旧表问题

旧表主字段很少，关键信息在 `payload_json` 中。

### `after_sale_main_info` 映射建议

| 旧字段/旧payload | 新字段 |
|---|---|
| `after_sale_id` | `id` |
| payload 售后单号 | `after_sale_no` |
| `order_id` -> 订单映射 | `order_main_info_id` |
| payload 用户ID | `user_id` |
| `type` | `after_sale_type` |
| `status` | `after_sale_status` |
| payload `reason` | `reason` |
| payload `description` | `description` |
| payload `requestedAmount` | `requested_amount_scaled` |
| payload `approvedAmount` | `approved_amount_scaled` |
| payload `remindCount` | `remind_count` |
| payload `lastRemindedAt` | `last_reminded_at` |
| `created_at` | `created_at` |
| `updated_at` | `updated_at` |

### `after_sale_item_info` 映射建议

来自 payload `items[]`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `after_sale_id` | `after_sale_main_info_id` |
| 映射到原订单商品行 | `order_item_info_id` |
| 商品ID映射 | `product_main_info_id` |
| 规格ID映射 | `product_spec_price_info_id` |
| `skuId` | `sku_id_snapshot` |
| `name` | `product_name_snapshot` |
| `specName` | `spec_name_snapshot` |
| `qty` | `qty` |
| `refundAmount` | `refund_amount_scaled` |
| `created_at` | `created_at` |

### `after_sale_progress_log` 映射建议

来自 payload `logs[]`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `after_sale_id` | `after_sale_main_info_id` |
| `nodeCode/status` | `node_code` |
| `title` | `title` |
| `description` | `description` |
| `operator` | `operator_id` |
| `createdAt` | `created_at` |

---

## 7.14 退款表

### 旧表：`payment_refund_requests` + `payment_refund_callbacks`
### 新表：`refund_info`

### 映射建议

| 旧字段/旧payload | 新字段 |
|---|---|
| `refund_id` | `id` |
| 售后映射 | `after_sale_main_info_id` |
| 订单映射 | `order_main_info_id` |
| payload 内部退款单号 | `refund_no` |
| 第三方退款号 | `third_refund_no` |
| 成功/失败推导 | `refund_status` |
| 请求退款金额 | `refund_amount_scaled` |
| `requested_at` | `requested_at` |
| 回调成功时间 | `done_at` |
| `requested_at` | `created_at` |
| 回调或请求更新时间 | `updated_at` |

---

## 7.15 会员与积分

### 旧表：`members`
### 新表：`member_profile`

| 旧字段 | 新字段 |
|---|---|
| `user_id` | `user_main_info_id` |
| `level` | `level` |
| `points` | `points` |
| `total_spent_amount` | `total_spent_amount_scaled` |
| `total_order_count` | `total_order_count` |
| `last_order_at` | `last_order_at` |
| `updated_at` | `updated_at` |

### `member_points_ledger`

旧表可暂时原样保留，后续只要把 `user_id` 与新 `user_main_info.id` 对齐即可。

---

## 7.16 优惠券

### 旧表：`coupons`
### 新表：`coupon_main_info`

| 旧字段 | 新字段 |
|---|---|
| `coupon_code` | `coupon_code` |
| payload 或名称字段 | `coupon_name` |
| `discount_amount` | `discount_amount_scaled` |
| `min_spend_amount` | `min_spend_amount_scaled` |
| `valid_from` | `valid_from` |
| `valid_to` | `valid_to` |
| `status` | `status` |
| `updated_at` | `updated_at` |

### 旧表：`coupon_claims`
### 新表：`coupon_user_claim`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `user_id` | `user_main_info_id` |
| coupon映射 | `coupon_main_info_id` |
| `status` | `claim_status` |
| `claimed_at` | `claimed_at` |
| `updated_at` | `updated_at` |

### 旧表：`coupon_usages`
### 新表：`coupon_order_usage`

| 旧字段 | 新字段 |
|---|---|
| 生成UUID | `id` |
| `order_id` | `order_main_info_id` |
| coupon映射 | `coupon_main_info_id` |
| `user_id` | `user_main_info_id` |
| `status` | `usage_status` |
| payload 优惠金额 | `discount_amount_scaled` |
| `used_at` | `used_at` |
| `released_at` | `released_at` |

---

## 8. 建议迁移顺序

为了避免外键断裂和 DTO 组装失败，建议按以下顺序迁移。

### 第一阶段：基础主档

1. `warehouses -> store_main_info`
2. `warehouse_service_area_points + warehouses.service_radius_km -> store_service_area`
3. `admin_accounts -> admin_account`
4. `admin_account_warehouses -> admin_account_store`
5. `wechat_users -> user_main_info + user_wechat_auth`
6. `user_addresses -> user_address_info`
7. `shop_categories -> product_category`
8. `shop_banners -> content_banner_info`

### 第二阶段：商品域

9. `shop_product_details -> product_*`
10. `warehouse_catalog_items -> store_product_inventory`

### 第三阶段：订单域

11. `order_reservations -> order_inventory_reservation`
12. `orders -> order_main_info`
13. `orders.payload.items -> order_item_info`
14. `orders.payload.dispatch -> order_dispatch_info`
15. `orders.payload.riderTrack -> order_dispatch_track`
16. `payment_callbacks + orders -> order_payment_info`
17. `orders/状态变化推导 -> order_status_log`

### 第四阶段：售后域

18. `after_sale_tickets -> after_sale_main_info`
19. `after_sale_tickets.payload.items -> after_sale_item_info`
20. `after_sale_tickets.payload.logs -> after_sale_progress_log`
21. `payment_refund_requests + payment_refund_callbacks -> refund_info`

### 第五阶段：会员与优惠券

22. `members -> member_profile`
23. `coupons -> coupon_main_info`
24. `coupon_claims -> coupon_user_claim`
25. `coupon_usages -> coupon_order_usage`

---

## 9. 双写/切换建议

当前不建议一步切断旧表读写，建议分三步。

## 9.1 阶段一：先迁移存量数据

- 跑一次离线迁移脚本
- 迁移完成后核对条数与关键样本

## 9.2 阶段二：进入双写期

对关键写操作做双写：

- 商品维护
- 店铺库存维护
- 下单
- 支付
- 售后申请

旧表和新表同时写一段时间，用于校验新逻辑稳定性。

## 9.3 阶段三：切换读路径

按业务优先级逐步切换：

1. 商品详情
2. 首页
3. 点单页
4. 下单预览
5. 订单详情
6. 售后详情

待新读路径稳定后，再停旧表写入。

---

## 10. 迁移验证清单

迁移脚本跑完后，至少校验这些内容：

### 商品域

- `shop_categories` 数量 = `product_category` 数量
- `shop_product_details` 数量 与 `product_spec_price_info` 数量基本一致
- 每个商品必须至少有一条规格
- 有图商品必须迁出 `MAIN_IMAGE`

### 店铺域

- `warehouses` 数量 = `store_main_info` 数量
- 每个店铺至少有一组服务范围记录
- `warehouse_catalog_items` 每条记录都能找到对应 `product_spec_price_info`

### 订单域

- `orders` 数量 = `order_main_info` 数量
- 每个订单至少有一条 `order_item_info`
- 已支付订单必须存在 `order_payment_info`

### 售后域

- `after_sale_tickets` 数量 = `after_sale_main_info` 数量
- 有售后明细的单必须有 `after_sale_item_info`
- 有退款记录的单必须能映射 `refund_info`

### 用户域

- `wechat_users` 数量 = `user_main_info` 数量 = `user_wechat_auth` 数量
- `user_addresses` 数量 = `user_address_info` 数量

---

## 11. 本轮结论

你现在的数据库已经不是“从零设计”，而是“新旧两套表并存，缺一个规范迁移方案”。  
所以接下来的重点不是再补概念，而是按本文档做三件事：

1. 补齐新表 DDL 缺口
2. 写离线迁移脚本
3. 设计双写与读切换顺序

这样后面无论是 C 端、admin 小程序，还是 admin H5，都能逐步切到新库，而不是一次性硬切。
