# 订单价格与多门店子订单升级落地方案

> 版本：v1
> 适用项目：`backend-V2`
> 目标：统一后端价格计算、支持多门店子订单、服务商合单支付、平台服务费分账、优惠券领取核销与财务查账。

## 1. 需求整理

### 1.1 价格体系

`product_main_info` 以后只保留一个价格作为商品原始价格，即 `original_price`。商品原始价格是所有价格计算的起点。

最终价格由后端统一计算：

```text
SKU 最终价格 = 商品原始价格 - 活动优惠 - 商品级优惠券 - 订单级共享优惠分摊
订单应付金额 = 各 SKU 最终商品金额 + 额外费用
```

当前额外费用主要是配送费 `delivery_fee`。

短期兼容：旧字段 `sale_price` 可以保留在数据库和 DTO 中，但新逻辑中不再作为可信价格源。DTO 中的 `salePrice` 仅作为 `finalPrice` 的兼容别名。

### 1.2 订单拆分

一个主订单可能包含不同门店的 SKU。主订单负责用户视角，子订单负责门店视角、微信支付子单、履约、分账和售后。

```text
order_main_info：主订单，用户看到的一笔订单
order_sub_info：子订单，按 store_id 拆分
order_item_info：SKU 明细，绑定 order_sub_id
```

### 1.3 优惠券

优惠券由 admin 后台创建，需要记录有效期、金额、类型、适用范围和叠加规则。

用户领取优惠券后进入用户优惠券表。下单时锁券，支付成功后核销，支付超时或取消后释放。

### 1.4 配送费分摊

主订单记录总配送费，用于 C 端展示。子订单记录分摊后的配送费，用于门店结算与微信合单支付。

默认分摊公式：

```text
子订单配送费 = 总配送费 * 子订单商品应收金额 / 订单商品应收金额
```

尾差由最后一个子订单承接，保证：

```text
sum(order_sub_info.delivery_fee) = order_main_info.delivery_fee
```

### 1.5 服务商支付和分账

门店 `store_main_info` 增加服务商支付配置：

```text
sub_mchid：微信支付二级商户号
platform_fee_rate：平台服务费率
platform_fee_enabled：是否启用服务费/分账
settlement_status：结算状态
```

子订单关联 `store_id`，通过门店表拿 `sub_mchid` 拼微信合单支付 `sub_orders[]`。

分账基数是子订单应付金额：

```text
platform_fee_amount = round(order_sub_info.payable_amount * store.platform_fee_rate)
merchant_receivable_amount = order_sub_info.payable_amount - platform_fee_amount
```

## 2. 数据库升级设计

### 2.1 `product_main_info`

原结构：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `sku_id` | `VARCHAR(64)` | SKU ID |
| `sale_price` | `DECIMAL(10,2)` | 当前售卖价 |
| `original_price` | `DECIMAL(10,2)` | 原价/划线价 |

新结构：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `sku_id` | `VARCHAR(64)` | SKU ID |
| `original_price` | `DECIMAL(10,2)` | 商品原始价格，所有优惠计算起点 |
| `sale_price` | `DECIMAL(10,2)` | 兼容旧接口字段，不再作为可信最终价 |

迁移策略：

```text
如果 original_price 为 0 且 sale_price > 0，则 original_price = sale_price
旧接口短期继续返回 salePrice，但值来自 PricingService.finalPrice
```

### 2.2 `store_main_info`

新增字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `sub_mchid` | `VARCHAR(32)` | 微信支付二级商户号 |
| `settlement_status` | `VARCHAR(32)` | 结算状态：PENDING/ACTIVE/DISABLED |
| `platform_fee_enabled` | `BOOLEAN` | 是否启用平台服务费 |
| `platform_fee_rate` | `DECIMAL(8,4)` | 平台服务费率，默认 0.0600 |
| `profit_sharing_enabled` | `BOOLEAN` | 是否启用微信分账 |

### 2.3 `order_main_info`

