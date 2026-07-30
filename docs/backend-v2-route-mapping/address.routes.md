# address.routes.js V2 接口字段映射

说明：地址域已经迁到 `backend-V2/app/modules/address`。用户地址保存为规范关系表 `customer_address`；店铺配送范围保存为 `store_main_info` 和 `store_service_area_point`。逆解析地址只作为参考字段保存，前端展示和订单使用用户最终维护后的地址。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `POST /api/address/reverse` | `lat` | 请求体 `lat` | 不落库 | 直接请求腾讯地图或 fallback |
| `POST /api/address/reverse` | `lng` | 请求体 `lng` | 不落库 | 直接请求腾讯地图或 fallback |
| `POST /api/address/reverse` | `formattedAddress` | `reverseGeocode()` 返回值 | 不落库；保存地址时进入 `customer_address.reverse_address` | 逆解析地址只给用户参考 |
| `POST /api/address/reverse` | `addressComponent.city/district/street` | `reverseGeocode()` 返回值 | 不落库；保存地址时由前端提交到 `customer_address.city/district/detail` | 用户可继续完善地址 |
| `GET /api/address/list` | `addresses[].id` | `user_addresses.id` | `customer_address.id` | 直接映射 |
| `GET /api/address/list` | `addresses[].receiverName/name` | `user_addresses.receiver_name` | `customer_address.receiver_name` | 统一 DTO 输出 `receiverName` |
| `GET /api/address/list` | `addresses[].phone` | `user_addresses.phone` | `customer_address.phone` | 直接映射 |
| `GET /api/address/list` | `addresses[].city` | `user_addresses.city` | `customer_address.city` | 直接映射 |
| `GET /api/address/list` | `addresses[].district` | `user_addresses.district` | `customer_address.district` | 直接映射 |
| `GET /api/address/list` | `addresses[].title/addressTitle` | `user_addresses.title` | `customer_address.address_title` | 统一 DTO 输出 `title` |
| `GET /api/address/list` | `addresses[].detail` | `user_addresses.detail` | `customer_address.detail` | 用户最终完善地址 |
| `GET /api/address/list` | `addresses[].fullAddress` | `user_addresses.full_address` | `customer_address.full_address` | 展示给用户和管理端的完整地址 |
| `GET /api/address/list` | `addresses[].reverseAddress` | `user_addresses.reverse_address` | `customer_address.reverse_address` | 只作参考，不作为最终展示地址 |
| `GET /api/address/list` | `addresses[].lat` | `user_addresses.lat` | `customer_address.lat` | 直接映射 |
| `GET /api/address/list` | `addresses[].lng` | `user_addresses.lng` | `customer_address.lng` | 直接映射 |
| `GET /api/address/list` | `addresses[].isDefault` | `user_addresses.is_default` | `customer_address.is_default` | 直接映射 |
| `GET /api/address/list` | `addresses[].createdAt/updatedAt` | `user_addresses.created_at/updated_at` | `customer_address.created_at/updated_at` | service 层转毫秒时间戳 |
| `POST /api/address/upsert` | `id/addressId` | `user_addresses.id` | `customer_address.id` | 未传则生成 UUID |
| `POST /api/address/upsert` | `receiverName/name` | `user_addresses.receiver_name` | `customer_address.receiver_name` | 必填校验 |
| `POST /api/address/upsert` | `phone` | `user_addresses.phone` | `customer_address.phone` | 必填校验 |
| `POST /api/address/upsert` | `city` | `user_addresses.city` | `customer_address.city` | 直辖市展示逻辑由前端 DTO 消费侧处理 |
| `POST /api/address/upsert` | `district` | `user_addresses.district` | `customer_address.district` | 直接映射 |
| `POST /api/address/upsert` | `addressTitle/title` | `user_addresses.title` | `customer_address.address_title` | 地址标题 |
| `POST /api/address/upsert` | `detail` | `user_addresses.detail` | `customer_address.detail` | 必填，用户完善后的详细地址 |
| `POST /api/address/upsert` | `fullAddress` | `user_addresses.full_address` | `customer_address.full_address` | 未传时由 city + district + detail 拼接 |
| `POST /api/address/upsert` | `reverseAddress` | `user_addresses.reverse_address` | `customer_address.reverse_address` | 逆解析参考地址 |
| `POST /api/address/upsert` | `lat/lng` | `user_addresses.lat/lng` | `customer_address.lat/lng` | 必填，定位经纬度 |
| `POST /api/address/upsert` | `isDefault` | `user_addresses.is_default` | `customer_address.is_default` | 设为默认时清除同用户其他默认地址 |
| `POST /api/address/default` | `addressId/id` | `user_addresses.id` | `customer_address.id` | 按用户维度设置默认 |
| `POST /api/address/delete` | `addressId/id` | `user_addresses.id` | `customer_address.id` | 软删除，状态置 `DELETED` |
| `POST /api/address/check` | `lat/lng` | 请求体 `lat/lng` | `store_main_info.lat/lng/service_radius_km` | 匹配最近可配送店铺 |
| `POST /api/address/check` | `warehouse.id/name` | `warehouses.id/name` | `store_main_info.id/store_name` | 对外兼容字段名 `warehouse`，业务名称为店铺 |
| `POST /api/address/check` | `serviceAreaPolygon` | `warehouses.service_area_json` | `store_service_area_point` | JSON 多边形拆成点表 |
| `POST /api/address/check` | `distanceKm/etaMinutes/deliveryFee` | `buildDispatchDecision()` 计算值 | service 层计算 | 不落库 |
