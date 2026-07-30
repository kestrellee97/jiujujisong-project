# dispatch.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/dispatch.routes.js`

V2 实现：`backend-V2/app/modules/dispatch/router.py`

说明：调度域使用订单主表承载履约状态，不再把配送状态塞到订单 JSON payload。骑手就是后台登录账号，接单后写入 `order_main_info.rider_account_id/rider_name`。骑手轨迹拆成 `dispatch_rider_location_log` 明细表。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/dispatch/capacity/status` | `warehouseId` | `warehouses.id` | `store_main_info.id` | 对外兼容 warehouseId，业务语义为店铺 |
| `GET /api/dispatch/capacity/status` | `capacity.activeOrderCount` | `orders.warehouse_id + orders.status` | `order_main_info.store_id + status` | 统计 `PAID/FULFILLING` |
| `GET /api/dispatch/capacity/status` | `capacity.status/etaMultiplier/tip` | service 计算 | service 计算 | 不落库 |
| `POST /api/dispatch/match` | `lat/lng` | 请求体 | 请求体 | 仅用于匹配 |
| `POST /api/dispatch/match` | `warehouse.id/name/city` | `warehouses.*` | `store_main_info.id/store_name/city` | 匹配可配送店铺 |
| `POST /api/dispatch/match` | `warehouse.distanceKm/etaMinutes/deliveryFee` | service 计算 | service 计算 | 不落库 |
| `GET /api/riders` | `riders[].riderId` | `riders.rider_id` fixture/表 | `admin_account.account_id` | 后台账号即骑手 |
| `GET /api/riders` | `riders[].riderName` | `riders.rider_name` | `admin_account.display_name/username` | 直接映射 |
| `GET /api/riders` | `riders[].active` | `riders.active` | `admin_account.status` | `ON` 表示可用 |
| `GET /api/riders` | `riders[].workload.activeOrderCount` | `orders.rider_id + status` | `order_main_info.rider_account_id + status` | 统计在途单 |
| `GET /api/dispatch/riders/workload` | `includeInactive` | 查询参数 | 查询参数 | 控制是否返回停用账号 |
| `GET /api/dispatch/board` | `orders[]` | `orders` + `orders.items_json` | `order_main_info` + `order_item_info` | 订单列表 DTO |
| `GET /api/dispatch/board` | `warehouseId/storeId` | `orders.warehouse_id` | `order_main_info.store_id` | 按店铺筛选 |
| `GET /api/dispatch/board` | `mine` | `orders.rider_id` | `order_main_info.rider_account_id` | 查看当前账号已接单 |
| `GET /api/dispatch/board` | `pendingOnly` | `orders.status/dispatchStatus` | `order_main_info.status/dispatch_status` | 待接单筛选 |
| `GET /api/dispatch/board` | `order.items[]` | `orders.items_json` | `order_item_info` | JSON 拆表 |
| `GET /api/dispatch/board` | `order.route` | service 计算 | service 计算 | 根据店铺和收货坐标估算路线 |
| `POST /api/dispatch/accept` | `orderId` | `orders.order_id` | `order_main_info.order_id` | 接单 |
| `POST /api/dispatch/accept` | `riderId/riderName` | 当前后台 session | `order_main_info.rider_account_id/rider_name` | 不再让前端选择骑手 |
| `POST /api/dispatch/accept` | `dispatchStatus` | `orders.dispatch_status` | `order_main_info.dispatch_status` | 写 `ACCEPTED` |
| `POST /api/dispatch/accept` | `deliveryStage` | `orders.delivery_stage` | `order_main_info.delivery_status` | 写 `PICKING` |
| `POST /api/dispatch/reassign` | `orderId` | `orders.order_id` | `order_main_info.order_id` | 改派 |
| `POST /api/dispatch/reassign` | `riderId/riderName` | `orders.rider_id/rider_name` | `order_main_info.rider_account_id/rider_name` | 管理员/商家改派 |
| `POST /api/dispatch/timeout/reassign/run` | `timeoutMinutes/limit/dryRun` | 请求体 | 请求体 | 手动超时改派批处理 |
| `POST /api/dispatch/timeout/reassign/run` | `summary.items[]` | service 临时结果 | service 临时结果 | 不落库 |
| `POST /api/dispatch/stage` | `orderId` | `orders.order_id` | `order_main_info.order_id` | 推进配送阶段 |
| `POST /api/dispatch/stage` | `deliveryStage` | `orders.delivery_stage` | `order_main_info.delivery_status` | `PICKING/DELIVERING/DELIVERED` |
| `POST /api/dispatch/stage` | `status` | `orders.status` | `order_main_info.status` | 送达后置 `COMPLETED` |
| `POST /api/dispatch/rider/location` | `orderId` | `orders.order_id` | `dispatch_rider_location_log.order_id` | 上报定位 |
| `POST /api/dispatch/rider/location` | `lat/lng/speedKmh` | `orders.rider_track_json[]` | `dispatch_rider_location_log.lat/lng/speed_kmh` | JSON 轨迹拆表 |
| `GET /api/dispatch/track/:orderId` | `riderLastLocation` | `orders.rider_last_location_json` | `dispatch_rider_location_log` 最新一条 | service 层 DTO |
| `GET /api/dispatch/track/:orderId` | `riderTrack[]` | `orders.rider_track_json` | `dispatch_rider_location_log` | 按时间查询轨迹 |
