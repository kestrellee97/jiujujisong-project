# 子订单售后退款升级落地方案

## 1. 目标

订单已经支持主订单拆多个门店子订单，售后退款也必须从主订单粒度升级到子订单和订单明细粒度。

本阶段目标：

- 售后申请关联 `order_sub_id` 和 `order_item_id`。
- 退款金额基于订单明细实付金额、优惠分摊、配送费分摊计算。
- 一个售后单只处理一个子订单，避免多个子商户退款混在一张退款单。
- 退款单记录子商户、微信子订单号、微信交易号、退款单号。
- mock 退款继续可用，真实微信退款 API 预留。

## 2. 业务规则

| 项目 | 规则 |
| --- | --- |
| 售后粒度 | `order_item_id` 优先，兼容 `skuId` |
| 子订单限制 | 一个售后单只能包含同一个 `order_sub_id` 下的商品 |
| 退款金额 | 商品实付金额按数量比例退款 |
| 配送费 | 默认不退；请求传 `refundDeliveryFee=true` 时按明细配送费分摊退款 |
| 优惠 | 退款时不额外返还优惠券，只按订单明细的实付金额退 |
| 多门店退款 | 前端拆成多个售后单 |
| 真实退款 | 等微信服务商支付权限下来后接入 `/v3/refund/domestic/refunds` |

## 3. 数据库升级

### 3.1 `after_sale_main_info`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |
| `store_id` | VARCHAR(64) | 门店 ID |
| `sub_mchid` | VARCHAR(32) | 二级商户号 |
| `refund_delivery_fee` | BOOLEAN | 是否退配送费 |
| `delivery_fee_refund_amount` | DECIMAL(10,2) | 配送费退款金额 |

### 3.2 `after_sale_item_info`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_item_id` | VARCHAR(64) | 订单明细 ID |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |
| `store_id` | VARCHAR(64) | 门店 ID |
| `delivery_fee_refund_amount` | DECIMAL(10,2) | 该明细分摊退配送费 |
| `discount_share_amount` | DECIMAL(10,2) | 该明细对应优惠分摊，仅用于展示/查账 |

### 3.3 `refund_info`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |
| `store_id` | VARCHAR(64) | 门店 ID |
| `sub_mchid` | VARCHAR(32) | 二级商户号 |
| `out_refund_no` | VARCHAR(64) | 商户退款单号 |
| `wechat_out_trade_no` | VARCHAR(64) | 子订单微信商户单号 |
| `transaction_id` | VARCHAR(128) | 微信交易号 |
| `amount_cents` | INT | 退款金额，分 |
| `total_amount_cents` | INT | 原支付金额，分 |

### 3.4 `after_sale_reverse_order`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |

### 3.5 `after_sale_reverse_order_item`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_item_id` | VARCHAR(64) | 订单明细 ID |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |

## 4. 接口升级

### 4.1 申请售后

`POST /api/aftersale/apply`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderId` | string | 主订单 ID |
| `orderSubId` | string | 子订单 ID，可选但推荐传 |
| `type` | string | 售后类型 |
| `reason` | string | 售后原因 |
| `description` | string | 售后说明 |
| `refundDeliveryFee` | bool | 是否退配送费 |
| `items[].orderItemId` | string | 订单明细 ID，优先使用 |
| `items[].skuId` | string | SKU ID，兼容旧前端 |
| `items[].qty` | number | 售后数量 |

响应 DTO 增加：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `ticket.orderSubId` | string | 子订单 ID |
| `ticket.storeId` | string | 门店 ID |
| `ticket.subMchid` | string | 二级商户号 |
| `ticket.deliveryFeeRefundAmount` | number | 配送费退款金额 |
| `ticket.items[].orderItemId` | string | 订单明细 ID |
| `ticket.items[].orderSubId` | string | 子订单 ID |

### 4.2 发起退款

`POST /api/aftersale/refund/request`

逻辑：

1. 校验售后单已审核通过。
2. 使用售后单上的 `order_sub_id/sub_mchid/wechat_out_trade_no/transaction_id` 创建退款单。
3. 当前服务商支付未开通时，仍写 mock 退款单。
4. 真实微信支付启用后，预留调用微信退款 API。

## 5. Service 升级

### 5.1 售后申请金额计算

对每个申请明细：

```text
商品退款金额 = order_item.line_payable_amount * 申请数量 / 购买数量
配送费退款 = order_item.delivery_fee_share_amount * 申请数量 / 购买数量
最终明细退款 = 商品退款金额 + 配送费退款
```

当 `refundDeliveryFee=false` 时，配送费退款为 0。

### 5.2 售后数量防重复

旧逻辑按 `sku_id` 防重复。

新逻辑按 `order_item_id` 防重复：

```text
可售后数量 = 订单明细购买数量 - 已完成售后数量
```

兼容旧数据：没有 `order_item_id` 时退回按 `sku_id` 判断。

### 5.3 内部逆向单

退货/换货/补发生成 `after_sale_reverse_order`：

- `store_id` 来自售后单。
- `order_sub_id` 来自售后单。
- items 写入 `order_item_id/order_sub_id`。

## 6. 验证

```powershell
python -m compileall -q backend-V2\app
cd backend-V2
python -c "from app.db.init_db import init_db; init_db(); print('init_db ok')"
```

手工验证：

1. 创建多门店订单并支付。
2. 对某一个子订单商品申请售后。
3. 确认售后单、售后明细、退款单都带 `orderSubId/storeId/subMchid`。
4. 对另一门店商品申请售后，需要生成另一张售后单。
