# finance.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/finance.routes.js`

V2 实现：`backend-V2/app/modules/finance/router.py`

说明：当前 V2 先不单独建立冗余 ledger 表，而是在 service 层从订单实付款和退款记录生成财务流水 DTO。这样可以避免一笔支付/退款在订单表、退款表、账本表之间出现不一致。后续如果需要审计级不可变账本，可以在该 service 后面补 `finance_ledger_entry` 表。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/finance/ledger` | `entries[].ledgerId` | `finance_ledger_entries.ledger_id` | service 生成 `payment:{order_id}` / `refund:{refund_id}` | 动态账务 DTO |
| `GET /api/finance/ledger` | `entries[].eventKey` | `finance_ledger_entries.event_key` | service 生成 | 保持前端兼容 |
| `GET /api/finance/ledger` | `entries[].type` | `finance_ledger_entries.type` | `order_main_info` -> `PAYMENT_IN`；`refund_info` -> `REFUND_OUT` | 按业务来源生成 |
| `GET /api/finance/ledger` | `entries[].bizType` | `finance_ledger_entries.biz_type` | service 生成 `ORDER_PAYMENT/AFTERSALE_REFUND` | DTO 字段 |
| `GET /api/finance/ledger` | `entries[].bizId` | `finance_ledger_entries.biz_id` | `order_main_info.order_id` 或 `refund_info.after_sale_id/order_id` | 业务主键 |
| `GET /api/finance/ledger` | `entries[].orderId` | `finance_ledger_entries.order_id` | `order_main_info.order_id` / `refund_info.order_id` | 直接映射 |
| `GET /api/finance/ledger` | `entries[].afterSaleId` | `finance_ledger_entries.after_sale_id` | `refund_info.after_sale_id` | 退款流水映射 |
| `GET /api/finance/ledger` | `entries[].refundId` | `finance_ledger_entries.refund_id` | `refund_info.refund_id` | 退款流水映射 |
| `GET /api/finance/ledger` | `entries[].transactionId` | `finance_ledger_entries.transaction_id` | 暂用 `order_main_info.order_id` | 微信支付交易号接入后替换 |
| `GET /api/finance/ledger` | `entries[].channel` | `finance_ledger_entries.channel` | 支付默认 `WECHAT_PAY`；退款取 `refund_info.channel` | 直接或默认映射 |
| `GET /api/finance/ledger` | `entries[].amount` | `finance_ledger_entries.amount` | `order_main_info.paid_amount` / `refund_info.amount` | 实收/实退金额 |
| `GET /api/finance/ledger` | `entries[].currency` | `finance_ledger_entries.currency` | service 默认 `CNY` | 当前固定人民币 |
| `GET /api/finance/ledger` | `entries[].occurredAt` | `finance_ledger_entries.occurred_at` | `order_main_info.updated_at` / `refund_info.created_at` | service 层转毫秒 |
| `GET /api/finance/ledger` | `entries[].accountingEntries[]` | `finance_ledger_entries.accounting_entries_json` | service 生成 | JSON 不落库 |
| `GET /api/finance/ledger` | `from/to/type/channel/orderId/afterSaleId/refundId/limit` | 查询参数 | 查询参数 | service 层过滤 |
| `GET /api/finance/report/daily` | `date` | 查询参数 | 查询参数 | 按日汇总 |
| `GET /api/finance/report/daily` | `report.paymentCount/paymentAmount` | finance ledger 汇总 | `order_main_info.paid_amount` 汇总 | 动态计算 |
| `GET /api/finance/report/daily` | `report.refundCount/refundAmount` | finance ledger 汇总 | `refund_info.amount` 汇总 | 动态计算 |
| `GET /api/finance/report/daily` | `report.netInflowAmount` | finance ledger 汇总 | service 计算 | 支付减退款 |
| `GET /api/finance/report/daily` | `report.byChannel` | finance ledger 汇总 | service 计算 | 不落库 |
| `GET /api/finance/report/monthly` | `month` | 查询参数 | 查询参数 | 按月汇总 |
| `GET /api/finance/report/monthly` | `report.*` | finance ledger 汇总 | `order_main_info` + `refund_info` | 与日报同逻辑 |
