# meta.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/meta.routes.js`

V2 实现：`backend-V2/app/modules/meta/router.py`

说明：权限快照是运行时 DTO，不是业务实体。V2 优先通过 `x-admin-token` 解析后台账号，再根据账号角色和授权店铺生成权限快照；没有后台 session 时按 header 中的 `x-role/x-operator` 返回匿名/兼容权限。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/meta/permissions` | `role` | `resolveActor(req).role` | `admin_account.role` 或 `x-role` | 后台 session 优先 |
| `GET /api/meta/permissions` | `operator` | `resolveActor(req).operator` | `admin_account.account_id` 或 `x-operator` | 后台 session 优先 |
| `GET /api/meta/permissions` | `permissions[]` | `permission-policy.service` 规则 | service 角色规则 | 不落库 |
| `GET /api/meta/permissions` | `scopes[]` | `permission-policy.service` 规则 | service 角色规则 | 不落库 |
| `GET /api/meta/permissions` | `warehouseIds[]` | admin 授权仓库 | `admin_account_store.store_id` | 对外兼容 warehouseIds |
| `GET /api/meta/permissions` | `storeIds[]` | admin 授权仓库 | `admin_account_store.store_id` | 业务语义为店铺 |
