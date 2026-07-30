# ops.routes.js V2 迁移映射

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
| --- | --- | --- | --- | --- |
| `GET /api/ops/wechat-open/security/status` | `status.enabled` | `state_kv.wechatOpenSecurity.enabled` | 暂不落库 | V2 返回未配置状态 |
| `GET /api/ops/permissions/policy` | `policy.version` | `state_kv.permissionPolicy.version` | `permission_policy_config.version` | 权限策略主表 |
| `GET /api/ops/permissions/policy` | `policy.rolloutPercent` | `state_kv.permissionPolicy.rolloutPercent` | `permission_policy_config.rollout_percent` | 直接映射 |
| `GET /api/ops/permissions/policy` | `policy.roles[]` | `state_kv.permissionPolicy.roles_json` | service 静态 DTO | 当前角色为 `admin/merchant` |
| `POST /api/ops/permissions/policy` | `version/rolloutPercent` | `state_kv.permissionPolicy` | `permission_policy_config` | 不再整包 JSON 存储 |
| `GET /api/ops/dashboard/overview` | `orders.total` | `orders` 聚合 | `order_main_info` 聚合 | service 层 DTO |
| `GET /api/ops/dashboard/overview` | `orders.paid` | `orders.status` 聚合 | `order_main_info.status` 聚合 | 直接聚合 |
| `GET /api/ops/dashboard/overview` | `afterSales.pending` | `after_sale_tickets.status` 聚合 | `after_sale_main_info.status` 聚合 | 直接聚合 |
| `GET /api/ops/dashboard/overview` | `inventory.lowStockSkuCount` | `warehouse_catalog_items.stock` 聚合 | `store_product_inventory.stock/reserved_stock` 聚合 | 低库存阈值暂为 5 |
| `GET /api/ops/config-center` | `permissionPolicy` | `state_kv.permissionPolicy` | `permission_policy_config` | 聚合 DTO |
| `GET /api/ops/config-center` | `riskPolicy` | `state_kv.riskPolicy` | `risk_policy_config` | 由 RiskService 返回 |
| `GET /api/ops/config-center` | `newUserGift` | `state_kv.newUserGift` | `marketing_new_user_gift_config` | 由 MarketingService 返回 |
| `POST /api/ops/config-center/risk-policy` | `riskPolicy.*` | `state_kv.riskPolicy` | `risk_policy_config` | 代理风控配置更新 |
| `POST /api/ops/config-center/new-user-gift` | `newUserGift.*` | `state_kv.newUserGift` | `marketing_new_user_gift_config` | 代理新人礼配置更新 |
| `POST /api/ops/config-center/permission-policy` | `permissionPolicy.*` | `state_kv.permissionPolicy` | `permission_policy_config` | 代理权限配置更新 |
| `GET /api/ops/order-state-machine` | `states[]` | `state_kv.orderStateMachine.states_json` | `order_state_machine_state` | 状态拆表 |
| `GET /api/ops/order-state-machine` | `transitions[]` | `state_kv.orderStateMachine.transitions_json` | `order_state_machine_transition` | 流转拆表 |
| `POST /api/ops/order-state-machine/preview` | `state/action` | service 计算 | `order_state_machine_transition` 查询 | 不落库 |
| `POST /api/ops/order-state-machine` | `states[]/transitions[]` | `state_kv.orderStateMachine` | `order_state_machine_state` + `order_state_machine_transition` | 覆盖同版本状态机 |
| `GET /api/ops/order-state-machine/alerts` | `alerts[]` | `orders` 聚合 | `order_main_info` 聚合 | 当前检测超时未支付订单 |
| `GET /api/ops/metrics/summary` | `metrics.productCount` | `products` 聚合 | `product_main_info` 聚合 | 直接聚合 |
| `GET /api/ops/metrics/summary` | `metrics.inventoryRowCount` | `warehouse_catalog_items` 聚合 | `store_product_inventory` 聚合 | 直接聚合 |
| `GET /api/ops/metrics/summary` | `metrics.orderCount` | `orders` 聚合 | `order_main_info` 聚合 | 直接聚合 |
| `GET /api/ops/metrics/summary` | `metrics.refundCount` | `refund_requests` 聚合 | `refund_info` 聚合 | 直接聚合 |

