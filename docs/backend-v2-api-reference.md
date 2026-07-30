# 后端 V2 接口文档（逐接口展开版）

本文档根据 `backend-V2/app/modules/*/router.py` 当前路由生成。每个接口都独立列出 requestURL、requestBody/query/header、responseBody，并补充 service 计算字段逻辑。

约定：
- `requestBody / query / header` 表中 `query.xxx` 表示 URL query，`Header xxx` 表示请求头，`path.xxx` 表示路径参数。
- `responseBody` 的 `对应数据库字段 table.column` 写真实表字段；写 `service计算` 表示该字段由 service 层聚合、拼接、状态判断、金额计算或兼容字段生成。
- C 端商品展示是全局商品模式；下单/预留库存时再根据收货地址匹配最近且库存足够的店铺。

## C 端地址

### `POST /api/address/check`

requestURL:
`POST /api/address/check`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| lat | Number | 纬度 |
| lng | Number | 经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| serviceable | Boolean | 是否可配送 | service计算 | 存在覆盖坐标的营业店铺则 true |
| code | String | 不可配送原因码 | service计算 | 无匹配店铺返回 NO_MATCHING_STORE |
| message | String | 提示文案 | service计算 | 根据 code 生成 |
| warehouse.id | String | 匹配店铺 ID | store_main_info.id | 最近可配送店铺 |
| warehouse.name | String | 店铺名 | store_main_info.store_name | 直接映射 |
| warehouse.distanceKm | Number | 距离 km | store_main_info.lat/lng | haversine 公式计算 |
| warehouse.deliveryFee | Number | 配送费 | service计算 | 按距离阶梯计算 |
| warehouse.etaMinutes | Number | 预计送达 | service计算 | 按基础 ETA + 距离增量估算 |

### `POST /api/address/default`

requestURL:
`POST /api/address/default`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| addressId/id | String | 地址 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | len(addresses)，仅列表接口返回 |
| addresses[].id/address.id | String | 地址 ID | customer_address.id | 直接映射 |
| addresses[].receiverName/address.receiverName | String | 收件人 | customer_address.receiver_name | 直接映射 |
| addresses[].phone/address.phone | String | 手机号 | customer_address.phone | 直接映射 |
| addresses[].fullAddress/address.fullAddress | String | 最终展示地址 | customer_address.full_address | 优先用户保存地址；为空时 city+district+detail，直辖市避免重复城市名 |
| addresses[].lat/address.lat | Number | 纬度 | customer_address.lat | 直接映射 |
| addresses[].lng/address.lng | Number | 经度 | customer_address.lng | 直接映射 |
| deleted | Boolean | 是否删除成功 | customer_address.status | 删除接口置为 DELETED 后返回 |

### `POST /api/address/delete`

requestURL:
`POST /api/address/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| addressId/id | String | 地址 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | len(addresses)，仅列表接口返回 |
| addresses[].id/address.id | String | 地址 ID | customer_address.id | 直接映射 |
| addresses[].receiverName/address.receiverName | String | 收件人 | customer_address.receiver_name | 直接映射 |
| addresses[].phone/address.phone | String | 手机号 | customer_address.phone | 直接映射 |
| addresses[].fullAddress/address.fullAddress | String | 最终展示地址 | customer_address.full_address | 优先用户保存地址；为空时 city+district+detail，直辖市避免重复城市名 |
| addresses[].lat/address.lat | Number | 纬度 | customer_address.lat | 直接映射 |
| addresses[].lng/address.lng | Number | 经度 | customer_address.lng | 直接映射 |
| deleted | Boolean | 是否删除成功 | customer_address.status | 删除接口置为 DELETED 后返回 |

### `GET /api/address/list`

requestURL:
`GET /api/address/list`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | len(addresses)，仅列表接口返回 |
| addresses[].id/address.id | String | 地址 ID | customer_address.id | 直接映射 |
| addresses[].receiverName/address.receiverName | String | 收件人 | customer_address.receiver_name | 直接映射 |
| addresses[].phone/address.phone | String | 手机号 | customer_address.phone | 直接映射 |
| addresses[].fullAddress/address.fullAddress | String | 最终展示地址 | customer_address.full_address | 优先用户保存地址；为空时 city+district+detail，直辖市避免重复城市名 |
| addresses[].lat/address.lat | Number | 纬度 | customer_address.lat | 直接映射 |
| addresses[].lng/address.lng | Number | 经度 | customer_address.lng | 直接映射 |
| deleted | Boolean | 是否删除成功 | customer_address.status | 删除接口置为 DELETED 后返回 |

### `POST /api/address/reverse`

requestURL:
`POST /api/address/reverse`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| lat | Number | 纬度 |
| lng | Number | 经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 固定 true |
| provider | String | 逆解析提供方 | service计算 | 当前本地/mock 逆解析 |
| formattedAddress | String | 逆解析参考地址 | service计算 | 由坐标生成参考地址，仅供用户填写参考 |
| addressComponent.city | String | 城市 | service计算 | 从逆解析结果拆分 |
| addressComponent.district | String | 区县 | service计算 | 从逆解析结果拆分 |

### `POST /api/address/upsert`

requestURL:
`POST /api/address/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| id/addressId | String | 地址 ID；为空新增 |
| receiverName/name | String | 收件人 |
| phone | String | 手机号 |
| city | String | 城市 |
| district | String | 区县 |
| title/addressTitle | String | 地图 POI 或地址标题 |
| detail | String | 用户完善后的详细地址 |
| fullAddress | String | 最终展示地址；为空由 service 拼接 |
| reverseAddress | String | 逆解析参考地址 |
| lat | Number | 纬度 |
| lng | Number | 经度 |
| isDefault | Boolean | 是否默认地址 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | len(addresses)，仅列表接口返回 |
| addresses[].id/address.id | String | 地址 ID | customer_address.id | 直接映射 |
| addresses[].receiverName/address.receiverName | String | 收件人 | customer_address.receiver_name | 直接映射 |
| addresses[].phone/address.phone | String | 手机号 | customer_address.phone | 直接映射 |
| addresses[].fullAddress/address.fullAddress | String | 最终展示地址 | customer_address.full_address | 优先用户保存地址；为空时 city+district+detail，直辖市避免重复城市名 |
| addresses[].lat/address.lat | Number | 纬度 | customer_address.lat | 直接映射 |
| addresses[].lng/address.lng | Number | 经度 | customer_address.lng | 直接映射 |
| deleted | Boolean | 是否删除成功 | customer_address.status | 删除接口置为 DELETED 后返回 |

## Admin/H5 维护

### `GET /api/admin/accounts`

requestURL:
`GET /api/admin/accounts`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| token | String | 登录 token | admin_session.token | 仅登录接口返回 |
| account.accountId/accounts[].accountId | String | 账号 ID | admin_account.account_id | 直接映射 |
| account.username/accounts[].username | String | 用户名 | admin_account.username | 直接映射 |
| account.role/accounts[].role | String | 角色 | admin_account.role | 直接映射 |
| account.storeIds[]/accounts[].storeIds[] | Array | 授权店铺 | admin_account_store.store_id | 按 account_id 查询关联表组装 |