原结构：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `order_id` | `VARCHAR(64)` | 主订单 ID |
| `store_id` | `VARCHAR(64)` | 单门店 ID |
| `payable_amount` | `DECIMAL(10,2)` | 应付金额 |
| `paid_amount` | `DECIMAL(10,2)` | 实付金额 |
| `coupon_ids` | `VARCHAR(512)` | 优惠券 ID |
| `dispatch_status` | `VARCHAR(64)` | 配送调度状态 |
| `delivery_status` | `VARCHAR(64)` | 配送状态 |

新增字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `goods_original_amount` | `DECIMAL(10,2)` | 商品原始总金额 |
| `activity_discount_amount` | `DECIMAL(10,2)` | 活动优惠总金额 |
| `coupon_discount_amount` | `DECIMAL(10,2)` | 优惠券优惠总金额 |
| `share_discount_amount` | `DECIMAL(10,2)` | 订单级共享优惠金额 |
| `delivery_fee` | `DECIMAL(10,2)` | 主订单总配送费 |
| `payment_status` | `VARCHAR(32)` | 支付状态 |
| `combine_out_trade_no` | `VARCHAR(64)` | 微信合单支付主单号 |

保留兼容字段：

```text
store_id / dispatch_status / delivery_status / rider_account_id / rider_name 暂时保留。
新逻辑以 order_sub_info 为准，旧后台页面可继续读取主订单聚合值。
```

主订单金额公式：

```text
payable_amount =
  goods_original_amount
  - activity_discount_amount
  - coupon_discount_amount
  - share_discount_amount
  + delivery_fee
```

### 2.4 新增 `order_sub_info`

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `order_sub_id` | `VARCHAR(64) PRIMARY KEY` | 子订单 ID |
| `order_id` | `VARCHAR(64)` | 主订单 ID |
| `store_id` | `VARCHAR(64)` | 门店 ID |
| `sub_mchid` | `VARCHAR(32)` | 微信二级商户号 |
| `sub_status` | `VARCHAR(32)` | 子订单状态 |
| `payment_status` | `VARCHAR(32)` | 支付状态 |
| `dispatch_status` | `VARCHAR(32)` | 调度状态 |
| `delivery_status` | `VARCHAR(32)` | 配送状态 |
| `activity_ids` | `VARCHAR(512)` | 命中的活动 ID |
| `coupon_ids` | `VARCHAR(512)` | 子订单使用/分摊的优惠券 ID |
| `goods_original_amount` | `DECIMAL(10,2)` | 本门店商品原始金额 |
| `activity_discount_amount` | `DECIMAL(10,2)` | 本门店活动优惠 |
| `coupon_discount_amount` | `DECIMAL(10,2)` | 本门店优惠券优惠 |
| `share_discount_amount` | `DECIMAL(10,2)` | 分摊订单级共享优惠 |
| `delivery_fee` | `DECIMAL(10,2)` | 分摊配送费 |
| `payable_amount` | `DECIMAL(10,2)` | 子订单应付金额 |
| `paid_amount` | `DECIMAL(10,2)` | 子订单实付金额 |
| `platform_fee_rate` | `DECIMAL(8,4)` | 平台服务费率 |
| `platform_fee_amount` | `DECIMAL(10,2)` | 平台服务费 |
| `merchant_receivable_amount` | `DECIMAL(10,2)` | 门店应收金额 |
| `wechat_out_trade_no` | `VARCHAR(64)` | 微信子单商户订单号 |
| `wechat_transaction_id` | `VARCHAR(64)` | 微信交易号 |
| `profit_sharing_status` | `VARCHAR(32)` | 分账状态 |
| `rider_account_id` | `VARCHAR(64)` | 骑手账号 ID |
| `rider_name` | `VARCHAR(128)` | 骑手姓名 |
| `created_at` | `BIGINT` | 创建时间戳 |
| `updated_at` | `BIGINT` | 更新时间戳 |

子订单金额公式：

