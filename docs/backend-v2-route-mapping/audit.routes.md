# audit.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/audit.routes.js`

V2 实现：`backend-V2/app/modules/audit/router.py`

说明：旧审计仓储使用 `audit_logs.payload_json` 保存整条日志。V2 拆为审计主表 `audit_log` 和审计明细表 `audit_log_detail`，固定检索字段进入主表，`before/after/meta` 这类非固定结构拆成明细行。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/ops/audit/logs` | `logs[].id` | `audit_logs.id` | `audit_log.id` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].at` | `audit_logs.at` | `audit_log.occurred_at` | 毫秒时间戳转 DateTime |
| `GET /api/ops/audit/logs` | `logs[].operator` | `audit_logs.operator` | `audit_log.operator` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].role` | `audit_logs.role` | `audit_log.role` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].action` | `audit_logs.action` | `audit_log.action` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].targetType` | `audit_logs.target_type` | `audit_log.target_type` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].targetId` | `audit_logs.target_id` | `audit_log.target_id` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].result` | `audit_logs.result` | `audit_log.result` | 直接映射 |
| `GET /api/ops/audit/logs` | `logs[].message` | `audit_logs.payload_json.message` | `audit_log.message` | 从 payload JSON 提升为主表字段 |
| `GET /api/ops/audit/logs` | `logs[].before` | `audit_logs.payload_json.before` | `audit_log_detail.detail_type=BEFORE` | JSON 拆明细 |
| `GET /api/ops/audit/logs` | `logs[].after` | `audit_logs.payload_json.after` | `audit_log_detail.detail_type=AFTER` | JSON 拆明细 |
| `GET /api/ops/audit/logs` | `logs[].meta` | `audit_logs.payload_json.meta` | `audit_log_detail.detail_type=META` | JSON 拆明细 |
| `GET /api/ops/audit/logs?action=` | `query.action` | `audit_logs.action` | `audit_log.action` | 查询条件直接映射 |
| `GET /api/ops/audit/logs?operator=` | `query.operator` | `audit_logs.operator` | `audit_log.operator` | 查询条件直接映射 |
| `GET /api/ops/audit/logs?result=` | `query.result` | `audit_logs.result` | `audit_log.result` | 查询条件直接映射 |
| `GET /api/ops/audit/logs?targetType=` | `query.targetType` | `audit_logs.target_type` | `audit_log.target_type` | 查询条件直接映射 |
| `GET /api/ops/audit/logs?targetId=` | `query.targetId` | `audit_logs.target_id` | `audit_log.target_id` | 查询条件直接映射 |
| `GET /api/ops/audit/logs?from=&to=` | `query.from/query.to` | `audit_logs.at` | `audit_log.occurred_at` | 毫秒时间戳转 DateTime 过滤 |
| `GET /api/ops/audit/logs?limit=` | `query.limit` | 内存/SQLite 查询截断 | SQL `LIMIT` | 最大 1000 |