### `POST /api/admin/accounts/delete`

requestURL:
`POST /api/admin/accounts/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| accountId | String | 账号 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| token | String | 登录 token | admin_session.token | 仅登录接口返回 |
| account.accountId/accounts[].accountId | String | 账号 ID | admin_account.account_id | 直接映射 |
| account.username/accounts[].username | String | 用户名 | admin_account.username | 直接映射 |
| account.role/accounts[].role | String | 角色 | admin_account.role | 直接映射 |
| account.storeIds[]/accounts[].storeIds[] | Array | 授权店铺 | admin_account_store.store_id | 按 account_id 查询关联表组装 |

### `POST /api/admin/accounts/upsert`

requestURL:
`POST /api/admin/accounts/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| accountId | String | 账号 ID；为空新增 |
| username | String | 用户名 |
| password | String | 密码；编辑时为空不修改 |
| displayName | String | 显示名 |
| role | String | admin/merchant |
| status | String | ON/OFF |
| storeIds[] | String[] | 授权店铺 ID 列表 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| token | String | 登录 token | admin_session.token | 仅登录接口返回 |
| account.accountId/accounts[].accountId | String | 账号 ID | admin_account.account_id | 直接映射 |
| account.username/accounts[].username | String | 用户名 | admin_account.username | 直接映射 |
| account.role/accounts[].role | String | 角色 | admin_account.role | 直接映射 |
| account.storeIds[]/accounts[].storeIds[] | Array | 授权店铺 | admin_account_store.store_id | 按 account_id 查询关联表组装 |

### `POST /api/admin/auth/login`

requestURL:
`POST /api/admin/auth/login`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| username | String | 后台用户名 |
| password | String | 后台密码 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| token | String | 登录 token | admin_session.token | 仅登录接口返回 |
| account.accountId/accounts[].accountId | String | 账号 ID | admin_account.account_id | 直接映射 |
| account.username/accounts[].username | String | 用户名 | admin_account.username | 直接映射 |
| account.role/accounts[].role | String | 角色 | admin_account.role | 直接映射 |
| account.storeIds[]/accounts[].storeIds[] | Array | 授权店铺 | admin_account_store.store_id | 按 account_id 查询关联表组装 |

### `GET /api/admin/auth/me`

requestURL:
`GET /api/admin/auth/me`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| token | String | 登录 token | admin_session.token | 仅登录接口返回 |
| account.accountId/accounts[].accountId | String | 账号 ID | admin_account.account_id | 直接映射 |
| account.username/accounts[].username | String | 用户名 | admin_account.username | 直接映射 |
| account.role/accounts[].role | String | 角色 | admin_account.role | 直接映射 |
| account.storeIds[]/accounts[].storeIds[] | Array | 授权店铺 | admin_account_store.store_id | 按 account_id 查询关联表组装 |

### `GET /api/admin/banners`

requestURL:
`GET /api/admin/banners`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| banners[].bannerId/banner.bannerId | String | Banner ID | home_banner_info.banner_id | 直接映射 |
| banners[].title/banner.title | String | 标题 | home_banner_info.title | 直接映射 |
| banners[].imageUrl/banner.imageUrl | String | 图片 | home_banner_info.image_url | 直接映射 |

### `POST /api/admin/banners/delete`

requestURL:
`POST /api/admin/banners/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| bannerId/id | String | Banner ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| banners[].bannerId/banner.bannerId | String | Banner ID | home_banner_info.banner_id | 直接映射 |
| banners[].title/banner.title | String | 标题 | home_banner_info.title | 直接映射 |
| banners[].imageUrl/banner.imageUrl | String | 图片 | home_banner_info.image_url | 直接映射 |

### `POST /api/admin/banners/upsert`

requestURL:
`POST /api/admin/banners/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| bannerId/id | String | Banner ID |
| title | String | 标题 |
| subtitle | String | 副标题 |
| imageUrl | String | 图片 URL |
| linkType | String | 跳转类型 |
| linkValue | String | 跳转值 |
| sort/sortOrder | Number | 排序 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| banners[].bannerId/banner.bannerId | String | Banner ID | home_banner_info.banner_id | 直接映射 |
| banners[].title/banner.title | String | 标题 | home_banner_info.title | 直接映射 |
| banners[].imageUrl/banner.imageUrl | String | 图片 | home_banner_info.image_url | 直接映射 |

### `GET /api/admin/catalog`

requestURL:
`GET /api/admin/catalog`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `POST /api/admin/catalog/delete`

requestURL:
`POST /api/admin/catalog/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| storeId/warehouseId | String | 店铺 ID |
| skuId | String | 商品 SKU |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `POST /api/admin/catalog/upsert`

requestURL:
`POST /api/admin/catalog/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| storeId/warehouseId | String | 店铺 ID |
| skuId | String | 商品 SKU |
| stock | Number | 实际库存 |
| reservedStock | Number | 锁定库存，可选 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `GET /api/admin/categories`

requestURL:
`GET /api/admin/categories`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| categories[].categoryId/category.categoryId | String | 一级分类 ID | product_category.category_id | 直接映射 |
| categories[].name/category.name | String | 一级分类名称 | product_category.name | 直接映射 |
| categories[].sort/category.sort | Number | 排序 | product_category.sort_order | 直接映射 |
| categories[].subCategories[] | Array | 该一级分类下的二级分类 | product_sub_category | 按 primary_category_id 关联并按 sort_order 组装 |

### `POST /api/admin/categories/delete`

requestURL:
`POST /api/admin/categories/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| categoryId/id | String | 分类 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| categories[].categoryId/category.categoryId | String | 一级分类 ID | product_category.category_id | 直接映射 |
| categories[].name/category.name | String | 一级分类名称 | product_category.name | 直接映射 |
| categories[].sort/category.sort | Number | 排序 | product_category.sort_order | 直接映射 |
| categories[].subCategories[] | Array | 该一级分类下的二级分类 | product_sub_category | 按 primary_category_id 关联并按 sort_order 组装 |

### `POST /api/admin/categories/upsert`

requestURL:
`POST /api/admin/categories/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| categoryId/id | String | 分类 ID |
| name | String | 分类名称 |
| icon | String | 图标 |
| sort/sortOrder | Number | 排序 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| categories[].categoryId/category.categoryId | String | 一级分类 ID | product_category.category_id | 直接映射 |
| categories[].name/category.name | String | 一级分类名称 | product_category.name | 直接映射 |
| categories[].sort/category.sort | Number | 排序 | product_category.sort_order | 直接映射 |
| categories[].subCategories[] | Array | 该一级分类下的二级分类 | product_sub_category | 按 primary_category_id 关联并按 sort_order 组装 |

