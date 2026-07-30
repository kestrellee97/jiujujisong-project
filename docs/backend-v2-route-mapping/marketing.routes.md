# marketing.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/marketing.routes.js`

V2 实现：`backend-V2/app/modules/marketing/router.py`

说明：营销域从原来的 Map/JSON 状态拆成关系表。满减规则、AB 实验、AB 变体、AB 分配、曝光/转化、渠道事件、新人礼配置和领取记录分别落表。优惠券发放复用 `coupon_info` / `coupon_claim_info`，积分奖励复用 `member_profile_info` / `member_points_ledger`。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/marketing/full-reduction/rules` | `rules[].ruleId` | `fullReductionRules.ruleId` | `marketing_full_reduction_rule.rule_id` | 直接映射 |
| `GET /api/marketing/full-reduction/rules` | `rules[].name` | `fullReductionRules.name` | `marketing_full_reduction_rule.name` | 直接映射 |
| `GET /api/marketing/full-reduction/rules` | `rules[].status` | `fullReductionRules.status` | `marketing_full_reduction_rule.status` | `ACTIVE/INACTIVE` |
| `GET /api/marketing/full-reduction/rules` | `rules[].city` | `fullReductionRules.city` | `marketing_full_reduction_rule.city` | 作用城市 |
| `GET /api/marketing/full-reduction/rules` | `rules[].warehouseId/storeId` | `fullReductionRules.warehouseId` | `marketing_full_reduction_rule.store_id` | 业务语义为店铺 |
| `GET /api/marketing/full-reduction/rules` | `rules[].minSpendAmount` | `fullReductionRules.minSpendAmount` | `marketing_full_reduction_rule.min_spend_amount` | 直接映射 |
| `GET /api/marketing/full-reduction/rules` | `rules[].discountAmount` | `fullReductionRules.discountAmount` | `marketing_full_reduction_rule.discount_amount` | 直接映射 |
| `GET /api/marketing/full-reduction/rules` | `rules[].stackableWithCoupon` | `fullReductionRules.stackableWithCoupon` | `marketing_full_reduction_rule.stackable_with_coupon` | 直接映射 |
| `GET /api/marketing/full-reduction/rules` | `rules[].startAt/endAt` | `fullReductionRules.startAt/endAt` | `marketing_full_reduction_rule.start_at/end_at` | service 层转毫秒 |
| `GET /api/marketing/full-reduction/rules` | `rules[].activeNow` | service 计算 | service 计算 | 不落库 |
| `POST /api/ops/marketing/full-reduction/upsert` | `ruleId/name/status/city/warehouseId` | `fullReductionRules.*` | `marketing_full_reduction_rule.*` | 新增/修改满减 |
| `POST /api/ops/marketing/full-reduction/upsert` | `minSpendAmount/discountAmount/stackableWithCoupon/startAt/endAt` | `fullReductionRules.*` | `marketing_full_reduction_rule.*` | 参数校验后落库 |
| `GET /api/ops/marketing/ab/experiments` | `experiments[].experimentId` | `abExperiments.experimentId` | `marketing_ab_experiment.experiment_id` | 直接映射 |
| `GET /api/ops/marketing/ab/experiments` | `experiments[].name/status/startAt/endAt` | `abExperiments.*` | `marketing_ab_experiment.*` | 直接映射 |
| `GET /api/ops/marketing/ab/experiments` | `experiments[].variants[]` | `abExperiments.variants_json` | `marketing_ab_variant` | JSON 拆表 |
| `POST /api/ops/marketing/ab/upsert` | `experimentId/name/status/startAt/endAt` | `abExperiments.*` | `marketing_ab_experiment.*` | 新增/修改实验 |
| `POST /api/ops/marketing/ab/upsert` | `variants[].name/weight` | `abExperiments.variants_json` | `marketing_ab_variant.variant/weight` | JSON 拆表 |
| `POST /api/marketing/ab/assign` | `experimentId/stableSeed` | 请求体 | 请求体 | stableSeed 只参与分流 |
| `POST /api/marketing/ab/assign` | `assignment.userId` | `abAssignments.userId` | `marketing_ab_assignment.user_id` | 用户由 header 解析 |
| `POST /api/marketing/ab/assign` | `assignment.variant` | `abAssignments.variant` | `marketing_ab_assignment.variant` | 哈希分流 |
| `POST /api/marketing/ab/assign` | `exposure` | `abExposureEventIndex` | `marketing_ab_exposure_event` | 记录曝光事件 |
| `GET /api/ops/marketing/ab/report` | `rows[].day` | `abExperimentStats.day` | `marketing_ab_exposure_event.exposed_at` / `marketing_ab_conversion_event.converted_at` | service 聚合 |
| `GET /api/ops/marketing/ab/report` | `rows[].experimentId/variant` | `abExperimentStats.*` | `marketing_ab_*_event.experiment_id/variant` | service 聚合 |
| `GET /api/ops/marketing/ab/report` | `exposureCount/exposureUserCount` | `abExperimentStats` | `marketing_ab_exposure_event` | 事件表聚合 |
| `GET /api/ops/marketing/ab/report` | `conversionCount/conversionUserCount/conversionAmount` | `abExperimentStats` | `marketing_ab_conversion_event` | 事件表聚合 |
| `GET /api/ops/marketing/channel/report` | `rows[].day/channelCode` | `channelStats.day/channelCode` | `marketing_channel_event.occurred_at/channel_code` | 事件表聚合 |
| `GET /api/ops/marketing/channel/report` | `orderCreatedCount/orderPaidCount` | `channelStats` | `marketing_channel_event.event_type` | 事件表聚合 |
| `GET /api/ops/marketing/channel/report` | `orderCreatedAmount/orderPaidAmount` | `channelStats` | `marketing_channel_event.amount` | 事件表聚合 |
| `GET /api/marketing/new-user/gift/config` | `config.campaignId` | `newUserGiftConfigMap.default.campaignId` | `marketing_new_user_gift_config.campaign_id` | 直接映射 |
| `GET /api/marketing/new-user/gift/config` | `config.enabled` | `newUserGiftConfigMap.default.enabled` | `marketing_new_user_gift_config.enabled` | 直接映射 |
| `GET /api/marketing/new-user/gift/config` | `config.couponCode/couponName` | `newUserGiftConfigMap.default.*` | `marketing_new_user_gift_config.coupon_code/coupon_name` | 直接映射 |
| `GET /api/marketing/new-user/gift/config` | `config.discountAmount/minSpendAmount/validDays/pointsReward` | `newUserGiftConfigMap.default.*` | `marketing_new_user_gift_config.*` | 直接映射 |
| `POST /api/ops/marketing/new-user/gift/config` | `config.*` | `newUserGiftConfigMap.default` | `marketing_new_user_gift_config` | 新增/修改新人礼 |
| `POST /api/marketing/new-user/gift/claim` | `claim.claimId` | `newUserGiftClaims.claimId` | `marketing_new_user_gift_claim.claim_id` | 幂等领取 |
| `POST /api/marketing/new-user/gift/claim` | `claim.userId/campaignId/claimedAt` | `newUserGiftClaims.*` | `marketing_new_user_gift_claim.*` | 直接映射 |
| `POST /api/marketing/new-user/gift/claim` | `couponClaim` | `coupon claims` | `coupon_claim_info` | 复用优惠券领取表 |
| `POST /api/marketing/new-user/gift/claim` | `pointsLedger` | `memberPointsLedger` | `member_points_ledger` | 复用会员积分流水 |
