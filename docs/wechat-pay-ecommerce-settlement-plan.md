# 微信支付电商收付通结算方案

> 版本：v1
> 适用项目：`backend-V2`
> 场景：主体 A 为小程序平台与微信支付服务商；主体 B/C/D 为线下店铺主体，入驻成为微信支付电商收付通二级商户；用户在小程序一次支付可能购买多个店铺的 SKU；平台 A 对每笔子订单抽取 6% 交易服务费。

## 1. 结论

本项目应走微信支付“服务商 + 电商收付通 + 二级商户 + 合单支付 + 分账”的模型。

资金流不建议设计成“平台 A 先收款，再线下结算给 B/C/D”。推荐模型是：

1. B/C/D 通过电商收付通进件成为二级商户，获得 `sub_mchid`。
2. 用户一笔购物车订单按 SKU 所属店铺拆成多个子订单。
3. 后端调用微信支付合单下单接口，每个子订单带对应二级商户 `sub_mchid`。
4. 子订单开启分账标识，使资金进入对应二级商户账户的冻结资金。
5. 支付成功后，平台按每个子订单实付金额计算 6% 服务费。
6. 后端调用电商收付通分账接口，从对应二级商户订单资金中分账给平台 A。
7. 分账完成后解冻剩余 94% 给对应二级商户。

关于“分账比例在哪一步设置”：不是在二级商户进件时设置固定 6%。二级商户进件解决的是商户主体、收款账户、结算账户入驻。平台抽佣比例应保存在我们自己的数据库中，例如门店结算配置 `platform_fee_rate=0.0600`；每次支付成功后，由后端按子订单金额计算分账金额，并在请求分账接口时传入 `receivers[].amount`。微信侧只校验分账接收方、权限、可分金额和分账比例上限。

## 2. 微信支付能力映射

### 2.1 二级商户进件

主体 B/C/D 作为门店主体，通过电商收付通二级商户进件接口入驻。进件成功后，微信支付返回二级商户号，后续支付和分账都以这个 `sub_mchid` 为资金归属标识。

对应能力：

| 能力 | 微信接口 | 项目用途 |
|---|---|---|
| 二级商户进件 | `POST /v3/ecommerce/applyments/` | 创建 B/C/D 的微信支付二级商户 |
| 查询申请状态 | 电商收付通申请状态查询 | 同步审核状态、`sub_mchid` |
| 查询/修改结算账户 | 电商收付通结算账户接口 | 后台核验门店收款信息 |

### 2.2 合单支付

同一笔用户订单可能包含多个店铺 SKU，不能强行归到一个子商户。应使用合单支付：

```text
combine_order
  sub_order B：门店 B 的 SKU，总金额 60 元，sub_mchid=B
  sub_order C：门店 C 的 SKU，总金额 40 元，sub_mchid=C
```

用户只发起一次小程序支付，微信侧生成一个合单预支付单。回调成功后，后端按子订单逐个更新支付状态和库存。

### 2.3 分账与 6% 服务费

支付下单阶段需要让子订单进入可分账状态。支付成功后，后端按子订单金额计算平台服务费：

```text
子订单实付金额：100.00 元
平台服务费率：6%
平台服务费：6.00 元
二级商户剩余应得：94.00 元
```

分账接口中：

```json
{
  "sub_mchid": "门店二级商户号",
  "transaction_id": "微信订单号",
  "out_order_no": "平台分账单号",
  "receivers": [
    {
      "receiver_mchid": "平台A商户号",
      "amount": 600,
      "description": "平台交易服务费"
    }
  ],
  "finish": true
}
```

`finish=true` 表示本次分账后，剩余未分账资金解冻给出资二级商户。若需要等确认收货后再解冻，可以先 `finish=false`，确认履约完成后再调用完结分账接口。

### 2.4 退款

退款必须以子订单为粒度计算资金来源：

```text
子订单 100 元，已分账：
  平台服务费 6 元
  门店货款 94 元

全额退款：
  平台分账回退 6 元
  门店退款 94 元

部分退款 50 元，按比例退：
  平台分账回退 3 元
  门店退款 47 元
```

如果业务约定退款不退平台服务费，需要在售后规则、用户协议、商户协议中明确；技术方案默认按比例退平台服务费，风险更低。

## 3. 业务流程

### 3.1 门店入驻流程

```mermaid
sequenceDiagram
  participant Admin as 平台后台
  participant API as backend-V2
  participant WX as 微信支付电商收付通
  participant Store as 门店主体

  Admin->>API: 提交门店主体/法人/结算账户资料
  API->>API: 保存 merchant_applyment_info
  API->>WX: POST /v3/ecommerce/applyments/
  WX-->>API: 返回 applyment_id
  API-->>Admin: 返回申请单状态 APPLYING
  API->>WX: 定时/手动查询审核状态
  WX-->>API: 审核通过，返回 sub_mchid
  API->>API: 写入 merchant_settlement_account
  API-->>Admin: 门店可收款
```

### 3.2 合单支付流程

