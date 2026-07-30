# 平台分账与服务费结算落地方案

## 1. 目标

在微信服务商合单支付的基础上，补齐平台 A 对 B/C/D 门店的结算记录。

本阶段先完成：

- 支付成功后按 `order_sub_info` 生成待分账记录。
- 记录平台服务费、门店应收、二级商户号。
- 提供后台财务查询接口。
- 提供后台手动触发分账接口。
- 微信分账 API 暂时走 mock，真实接口预留。

## 2. 分账原则

| 项目 | 规则 |
| --- | --- |
| 分账粒度 | 每个 `order_sub_info` 一条分账记录 |
| 子商户 | `order_sub_info.sub_mchid` |
| 分账基数 | `order_sub_info.payable_amount` |
| 平台服务费 | `order_sub_info.platform_fee_amount` |
| 门店应收 | `order_sub_info.merchant_receivable_amount` |
| 分账触发 | 支付成功后生成待分账，后台任务或手动接口执行 |
| 幂等键 | `order_sub_id` 唯一生成一条分账记录 |

## 3. 数据库升级

### 3.1 `payment_profit_sharing_info`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `profit_sharing_id` | VARCHAR(64) PRIMARY KEY | 分账记录 ID |
| `order_id` | VARCHAR(64) | 主订单 ID |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |
| `store_id` | VARCHAR(64) | 门店 ID |
| `sub_mchid` | VARCHAR(32) | 二级商户号 |
| `combine_out_trade_no` | VARCHAR(64) | 合单商户订单号 |
| `wechat_out_trade_no` | VARCHAR(64) | 子订单商户单号 |
| `transaction_id` | VARCHAR(128) | 微信支付交易号 |
| `out_order_no` | VARCHAR(64) | 微信分账单号/商户分账单号 |
| `status` | VARCHAR(32) | 分账状态 |
| `payable_amount` | DECIMAL(10,2) | 子订单应付金额 |
| `platform_fee_rate` | DECIMAL(8,4) | 平台服务费率 |
| `platform_fee_amount` | DECIMAL(10,2) | 平台服务费 |
| `merchant_receivable_amount` | DECIMAL(10,2) | 门店应收金额 |
| `request_json` | TEXT | 请求微信分账报文 |
| `response_json` | TEXT | 微信响应/Mock响应 |
| `fail_reason` | VARCHAR(512) | 失败原因 |
| `created_at` | BIGINT | 创建时间戳 |
| `updated_at` | BIGINT | 更新时间戳 |

状态枚举：

| 状态 | 中文含义 |
| --- | --- |
| `PENDING` | 待分账 |
| `PROCESSING` | 分账处理中 |
| `SUCCESS` | 分账成功 |
| `FAILED` | 分账失败 |
| `SKIPPED` | 跳过分账 |

## 4. 接口设计

### 4.1 查询分账记录

`GET /api/finance/profit-sharing`

请求参数：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderId` | string | 主订单 ID |
| `orderSubId` | string | 子订单 ID |
| `storeId` | string | 门店 ID |
| `status` | string | 分账状态 |
| `from` | number | 开始时间戳，毫秒或秒 |
| `to` | number | 结束时间戳，毫秒或秒 |
| `limit` | number | 返回数量 |

响应 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `items` | array | 分账记录 |
| `summary.pendingAmount` | number | 待分账金额 |
| `summary.successAmount` | number | 已分账金额 |
| `summary.platformFeeAmount` | number | 平台服务费合计 |
| `summary.merchantReceivableAmount` | number | 门店应收合计 |

### 4.2 手动生成分账记录

`POST /api/finance/profit-sharing/generate`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderId` | string | 主订单 ID |

说明：支付成功后会自动生成，这个接口用于修复历史数据。

### 4.3 手动执行分账

`POST /api/finance/profit-sharing/execute`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `profitSharingId` | string | 指定单条分账记录 |
| `orderId` | string | 按主订单执行 |
| `limit` | number | 批量执行数量 |

## 5. Service 设计

### 5.1 `ProfitSharingService.generate_for_order`

输入：`OrderMainInfo`

逻辑：

1. 校验主订单已支付。
2. 遍历 `order.sub_orders`。
3. 如果门店未启用分账或二级商户号为空，生成 `SKIPPED` 或跳过。
4. 根据子订单金额生成 `payment_profit_sharing_info`。
5. 幂等：同一个 `order_sub_id` 不重复生成。

### 5.2 `ProfitSharingService.execute`

逻辑：

1. 查询 `PENDING/FAILED` 分账记录。
2. 如果 `WECHAT_PAY_ENABLED=false`，走 mock：
   - 状态改为 `SUCCESS`
   - 写入 mock response
3. 如果真实微信支付启用：
   - 组装 `/v3/profitsharing/orders` 请求
   - 调 `WechatPayClient.post_json`
   - 成功改 `PROCESSING` 或 `SUCCESS`
   - 失败改 `FAILED`

## 6. 微信分账请求预留

真实请求会使用：

```text
POST /v3/profitsharing/orders
```

请求核心字段预留：

| 微信字段 | 来源 |
| --- | --- |
| `appid` | `WECHAT_PAY_SERVICE_APP_ID` |
| `transaction_id` | `payment_profit_sharing_info.transaction_id` |
| `out_order_no` | `payment_profit_sharing_info.out_order_no` |
| `receivers[].type` | `MERCHANT_ID` |
| `receivers[].account` | `sub_mchid` |
| `receivers[].amount` | `merchant_receivable_amount`，单位分 |
| `receivers[].description` | 门店子订单结算 |
| `unfreeze_unsplit` | true |

## 7. 验证

```powershell
python -m compileall -q backend-V2\app
cd backend-V2
python -c "from app.db.init_db import init_db; init_db(); print('init_db ok')"
```

手工验证：

1. 创建订单并 mock 支付成功。
2. 确认生成 `payment_profit_sharing_info`。
3. 调 `/api/finance/profit-sharing` 查询。
4. 调 `/api/finance/profit-sharing/execute` mock 执行。
