# coupon.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/coupon.routes.js`

V2 实现：`backend-V2/app/modules/coupon/router.py`

说明：旧优惠券使用 Map/JSON 持久化券、领取记录和使用记录。V2 拆成 `coupon_info`、`coupon_claim_info`、`coupon_usage_info`。本轮迁移 ops 券维护接口，用户领券/用券在后续 member/order 相关路由迁移时继续接入。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/ops/coupons` | `coupons[].couponCode` | `coupons.coupon_code` | `coupon_info.coupon_code` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].name` | `coupons.name` | `coupon_info.name` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].status` | `coupons.status` | `coupon_info.status` | ACTIVE/INACTIVE |
| `GET /api/ops/coupons` | `coupons[].discountType` | `coupons.discount_type` | `coupon_info.discount_type` | 当前固定 FIXED |
| `GET /api/ops/coupons` | `coupons[].discountAmount` | `coupons.discount_amount` | `coupon_info.discount_amount` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].minSpendAmount` | `coupons.min_spend_amount` | `coupon_info.min_spend_amount` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].perUserLimit` | `coupons.per_user_limit` | `coupon_info.per_user_limit` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].claimRequired` | `coupons.claim_required` | `coupon_info.claim_required` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].totalLimit` | `coupons.total_limit` | `coupon_info.total_limit` | 直接映射 |
| `GET /api/ops/coupons` | `coupons[].usedCount` | `coupon_usages_by_order_id` 聚合 | `coupon_usage_info` 聚合 | service 层计算 |
| `GET /api/ops/coupons` | `coupons[].availableCount` | `totalLimit - usedCount` | `coupon_info.total_limit - coupon_usage_info` 聚合 | service 层计算 |
| `GET /api/ops/coupons` | `coupons[].validFrom/validTo` | `coupons.valid_from/valid_to` | `coupon_info.valid_from/valid_to` | DateTime 转毫秒时间戳返回 |
| `POST /api/ops/coupons/upsert` | `couponCode/name/status` | `coupons.*` | `coupon_info.coupon_code/name/status` | 直接映射 |
| `POST /api/ops/coupons/upsert` | `discountAmount/minSpendAmount` | `coupons.discount_amount/min_spend_amount` | `coupon_info.discount_amount/min_spend_amount` | 直接映射 |
| `POST /api/ops/coupons/upsert` | `perUserLimit/claimRequired/totalLimit` | `coupons.*` | `coupon_info.per_user_limit/claim_required/total_limit` | 直接映射 |
| `POST /api/ops/coupons/upsert` | `validFrom/validTo` | `coupons.valid_from/valid_to` | `coupon_info.valid_from/valid_to` | 毫秒时间戳转 DateTime |
| `POST /api/ops/coupons/upsert` | `remark` | `coupons.remark` | `coupon_info.remark` | 直接映射 |
| 后续领券接口 | `claim.userId/couponCode/status` | `coupon_claims_by_user_code` | `coupon_claim_info.user_id/coupon_code/status` | 本轮未迁，表已预留 |
| 后续用券接口 | `usage.orderId/couponCode/userId/status` | `coupon_usages_by_order_id` | `coupon_usage_info.*` | 本轮未迁，表已预留 |