```mermaid
sequenceDiagram
  participant MP as 小程序
  participant API as backend-V2
  participant WX as 微信支付
  participant DB as MySQL

  MP->>API: POST /api/payment/ecommerce/combine-prepay
  API->>DB: 查询订单、商品、SKU所属门店、sub_mchid
  API->>API: 按 store_id 拆分 sub_orders
  API->>DB: 创建 combine_payment_info / sub_payment_info
  API->>WX: POST /v3/combine-transactions/jsapi
  WX-->>API: prepay_id
  API->>API: 生成小程序 wx.requestPayment 签名参数
  API-->>MP: payParams
  MP->>WX: wx.requestPayment
  WX-->>API: 支付结果回调
  API->>DB: 验签、幂等、更新支付单和订单状态
  API->>DB: 创建 profit_sharing_task
```

### 3.3 分账流程

```mermaid
sequenceDiagram
  participant Job as 分账任务
  participant API as backend-V2
  participant WX as 微信支付
  participant DB as MySQL

  Job->>API: 扫描待分账子支付单
  API->>DB: 读取 sub_mchid、transaction_id、amount
  API->>API: 计算 platform_fee_amount = round(amount * 6%)
  API->>WX: POST /v3/ecommerce/profitsharing/orders
  WX-->>API: 受理，返回微信分账单号
  API->>DB: 更新 sharing_status=PROCESSING
  Job->>WX: 查询分账结果
  WX-->>API: SUCCESS/FAILED
  API->>DB: 写入 settlement_ledger_info
```

## 4. 后端代码目录结构

建议在 `backend-V2/app/modules/payment` 中保留通用支付入口，同时新增电商收付通子模块；门店入驻相关独立放入 `merchant_settlement` 模块，避免支付模块过重。

```text
backend-V2/
  app/
    core/
      config.py
      wechatpay_config.py
    modules/
      merchant_settlement/
        __init__.py
        models.py
        schemas.py
        router.py
        service.py
        applyment_service.py
        settlement_account_service.py
      payment/
        __init__.py
        models.py
        router.py
        service.py
        ecommerce_models.py
        ecommerce_router.py
        ecommerce_service.py
        profitsharing_service.py
        refund_ecommerce_service.py
        notify_service.py
        ledger_service.py
      wechatpay/
        __init__.py
        client.py
        signer.py
        verifier.py
        certificates.py
        crypto.py
        schemas.py
    jobs/
      __init__.py
      profitsharing_retry_job.py
      payment_reconcile_job.py
      applyment_sync_job.py
```

### 4.1 `app/core/wechatpay_config.py`

职责：集中读取微信支付服务商、电商收付通、小程序和证书配置。

```python
class WechatPaySettings(BaseSettings):
    sp_mchid: str
    sp_appid: str
    mini_appid: str
    api_v3_key: str
    merchant_serial_no: str
    private_key_path: str
    platform_cert_path: str
    notify_base_url: str
    platform_receiver_mchid: str
    platform_fee_rate: Decimal = Decimal("0.0600")
```

### 4.2 `app/modules/wechatpay/client.py`

职责：封装微信支付 API v3 请求、签名、验签、错误处理。

```python
class WechatPayClient:
    def post(self, path: str, body: dict) -> dict:
        body_json = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
        timestamp = str(int(time.time()))
        nonce = random_nonce()
        signature = signer.sign("POST", path, timestamp, nonce, body_json)
        headers = build_authorization_headers(signature, timestamp, nonce)
        response = httpx.post(BASE_URL + path, content=body_json, headers=headers)
        return parse_wechat_response(response)

    def get(self, path: str, params: dict) -> dict:
        query = urlencode(params)
        signed_path = f"{path}?{query}" if query else path
        signature = signer.sign("GET", signed_path, timestamp, nonce, "")
        response = httpx.get(BASE_URL + signed_path, headers=headers)
        return parse_wechat_response(response)
```

### 4.3 `app/modules/wechatpay/signer.py`

职责：用服务商 API 证书私钥生成 API v3 请求签名和小程序调起支付签名。

```python
def sign_api_request(method: str, url_path: str, timestamp: str, nonce: str, body: str) -> str:
    message = f"{method}\n{url_path}\n{timestamp}\n{nonce}\n{body}\n"
    return rsa_sha256_sign(private_key, message)

def sign_weapp_pay(appid: str, timestamp: str, nonce: str, package: str) -> str:
    message = f"{appid}\n{timestamp}\n{nonce}\n{package}\n"
    return rsa_sha256_sign(private_key, message)
```

### 4.4 `app/modules/wechatpay/verifier.py`

职责：验签微信支付回调请求。

```python
def verify_notify(headers: dict, raw_body: bytes) -> None:
    serial = headers["Wechatpay-Serial"]
    timestamp = headers["Wechatpay-Timestamp"]
    nonce = headers["Wechatpay-Nonce"]
    signature = headers["Wechatpay-Signature"]
    platform_cert = certificates.get(serial)
    message = f"{timestamp}\n{nonce}\n{raw_body.decode('utf-8')}\n"
    if not rsa_sha256_verify(platform_cert.public_key(), message, signature):
        raise PermissionError("WECHATPAY_SIGNATURE_INVALID")
```

### 4.5 `app/modules/wechatpay/crypto.py`

职责：解密微信支付回调中的 `resource`。

