# health.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/health.routes.js`

V2 实现：`backend-V2/app/modules/health/router.py`

说明：健康检查接口主要返回运行环境和功能开关，不依赖业务 payload。V2 后端使用 MySQL，静态文件、微信支付、风控、营销等更细配置后续会随对应路由迁移继续补充。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /health` | `ok` | 常量 | 常量 | 服务可用标记 |
| `GET /health` | `service` | 常量 `wechat-liquor-backend` | `settings.app_name` | V2 返回 `jiujujisong-backend-v2` |
| `GET /health` | `realtime.wsPath` | 常量 `/ws` | 常量 `/ws` | 保留兼容 |
| `GET /health` | `storage.type` | `getStateStoreMeta()` | `settings.mysql_*` | V2 标识 MySQL |
| `GET /health` | `storage.host` | 文件存储元信息 | `settings.mysql_host` | 运行配置 |
| `GET /health` | `storage.database` | 文件存储元信息 | `settings.mysql_database` | 运行配置 |
| `GET /health` | `dispatch.riderMaxActiveOrders` | config constants | service 常量 | 后续可迁入配置表 |
| `GET /health` | `dispatch.waitingTimeoutMinutes` | config constants | service 常量 | 后续可迁入配置表 |
| `GET /health` | `dispatch.autoReassignIntervalSeconds` | config constants | service 常量 | 当前固定 60 |
| `GET /health` | `risk.config` | risk config | service 默认配置 | `risk.routes.js` 迁移时补齐 |
| `GET /health` | `marketing.newUserGift` | marketing config | service 默认配置 | `marketing.routes.js` 迁移时补齐 |
| `GET /health` | `refund.mode` | payment config | service 默认 `MOCK` | `payment.routes.js` 迁移时补齐 |
| `GET /health` | `wechatOpenApiSecurity.ready` | 微信 OpenAPI 配置检测 | service 默认 false | 微信支付/回调迁移时补齐 |
| `GET /health` | `wechatOpenApiSecurity.checks.*` | 微信 OpenAPI 配置检测 | service 默认检测结果 | 当前不落库 |