### `GET /api/admin/orders`

requestURL:
`GET /api/admin/orders`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/admin/orders/progress`

requestURL:
`POST /api/admin/orders/progress`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号 |
| status | String | 订单状态，可选 |
| dispatchStatus | String | 派单状态，可选 |
| deliveryStatus | String | 配送状态，可选 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `GET /api/admin/orders/{order_id}`

requestURL:
`GET /api/admin/orders/{order_id}`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| path.order_id | String | 路径参数 |
| query.order_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `GET /api/admin/product-details`

requestURL:
`GET /api/admin/product-details`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `POST /api/admin/product-details/delete`

requestURL:
`POST /api/admin/product-details/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| skuId | String | 全局商品 SKU |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `POST /api/admin/product-details/upsert`

requestURL:
`POST /api/admin/product-details/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| skuId | String | 全局商品 SKU |
| merchantCode | String | ERP/商家编码 |
| name | String | 商品名称 |
| primaryCategoryId/categoryId | String | 一级分类 ID |
| secondaryCategoryId | String | 二级分类 ID |
| salePrice/price | Number | 到手价 |
| originalPrice | Number | 原价 |
| isFlashSale | Boolean | 是否秒杀 |
| homeImage | String | 首页展示图 |
| mainImage | String | 详情主图 |
| images[] | String[] | 轮播图 |
| detailImages[] | String[] | 详情图 |
| parameters[] | Array | 商品参数 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `GET /api/admin/sub-categories`

requestURL:
`GET /api/admin/sub-categories`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.primaryCategoryId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.categoryId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| subCategories[].subCategoryId/subCategory.subCategoryId | String | 二级分类 ID | product_sub_category.sub_category_id | 直接映射 |
| subCategories[].primaryCategoryId/subCategory.primaryCategoryId | String | 所属一级分类 ID | product_sub_category.primary_category_id | 关联 product_category.category_id |
| subCategories[].name/subCategory.name | String | 二级分类名称 | product_sub_category.name | 直接映射 |
| subCategories[].sort/subCategory.sort | Number | 排序 | product_sub_category.sort_order | 直接映射 |

### `POST /api/admin/sub-categories/delete`

requestURL:
`POST /api/admin/sub-categories/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| categoryId/id | String | 分类 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| subCategories[].subCategoryId/subCategory.subCategoryId | String | 二级分类 ID | product_sub_category.sub_category_id | 直接映射 |
| subCategories[].primaryCategoryId/subCategory.primaryCategoryId | String | 所属一级分类 ID | product_sub_category.primary_category_id | 关联 product_category.category_id |
| subCategories[].name/subCategory.name | String | 二级分类名称 | product_sub_category.name | 直接映射 |
| subCategories[].sort/subCategory.sort | Number | 排序 | product_sub_category.sort_order | 直接映射 |

### `POST /api/admin/sub-categories/upsert`

requestURL:
`POST /api/admin/sub-categories/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| categoryId/id | String | 分类 ID |
| name | String | 分类名称 |
| icon | String | 图标 |
| sort/sortOrder | Number | 排序 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| subCategories[].subCategoryId/subCategory.subCategoryId | String | 二级分类 ID | product_sub_category.sub_category_id | 直接映射 |
| subCategories[].primaryCategoryId/subCategory.primaryCategoryId | String | 所属一级分类 ID | product_sub_category.primary_category_id | 关联 product_category.category_id |
| subCategories[].name/subCategory.name | String | 二级分类名称 | product_sub_category.name | 直接映射 |
| subCategories[].sort/subCategory.sort | Number | 排序 | product_sub_category.sort_order | 直接映射 |

### `GET /api/admin/v2/global-products`

requestURL:
`GET /api/admin/v2/global-products`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `POST /api/admin/v2/global-products/delete`

requestURL:
`POST /api/admin/v2/global-products/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| skuId | String | 全局商品 SKU |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `POST /api/admin/v2/global-products/upsert`

requestURL:
`POST /api/admin/v2/global-products/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| skuId | String | 全局商品 SKU |
| merchantCode | String | ERP/商家编码 |
| name | String | 商品名称 |
| primaryCategoryId/categoryId | String | 一级分类 ID |
| secondaryCategoryId | String | 二级分类 ID |
| salePrice/price | Number | 到手价 |
| originalPrice | Number | 原价 |
| isFlashSale | Boolean | 是否秒杀 |
| homeImage | String | 首页展示图 |
| mainImage | String | 详情主图 |
| images[] | String[] | 轮播图 |
| detailImages[] | String[] | 详情图 |
| parameters[] | Array | 商品参数 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| products[]/details[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| products[]/details[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| products[]/details[].name | String | 商品名 | product_main_info.name | 直接映射 |
| products[]/details[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| products[]/details[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| products[]/details[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| products[]/details[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| products[]/details[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| products[]/details[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| products[]/details[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| products[]/details[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| products[]/details[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| products[]/details[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `GET /api/admin/v2/store-inventory`

requestURL:
`GET /api/admin/v2/store-inventory`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `POST /api/admin/v2/store-inventory/delete`

requestURL:
`POST /api/admin/v2/store-inventory/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| storeId/warehouseId | String | 店铺 ID |
| skuId | String | 商品 SKU |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `POST /api/admin/v2/store-inventory/upsert`

requestURL:
`POST /api/admin/v2/store-inventory/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| storeId/warehouseId | String | 店铺 ID |
| skuId | String | 商品 SKU |
| stock | Number | 实际库存 |
| reservedStock | Number | 锁定库存，可选 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items) |
| items[].storeId/item.storeId | String | 店铺 ID | store_product_inventory.store_id | 直接映射 |
| items[].skuId/item.skuId | String | SKU | store_product_inventory.sku_id | 直接映射 |
| items[].stock/item.stock | Number | 实际库存 | store_product_inventory.stock | 直接映射 |
| items[].reservedStock/item.reservedStock | Number | 锁定库存 | store_product_inventory.reserved_stock | 直接映射 |
| items[].availableStock/item.availableStock | Number | 可售库存 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| items[].name/item.name | String | 商品名 | product_main_info.name | 按 sku_id 关联商品表 |

### `GET /api/admin/v2/stores`

requestURL:
`GET /api/admin/v2/stores`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

### `POST /api/admin/v2/stores/delete`

requestURL:
`POST /api/admin/v2/stores/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| id/storeId/warehouseId | String | 店铺 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

### `POST /api/admin/v2/stores/upsert`