```python
def decrypt_resource(resource: dict) -> dict:
    ciphertext = resource["ciphertext"]
    nonce = resource["nonce"]
    aad = resource.get("associated_data", "")
    plaintext = aes_256_gcm_decrypt(api_v3_key, nonce, ciphertext, aad)
    return json.loads(plaintext)
```

### 4.6 `app/modules/merchant_settlement/models.py`

职责：门店主体、进件申请、结算账户、分账接收方配置。

```python
class MerchantSettlementAccount(Base):
    __tablename__ = "merchant_settlement_account"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    store_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    sub_mchid: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    platform_fee_rate: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
```

### 4.7 `app/modules/merchant_settlement/applyment_service.py`

职责：提交二级商户进件、查询申请状态、落库 `sub_mchid`。

```python
def submit_applyment(store_id: str, payload: dict) -> dict:
    out_request_no = generate_applyment_no(store_id)
    wx_body = build_applyment_body(out_request_no, payload)
    save_applyment(out_request_no, store_id, wx_body)
    wx_resp = wechatpay.post("/v3/ecommerce/applyments/", wx_body)
    mark_applyment_submitted(out_request_no, wx_resp)
    return {"applymentId": wx_resp["applyment_id"], "outRequestNo": out_request_no}

def sync_applyment_status(out_request_no: str) -> dict:
    wx_resp = wechatpay.get("/v3/ecommerce/applyments/out-request-no/{out_request_no}", {})
    update_applyment_status(wx_resp)
    if wx_resp["status"] == "FINISH":
        upsert_settlement_account(store_id, wx_resp["sub_mchid"])
    return wx_resp
```

### 4.8 `app/modules/payment/ecommerce_service.py`

职责：合单预支付、子订单拆分、生成小程序支付参数。

```python
def create_combine_prepay(order_id: str, payer_openid: str, client_ip: str) -> dict:
    order = load_order_with_items(order_id)
    assert_order_payable(order)

    groups = group_items_by_store(order.items)
    sub_orders = []
    for store_id, items in groups.items():
        account = get_settlement_account(store_id)
        amount = calc_items_payable_amount(items)
        sub_payment = create_sub_payment(order, store_id, account.sub_mchid, amount)
        sub_orders.append({
            "mchid": settings.sp_mchid,
            "sub_mchid": account.sub_mchid,
            "out_trade_no": sub_payment.out_trade_no,
            "description": build_description(items),
            "attach": json.dumps({"orderId": order.order_id, "storeId": store_id}),
            "amount": {"total_amount": amount, "currency": "CNY"},
            "profit_sharing": True,
        })

    combine = create_combine_payment(order, sub_orders)
    wx_body = {
        "combine_appid": settings.mini_appid,
        "combine_mchid": settings.sp_mchid,
        "combine_out_trade_no": combine.combine_out_trade_no,
        "combine_payer_info": {"openid": payer_openid},
        "sub_orders": sub_orders,
        "notify_url": settings.notify_base_url + "/api/payment/wechat/ecommerce/notify",
    }
    wx_resp = wechatpay.post("/v3/combine-transactions/jsapi", wx_body)
    combine.prepay_id = wx_resp["prepay_id"]
    return build_weapp_pay_params(wx_resp["prepay_id"])
```

### 4.9 `app/modules/payment/notify_service.py`

职责：支付回调验签、解密、幂等处理、订单状态推进。

```python
def handle_combine_payment_notify(headers: dict, raw_body: bytes) -> dict:
    verifier.verify_notify(headers, raw_body)
    event = json.loads(raw_body)
    resource = crypto.decrypt_resource(event["resource"])

    combine_out_trade_no = resource["combine_out_trade_no"]
    combine = lock_combine_payment(combine_out_trade_no)
    if combine.status == "SUCCESS":
        return {"code": "SUCCESS", "message": "成功"}

    assert_amount_matches(resource, combine)
    for wx_sub_order in resource["sub_orders"]:
        sub_payment = lock_sub_payment(wx_sub_order["out_trade_no"])
        sub_payment.transaction_id = wx_sub_order["transaction_id"]
        sub_payment.status = "SUCCESS"
        create_profitsharing_task(sub_payment)

    mark_order_paid(combine.order_id)
    release_inventory_reservation(combine.order_id)
    return {"code": "SUCCESS", "message": "成功"}
```

### 4.10 `app/modules/payment/profitsharing_service.py`

职责：添加平台 A 为分账接收方、请求分账、查询分账、完结分账、失败重试。

