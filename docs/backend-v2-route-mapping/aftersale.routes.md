# aftersale.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/aftersale.routes.js`

V2 实现：`backend-V2/app/modules/aftersale/router.py`

说明：售后模块在 V2 中拆成售后主表、售后商品明细、售后进度日志、退款记录、退款对账运行记录、售后 SLA 运行记录。旧表中的 JSON 明细不再作为存储结构，接口返回所需 DTO 由 service 层组装。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/aftersale/list` | `tickets[].afterSaleId` | `after_sale_tickets.after_sale_id` | `after_sale_main_info.after_sale_id` | 直接映射 |
| `GET /api/aftersale/list` | `tickets[].orderId` | `after_sale_tickets.order_id` | `after_sale_main_info.order_id` | 关联 `order_main_info` |
| `GET /api/aftersale/list` | `tickets[].applicant` | `after_sale_tickets.applicant` | `after_sale_main_info.applicant_user_id` | 直接映射 |
| `GET /api/aftersale/list` | `tickets[].status` | `after_sale_tickets.status` | `after_sale_main_info.status` | 直接映射 |
| `GET /api/aftersale/list` | `tickets[].refundStatus` | `after_sale_tickets.refund_status` | `after_sale_main_info.refund_status` | 直接映射 |
| `GET /api/aftersale/list` | `tickets[].items[]` | `after_sale_tickets.items_json` | `after_sale_item_info` | JSON 拆表 |
| `GET /api/aftersale/list` | `tickets[].progress[]` | `after_sale_tickets.timeline_json` | `after_sale_progress_log` | JSON 拆表 |
| `GET /api/aftersale/:afterSaleId` | `ticket.afterSaleId` | `after_sale_tickets.after_sale_id` | `after_sale_main_info.after_sale_id` | 直接映射 |
| `GET /api/aftersale/:afterSaleId` | `ticket.type/reason/description` | `after_sale_tickets.type/reason/description` | `after_sale_main_info.type/reason/description` | 直接映射 |
| `GET /api/aftersale/:afterSaleId` | `ticket.requestedAmount` | `after_sale_tickets.requested_amount` | `after_sale_main_info.requested_amount` | 直接映射 |
| `GET /api/aftersale/:afterSaleId` | `ticket.approvedAmount` | `after_sale_tickets.approved_amount` | `after_sale_main_info.approved_amount` | 直接映射 |
| `POST /api/aftersale/remind` | `afterSaleId` | `after_sale_tickets.after_sale_id` | `after_sale_main_info.after_sale_id` | 直接映射 |
| `POST /api/aftersale/remind` | `remark` | `after_sale_tickets.timeline_json[].remark` | `after_sale_progress_log.remark` | 进度日志拆表 |
| `POST /api/aftersale/remind` | `remindCount` | `after_sale_tickets.remind_count` | `after_sale_main_info.remind_count` | 直接映射 |
| `POST /api/aftersale/apply` | `orderId` | `orders.order_id` + `after_sale_tickets.order_id` | `order_main_info.order_id` + `after_sale_main_info.order_id` | 先校验订单 |
| `POST /api/aftersale/apply` | `type/reason/description` | `after_sale_tickets.type/reason/description` | `after_sale_main_info.type/reason/description` | 直接映射 |
| `POST /api/aftersale/apply` | `items[].skuId` | `orders.items_json[].skuId` | `order_item_info.sku_id` + `after_sale_item_info.sku_id` | JSON 拆表 |
| `POST /api/aftersale/apply` | `items[].qty` | `orders.items_json[].qty` | `order_item_info.quantity` + `after_sale_item_info.qty` | 按已完成售后数量校验 |
| `POST /api/aftersale/apply` | `requestedAmount` | `after_sale_tickets.requested_amount` 或前端传入 | `after_sale_item_info.line_amount` 汇总到 `after_sale_main_info.requested_amount` | 优先按订单实付单价计算 |
| `POST /api/aftersale/apply` | `actualUnitPaidAmount` | `orders.items_json[].actualUnitPaidAmount` | `order_item_info.paid_unit_price` | 用实付单价计算退款 |
| `POST /api/aftersale/review` | `afterSaleId` | `after_sale_tickets.after_sale_id` | `after_sale_main_info.after_sale_id` | 直接映射 |
| `POST /api/aftersale/review` | `decision` | `after_sale_tickets.status` | `after_sale_main_info.status` | APPROVE/REJECT 改状态 |
| `POST /api/aftersale/review` | `reviewer/remark` | `after_sale_tickets.reviewer/review_remark` | `after_sale_main_info.reviewer/review_remark` | 直接映射 |
| `POST /api/aftersale/review` | `approvedAmount` | `after_sale_tickets.approved_amount` | `after_sale_main_info.approved_amount` | 直接映射 |
| `POST /api/aftersale/review` | `timeline[]` | `after_sale_tickets.timeline_json` | `after_sale_progress_log` | 审核节点入日志 |
| `POST /api/aftersale/progress` | `afterSaleId/action/operator/remark` | `after_sale_tickets.timeline_json` | `after_sale_progress_log` | 每次推进记录节点 |
| `POST /api/aftersale/progress` | `refundStatus` | `after_sale_tickets.refund_status` | `after_sale_main_info.refund_status` | REFUND_DONE/FAILED 更新 |
| `POST /api/aftersale/progress` | `reverseStatus` | `after_sale_tickets.reverse_status` | `after_sale_main_info.reverse_status` | 退货节点更新 |
| `POST /api/aftersale/progress` | `resendStatus` | `after_sale_tickets.resend_status` | `after_sale_main_info.resend_status` | 换货/补发节点更新 |
| `POST /api/aftersale/progress` | `logisticsNo` | `after_sale_tickets.logistics_no` | `after_sale_main_info.logistics_no` | 直接映射 |
| `POST /api/aftersale/progress` | `reverseWaybillNo` | `after_sale_tickets.reverse_waybill_no` | `after_sale_main_info.reverse_waybill_no` | 直接映射 |
| `POST /api/aftersale/refund/request` | `afterSaleId` | `after_sale_tickets.after_sale_id` | `after_sale_main_info.after_sale_id` | 直接映射 |
| `POST /api/aftersale/refund/request` | `refundId` | `refund_records.refund_id` | `refund_info.refund_id` | 直接映射 |
| `POST /api/aftersale/refund/request` | `amount` | `after_sale_tickets.approved_amount/requested_amount` | `refund_info.amount` | 从售后单金额生成 |
| `POST /api/aftersale/refund/request` | `providerStatus/providerResponse` | `refund_records.provider_json` | `refund_info.provider_status/provider_message` | JSON 拆字段 |
| `POST /api/aftersale/refund/request` | `ticket.refundStatus` | `after_sale_tickets.refund_status` | `after_sale_main_info.refund_status` | 退款申请后为 PROCESSING |
| `POST /api/ops/refund/reconcile/run` | `limit/minAgeMs` | 无，运行参数 | 无固定表字段 | 参数用于扫描退款记录 |
| `POST /api/ops/refund/reconcile/run` | `runId/runAt/summary` | `refund_reconcile_runs.summary_json` | `refund_reconcile_run.run_id/run_at/scanned/completed/failed/processing/errors` | summary JSON 拆字段 |
| `GET /api/ops/refund/reconcile/report/daily` | `runs[].summary` | `refund_reconcile_runs.summary_json` | `refund_reconcile_run` 聚合字段 | 按日期汇总 |
| `POST /api/ops/aftersale/sla/run` | `limit` | 无，运行参数 | 无固定表字段 | 参数用于扫描售后单 |
| `POST /api/ops/aftersale/sla/run` | `runId/runAt/summary` | `after_sale_sla_runs.summary_json` | `after_sale_sla_run.run_id/run_at/scanned/overdue_review/overdue_processing/alerts_sent/alerts_skipped` | summary JSON 拆字段 |
| `GET /api/ops/aftersale/sla/report/daily` | `runs[].summary` | `after_sale_sla_runs.summary_json` | `after_sale_sla_run` 聚合字段 | 按日期汇总 |