requestURL:
`POST /api/admin/v2/stores/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| id/storeId/warehouseId | String | 店铺 ID，不能为空 |
| name/storeName | String | 店铺展示名称 |
| city | String | 城市 |
| district | String | 区县 |
| storeAddress/store_address | String | 店铺详细地址，例如 XX市XX区XX街道XX号 |
| lat | Number | 纬度 |
| lng | Number | 经度 |
| serviceRadiusKm | Number | 配送半径 km |
| businessHours | String | 营业时间 |
| serviceAreaPolygon[] | Array | 配送多边形点 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

### `GET /api/admin/warehouses`

requestURL:
`GET /api/admin/warehouses`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

### `POST /api/admin/warehouses/delete`

requestURL:
`POST /api/admin/warehouses/delete`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| id/storeId/warehouseId | String | 店铺 ID |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

### `POST /api/admin/warehouses/upsert`

requestURL:
`POST /api/admin/warehouses/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| id/storeId/warehouseId | String | 店铺 ID，不能为空 |
| name/storeName | String | 店铺展示名称 |
| city | String | 城市 |
| district | String | 区县 |
| storeAddress/store_address | String | 店铺详细地址，例如 XX市XX区XX街道XX号 |
| lat | Number | 纬度 |
| lng | Number | 经度 |
| serviceRadiusKm | Number | 配送半径 km |
| businessHours | String | 营业时间 |
| serviceAreaPolygon[] | Array | 配送多边形点 |
| status | String | ON/OFF |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(stores/warehouses) |
| stores[].id/store.id | String | 店铺 ID | store_main_info.id | 直接映射 |
| stores[].name/store.name | String | 店铺名称 | store_main_info.store_name | 旧仓库概念对外展示为店铺 |
| stores[].city/store.city | String | 城市 | store_main_info.city | 直接映射 |
| stores[].storeAddress/store.storeAddress | String | 店铺详细地址 | store_main_info.store_address | 直接映射 |
| stores[].lat/store.lat | Number | 纬度 | store_main_info.lat | 直接映射 |
| stores[].lng/store.lng | Number | 经度 | store_main_info.lng | 直接映射 |
| stores[].serviceRadiusKm/store.serviceRadiusKm | Number | 配送半径 | store_main_info.service_radius_km | 直接映射 |
| stores[].serviceAreaPolygon[] | Array | 配送多边形 | store_service_area_point.lat/lng | 按 sort_order 组装 |

## 售后

### `POST /api/aftersale/apply`

requestURL:
`POST /api/aftersale/apply`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号 |
| type | String | 售后类型 |
| reason | String | 申请原因 |
| items[] | Array | 申请商品 |
| items[].skuId | String | SKU |
| items[].qty | Number | 申请数量 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `GET /api/aftersale/list`

requestURL:
`GET /api/aftersale/list`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.orderId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.type | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.applicant | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/aftersale/progress`

requestURL:
`POST /api/aftersale/progress`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| afterSaleId | String | 售后单号 |
| status/type/node/message/amount | String/Number | 售后操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/aftersale/refund/request`

requestURL:
`POST /api/aftersale/refund/request`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| afterSaleId | String | 售后单号 |
| status/type/node/message/amount | String/Number | 售后操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/aftersale/remind`

requestURL:
`POST /api/aftersale/remind`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| afterSaleId | String | 售后单号 |
| status/type/node/message/amount | String/Number | 售后操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/aftersale/review`

requestURL:
`POST /api/aftersale/review`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| afterSaleId | String | 售后单号 |
| status/type/node/message/amount | String/Number | 售后操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `GET /api/aftersale/{after_sale_id}`

requestURL:
`GET /api/aftersale/{after_sale_id}`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| path.after_sale_id | String | 路径参数 |
| query.after_sale_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `GET /api/ops/aftersale/sla/report/daily`

requestURL:
`GET /api/ops/aftersale/sla/report/daily`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.date | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/ops/aftersale/sla/run`

requestURL:
`POST /api/ops/aftersale/sla/run`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| afterSaleId | String | 售后单号 |
| status/type/node/message/amount | String/Number | 售后操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `GET /api/ops/refund/reconcile/report/daily`

requestURL:
`GET /api/ops/refund/reconcile/report/daily`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.date | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

### `POST /api/ops/refund/reconcile/run`

requestURL:
`POST /api/ops/refund/reconcile/run`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| tickets[].afterSaleId/ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 直接映射 |
| tickets[].orderId/ticket.orderId | String | 订单号 | after_sale_main_info.order_id | 直接映射 |
| tickets[].status/ticket.status | String | 售后状态 | after_sale_main_info.status | 直接映射 |
| tickets[].refundAmount/ticket.refundAmount | Number | 退款金额 | after_sale_main_info.refund_amount | 申请时按订单实付单价 * 申请数量求和 |
| tickets[].items[]/ticket.items[] | Array | 售后商品 | after_sale_item_info | 扣除已完成售后数量后校验可申请数量 |
| report | Object | 运维报表 | refund_info/after_sale_main_info | 对账/SLA 接口按日期聚合 |

## 审计

### `GET /api/ops/audit/logs`

requestURL:
`GET /api/ops/audit/logs`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.action | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.operator | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.result | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.targetType | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.targetId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.from_ts | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.to | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | audit_log_info/audit_log_detail | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## C 端微信登录

### `POST /api/auth/wechat-login`

requestURL:
`POST /api/auth/wechat-login`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| code | String | wx.login 返回的 login_code |
| nickName | String | 用户授权选择后的昵称，可为空 |
| avatarUrl | String | 用户授权选择后的头像 URL，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | code2session 成功并保存用户后 true |
| user.openid | String | 微信 openid | user_main_info.openid | 微信 code2session 返回；mock 模式由 code 派生 |
| user.userId | String | 用户 ID | user_main_info.openid | 当前等于 openid |
| user.nickName | String | 昵称 | user_main_info.nickname | 优先请求 nickName，未传则保留旧值 |
| user.avatarUrl | String | 头像 URL | user_main_info.avatar_url | 优先请求 avatarUrl，未传则保留旧值 |
| user.lastLoginAt | Number | 最近登录时间 | user_main_info.last_login_at | DateTime 转毫秒时间戳 |

## 购物车

### `GET /api/cart`

requestURL:
`GET /api/cart`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-openid | String | 请求头参数 |
| Header x-operator | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

### `POST /api/cart/address`

requestURL:
`POST /api/cart/address`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| selectedAddressText | String | 购物车临时地址 |
| lat | Number | 纬度 |
| lng | Number | 经度 |
| warehouseId/storeId | String | 旧字段兼容，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

### `POST /api/cart/clear`

requestURL:
`POST /api/cart/clear`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| warehouseId/storeId | String | 旧字段兼容，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

### `POST /api/cart/item`

requestURL:
`POST /api/cart/item`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| skuId | String | 商品 SKU |
| qty | Number | 增加数量 |
| warehouseId/storeId | String | 旧字段兼容，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

### `POST /api/cart/item/remove`

requestURL:
`POST /api/cart/item/remove`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| skuId | String | 商品 SKU |
| warehouseId/storeId | String | 旧字段兼容，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

### `POST /api/cart/item/update`

requestURL:
`POST /api/cart/item/update`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| skuId | String | 商品 SKU |
| qty | Number | 修改后的数量 |
| warehouseId/storeId | String | 旧字段兼容，可为空 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| cart.cartId | String | 购物车 ID | cart_main_info.cart_id | 没有则创建 |
| cart.userId | String | 用户 ID | cart_main_info.user_id | Header 解析 |
| cart.items[].skuId | String | SKU | cart_item_info.sku_id | 直接映射 |
| cart.items[].qty | Number | 数量 | cart_item_info.quantity | 直接映射 |
| cart.items[].price | Number | 到手价 | product_main_info.sale_price | 按 sku 关联商品 |
| cart.summary.totalQty | Number | 总件数 | service计算 | sum(items[].qty) |
| cart.summary.goodsAmount | Number | 商品金额 | service计算 | sum(price * qty) |

## 商品目录兼容

### `GET /api/catalog`

requestURL:
`GET /api/catalog`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| 无 | None | 无 JSON body、无必填 query |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/catalog/skus`