```python
def ensure_platform_receiver_registered() -> None:
    if local_receiver.status == "ACTIVE":
        return
    body = {
        "type": "MERCHANT_ID",
        "account": settings.platform_receiver_mchid,
        "name": settings.platform_receiver_name,
        "relation_type": "SERVICE_PROVIDER",
    }
    wechatpay.post("/v3/ecommerce/profitsharing/receivers/add", body)
    mark_receiver_active()

def request_platform_fee_sharing(sub_payment_id: str) -> dict:
    sub_payment = lock_sub_payment(sub_payment_id)
    if sub_payment.sharing_status in {"PROCESSING", "SUCCESS"}:
        return current_status(sub_payment)

    fee_amount = calc_platform_fee(sub_payment.amount_total, sub_payment.platform_fee_rate)
    if fee_amount <= 0:
        return finish_profitsharing(sub_payment)

    body = {
        "sub_mchid": sub_payment.sub_mchid,
        "transaction_id": sub_payment.transaction_id,
        "out_order_no": generate_profitsharing_no(sub_payment),
        "receivers": [{
            "receiver_mchid": settings.platform_receiver_mchid,
            "amount": fee_amount,
            "description": "平台交易服务费",
        }],
        "finish": True,
    }
    wx_resp = wechatpay.post("/v3/ecommerce/profitsharing/orders", body)
    mark_profitsharing_processing(sub_payment, wx_resp)
    return wx_resp

def query_profitsharing(out_order_no: str, sub_mchid: str, transaction_id: str) -> dict:
    wx_resp = wechatpay.get("/v3/ecommerce/profitsharing/orders", {
        "sub_mchid": sub_mchid,
        "transaction_id": transaction_id,
        "out_order_no": out_order_no,
    })
    update_profitsharing_status(wx_resp)
    return wx_resp
```

### 4.11 `app/modules/payment/refund_ecommerce_service.py`

职责：按子订单、子商户、已分账金额处理退款和分账回退。

```python
def create_refund(after_sale_id: str) -> dict:
    ticket = load_after_sale(after_sale_id)
    refund_plan = build_refund_plan(ticket)

    for line in refund_plan.lines:
        if line.platform_fee_refund_amount > 0:
            request_profitsharing_return(line)

        wx_body = {
            "sub_mchid": line.sub_mchid,
            "transaction_id": line.transaction_id,
            "out_refund_no": line.out_refund_no,
            "amount": {
                "refund": line.merchant_refund_amount + line.platform_fee_refund_amount,
                "total": line.original_sub_order_amount,
                "currency": "CNY",
            },
            "notify_url": settings.notify_base_url + "/api/payment/wechat/ecommerce/refund-notify",
        }
        wechatpay.post("/v3/ecommerce/refunds/apply", wx_body)
```

### 4.12 `app/jobs/profitsharing_retry_job.py`

职责：异步分账任务重试和结果查询。

```python
def run_once(limit: int = 50) -> None:
    tasks = load_due_profitsharing_tasks(limit)
    for task in tasks:
        try:
            if task.status == "PENDING":
                profitsharing_service.request_platform_fee_sharing(task.sub_payment_id)
            elif task.status == "PROCESSING":
                profitsharing_service.query_profitsharing(task.out_order_no, task.sub_mchid, task.transaction_id)
        except WechatPayRetryableError as exc:
            mark_retry(task, exc)
        except Exception as exc:
            mark_failed(task, exc)
```

## 5. 数据库设计

金额字段统一使用“分”为单位的整数 `BIGINT`，避免浮点误差。费率使用 `DECIMAL(8,4)`，`0.0600` 表示 6%。

### 5.1 `merchant_applyment_info`

二级商户进件申请表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `applyment_id` | `VARCHAR(64) PRIMARY KEY` | 本地进件申请 ID |
| `store_id` | `VARCHAR(64) NOT NULL` | 关联门店 ID |
| `out_request_no` | `VARCHAR(124) NOT NULL UNIQUE` | 服务商自定义业务申请编号 |
| `wechat_applyment_id` | `VARCHAR(64) NOT NULL DEFAULT ''` | 微信支付申请单号 |
| `organization_type` | `VARCHAR(16) NOT NULL` | 主体类型 |
| `merchant_subject_name` | `VARCHAR(255) NOT NULL` | 门店主体名称 |
| `legal_person_name` | `VARCHAR(128) NOT NULL DEFAULT ''` | 法人/经营者姓名 |
| `contact_name` | `VARCHAR(128) NOT NULL DEFAULT ''` | 超级管理员/联系人姓名 |
| `contact_mobile` | `VARCHAR(64) NOT NULL DEFAULT ''` | 联系人手机号，加密或脱敏保存 |
| `settlement_bank_name` | `VARCHAR(128) NOT NULL DEFAULT ''` | 结算银行名称 |
| `settlement_account_masked` | `VARCHAR(128) NOT NULL DEFAULT ''` | 脱敏后的结算账号 |
| `sub_mchid` | `VARCHAR(32) NOT NULL DEFAULT ''` | 审核通过后生成的二级商户号 |
| `applyment_status` | `VARCHAR(32) NOT NULL` | 申请状态：DRAFT/APPLYING/AUDITING/FINISH/REJECTED/CANCELED |
| `reject_reason` | `TEXT NULL` | 驳回原因 |
| `request_payload_json` | `JSON NULL` | 提交给微信的请求摘要，敏感字段不明文保存 |
| `response_payload_json` | `JSON NULL` | 微信返回数据 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.2 `merchant_settlement_account`

