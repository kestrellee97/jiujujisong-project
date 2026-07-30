# payment.routes.js V2 迁移映射

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
| --- | --- | --- | --- | --- |
| `POST /api/payment/wechat/callback/mock` | `orderId` | `orders.id` | `order_main_info.order_id` | 订单主键 |
| `POST /api/payment/wechat/callback/mock` | `transactionId` | `payment_callbacks.transaction_id` | `payment_callback_info.transaction_id` | 幂等主键 |
| `POST /api/payment/wechat/callback/mock` | `payment.channel` | `payment_callbacks.channel` | `payment_callback_info.channel` | 默认 `WECHAT_PAY` |
| `POST /api/payment/wechat/callback/mock` | `order.status` | `orders.status` | `order_main_info.status` | 支付成功改为 `PAID` |
| `POST /api/payment/wechat/callback/mock` | `order.paidAmount` | `orders.actual_paid_amount` | `order_main_info.paid_amount` | 实付款字段 |
| `POST /api/payment/wechat/callback/mock` | `items[].qty` | `orders.items_json[].quantity` | `order_item_info.quantity` | JSON 拆明细表 |
| `POST /api/payment/wechat/callback/mock` | `inventory.reserved` | `warehouse_catalog_items.reserved_stock` | `store_product_inventory.reserved_stock` | 支付后释放锁定 |
| `POST /api/payment/wechat/callback/mock` | `inventory.stock` | `warehouse_catalog_items.stock` | `store_product_inventory.stock` | 支付后扣实库 |
| `POST /api/payment/wechat/callback` | `orderId/transactionId` | `orders` + `payment_callbacks` | `order_main_info` + `payment_callback_info` | V2 签名头先做存在性校验 |
| `POST /api/payment/wechat/callback/v3` | `wechatpay-* headers` | route raw header | 不落库 | V3 签名头存在性校验 |
| `POST /api/payment/wechat/refund/callback/mock` | `afterSaleId` | `after_sale_tickets.id` | `after_sale_main_info.after_sale_id` | 售后主键 |
| `POST /api/payment/wechat/refund/callback/mock` | `refundId` | `refund_requests.refund_id` | `refund_info.refund_id` | 退款主键 |
| `POST /api/payment/wechat/refund/callback/mock` | `success` | `refund_callbacks.success` | `refund_callback_info.success` | 回调幂等记录 |
| `POST /api/payment/wechat/refund/callback/mock` | `channelRefundNo` | `refund_callbacks.channel_refund_no` | `refund_callback_info.channel_refund_no` | 直接映射 |
| `POST /api/payment/wechat/refund/callback/mock` | `failReason` | `refund_callbacks.fail_reason` | `refund_callback_info.fail_reason` | 直接映射 |
| `POST /api/payment/wechat/refund/callback/mock` | `ticket.refundStatus` | `after_sale_tickets.refund_status` | `after_sale_main_info.refund_status` | 成功/失败回写 |
| `POST /api/payment/wechat/refund/callback/mock` | `progress[]` | `after_sale_tickets.progress_json` | `after_sale_progress_log` | 进度拆明细表 |
| `POST /api/payment/wechat/refund/callback` | `afterSaleId/refundId/success` | `after_sale_tickets` + `refund_callbacks` | `after_sale_main_info` + `refund_callback_info` | V2 签名头先做存在性校验 |
| `POST /api/payment/wechat/refund/callback/v3` | `wechatpay-* headers` | route raw header | 不落库 | V3 签名头存在性校验 |