```text
sub_goods_receivable =
  goods_original_amount
  - activity_discount_amount
  - coupon_discount_amount
  - share_discount_amount

payable_amount = sub_goods_receivable + delivery_fee
```

### 2.5 `order_item_info`

新增字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `order_item_id` | `VARCHAR(64)` | 订单商品行业务 ID |
| `order_sub_id` | `VARCHAR(64)` | 子订单 ID |
| `store_id` | `VARCHAR(64)` | 门店 ID |
| `original_price` | `DECIMAL(10,2)` | 商品原始单价 |
| `activity_discount_amount` | `DECIMAL(10,2)` | 活动优惠金额 |
| `coupon_discount_amount` | `DECIMAL(10,2)` | 优惠券优惠金额 |
| `share_discount_amount` | `DECIMAL(10,2)` | 订单级共享优惠分摊 |
| `delivery_fee_share_amount` | `DECIMAL(10,2)` | 配送费分摊 |
| `final_unit_price` | `DECIMAL(10,2)` | 最终结算单价 |
| `line_payable_amount` | `DECIMAL(10,2)` | 商品行最终应付 |
| `activity_id` | `VARCHAR(64)` | 命中活动 ID |
| `coupon_ids` | `VARCHAR(512)` | 命中优惠券 ID |
| `price_snapshot_json` | `TEXT` | 价格计算快照 |

兼容字段：

```text
sale_price = final_unit_price
paid_unit_price = final_unit_price
```

### 2.6 `coupon_info`

新增/升级字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `coupon_type` | `VARCHAR(32)` | PRODUCT/ORDER/STORE/CATEGORY |
| `discount_rate` | `DECIMAL(8,4)` | 折扣比例 |
| `threshold_amount` | `DECIMAL(10,2)` | 使用门槛 |
| `applicable_store_ids` | `TEXT` | 适用门店 |
| `applicable_sku_ids` | `TEXT` | 适用 SKU |
| `applicable_category_ids` | `TEXT` | 适用品类 |
| `stackable_activity` | `BOOLEAN` | 是否可叠加活动 |

保留兼容：

```text
coupon_code 继续作为 coupon_id 使用。
min_spend_amount 与 threshold_amount 短期双写。
valid_from / valid_to 后续建议改为 BIGINT。
```

### 2.7 新增/升级 `user_coupon_info`

当前可先兼容 `coupon_claim_info`，新增 `user_coupon_info` 作为新表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `user_coupon_id` | `VARCHAR(64) PRIMARY KEY` | 用户优惠券 ID |
| `coupon_id` | `VARCHAR(64)` | 优惠券 ID |
| `user_id` | `VARCHAR(128)` | 用户 ID |
| `status` | `VARCHAR(32)` | CLAIMED/LOCKED/USED/EXPIRED/RELEASED |
| `claimed_at` | `BIGINT` | 领取时间 |
| `expire_at` | `BIGINT` | 过期时间 |
| `locked_order_id` | `VARCHAR(64)` | 锁定订单 ID |
| `used_order_id` | `VARCHAR(64)` | 核销订单 ID |
| `used_at` | `BIGINT` | 核销时间 |
| `created_at` | `BIGINT` | 创建时间戳 |
| `updated_at` | `BIGINT` | 更新时间戳 |

### 2.8 新增 `order_discount_info`

用于查账和解释优惠分摊。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `discount_id` | `VARCHAR(64) PRIMARY KEY` | 优惠明细 ID |
| `order_id` | `VARCHAR(64)` | 主订单 ID |
| `order_sub_id` | `VARCHAR(64)` | 子订单 ID |
| `order_item_id` | `VARCHAR(64)` | 订单商品行 ID |
| `discount_scope` | `VARCHAR(32)` | ORDER/SUB_ORDER/ITEM |
| `discount_source` | `VARCHAR(32)` | COUPON/ACTIVITY/FULL_REDUCTION/MANUAL |
| `coupon_id` | `VARCHAR(64)` | 优惠券 ID |
| `user_coupon_id` | `VARCHAR(64)` | 用户优惠券 ID |
| `activity_id` | `VARCHAR(64)` | 活动 ID |
| `discount_amount` | `DECIMAL(10,2)` | 优惠金额 |
| `allocation_method` | `VARCHAR(32)` | BY_AMOUNT/BY_QUANTITY/MANUAL |
| `created_at` | `BIGINT` | 创建时间戳 |