requestURL:
`GET /api/catalog/skus`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/catalog/spu`

requestURL:
`GET /api/catalog/spu`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/inventory/batches`

requestURL:
`GET /api/inventory/batches`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.skuId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/catalog/sku/upsert`

requestURL:
`POST /api/ops/catalog/sku/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/catalog/spu/upsert`

requestURL:
`POST /api/ops/catalog/spu/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/inventory/batch/upsert`

requestURL:
`POST /api/ops/inventory/batch/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | catalog_spu/catalog_sku_rule/inventory_batch_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 优惠券

### `GET /api/ops/coupons`

requestURL:
`GET /api/ops/coupons`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | coupon_template_info/member_coupon_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/coupons/upsert`

requestURL:
`POST /api/ops/coupons/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | coupon_template_info/member_coupon_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## C 端首页/商品/订单

### `GET /api/customer/v2/catalog`

requestURL:
`GET /api/customer/v2/catalog`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.keyword | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.categoryId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.secondaryCategoryId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| items[].skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| items[].merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| items[].name | String | 商品名 | product_main_info.name | 直接映射 |
| items[].primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| items[].primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| items[].secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| items[].secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| items[].salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| items[].originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| items[].isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| items[].homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| items[].mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| items[].availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

### `GET /api/customer/v2/home`

requestURL:
`GET /api/customer/v2/home`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| 无 | None | 无 JSON body、无必填 query |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 固定 true |
| serviceable | Boolean | 首页可浏览 | service计算 | 固定 true，不再先匹配店铺 |
| browseMode | Boolean | 浏览模式 | service计算 | 固定 true |
| warehouse | Null | 首页不绑定店铺 | service计算 | 固定 null |
| banners[] | Array | 首页 Banner | home_banner_info | status=ON 按 sort_order 排序 |
| categories[] | Array | 商品分类 | product_category | status=ON 按 sort_order 排序 |
| flashGoods[] | Array | 秒杀商品前 4 个 | product_main_info.is_flash_sale | is_flash_sale=true 且 status=ON limit 4 |
| hotGoods[] | Array | 推荐商品 | product_main_info | status=ON limit 10 |

### `POST /api/customer/v2/order/address/options`

requestURL:
`POST /api/customer/v2/order/address/options`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号 |
| addresses[] | Array | 用户地址库候选地址 |
| addresses[].fullAddress/address | String | 用户最终保存地址 |
| addresses[].lat | Number | 地址纬度 |
| addresses[].lng | Number | 地址经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 固定 true |
| options[].address | Object | 候选地址 | request.addresses[] | 透传用户地址库地址 |
| options[].serviceable | Boolean | 该地址是否可履约 | service计算 | 逐个地址调用下单 quote 逻辑 |
| options[].result | Object | 报价或失败原因 | store_main_info/store_product_inventory/product_main_info | 成功返回报价；失败返回 NO_MATCHING_STORE 或 OUT_OF_STOCK 和可售数量 |

### `POST /api/customer/v2/order/address/update`

requestURL:
`POST /api/customer/v2/order/address/update`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号 |
| selectedAddressText | String | 最终收货地址 |
| lat | Number | 纬度 |
| lng | Number | 经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 新地址可履约时 true |
| warehouseSwitched | Boolean | 是否切换履约店铺 | service计算 | 按新地址重新匹配店铺 |
| stockAdjusted | Boolean | 是否调整数量 | service计算 | 当前成功更新时 false；库存不足直接返回错误 |
| stockAdjustments[] | Array | 库存调整提示 | store_product_inventory.stock/reserved_stock | 库存不足时返回每个 SKU 可售数量 |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/customer/v2/order/cancel`

requestURL:
`POST /api/customer/v2/order/cancel`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号 |
| reason | String | 取消原因 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/customer/v2/order/create`

requestURL:
`POST /api/customer/v2/order/create`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| reservationToken | String | 库存预留 token |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/customer/v2/order/draft`

requestURL:
`POST /api/customer/v2/order/draft`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| items[] | Array | 草稿商品数组 |
| items[].skuId | String | 商品 SKU |
| items[].qty | Number | 数量 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/customer/v2/order/pay`

requestURL:
`POST /api/customer/v2/order/pay`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `POST /api/customer/v2/order/preview`

requestURL:
`POST /api/customer/v2/order/preview`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| items[] | Array | 结算商品数组 |
| items[].skuId | String | 商品 SKU |
| items[].qty | Number | 下单数量 |
| selectedAddressText | String | 用户最终选择的收货地址 |
| lat | Number | 收货纬度 |
| lng | Number | 收货经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 匹配到可履约店铺且库存足够时 true |
| warehouse.id | String | 履约店铺 ID | store_main_info.id | 按收货地址匹配最近且库存足够店铺 |
| warehouse.name | String | 履约店铺名称 | store_main_info.store_name | 直接映射 |
| warehouse.distanceKm | Number | 距离 km | store_main_info.lat/lng | haversine 公式计算收货地址到店铺距离 |
| warehouse.etaMinutes | Number | 预计送达分钟 | service计算 | 当前固定 30；后续可接地图路线服务 |
| warehouse.deliveryFee | Number | 配送费 | service计算 | 当前固定 6 元 |
| warehouseSwitched | Boolean | 是否重新匹配店铺 | service计算 | 选择地址后重新匹配，成功时 true |
| pricedItems[].skuId | String | SKU | product_main_info.sku_id | 按请求 items 查询 |
| pricedItems[].qty | Number | 可履约数量 | request.items[].qty | 库存足够时等于请求数量 |
| pricedItems[].unitPrice | Number | 单价 | product_main_info.sale_price | 金额转 Number |
| pricedItems[].lineAmount | Number | 行金额 | product_main_info.sale_price/request.items[].qty | sale_price * qty |
| summary.goodsAmount | Number | 商品金额 | service计算 | sum(pricedItems[].lineAmount) |
| summary.deliveryFee | Number | 配送费 | service计算 | 当前固定 6 元 |
| summary.discountAmount | Number | 优惠金额 | service计算 | 当前 0；后续优惠接入后计算 |
| summary.totalAmount | Number | 总金额 | service计算 | goodsAmount + deliveryFee |
| summary.payableAmount | Number | 应付金额 | service计算 | totalAmount - discountAmount |
| error.code | String | 失败原因码 | service计算 | 无店铺为 NO_MATCHING_STORE；库存不足为 OUT_OF_STOCK |
| error.stockAdjustments[].availableQty | Number | 可售数量 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |

### `POST /api/customer/v2/order/reserve`

requestURL:
`POST /api/customer/v2/order/reserve`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| items[] | Array | 结算商品数组 |
| items[].skuId | String | 商品 SKU |
| items[].qty | Number | 下单数量 |
| selectedAddressText | String | 用户最终选择的收货地址 |
| lat | Number | 收货纬度 |
| lng | Number | 收货经度 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 匹配到可履约店铺且库存足够时 true |
| warehouse.id | String | 履约店铺 ID | store_main_info.id | 按收货地址匹配最近且库存足够店铺 |
| warehouse.name | String | 履约店铺名称 | store_main_info.store_name | 直接映射 |
| warehouse.distanceKm | Number | 距离 km | store_main_info.lat/lng | haversine 公式计算收货地址到店铺距离 |
| warehouse.etaMinutes | Number | 预计送达分钟 | service计算 | 当前固定 30；后续可接地图路线服务 |
| warehouse.deliveryFee | Number | 配送费 | service计算 | 当前固定 6 元 |
| warehouseSwitched | Boolean | 是否重新匹配店铺 | service计算 | 选择地址后重新匹配，成功时 true |
| pricedItems[].skuId | String | SKU | product_main_info.sku_id | 按请求 items 查询 |
| pricedItems[].qty | Number | 可履约数量 | request.items[].qty | 库存足够时等于请求数量 |
| pricedItems[].unitPrice | Number | 单价 | product_main_info.sale_price | 金额转 Number |
| pricedItems[].lineAmount | Number | 行金额 | product_main_info.sale_price/request.items[].qty | sale_price * qty |
| summary.goodsAmount | Number | 商品金额 | service计算 | sum(pricedItems[].lineAmount) |
| summary.deliveryFee | Number | 配送费 | service计算 | 当前固定 6 元 |
| summary.discountAmount | Number | 优惠金额 | service计算 | 当前 0；后续优惠接入后计算 |
| summary.totalAmount | Number | 总金额 | service计算 | goodsAmount + deliveryFee |
| summary.payableAmount | Number | 应付金额 | service计算 | totalAmount - discountAmount |
| error.code | String | 失败原因码 | service计算 | 无店铺为 NO_MATCHING_STORE；库存不足为 OUT_OF_STOCK |
| error.stockAdjustments[].availableQty | Number | 可售数量 | store_product_inventory.stock/reserved_stock | max(0, stock - reserved_stock) |
| reservation.reservationToken | String | 库存预留 token | order_reservation_info.reservation_token | 预留成功时生成 |
| reservation.expiresAt | Number | 预留过期时间 | order_reservation_info.expires_at | 默认当前时间 + 15 分钟后转毫秒时间戳 |

### `GET /api/customer/v2/order/{order_id}`

requestURL:
`GET /api/customer/v2/order/{order_id}`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| path.order_id | String | 路径参数 |
| query.order_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `GET /api/customer/v2/orders`

requestURL:
`GET /api/customer/v2/orders`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(orders)，列表接口返回 |
| order.orderId/orders[].orderId | String | 订单号 | order_main_info.order_id | 直接映射 |
| order.customerId/orders[].customerId | String | 用户 ID | order_main_info.user_id | 直接映射 |
| order.storeId/orders[].storeId | String | 履约店铺 | order_main_info.store_id | 下单时按地址和库存匹配 |
| order.status/orders[].status | String | 订单状态 | order_main_info.status | 直接映射 |
| order.dispatchStatus/orders[].dispatchStatus | String | 派单状态 | order_main_info.dispatch_status | 直接映射 |
| order.address/orders[].address | String | 收货地址 | order_main_info.delivery_address | 用户最终选择地址 |
| order.summary.payableAmount | Number | 应付金额 | order_main_info.payable_amount | 商品金额 + 配送费 - 优惠 |
| order.summary.paidAmount | Number | 实付款 | order_main_info.paid_amount | 支付成功后写入 |
| order.items[].skuId | String | SKU | order_item_info.sku_id | 直接映射 |
| order.items[].qty | Number | 数量 | order_item_info.quantity | 直接映射 |
| order.items[].unitPrice | Number | 销售单价 | order_item_info.sale_price | 直接映射 |
| order.items[].actualUnitPaidAmount | Number | 单件实付 | order_item_info.paid_unit_price | 优惠均摊后写入；当前等于 sale_price |

### `GET /api/customer/v2/product/{sku_id}`

requestURL:
`GET /api/customer/v2/product/{sku_id}`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| path.sku_id | String | 路径参数 |
| query.sku_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 商品存在 true |
| goods | Object | 商品卡片 | product_main_info/product_media_info | 调用 product_payload 组装 |
| item | Object | 商品卡片兼容字段 | product_main_info/product_media_info | 等于 goods |
| detail | Object | 商品详情 | product_main_info/product_media_info/product_text_info/product_parameter_info | 补充详情图、卖点、参数 |
| recommendations[] | Array | 推荐商品 | product_main_info.primary_category_id/secondary_category_id | 优先同一级/二级分类商品 limit 6 |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| count | Number | 数量 | service计算 | len(items)，列表接口返回 |
| detail.skuId | String | 全局商品 SKU | product_main_info.sku_id | 直接映射 |
| detail.merchantCode | String | ERP 编码 | product_main_info.merchant_code | 直接映射 |
| detail.name | String | 商品名 | product_main_info.name | 直接映射 |
| detail.primaryCategoryId/categoryId | String | 一级分类 ID | product_main_info.primary_category_id | categoryId 为兼容字段，等于一级分类 ID |
| detail.primaryCategoryText/categoryText | String | 一级分类名 | product_category.name | 按 primary_category_id 关联 |
| detail.secondaryCategoryId | String | 二级分类 ID | product_main_info.secondary_category_id | 直接映射 |
| detail.secondaryCategoryText | String | 二级分类名 | product_sub_category.name | 按 secondary_category_id 关联 |
| detail.salePrice/price/effectivePrice | Number | 到手价 | product_main_info.sale_price | 当前 effectivePrice 等于 salePrice |
| detail.originalPrice | Number | 原价 | product_main_info.original_price | 直接映射 |
| detail.isFlashSale | Boolean | 是否秒杀 | product_main_info.is_flash_sale | 直接映射 |
| detail.homeImage | String | 首页展示图 | product_media_info.url | 取 media_type=HOME 第一张 |
| detail.mainImage | String | 详情主图 | product_media_info.url | 优先 MAIN，其次 CAROUSEL/HOME |
| detail.availableStock | Number | 全店可售库存 | store_product_inventory.stock/reserved_stock | sum(max(0, stock - reserved_stock)) |