门店结算账户表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `id` | `VARCHAR(64) PRIMARY KEY` | 结算账户配置 ID |
| `store_id` | `VARCHAR(64) NOT NULL UNIQUE` | 门店 ID |
| `sub_mchid` | `VARCHAR(32) NOT NULL UNIQUE` | 微信支付二级商户号 |
| `merchant_subject_name` | `VARCHAR(255) NOT NULL` | 二级商户主体名称 |
| `settlement_status` | `VARCHAR(32) NOT NULL` | 结算状态：ACTIVE/PENDING/DISABLED |
| `profit_sharing_enabled` | `BOOLEAN NOT NULL DEFAULT TRUE` | 是否允许分账 |
| `platform_fee_rate` | `DECIMAL(8,4) NOT NULL DEFAULT 0.0600` | 平台服务费率 |
| `settlement_cycle` | `VARCHAR(32) NOT NULL DEFAULT 'AFTER_PAID'` | 分账时机：AFTER_PAID/AFTER_DELIVERED/AFTER_COMPLETED |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.3 `profitsharing_receiver_info`

分账接收方表，平台 A 也作为接收方记录。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `receiver_id` | `VARCHAR(64) PRIMARY KEY` | 本地接收方 ID |
| `receiver_type` | `VARCHAR(32) NOT NULL` | 接收方类型：MERCHANT_ID |
| `receiver_mchid` | `VARCHAR(32) NOT NULL UNIQUE` | 接收方商户号，平台 A 商户号 |
| `receiver_name` | `VARCHAR(255) NOT NULL` | 接收方主体名称 |
| `relation_type` | `VARCHAR(32) NOT NULL` | 与二级商户关系：SERVICE_PROVIDER/OTHERS 等 |
| `wechat_status` | `VARCHAR(32) NOT NULL` | 微信侧添加状态：PENDING/ACTIVE/FAILED |
| `last_error_code` | `VARCHAR(64) NOT NULL DEFAULT ''` | 最近错误码 |
| `last_error_message` | `VARCHAR(255) NOT NULL DEFAULT ''` | 最近错误信息 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.4 `combine_payment_info`

合单支付主表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `combine_payment_id` | `VARCHAR(64) PRIMARY KEY` | 本地合单支付 ID |
| `order_id` | `VARCHAR(64) NOT NULL` | 平台订单 ID |
| `combine_out_trade_no` | `VARCHAR(64) NOT NULL UNIQUE` | 合单商户订单号 |
| `combine_mchid` | `VARCHAR(32) NOT NULL` | 服务商/合单商户号 |
| `combine_appid` | `VARCHAR(64) NOT NULL` | 小程序 AppID |
| `payer_openid` | `VARCHAR(128) NOT NULL` | 用户 OpenID |
| `amount_total` | `BIGINT NOT NULL` | 合单总金额，单位分 |
| `currency` | `VARCHAR(16) NOT NULL DEFAULT 'CNY'` | 币种 |
| `prepay_id` | `VARCHAR(128) NOT NULL DEFAULT ''` | 微信预支付交易会话标识 |
| `payment_status` | `VARCHAR(32) NOT NULL` | 支付状态：INIT/PREPAY/SUCCESS/CLOSED/FAILED |
| `notify_event_id` | `VARCHAR(128) NOT NULL DEFAULT ''` | 最近支付回调事件 ID |
| `paid_at` | `DATETIME NULL` | 支付完成时间 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.5 `sub_payment_info`

合单支付子单表，一条记录对应一个门店子订单。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `sub_payment_id` | `VARCHAR(64) PRIMARY KEY` | 子支付单 ID |
| `combine_payment_id` | `VARCHAR(64) NOT NULL` | 关联合单支付 ID |
| `order_id` | `VARCHAR(64) NOT NULL` | 平台订单 ID |
| `store_id` | `VARCHAR(64) NOT NULL` | 门店 ID |
| `sub_mchid` | `VARCHAR(32) NOT NULL` | 出资二级商户号 |
| `out_trade_no` | `VARCHAR(64) NOT NULL UNIQUE` | 子单商户订单号 |
| `transaction_id` | `VARCHAR(64) NOT NULL DEFAULT ''` | 微信支付订单号 |
| `description` | `VARCHAR(127) NOT NULL` | 子单商品描述 |
| `amount_total` | `BIGINT NOT NULL` | 子单实付金额，单位分 |
| `platform_fee_rate` | `DECIMAL(8,4) NOT NULL` | 下单时锁定的平台服务费率 |
| `platform_fee_amount` | `BIGINT NOT NULL DEFAULT 0` | 平台服务费金额，单位分 |
| `merchant_receivable_amount` | `BIGINT NOT NULL DEFAULT 0` | 门店应得金额，单位分 |
| `profit_sharing` | `BOOLEAN NOT NULL DEFAULT TRUE` | 是否为分账订单 |
| `payment_status` | `VARCHAR(32) NOT NULL` | 支付状态：INIT/SUCCESS/CLOSED/FAILED |
| `sharing_status` | `VARCHAR(32) NOT NULL` | 分账状态：NONE/PENDING/PROCESSING/SUCCESS/FAILED/FINISHED |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.6 `sub_payment_item_info`

