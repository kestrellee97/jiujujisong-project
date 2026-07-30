# risk.routes.js V2 迁移映射

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
| --- | --- | --- | --- | --- |
| `GET /api/ops/risk/policy` | `policy.version` | `state_kv.riskPolicy.version` | `risk_policy_config.version` | 配置主表 |
| `GET /api/ops/risk/policy` | `policy.enabled` | `state_kv.riskPolicy.enabled` | `risk_policy_config.enabled` | 直接映射 |
| `GET /api/ops/risk/policy` | `policy.requireRealName` | `state_kv.riskPolicy.requireRealName` | `risk_policy_config.require_real_name` | 驼峰转下划线 |
| `GET /api/ops/risk/policy` | `policy.whitelistBypass` | `state_kv.riskPolicy.whitelistBypass` | `risk_policy_config.whitelist_bypass` | 直接映射 |
| `GET /api/ops/risk/policy` | `policy.blockScoreThreshold` | `state_kv.riskPolicy.blockScoreThreshold` | `risk_policy_config.block_score_threshold` | 直接映射 |
| `GET /api/ops/risk/policy` | `policy.reviewScoreThreshold` | `state_kv.riskPolicy.reviewScoreThreshold` | `risk_policy_config.review_score_threshold` | 直接映射 |
| `GET /api/ops/risk/policy` | `policy.unknownDeviceScore` | `state_kv.riskPolicy.unknownDeviceScore` | `risk_policy_config.unknown_device_score` | 直接映射 |
| `POST /api/ops/risk/policy` | `version/enabled/...` | `state_kv.riskPolicy` | `risk_policy_config` | 不再整包 JSON 覆盖 |
| `GET /api/ops/risk/users` | `users[].userId` | `state_kv.riskUsers[].userId` | `risk_user_label.user_id` | 用户标签表 |
| `GET /api/ops/risk/users` | `users[].label` | `state_kv.riskUsers[].label` | `risk_user_label.label` | `BLACK/WHITE/NONE` |
| `GET /api/ops/risk/users` | `users[].reason` | `state_kv.riskUsers[].reason` | `risk_user_label.reason` | 直接映射 |
| `POST /api/ops/risk/user/upsert` | `userId/label/reason/operator` | `state_kv.riskUsers[]` | `risk_user_label` | `user_id` 唯一 |
| `GET /api/ops/risk/devices` | `devices[].deviceFingerprint` | `state_kv.riskDevices[].deviceFingerprint` | `risk_device_profile.device_fingerprint` | 设备风控表 |
| `GET /api/ops/risk/devices` | `devices[].score` | `state_kv.riskDevices[].score` | `risk_device_profile.score` | 直接映射 |
| `GET /api/ops/risk/devices` | `devices[].label` | `state_kv.riskDevices[].label` | `risk_device_profile.label` | 直接映射 |
| `POST /api/ops/risk/device/upsert` | `deviceFingerprint/score/label/reason/operator` | `state_kv.riskDevices[]` | `risk_device_profile` | `device_fingerprint` 唯一 |
| `GET /api/ops/compliance/city-policies` | `policies[].city` | `state_kv.cityPolicies[].city` | `city_compliance_policy.city` | 城市合规配置 |
| `GET /api/ops/compliance/city-policies` | `policies[].allowSale` | `state_kv.cityPolicies[].allowSale` | `city_compliance_policy.allow_sale` | 直接映射 |
| `GET /api/ops/compliance/city-policies` | `policies[].saleStartHour` | `state_kv.cityPolicies[].saleStartHour` | `city_compliance_policy.sale_start_hour` | 直接映射 |
| `GET /api/ops/compliance/city-policies` | `policies[].saleEndHour` | `state_kv.cityPolicies[].saleEndHour` | `city_compliance_policy.sale_end_hour` | 直接映射 |
| `POST /api/ops/compliance/city-policy/upsert` | `city/enabled/allowSale/minAge/...` | `state_kv.cityPolicies[]` | `city_compliance_policy` | `city` 主键 |
| `POST /api/risk/evaluate` | `evaluation.evaluationId` | `risk_evaluations.evaluation_id` | `risk_evaluation_log.evaluation_id` | 评估主表 |
| `POST /api/risk/evaluate` | `evaluation.allowed` | `risk_evaluations.allowed` | `risk_evaluation_log.allowed` | 直接映射 |
| `POST /api/risk/evaluate` | `evaluation.riskScore` | `risk_evaluations.risk_score` | `risk_evaluation_log.risk_score` | 直接映射 |
| `POST /api/risk/evaluate` | `evaluation.tags[]` | `risk_evaluations.tags_json` | `risk_evaluation_tag.tag` | JSON 拆为明细表 |
| `GET /api/ops/risk/evaluations` | `evaluations[]` | `risk_evaluations` | `risk_evaluation_log` + `risk_evaluation_tag` | 查询 DTO 聚合 |

