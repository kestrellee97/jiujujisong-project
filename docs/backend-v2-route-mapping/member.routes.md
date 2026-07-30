# member.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/member.routes.js`

V2 实现：`backend-V2/app/modules/member/router.py`

说明：会员档案和积分流水拆成 `member_profile_info` 与 `member_points_ledger`。优惠券领取和我的优惠券复用 `coupon_info`、`coupon_claim_info`。会员权益仍由 service 层根据积分等级规则计算 DTO，不将权益快照冗余存储。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/member/profile` | `profile.userId` | `members.userId` | `member_profile_info.user_id` | 直接映射 |
| `GET /api/member/profile` | `profile.level` | `members.level` | `member_profile_info.level` | 由积分计算后保存 |
| `GET /api/member/profile` | `profile.points` | `members.points` | `member_profile_info.points` | 当前积分余额 |
| `GET /api/member/profile` | `profile.totalEarnedPoints` | `members.totalEarnedPoints` | `member_profile_info.total_earned_points` | 累计获得积分 |
| `GET /api/member/profile` | `profile.totalSpentAmount` | `members.totalSpentAmount` | `member_profile_info.total_spent_amount` | 累计消费金额 |
| `GET /api/member/profile` | `profile.totalOrderCount` | `members.totalOrderCount` | `member_profile_info.total_order_count` | 累计完成订单 |
| `GET /api/member/profile` | `profile.lastOrderAt` | `members.lastOrderAt` | `member_profile_info.last_order_at` | service 层转毫秒 |
| `GET /api/member/profile` | `pointsLedger[].ledgerId` | `memberPointsLedger.ledgerId` | `member_points_ledger.ledger_id` | 直接映射 |
| `GET /api/member/profile` | `pointsLedger[].delta` | `memberPointsLedger.delta` | `member_points_ledger.delta` | 直接映射 |
| `GET /api/member/profile` | `pointsLedger[].balanceBefore/balanceAfter` | `memberPointsLedger.*` | `member_points_ledger.balance_before/balance_after` | 直接映射 |
| `GET /api/member/profile` | `pointsLedger[].reason/sourceType/sourceId/operator` | `memberPointsLedger.*` | `member_points_ledger.*` | 直接映射 |
| `GET /api/member/benefits` | `snapshot.profile` | `members` | `member_profile_info` | 档案直接映射 |
| `GET /api/member/benefits` | `snapshot.currentLevel` | `members.level` | `member_profile_info.level` | 直接映射 |
| `GET /api/member/benefits` | `snapshot.benefits` | service 等级规则 | service 等级规则 | 不落库 |
| `GET /api/member/benefits` | `snapshot.nextLevel` | service 等级规则 | service 等级规则 | 不落库 |
| `POST /api/member/coupon/claim` | `couponCode` | 请求体 | 请求体 | 参数校验 |
| `POST /api/member/coupon/claim` | `claim.userId/couponCode/status/claimedAt` | `coupon claims` | `coupon_claim_info` | 复用优惠券领取表 |
| `GET /api/member/coupons` | `coupons[]` | `coupon claims + coupons` | `coupon_claim_info` + `coupon_info` | 查询我的券 |
| `POST /api/ops/member/points/adjust` | `userId/delta/reason/sourceId` | 请求体 | 请求体 | ops/admin 手动调点 |
| `POST /api/ops/member/points/adjust` | `profile.points/level` | `members.points/level` | `member_profile_info.points/level` | 调点后更新 |
| `POST /api/ops/member/points/adjust` | `ledger.*` | `memberPointsLedger` | `member_points_ledger` | 记录积分流水 |
| `POST /api/ops/member/points/adjust` | `grantedCoupons[]` | exclusive grant side effect | `coupon_claim_info` | 等级专属券领取 |