子支付单商品明细表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `id` | `BIGINT PRIMARY KEY AUTO_INCREMENT` | 自增 ID |
| `sub_payment_id` | `VARCHAR(64) NOT NULL` | 子支付单 ID |
| `order_item_id` | `VARCHAR(64) NOT NULL` | 订单商品行 ID |
| `sku_id` | `VARCHAR(64) NOT NULL` | SKU ID |
| `store_id` | `VARCHAR(64) NOT NULL` | SKU 所属门店 ID |
| `quantity` | `INT NOT NULL` | 数量 |
| `amount_total` | `BIGINT NOT NULL` | 该明细实付金额，单位分 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.7 `profitsharing_order_info`

分账单表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `sharing_id` | `VARCHAR(64) PRIMARY KEY` | 本地分账单 ID |
| `sub_payment_id` | `VARCHAR(64) NOT NULL` | 子支付单 ID |
| `order_id` | `VARCHAR(64) NOT NULL` | 平台订单 ID |
| `store_id` | `VARCHAR(64) NOT NULL` | 门店 ID |
| `sub_mchid` | `VARCHAR(32) NOT NULL` | 出资二级商户号 |
| `transaction_id` | `VARCHAR(64) NOT NULL` | 微信支付订单号 |
| `out_order_no` | `VARCHAR(64) NOT NULL UNIQUE` | 商户分账单号 |
| `wechat_order_id` | `VARCHAR(64) NOT NULL DEFAULT ''` | 微信分账单号 |
| `receiver_mchid` | `VARCHAR(32) NOT NULL` | 接收方商户号，平台 A |
| `sharing_amount` | `BIGINT NOT NULL` | 分账金额，单位分 |
| `finish` | `BOOLEAN NOT NULL DEFAULT TRUE` | 是否解冻剩余金额 |
| `sharing_status` | `VARCHAR(32) NOT NULL` | 分账状态：PENDING/ACCEPTED/PROCESSING/SUCCESS/FAILED |
| `fail_reason` | `VARCHAR(255) NOT NULL DEFAULT ''` | 失败原因 |
| `request_payload_json` | `JSON NULL` | 分账请求体 |
| `response_payload_json` | `JSON NULL` | 微信响应体 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.8 `settlement_ledger_info`