## 配送

### `POST /api/dispatch/accept`

requestURL:
`POST /api/dispatch/accept`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `GET /api/dispatch/board`

requestURL:
`GET /api/dispatch/board`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.mine | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.pendingOnly | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `GET /api/dispatch/capacity/status`

requestURL:
`GET /api/dispatch/capacity/status`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `POST /api/dispatch/match`

requestURL:
`POST /api/dispatch/match`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `POST /api/dispatch/reassign`

requestURL:
`POST /api/dispatch/reassign`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `POST /api/dispatch/rider/location`

requestURL:
`POST /api/dispatch/rider/location`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `GET /api/dispatch/riders/workload`

requestURL:
`GET /api/dispatch/riders/workload`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.includeInactive | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `POST /api/dispatch/stage`

requestURL:
`POST /api/dispatch/stage`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `POST /api/dispatch/timeout/reassign/run`

requestURL:
`POST /api/dispatch/timeout/reassign/run`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| orderId | String | 订单号，可选 |
| storeId/warehouseId | String | 店铺 ID，可选 |
| stage/riderId/lat/lng | String/Number | 配送操作字段，按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `GET /api/dispatch/track/{order_id}`

requestURL:
`GET /api/dispatch/track/{order_id}`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| path.order_id | String | 路径参数 |
| query.order_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

### `GET /api/riders`

requestURL:
`GET /api/riders`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| 无 | None | 无 JSON body、无必填 query |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务成功 true |
| orders[] | Array | 配送订单 | order_main_info/order_item_info | 按店铺权限、mine、pendingOnly 筛选 |
| riderAccountId | String | 接单账号 | admin_session.account_id | 接单时使用当前登录账号 |
| route.distanceKm | Number | 路线距离 | store_main_info/order_main_info/rider_location_info | 按坐标 haversine 估算 |
| capacity | Object | 运力状态 | order_main_info/rider_main_info | 统计待配送订单和可用骑手 |

## 财务

### `GET /api/finance/ledger`

requestURL:
`GET /api/finance/ledger`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.from_ | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.to | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.type | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.channel | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.orderId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.afterSaleId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.refundId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | finance_ledger_info/order_payment_info/refund_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/finance/report/daily`

requestURL:
`GET /api/finance/report/daily`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.date | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | finance_ledger_info/order_payment_info/refund_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/finance/report/monthly`

requestURL:
`GET /api/finance/report/monthly`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.month | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | finance_ledger_info/order_payment_info/refund_info | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 健康检查

### `GET /health`

requestURL:
`GET /health`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| 无 | None | 无 JSON body、无必填 query |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | 无 | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 营销

### `POST /api/marketing/ab/assign`

requestURL:
`POST /api/marketing/ab/assign`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/marketing/full-reduction/rules`

requestURL:
`GET /api/marketing/full-reduction/rules`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.city | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.warehouseId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.storeId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/marketing/new-user/gift/claim`

requestURL:
`POST /api/marketing/new-user/gift/claim`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/marketing/new-user/gift/config`

requestURL:
`GET /api/marketing/new-user/gift/config`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| 无 | None | 无 JSON body、无必填 query |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/marketing/ab/experiments`

requestURL:
`GET /api/ops/marketing/ab/experiments`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.status | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/marketing/ab/report`

requestURL:
`GET /api/ops/marketing/ab/report`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.experimentId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.fromDate | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.toDate | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/marketing/ab/upsert`

requestURL:
`POST /api/ops/marketing/ab/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/marketing/channel/report`

requestURL:
`GET /api/ops/marketing/channel/report`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.fromDate | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.toDate | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.channelCode | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/marketing/full-reduction/upsert`

requestURL:
`POST /api/ops/marketing/full-reduction/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/marketing/new-user/gift/config`

requestURL:
`POST /api/ops/marketing/new-user/gift/config`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | marketing_full_reduction_rule/marketing_ab_experiment/new_user_gift_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 会员

### `GET /api/member/benefits`

requestURL:
`GET /api/member/benefits`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | member_profile/member_coupon_info/member_points_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/member/coupon/claim`

requestURL:
`POST /api/member/coupon/claim`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | member_profile/member_coupon_info/member_points_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/member/coupons`

requestURL:
`GET /api/member/coupons`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | member_profile/member_coupon_info/member_points_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/member/profile`

requestURL:
`GET /api/member/profile`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.user_id | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | member_profile/member_coupon_info/member_points_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/member/points/adjust`

requestURL:
`POST /api/ops/member/points/adjust`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | member_profile/member_coupon_info/member_points_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 元信息

### `GET /api/meta/permissions`

requestURL:
`GET /api/meta/permissions`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| Header x-role | String | 请求头参数 |
| Header x-operator | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | admin_account/permission_policy_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 运营配置

### `GET /api/ops/config-center`

requestURL:
`GET /api/ops/config-center`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/config-center/new-user-gift`

requestURL:
`POST /api/ops/config-center/new-user-gift`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/config-center/permission-policy`

requestURL:
`POST /api/ops/config-center/permission-policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/config-center/risk-policy`

requestURL:
`POST /api/ops/config-center/risk-policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/dashboard/overview`

requestURL:
`GET /api/ops/dashboard/overview`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/metrics/summary`

requestURL:
`GET /api/ops/metrics/summary`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/order-state-machine`

requestURL:
`GET /api/ops/order-state-machine`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/order-state-machine`

requestURL:
`POST /api/ops/order-state-machine`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/order-state-machine/alerts`

requestURL:
`GET /api/ops/order-state-machine/alerts`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/order-state-machine/preview`