## 3. 接口升级设计

### 3.1 商品列表/详情

原接口：

```text
GET /api/customer-v2/catalog
GET /api/customer-v2/product/{skuId}
```

原 DTO：

```json
{
  "skuId": "sku_001",
  "originalPrice": 299,
  "salePrice": 259,
  "price": 259
}
```

新接口：

```text
GET /api/customer-v2/catalog?activityZoneId=act_001
GET /api/customer-v2/product/{skuId}?activityZoneId=act_001
```

新 DTO：

```json
{
  "skuId": "sku_001",
  "originalPrice": 299,
  "salePrice": 229,
  "price": 229,
  "priceInfo": {
    "originalPrice": 299,
    "finalPrice": 229,
    "discountAmount": 70,
    "priceSource": "ACTIVITY",
    "activityId": "act_001",
    "couponIds": [],
    "discounts": [
      {"type": "ACTIVITY", "amount": 70}
    ]
  }
}
```

### 3.2 订单预览

原接口：

```text
POST /api/order/preview
POST /api/order/reserve
```

新接口：

```text
POST /api/order/price-preview
POST /api/order/reserve
```

新请求 DTO：

```json
{
  "items": [
    {"skuId": "sku_001", "qty": 2, "activityId": "act_001", "couponIds": ["coupon_product_001"]}
  ],
  "orderCouponIds": ["coupon_order_001"],
  "lat": 30.0,
  "lng": 120.0,
  "selectedAddressText": "..."
}
```

新响应 DTO：

```json
{
  "ok": true,
  "payload": {
    "pricedItems": [],
    "subOrders": [],
    "summary": {
      "goodsOriginalAmount": 200,
      "activityDiscountAmount": 20,
      "couponDiscountAmount": 10,
      "shareDiscountAmount": 6,
      "deliveryFee": 4,
      "payableAmount": 168
    }
  }
}
```

### 3.3 创建订单

原接口：

```text
POST /api/order/create
```

原 DTO：

```json
{
  "orderId": "ord_001",
  "storeId": "store_001",
  "items": []
}
```

新接口：

```text
POST /api/order/create
```

新 DTO：

```json
{
  "order": {
    "orderId": "ord_001",
    "status": "PENDING_PAYMENT",
    "payableAmount": 168,
    "deliveryFee": 4,
    "subOrders": [
      {
        "orderSubId": "sub_001",
        "storeId": "store_b",
        "subMchid": "190000xxxx",
        "payableAmount": 168,
        "deliveryFee": 4,
        "items": []
      }
    ]
  }
}
```

### 3.4 支付接口

原接口：

```text
POST /api/payment/wechat/callback
POST /api/payment/wechat/callback/mock
```

新接口：

```text
POST /api/payment/ecommerce/combine-prepay
POST /api/payment/wechat/ecommerce/notify
POST /api/payment/wechat/ecommerce/notify/mock
```

合单支付参数来源：

```text
combine_out_trade_no = order_main_info.combine_out_trade_no
sub_orders[].out_trade_no = order_sub_info.wechat_out_trade_no
sub_orders[].sub_mchid = store_main_info.sub_mchid
sub_orders[].amount.total_amount = order_sub_info.payable_amount
```

## 4. Service 升级设计

### 4.1 PricingService

原逻辑：

```text
商品价格直接取 product_main_info.sale_price。
```

新逻辑：

