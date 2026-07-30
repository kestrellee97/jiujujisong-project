# admin.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/admin.routes.js`

V2 实现：`backend-V2/app/modules/admin/router.py`

说明：本文件按“前端接口 -> 旧 SQLite/JSON -> 新 MySQL 关系表”的口径记录。旧接口里的 `payload` 字段在 V2 中只作为 service 层 DTO 输出，不再作为数据库字段存储。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `POST /api/admin/auth/login` | `username` | `admin_accounts.username` | `admin_account.username` | 直接映射 |
| `POST /api/admin/auth/login` | `password` | `admin_accounts.passwordHash` | `admin_account.password_hash` | V2 使用 PBKDF2 hash |
| `POST /api/admin/auth/login` | `token` | `admin_sessions.token` | `admin_session.token` | 登录后写 session |
| `GET /api/admin/auth/me` | `account.accountId` | `admin_accounts.account_id` | `admin_account.account_id` | 直接映射 |
| `GET /api/admin/auth/me` | `account.warehouseIds[]` | `admin_accounts.warehouse_ids_json` | `admin_account_store.store_id` | JSON 拆表 |
| `GET /api/admin/accounts` | `accounts[].accountId` | `admin_accounts.account_id` | `admin_account.account_id` | 直接映射 |
| `GET /api/admin/accounts` | `accounts[].role` | `admin_accounts.role` | `admin_account.role` | 直接映射 |
| `GET /api/admin/accounts` | `accounts[].warehouseIds[]` | `admin_accounts.warehouse_ids_json` | `admin_account_store` 关联表 | JSON 拆表 |
| `POST /api/admin/accounts/upsert` | `accountId` | `admin_accounts.account_id` | `admin_account.account_id` | 直接映射 |
| `POST /api/admin/accounts/upsert` | `storeIds[] / warehouseIds[]` | `admin_accounts.warehouse_ids_json` | `admin_account_store.account_id + store_id` | JSON 拆表 |
| `POST /api/admin/accounts/delete` | `accountId` | `admin_accounts.account_id` | `admin_account.status=DELETED` | 软删除 |
| `GET /api/admin/warehouses` | `warehouses[].id` | `warehouses.id` | `store_main_info.id` | 仓库对外命名改为店铺 |
| `GET /api/admin/warehouses` | `warehouses[].name` | `warehouses.name` | `store_main_info.store_name` | 字段改名 |
| `GET /api/admin/warehouses` | `warehouses[].serviceAreaPolygon` | `warehouses.service_area_polygon_json` | `store_service_area_point` | JSON 拆表 |
| `POST /api/admin/warehouses/upsert` | `id / warehouseId` | `warehouses.id` | `store_main_info.id` | 店铺 ID 必填 |
| `POST /api/admin/warehouses/upsert` | `lat / lng / serviceRadiusKm` | `warehouses.lat/lng/service_radius_km` | `store_main_info.lat/lng/service_radius_km` | 直接映射 |
| `POST /api/admin/warehouses/upsert` | `serviceAreaPolygon` | `warehouses.service_area_polygon_json` | `store_service_area_point` | JSON 拆表 |
| `POST /api/admin/warehouses/delete` | `warehouseId` | `warehouses.id` | `store_main_info.status=OFF` | 软下线 |
| `GET /api/admin/catalog` | `items[].warehouseId` | `warehouse_catalog_items.warehouse_id` | `store_product_inventory.store_id` | 仓库语义改店铺库存 |
| `GET /api/admin/catalog` | `items[].skuId` | `warehouse_catalog_items.sku_id` | `store_product_inventory.sku_id` + `product_main_info.sku_id` | 关联全局商品 |
| `GET /api/admin/catalog` | `items[].stock` | `warehouse_catalog_items.stock` | `store_product_inventory.stock` | 直接映射 |
| `GET /api/admin/catalog` | `items[].name/price` | `warehouse_catalog_items.name/price` | `product_main_info.name/sale_price` | 商品信息全局化 |
| `POST /api/admin/catalog/upsert` | `warehouseId / skuId / stock` | `warehouse_catalog_items.*` | `store_product_inventory.store_id/sku_id/stock` | 店铺只维护库存和上下架 |
| `POST /api/admin/catalog/delete` | `warehouseId / skuId` | `warehouse_catalog_items.*` | `store_product_inventory.status=DELETED` | 软删除库存关系 |
| `GET /api/admin/product-details` | `details[].skuId` | `product_details.sku_id` | `product_main_info.sku_id` | 直接映射 |
| `GET /api/admin/product-details` | `details[].payload.name` | `product_details.payload.name` | `product_main_info.name` | payload 拆字段 |
| `GET /api/admin/product-details` | `details[].payload.salePrice` | `product_details.payload.salePrice` | `product_main_info.sale_price` | payload 拆字段 |
| `GET /api/admin/product-details` | `details[].payload.originalPrice` | `product_details.payload.originalPrice` | `product_main_info.original_price` | payload 拆字段 |
| `GET /api/admin/product-details` | `details[].payload.isFlashSale` | `product_details.payload.isFlashSale` | `product_main_info.is_flash_sale` | payload 拆字段 |
| `GET /api/admin/product-details` | `details[].payload.homeImage/mainImage` | `product_details.payload.homeImage/mainImage` | `product_media_info.media_type=HOME/MAIN` | 图片拆表 |
| `GET /api/admin/product-details` | `details[].payload.images[]` | `product_details.payload.images` | `product_media_info.media_type=CAROUSEL` | JSON 拆表 |
| `GET /api/admin/product-details` | `details[].payload.detailImages[]` | `product_details.payload.detailImages` | `product_media_info.media_type=DETAIL` | JSON 拆表 |
| `GET /api/admin/product-details` | `details[].payload.sellingPoints[]` | `product_details.payload.sellingPoints` | `product_text_info.text_type=SELLING_POINT` | JSON 拆表 |
| `GET /api/admin/product-details` | `details[].payload.serviceTags[]` | `product_details.payload.serviceTags` | `product_text_info.text_type=SERVICE_TAG` | JSON 拆表 |
| `GET /api/admin/product-details` | `details[].payload.parameters[]` | `product_details.payload.parameters` | `product_parameter_info` | JSON 拆表 |
| `POST /api/admin/product-details/upsert` | `payload.*` | `product_details.payload` | `product_main_info + product_media_info + product_text_info + product_parameter_info` | DTO 拆表写入 |
| `POST /api/admin/product-details/delete` | `skuId` | `product_details.sku_id` | `product_main_info.status=DELETED` | 软删除 |
| `GET /api/admin/v2/stores` | `stores[].storeId` | `warehouses.id` | `store_main_info.id` | V2 命名接口 |
| `POST /api/admin/v2/stores/upsert` | `storeId/name/lat/lng` | `warehouses.*` | `store_main_info.*` | 同 warehouses upsert |
| `POST /api/admin/v2/stores/delete` | `storeId` | `warehouses.id` | `store_main_info.status=OFF` | 软下线 |
| `GET /api/admin/v2/store-inventory` | `items[].storeId/skuId/stock` | `warehouse_catalog_items.*` | `store_product_inventory.*` | V2 命名接口 |
| `POST /api/admin/v2/store-inventory/upsert` | `storeId/skuId/stock/status` | `warehouse_catalog_items.*` | `store_product_inventory.*` | 店铺库存维护 |
| `POST /api/admin/v2/store-inventory/delete` | `storeId/skuId` | `warehouse_catalog_items.*` | `store_product_inventory.status=DELETED` | 软删除库存关系 |
| `GET /api/admin/v2/global-products` | `details[].payload.*` | `product_details.payload` | `product_main_info` 及商品子表 | 全局商品维护 |
| `POST /api/admin/v2/global-products/upsert` | `payload.*` | `product_details.payload` | `product_main_info` 及商品子表 | 全局唯一 SKU |
| `POST /api/admin/v2/global-products/delete` | `skuId` | `product_details.sku_id` | `product_main_info.status=DELETED` | 软删除 |
| `GET /api/admin/categories` | `categories[].categoryId` | `shop_categories.category_id` | `product_category.category_id` | 直接映射 |
| `GET /api/admin/categories` | `categories[].icon/sort/status` | `shop_categories.*` | `product_category.icon/sort_order/status` | 直接映射 |
| `POST /api/admin/categories/upsert` | `categoryId/name/icon/sort` | `shop_categories.*` | `product_category.*` | 直接映射 |
| `POST /api/admin/categories/delete` | `categoryId` | `shop_categories.category_id` | `product_category.status=DELETED` | 软删除 |
| `GET /api/admin/banners` | `banners[].bannerId` | `shop_banners.banner_id` | `home_banner_info.banner_id` | 直接映射 |
| `GET /api/admin/banners` | `banners[].imageUrl/linkType/linkValue` | `shop_banners.*` | `home_banner_info.image_url/link_type/link_value` | 直接映射 |
| `POST /api/admin/banners/upsert` | `bannerId/title/imageUrl` | `shop_banners.*` | `home_banner_info.*` | 直接映射 |
| `POST /api/admin/banners/delete` | `bannerId` | `shop_banners.banner_id` | `home_banner_info.status=DELETED` | 软删除 |
| `GET /api/admin/orders` | `orders[].orderId` | `orders.order_id` | `order_main_info.order_id` | 订单模块后续继续完善 |
| `GET /api/admin/orders` | `orders[].warehouseId` | `orders.warehouse_id` | `order_main_info.store_id` | 仓库语义改店铺 |
| `GET /api/admin/orders` | `orders[].items[]` | `orders.items_json` | `order_item_info` | JSON 拆表 |
| `GET /api/admin/orders/:orderId` | `order.*` | `orders.* + orders.items_json` | `order_main_info + order_item_info` | 后续订单路由迁移补全 |
| `POST /api/admin/orders/progress` | `orderId/action` | `orders.status/dispatch_json` | `order_main_info.status/dispatch_status/delivery_status` | 状态推进外壳已迁移 |