结算流水表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ledger_id` | `VARCHAR(64) PRIMARY KEY` | 结算流水 ID |
| `biz_type` | `VARCHAR(32) NOT NULL` | 业务类型：PAYMENT/PROFIT_SHARING/REFUND/SHARING_RETURN |
| `biz_id` | `VARCHAR(64) NOT NULL` | 业务单据 ID |
| `order_id` | `VARCHAR(64) NOT NULL` | 平台订单 ID |
| `sub_payment_id` | `VARCHAR(64) NOT NULL DEFAULT ''` | 子支付单 ID |
| `store_id` | `VARCHAR(64) NOT NULL DEFAULT ''` | 门店 ID |
| `sub_mchid` | `VARCHAR(32) NOT NULL DEFAULT ''` | 二级商户号 |
| `direction` | `VARCHAR(16) NOT NULL` | 方向：IN/OUT |
| `account_role` | `VARCHAR(32) NOT NULL` | 账户角色：PLATFORM/MERCHANT/USER |
| `amount` | `BIGINT NOT NULL` | 金额，单位分 |
| `currency` | `VARCHAR(16) NOT NULL DEFAULT 'CNY'` | 币种 |
| `status` | `VARCHAR(32) NOT NULL` | 状态：PENDING/SUCCESS/FAILED |
| `occurred_at` | `DATETIME NOT NULL` | 业务发生时间 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

### 5.9 `ecommerce_refund_plan_info`

退款资金计划表。

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `refund_plan_id` | `VARCHAR(64) PRIMARY KEY` | 退款计划 ID |
| `after_sale_id` | `VARCHAR(64) NOT NULL` | 售后单 ID |
| `order_id` | `VARCHAR(64) NOT NULL` | 平台订单 ID |
| `sub_payment_id` | `VARCHAR(64) NOT NULL` | 子支付单 ID |
| `store_id` | `VARCHAR(64) NOT NULL` | 门店 ID |
| `sub_mchid` | `VARCHAR(32) NOT NULL` | 二级商户号 |
| `refund_amount` | `BIGINT NOT NULL` | 用户退款总额，单位分 |
| `merchant_refund_amount` | `BIGINT NOT NULL` | 门店承担退款金额，单位分 |
| `platform_fee_return_amount` | `BIGINT NOT NULL` | 平台服务费回退金额，单位分 |
| `refund_status` | `VARCHAR(32) NOT NULL` | 退款状态 |
| `created_at` | `BIGINT NOT NULL` | ??????? Unix ??? |
| `updated_at` | `BIGINT NOT NULL` | ??????? Unix ??? |

## 6. 接口设计

### 6.1 提交二级商户进件

`POST /api/admin/merchant-settlement/applyments`

请求字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `storeId` | `String` | 门店 ID |
| `organizationType` | `String` | 主体类型 |
| `merchantSubjectName` | `String` | 门店主体名称 |
| `businessLicense` | `Object` | 营业执照信息 |
| `legalPerson` | `Object` | 法人/经营者信息 |
| `contact` | `Object` | 超级管理员/联系人信息 |
| `settlementAccount` | `Object` | 结算账户信息 |
| `qualifications` | `Array` | 行业资质材料 |

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `applymentId` | `String` | 本地申请 ID |
| `outRequestNo` | `String` | 业务申请编号 |
| `wechatApplymentId` | `String` | 微信申请单号 |
| `status` | `String` | 申请状态 |

### 6.2 查询二级商户进件状态

`GET /api/admin/merchant-settlement/applyments/{applymentId}`

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `applyment.applymentId` | `String` | 本地申请 ID |
| `applyment.storeId` | `String` | 门店 ID |
| `applyment.status` | `String` | 申请状态 |
| `applyment.subMchid` | `String` | 二级商户号 |
| `applyment.rejectReason` | `String` | 驳回原因 |

### 6.3 设置门店抽佣规则

`POST /api/admin/merchant-settlement/accounts/{storeId}/fee-rule`

请求字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `platformFeeRate` | `Number` | 平台服务费率，默认 0.06 |
| `settlementCycle` | `String` | 分账时机：AFTER_PAID/AFTER_DELIVERED/AFTER_COMPLETED |
| `profitSharingEnabled` | `Boolean` | 是否开启分账 |

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `account.storeId` | `String` | 门店 ID |
| `account.subMchid` | `String` | 二级商户号 |
| `account.platformFeeRate` | `Number` | 当前服务费率 |
| `account.settlementCycle` | `String` | 当前分账时机 |

### 6.4 创建合单预支付

`POST /api/payment/ecommerce/combine-prepay`

请求字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `orderId` | `String` | 平台订单 ID |
| `openid` | `String` | 用户小程序 OpenID |
| `clientIp` | `String` | 客户端 IP |

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `combinePaymentId` | `String` | 合单支付 ID |
| `combineOutTradeNo` | `String` | 合单商户订单号 |
| `payParams.appId` | `String` | 小程序 AppID |
| `payParams.timeStamp` | `String` | 时间戳 |
| `payParams.nonceStr` | `String` | 随机字符串 |
| `payParams.package` | `String` | `prepay_id=xxx` |
| `payParams.signType` | `String` | 签名类型 RSA |
| `payParams.paySign` | `String` | 小程序调起支付签名 |
| `subOrders` | `Array` | 子单列表 |
| `subOrders[].storeId` | `String` | 门店 ID |
| `subOrders[].subMchid` | `String` | 二级商户号 |
| `subOrders[].amountTotal` | `Number` | 子单金额，单位分 |
| `subOrders[].platformFeeAmount` | `Number` | 预计平台服务费，单位分 |

### 6.5 微信支付合单回调

`POST /api/payment/wechat/ecommerce/notify`

请求字段由微信支付回调决定，后端使用原始请求体和 `Wechatpay-*` 请求头验签。

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `code` | `String` | 微信要求的处理结果，成功为 SUCCESS |
| `message` | `String` | 处理说明 |

### 6.6 手动触发分账

`POST /api/admin/payment/ecommerce/sub-payments/{subPaymentId}/profitsharing`

请求字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `finish` | `Boolean` | 是否本次分账后解冻剩余资金 |
| `reason` | `String` | 操作原因 |

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `sharingId` | `String` | 本地分账单 ID |
| `outOrderNo` | `String` | 商户分账单号 |
| `wechatOrderId` | `String` | 微信分账单号 |
| `status` | `String` | 分账状态 |
| `sharingAmount` | `Number` | 分账金额，单位分 |

### 6.7 查询订单结算明细

`GET /api/admin/payment/ecommerce/orders/{orderId}/settlement`

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `orderId` | `String` | 平台订单 ID |
| `amountTotal` | `Number` | 订单总金额，单位分 |
| `platformFeeAmount` | `Number` | 平台服务费总额，单位分 |
| `merchantReceivableAmount` | `Number` | 门店应得总额，单位分 |
| `subPayments` | `Array` | 子支付单 |
| `subPayments[].storeId` | `String` | 门店 ID |
| `subPayments[].subMchid` | `String` | 二级商户号 |
| `subPayments[].amountTotal` | `Number` | 子单金额，单位分 |
| `subPayments[].platformFeeAmount` | `Number` | 平台服务费，单位分 |
| `subPayments[].merchantReceivableAmount` | `Number` | 门店应得金额，单位分 |
| `subPayments[].paymentStatus` | `String` | 支付状态 |
| `subPayments[].sharingStatus` | `String` | 分账状态 |

### 6.8 电商收付通退款申请

`POST /api/aftersale/ecommerce/refund/request`

请求字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `afterSaleId` | `String` | 售后单 ID |
| `refundAmount` | `Number` | 申请退款金额，单位分 |
| `reason` | `String` | 退款原因 |

响应字段：

| 字段名 | 字段类型 | 中文含义 |
|---|---|---|
| `ok` | `Boolean` | 是否成功 |
| `refundPlanId` | `String` | 退款计划 ID |
| `refundAmount` | `Number` | 用户退款总额，单位分 |
| `merchantRefundAmount` | `Number` | 门店承担金额，单位分 |
| `platformFeeReturnAmount` | `Number` | 平台服务费回退金额，单位分 |
| `status` | `String` | 退款状态 |

## 7. 关键计算规则

### 7.1 子单拆分

```python
def group_items_by_store(items):
    groups = defaultdict(list)
    for item in items:
        store_id = resolve_sku_store_id(item.sku_id)
        groups[store_id].append(item)
    return groups
