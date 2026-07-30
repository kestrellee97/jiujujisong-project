# 子订单履约派单升级落地方案

## 1. 目标

当前订单已经支持一个主订单拆成多个门店子订单，但 dispatch 履约仍按 `order_main_info` 流转。

本阶段目标：

- 派单看板按 `order_sub_info` 展示任务。
- 骑手接单、改派、配送阶段流转支持 `orderSubId`。
- 主订单状态由子订单状态汇总。
- 兼容旧接口：只传 `orderId` 时，单子订单订单仍能正常处理。
- 骑手位置轨迹支持 `order_sub_id`，避免多门店轨迹混淆。

## 2. 数据库升级

### 2.1 `order_sub_info`

已有字段继续使用：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |
| `order_id` | VARCHAR(64) | 主订单 ID |
| `store_id` | VARCHAR(64) | 门店 ID |
| `status` | VARCHAR(32) | 子订单状态 |
| `dispatch_status` | VARCHAR(32) | 接单状态 |
| `delivery_status` | VARCHAR(32) | 配送状态 |
| `rider_account_id` | VARCHAR(64) | 骑手账号 ID |
| `rider_name` | VARCHAR(128) | 骑手姓名 |

### 2.2 `dispatch_rider_location_log`

新增字段：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `order_sub_id` | VARCHAR(64) | 子订单 ID |

## 3. 接口升级

### 3.1 派单看板

`GET /api/dispatch/board`

响应从主订单列表升级为“子订单任务列表”。

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orders[].orderId` | string | 主订单 ID |
| `orders[].orderSubId` | string | 子订单 ID |
| `orders[].storeId` | string | 门店 ID |
| `orders[].status` | string | 子订单状态 |
| `orders[].dispatchStatus` | string | 子订单接单状态 |
| `orders[].deliveryStatus` | string | 子订单配送状态 |
| `orders[].items` | array | 该子订单下的商品 |

### 3.2 接单

`POST /api/dispatch/accept`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderSubId` | string | 子订单 ID，优先使用 |
| `orderId` | string | 兼容旧接口，单子订单时可用 |

### 3.3 改派

`POST /api/dispatch/reassign`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderSubId` | string | 子订单 ID |
| `orderId` | string | 兼容旧接口 |
| `riderId` | string | 新骑手 ID |
| `riderName` | string | 新骑手姓名 |

### 3.4 阶段流转

`POST /api/dispatch/stage`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderSubId` | string | 子订单 ID |
| `orderId` | string | 兼容旧接口 |
| `deliveryStage` | string | PICKING/DELIVERING/DELIVERED |

### 3.5 骑手位置

`POST /api/dispatch/rider/location`

请求 DTO：

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| `orderSubId` | string | 子订单 ID |
| `orderId` | string | 主订单 ID |
| `lat` | number | 纬度 |
| `lng` | number | 经度 |
| `speedKmh` | number | 速度 |

## 4. Service 逻辑

### 4.1 子订单任务查询

查询 `OrderSubInfo`，关联主订单和订单商品：

- 门店权限按 `order_sub_info.store_id` 校验。
- `pendingOnly=true` 查询 `status=PAID` 且 `dispatch_status` 为空或 WAITING_ACCEPT。
- `mine=true` 查询当前骑手的子订单。

### 4.2 子订单状态流转

子订单接单：

1. 子订单必须是 `PAID`。
2. 写入 `rider_account_id/rider_name`。
3. 子订单 `dispatch_status=ACCEPTED`。
4. 子订单 `delivery_status=PICKING`。
5. 子订单 `status=FULFILLING`。
6. 汇总主订单状态。

子订单送达：

1. 子订单 `delivery_status=DELIVERED`。
2. 子订单 `dispatch_status=DELIVERED`。
3. 子订单 `status=COMPLETED`。
4. 如果所有子订单完成，主订单 `status=COMPLETED`。
5. 如果部分完成，主订单保持 `FULFILLING`。

### 4.3 主订单汇总

| 子订单状态 | 主订单汇总 |
| --- | --- |
| 任一 FULFILLING | 主订单 FULFILLING |
| 全部 COMPLETED | 主订单 COMPLETED |
| 全部 CANCELLED | 主订单 CANCELLED |
| 仍有 PAID/WAITING_ACCEPT | 主订单 PAID 或 FULFILLING |

## 5. 验证

```powershell
python -m compileall -q backend-V2\app
cd backend-V2
python -c "from app.db.init_db import init_db; init_db(); print('init_db ok')"
```

手工验证：

1. 创建包含多个门店 SKU 的订单。
2. mock 支付成功。
3. `/api/dispatch/board` 返回多个 `orderSubId`。
4. 分别接单和配送。
5. 所有子订单完成后主订单完成。