```text
1. 以 product_main_info.original_price 为价格起点
2. 读取 activityId / couponIds / orderCouponIds
3. 计算 SKU 级活动优惠
4. 计算商品/门店/品类优惠券
5. 计算订单级共享优惠
6. 按金额比例分摊订单级优惠
7. 按门店商品应收金额分摊配送费
8. 输出 item/subOrder/main 三层价格快照
```

原引用接口：

```text
GET /api/customer-v2/catalog
GET /api/customer-v2/product/detail
POST /api/order/reserve
POST /api/order/create
```

新引用接口：

```text
GET /api/customer-v2/catalog
GET /api/customer-v2/product/detail
POST /api/order/price-preview
POST /api/order/reserve
POST /api/order/create
POST /api/payment/ecommerce/combine-prepay
POST /api/aftersale/refund/request
```

### 4.2 OrderSplitService

新增服务。

逻辑：

```text
1. 接收 PricingService 价格快照
2. 按 store_id 分组
3. 创建 order_sub_info
4. 创建 order_item_info 并绑定 order_sub_id
5. 汇总主订单金额
```

引用接口：

```text
POST /api/order/create
POST /api/order/create-by-reservation
```

### 4.3 CouponService

原逻辑：

```text
优惠券定义和领取存在，但订单使用链路较弱。
```

新逻辑：

```text
1. admin 创建优惠券规则
2. 用户领取进入 user_coupon_info
3. 下单预览校验优惠券
4. 创建订单锁券
5. 支付成功核销
6. 支付取消/超时释放
```

### 4.4 PaymentService

原逻辑：

```text
按 order_id 更新一条主订单支付状态。
```

新逻辑：

```text
1. 读取 order_sub_info 拼合单支付 sub_orders
2. 支付成功后更新主订单和所有子订单
3. 核销优惠券
4. 创建分账任务
```

### 4.5 ProfitSharingService

新增服务。

逻辑：

```text
1. 读取子订单 payable_amount
2. 按 store.platform_fee_rate 计算平台服务费
3. 调微信电商收付通分账
4. 写 settlement/profitsharing 记录
```

## 5. C 端页面升级逻辑

### 商品列表/详情

展示后端返回的：

```text
priceInfo.finalPrice
priceInfo.originalPrice
priceInfo.discountAmount
```

短期兼容继续读取：

```text
salePrice = finalPrice
```

### 订单确认页

按 `subOrders[]` 分门店展示：

```text
门店 B
  SKU 1
  SKU 2
  本店配送费
  本店优惠

门店 C
  SKU 3
```

底部展示主订单汇总：

```text
商品原始金额
活动优惠
优惠券优惠
共享优惠
配送费
实付金额
```

### 支付页

用户仍看到一笔主订单支付金额，后端内部按子订单合单支付。

### 订单详情/售后

订单详情按子订单分组。售后必须基于 `order_item_id`，通过 `order_item_id -> order_sub_id -> sub_mchid` 找到退款资金来源。

## 6. 后端落地顺序

### 第一阶段：数据库和兼容 DTO

1. 门店表新增服务商支付字段。
2. 主订单新增金额字段。
3. 新增 `order_sub_info`。
4. 订单明细新增价格快照字段。
5. 新增 `user_coupon_info` 和 `order_discount_info`。
6. DTO 增加 `subOrders` 和 `priceInfo`，保留旧字段。

### 第二阶段：价格服务

1. 新增 `PricingService`。
2. 商品 DTO 改为后端计算价格。
3. 订单预览和创建订单复用价格服务。

### 第三阶段：订单拆单

1. 创建订单按 store_id 创建子订单。
2. 子订单金额、配送费、服务费落库。
3. 订单详情返回子订单。

### 第四阶段：优惠券闭环

1. 创建用户优惠券表。
2. 下单锁券。
3. 支付成功核销。
4. 取消/超时释放。

### 第五阶段：微信合单支付和分账

1. 合单预支付从子订单生成微信 `sub_orders[]`。
2. 支付回调更新主订单和子订单。
3. 分账按子订单执行。
