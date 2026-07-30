# 微信服务商合单支付落地方案

## 1. 目标

本阶段目标是把现有订单从 mock 支付升级为微信支付服务商合单 JSAPI 支付。

业务场景：

- 主体 A 是服务商和小程序平台方。
- B/C/D 是入驻门店，对应微信支付二级商户 `sub_mchid`。
- 一个主订单 `order_main_info` 可能包含多个门店子订单 `order_sub_info`。
- 用户在小程序支付一笔主订单。
- 后端按子订单生成微信合单支付 `sub_orders`。
- 支付成功后更新主订单、子订单、库存、优惠券核销。

官方接口：

- JSAPI 合单下单：`POST /v3/combine-transactions/jsapi`
- JSAPI 调起支付：后端用返回的 `prepay_id` 生成小程序支付签名参数。
- 支付回调：微信 v3 回调 resource 使用 AES-256-GCM 解密。

## 2. 环境变量

新增配置：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `WECHAT_PAY_ENABLED` | bool | 是否启用真实微信支付 |
| `WECHAT_PAY_MOCK_ENABLED` | bool | 是否允许未配置时返回 mock 支付参数 |
| `WECHAT_PAY_API_BASE` | string | 微信支付 API 地址，默认 `https://api.mch.weixin.qq.com` |
| `WECHAT_PAY_SERVICE_MCH_ID` | string | 服务商商户号 |
| `WECHAT_PAY_SERVICE_APP_ID` | string | 服务商/平台小程序 appid |
| `WECHAT_PAY_MCH_SERIAL_NO` | string | API 证书序列号 |
| `WECHAT_PAY_PRIVATE_KEY_PATH` | string | 商户 API 私钥 PEM 文件路径 |
| `WECHAT_PAY_API_V3_KEY` | string | API v3 key，用于回调解密 |
| `WECHAT_PAY_NOTIFY_URL` | string | 支付回调地址 |

## 3. 数据库升级

### 3.1 `payment_order_info`

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `payment_order_id` | VARCHAR(64) PRIMARY KEY | 支付单 ID |
| `order_id` | VARCHAR(64) | 主订单 ID |
| `combine_out_trade_no` | VARCHAR(64) | 微信合单商户订单号 |
| `prepay_id` | VARCHAR(128) | 微信预支付 ID |
| `channel` | VARCHAR(32) | 支付渠道 |
| `status` | VARCHAR(32) | 支付单状态 |
| `amount` | DECIMAL(10,2) | 支付金额，元 |
| `amount_cents` | INT | 支付金额，分 |
| `request_json` | TEXT | 请求微信的报文 |
| `response_json` | TEXT | 微信响应报文 |
| `callback_json` | TEXT | 微信回调解密后的报文 |
| `transaction_id` | VARCHAR(128) | 微信支付交易号 |
| `created_at` | BIGINT | 创建时间戳 |
| `updated_at` | BIGINT | 更新时间戳 |

### 3.2 已有表字段使用

| 表 | 字段 | 用途 |
| --- | --- | --- |
| `order_main_info` | `combine_out_trade_no` | 绑定微信合单商户订单号 |
| `order_main_info` | `payment_status` | 主订单支付状态 |
| `order_sub_info` | `sub_mchid` | 子商户号 |
| `order_sub_info` | `wechat_out_trade_no` | 子订单商户单号 |
| `order_sub_info` | `wechat_transaction_id` | 微信交易号 |
| `order_sub_info` | `payment_status` | 子订单支付状态 |

## 4. 接口升级

### 4.1 C端调起支付

`POST /api/customer/v2/order/pay`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderId` | string | 主订单 ID |

响应 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `ok` | bool | 是否成功 |
| `payment.orderId` | string | 主订单 ID |
| `payment.combineOutTradeNo` | string | 合单商户订单号 |
| `payment.prepayId` | string | 微信预支付 ID |
| `payment.payParams.appId` | string | 小程序 appid |
| `payment.payParams.timeStamp` | string | 时间戳字符串 |
| `payment.payParams.nonceStr` | string | 随机串 |
| `payment.payParams.package` | string | `prepay_id=xxx` |
| `payment.payParams.signType` | string | `RSA` |
| `payment.payParams.paySign` | string | 小程序调起支付签名 |
| `payment.mock` | bool | 是否 mock 参数 |

### 4.2 微信支付回调

`POST /api/payment/wechat/callback/v3`

处理逻辑：

1. 校验微信回调头字段是否存在。
2. 使用 API v3 key 解密 `resource`。
3. 根据 `combine_out_trade_no` 查询支付单和主订单。
4. 幂等写入 `payment_callback_info`。
5. 主订单、子订单置为已支付。
6. 扣减库存。
7. 核销锁定优惠券。
8. 保存回调明文到 `payment_order_info.callback_json`。

## 5. Service 设计

### 5.1 `WechatPayClient`

职责：

- 读取私钥。
- 生成微信支付 v3 Authorization。
- 发起 HTTP 请求。
- 生成小程序 JSAPI 支付参数签名。
- 解密回调 resource。

核心方法：

```python
post_json(path: str, body: dict) -> dict
build_jsapi_pay_params(appid: str, prepay_id: str) -> dict
decrypt_resource(resource: dict) -> dict
```

### 5.2 `PaymentService.create_wechat_jsapi_payment`

职责：

1. 校验订单归属用户。
2. 校验订单状态为 `PENDING_PAYMENT`。
3. 校验每个子订单都有 `sub_mchid`。
4. 生成或复用 `combine_out_trade_no`。
5. 组装微信合单 JSAPI 请求。
6. 调微信接口获取 `prepay_id`。
7. 生成小程序支付参数。
8. 写入 `payment_order_info`。

### 5.3 mock 降级

如果 `WECHAT_PAY_ENABLED=false` 且 `WECHAT_PAY_MOCK_ENABLED=true`：

- 不请求微信。
- 返回 mock `prepayId/payParams`。
- 支付状态仍等待 mock 回调或原 mock 支付接口触发。

如果真实支付启用但配置缺失：

- 返回 `WECHAT_PAY_NOT_CONFIGURED`。

## 6. 微信合单请求参数映射

| 微信字段 | 来源 |
| --- | --- |
| `combine_appid` | `WECHAT_PAY_SERVICE_APP_ID` |
| `combine_mchid` | `WECHAT_PAY_SERVICE_MCH_ID` |
| `combine_out_trade_no` | `order_main_info.combine_out_trade_no` |
| `notify_url` | `WECHAT_PAY_NOTIFY_URL` |
| `combine_payer_info.openid` | C端请求用户 openid |
| `sub_orders[].mchid` | `order_sub_info.sub_mchid` |
| `sub_orders[].out_trade_no` | `order_sub_info.wechat_out_trade_no` |
| `sub_orders[].amount.total_amount` | 子订单应付金额，单位分 |
| `sub_orders[].amount.currency` | `CNY` |
| `sub_orders[].description` | 门店子订单描述 |

## 7. 验证

本阶段完成后至少执行：

```powershell
python -m compileall -q backend-V2\app
cd backend-V2
python -c "from app.db.init_db import init_db; init_db(); print('init_db ok')"
```

手工联调：

1. 创建多门店订单。
2. 调 `/api/customer/v2/order/pay`。
3. 确认返回小程序支付参数。
4. 使用 mock callback 或微信沙箱/真实回调验证订单状态、库存、优惠券。