```

### 7.2 平台服务费

默认使用四舍五入到分。为了避免多子单累计误差，以子单为计算粒度，不以整单总额统一计算。

```python
def calc_platform_fee(amount_cent: int, rate: Decimal) -> int:
    return int((Decimal(amount_cent) * rate).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
```

### 7.3 门店应得

```python
merchant_receivable_amount = sub_payment.amount_total - sub_payment.platform_fee_amount
```

### 7.4 退款分摊

```python
def calc_platform_fee_return(refund_cent: int, original_amount_cent: int, original_fee_cent: int) -> int:
    ratio = Decimal(refund_cent) / Decimal(original_amount_cent)
    return int((Decimal(original_fee_cent) * ratio).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
```

## 8. 状态机

### 8.1 支付状态

```text
INIT -> PREPAY -> SUCCESS
INIT -> PREPAY -> CLOSED
INIT -> PREPAY -> FAILED
```

### 8.2 分账状态

```text
NONE -> PENDING -> PROCESSING -> SUCCESS
PENDING -> FAILED
PROCESSING -> FAILED
SUCCESS -> RETURNING -> RETURNED
```

### 8.3 进件状态

```text
DRAFT -> APPLYING -> AUDITING -> FINISH
DRAFT -> APPLYING -> AUDITING -> REJECTED
REJECTED -> APPLYING
```

## 9. 配置项

在 `.env` 中新增：

```env
WECHATPAY_SP_MCH_ID=
WECHATPAY_SP_APP_ID=
WECHATPAY_MINI_APP_ID=
WECHATPAY_API_V3_KEY=
WECHATPAY_MERCHANT_SERIAL_NO=
WECHATPAY_PRIVATE_KEY_PATH=
WECHATPAY_PLATFORM_CERT_PATH=
WECHATPAY_NOTIFY_BASE_URL=
WECHATPAY_PLATFORM_RECEIVER_MCHID=
WECHATPAY_PLATFORM_RECEIVER_NAME=
WECHATPAY_PLATFORM_FEE_RATE=0.0600
WECHATPAY_ECOMMERCE_MOCK_ENABLED=false
```

## 10. 落地阶段

### 第一阶段：账务模型和本地 mock

1. 新增数据库表。
2. 后台录入门店 `sub_mchid`，先不接真实进件。
3. 合单预支付接口先 mock 返回小程序支付参数。
4. 支付回调 mock 后能生成子支付单、分账任务、结算流水。
5. 财务后台能按订单、门店、平台服务费查看结算明细。

### 第二阶段：接真实合单支付

1. 完成 API v3 签名、验签、资源解密。
2. 接 `POST /v3/combine-transactions/jsapi`。
3. 接真实支付回调。
4. 增加主动查询合单订单和关单能力。

### 第三阶段：接真实电商收付通

1. 接二级商户进件。
2. 接添加分账接收方。
3. 接请求分账、查询分账、完结分账。
4. 接退款和分账回退。
5. 接账单下载与对账任务。

## 11. 风险和注意事项

1. 合单支付如果平台收付通能力还未完全开通，只能先做本地 mock 或单子商户支付，不应上线多店铺真实收款。
2. 子订单必须有稳定唯一的 `out_trade_no`，合单主单必须有稳定唯一的 `combine_out_trade_no`。
3. 微信支付回调必须使用原始 body 验签，不能先 JSON 解析后再验签。
4. 回调必须幂等，同一通知可能重复发送。
5. 支付金额必须校验本地订单金额，防止假通知或错单。
6. 分账接收方需要先添加；平台 A 通常作为平台接收方，只需平台维度维护。
7. 分账失败要保留可重试任务，不能只靠同步接口返回判断最终成功。
8. 退款必须先确认该子订单是否已分账，已分账则需要分账回退或按微信退款规则处理。
9. 6% 抽佣比例要落库到子支付单，避免后续修改门店费率影响历史订单。
10. 证书私钥、API v3 密钥、平台证书不能提交到 Git，生产环境应走安全配置或密钥管理。

## 12. 参考资料

1. 微信支付商户文档中心：合单支付 JSAPI 场景，说明合单下单、支付回调、查询和关单流程。  
   https://pay.wechatpay.cn/doc/v3/merchant/4012164514
2. 微信支付电商收付通文档镜像：电商收付通能力概览，说明二级商户、合单支付、分账、退款、余额和提现能力。  
   https://wepay-docs.netlify.app/docs/ecommerce/
3. 微信支付电商收付通文档镜像：请求分账 API，说明 `sub_mchid`、`transaction_id`、`receivers`、`finish` 等字段。  
   https://wepay-docs.netlify.app/docs/ecommerce/profitsharing/orders_post/
4. 微信支付电商收付通文档镜像：添加分账接收方 API，说明平台维度维护接收方列表。  
   https://wepay-docs.netlify.app/docs/ecommerce/profitsharing/receivers_add/
5. 微信支付电商收付通文档镜像：二级商户进件 API，说明电商平台可帮助二级商户进件成为微信支付商户。  
   https://wepay-docs.netlify.app/docs/ecommerce/applyments/post/