requestURL:
`POST /api/ops/order-state-machine/preview`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/permissions/policy`

requestURL:
`GET /api/ops/permissions/policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/permissions/policy`

requestURL:
`POST /api/ops/permissions/policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/wechat-open/security/status`

requestURL:
`GET /api/ops/wechat-open/security/status`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/permission_policy_config/order_state_machine_config | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 微信支付/退款回调

### `POST /api/payment/wechat/callback`

requestURL:
`POST /api/payment/wechat/callback`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-wechat-signature | String | 请求头参数 |
| Header x-wechat-timestamp | String | 请求头参数 |
| Header x-wechat-nonce | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| idempotent | Boolean | 是否幂等重复 | payment_callback_log.event_id/order_payment_info.transaction_id | 已处理事件返回 true |
| payment.transactionId | String | 微信交易号 | order_payment_info.transaction_id | 回调解析后写入 |
| payment.amount | Number | 支付金额 | order_payment_info.amount | 回调金额换算为元 |
| order.status | String | 订单状态 | order_main_info.status | 支付成功后更新为 PAID |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

### `POST /api/payment/wechat/callback/mock`

requestURL:
`POST /api/payment/wechat/callback/mock`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| idempotent | Boolean | 是否幂等重复 | payment_callback_log.event_id/order_payment_info.transaction_id | 已处理事件返回 true |
| payment.transactionId | String | 微信交易号 | order_payment_info.transaction_id | 回调解析后写入 |
| payment.amount | Number | 支付金额 | order_payment_info.amount | 回调金额换算为元 |
| order.status | String | 订单状态 | order_main_info.status | 支付成功后更新为 PAID |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

### `POST /api/payment/wechat/callback/v3`

requestURL:
`POST /api/payment/wechat/callback/v3`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header wechatpay-signature | String | 请求头参数 |
| Header wechatpay-timestamp | String | 请求头参数 |
| Header wechatpay-nonce | String | 请求头参数 |
| Header wechatpay-serial | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| idempotent | Boolean | 是否幂等重复 | payment_callback_log.event_id/order_payment_info.transaction_id | 已处理事件返回 true |
| payment.transactionId | String | 微信交易号 | order_payment_info.transaction_id | 回调解析后写入 |
| payment.amount | Number | 支付金额 | order_payment_info.amount | 回调金额换算为元 |
| order.status | String | 订单状态 | order_main_info.status | 支付成功后更新为 PAID |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

### `POST /api/payment/wechat/refund/callback`

requestURL:
`POST /api/payment/wechat/refund/callback`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-wechat-signature | String | 请求头参数 |
| Header x-wechat-timestamp | String | 请求头参数 |
| Header x-wechat-nonce | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| duplicate | Boolean | 是否重复回调 | refund_callback_log.event_id/refund_info.refund_id | 已处理事件返回 true |
| ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 按退款单关联售后 |
| ticket.refundStatus | String | 退款状态 | after_sale_main_info.refund_status | 退款成功/失败后更新 |
| refund.refundId | String | 退款单号 | refund_info.refund_id | 直接映射 |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

### `POST /api/payment/wechat/refund/callback/mock`

requestURL:
`POST /api/payment/wechat/refund/callback/mock`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| duplicate | Boolean | 是否重复回调 | refund_callback_log.event_id/refund_info.refund_id | 已处理事件返回 true |
| ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 按退款单关联售后 |
| ticket.refundStatus | String | 退款状态 | after_sale_main_info.refund_status | 退款成功/失败后更新 |
| refund.refundId | String | 退款单号 | refund_info.refund_id | 直接映射 |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

### `POST /api/payment/wechat/refund/callback/v3`

requestURL:
`POST /api/payment/wechat/refund/callback/v3`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header wechatpay-signature | String | 请求头参数 |
| Header wechatpay-timestamp | String | 请求头参数 |
| Header wechatpay-nonce | String | 请求头参数 |
| Header wechatpay-serial | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 验签或 mock 处理成功 true |
| duplicate | Boolean | 是否重复回调 | refund_callback_log.event_id/refund_info.refund_id | 已处理事件返回 true |
| ticket.afterSaleId | String | 售后单号 | after_sale_main_info.after_sale_id | 按退款单关联售后 |
| ticket.refundStatus | String | 退款状态 | after_sale_main_info.refund_status | 退款成功/失败后更新 |
| refund.refundId | String | 退款单号 | refund_info.refund_id | 直接映射 |
| mode | String | 回调模式 | service计算 | mock/common/v3 按接口路径生成 |

## 风控/合规

### `GET /api/ops/compliance/city-policies`

requestURL:
`GET /api/ops/compliance/city-policies`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/compliance/city-policy/upsert`

requestURL:
`POST /api/ops/compliance/city-policy/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/risk/device/upsert`

requestURL:
`POST /api/ops/risk/device/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/risk/devices`

requestURL:
`GET /api/ops/risk/devices`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.label | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/risk/evaluations`

requestURL:
`GET /api/ops/risk/evaluations`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.userId | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/risk/policy`

requestURL:
`GET /api/ops/risk/policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/risk/policy`

requestURL:
`POST /api/ops/risk/policy`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/ops/risk/user/upsert`

requestURL:
`POST /api/ops/risk/user/upsert`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `GET /api/ops/risk/users`

requestURL:
`GET /api/ops/risk/users`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| query.label | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| query.limit | String/Number/Boolean | URL query 参数；类型以 router 默认值为准 |
| Header x-admin-token | String | 请求头参数 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

### `POST /api/risk/evaluate`

requestURL:
`POST /api/risk/evaluate`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-openid | String | 请求头参数 |
| payload | Object | JSON body；字段由该业务 service 按接口语义读取 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 业务执行成功 true |
| count | Number | 列表数量 | service计算 | 列表接口为 len(items/rows)，非列表接口可不返回 |
| items[]/rows[]/data | Array/Object | 接口主体数据 | risk_policy_config/risk_user_info/risk_device_info/risk_evaluation_log | 由 service 查询、过滤、聚合后组装 DTO |
| code/message | String | 错误码和错误信息 | service计算 | 异常时由 HTTPException handler 统一返回 |

## 上传

### `POST /api/admin/uploads/image`

requestURL:
`POST /api/admin/uploads/image`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-admin-token | String | 请求头参数 |
| multipart.file | File | 上传文件字段 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 文件保存成功 true |
| fileId | String | 文件 ID | upload_file_info.file_id | 保存时生成 |
| key | String | 文件 key | upload_file_info.file_key | 日期目录 + 文件名 |
| url | String | 公开访问 URL | upload_file_info.public_url | base_url + relative_url |
| relativeUrl | String | 相对 URL | upload_file_info.relative_url | uploads 相对路径 |
| size | Number | 文件大小 | upload_file_info.size_bytes | 上传文件字节数 |
| mime | String | MIME 类型 | upload_file_info.mime_type | 由文件类型识别 |

### `POST /api/uploads/avatar`

requestURL:
`POST /api/uploads/avatar`

requestBody / query / header:

| 字段名 | 字段类型 | 字段描述 |
| --- | --- | --- |
| Header x-openid | String | 请求头参数 |
| multipart.file | File | 上传文件字段 |

responseBody:

| 字段名 | 字段类型 | 字段描述 | 对应数据库字段 table.column | service计算逻辑 |
| --- | --- | --- | --- | --- |
| ok | Boolean | 是否成功 | service计算 | 文件保存成功 true |
| fileId | String | 文件 ID | upload_file_info.file_id | 保存时生成 |
| key | String | 文件 key | upload_file_info.file_key | 日期目录 + 文件名 |
| url | String | 公开访问 URL | upload_file_info.public_url | base_url + relative_url |
| relativeUrl | String | 相对 URL | upload_file_info.relative_url | uploads 相对路径 |
| size | Number | 文件大小 | upload_file_info.size_bytes | 上传文件字节数 |
| mime | String | MIME 类型 | upload_file_info.mime_type | 由文件类型识别 |
