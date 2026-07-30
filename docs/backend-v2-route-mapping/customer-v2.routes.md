# customer-v2.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/customer-v2.routes.js`

V2 实现：`backend-V2/app/modules/customer_v2/router.py`

说明：C 端展示商品改为全局商品，不需要店铺上下文；下单预览/预留时再按用户选择地址匹配最近可配送且库存足够的店铺。订单预留拆成 `order_reservation_info` 和 `order_reservation_item`，订单正式创建落 `order_main_info` 和 `order_item_info`。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/customer/v2/home` | `banners[]` | `shop_banners` | `home_banner_info` | 直接映射 |
| `GET /api/customer/v2/home` | `categories[]` | `shop_categories` | `product_category` | 直接映射 |
| `GET /api/customer/v2/home` | `flashGoods[]` | `product_details.payload.isFlashSale` + 库存汇总 | `product_main_info.is_flash_sale` + `store_product_inventory` 汇总 | 全局商品展示 |
| `GET /api/customer/v2/home` | `hotGoods[]` | `product_details.payload` + 目录库存 | `product_main_info` + 商品子表 | 全局商品展示 |
| `GET /api/customer/v2/catalog` | `items[].skuId` | `product_spec_price_info.sku_id` 或 `product_details.payload.skuId` | `product_main_info.sku_id` | 全局商品 |
| `GET /api/customer/v2/catalog` | `items[].name` | `product_main_info.product_name` | `product_main_info.name` | 直接映射 |
| `GET /api/customer/v2/catalog` | `items[].categoryId/categoryText` | `product_category` | `product_main_info.category_id` + `product_category.name` | 关联分类 |
| `GET /api/customer/v2/catalog` | `items[].price/salePrice` | `product_spec_price_info.sale_price_scaled` | `product_main_info.sale_price` | 价格字段统一到到手价 |
| `GET /api/customer/v2/catalog` | `items[].originalPrice` | `product_spec_price_info.original_price_scaled` | `product_main_info.original_price` | 划线价 |
| `GET /api/customer/v2/catalog` | `items[].availableStock` | `store_product_inventory.stock_qty - reserved_qty` 聚合 | `store_product_inventory.stock - reserved_stock` 聚合 | 全店铺可售汇总 |
| `GET /api/customer/v2/catalog` | `items[].homeImage/mainImage` | `product_media_info.media_type` | `product_media_info.media_type=HOME/MAIN` | 图片拆表 |
| `GET /api/customer/v2/product/:skuId` | `goods.*` | `product_details.payload` | `product_main_info` + 商品子表 | service 层 DTO |
| `GET /api/customer/v2/product/:skuId` | `detail.images[]` | `product_details.payload.images` | `product_media_info.media_type=CAROUSEL` | JSON 拆表 |
| `GET /api/customer/v2/product/:skuId` | `detail.detailImages[]` | `product_details.payload.detailImages` | `product_media_info.media_type=DETAIL` | JSON 拆表 |
| `GET /api/customer/v2/product/:skuId` | `detail.sellingPoints/serviceTags/details` | `product_details.payload.*` | `product_text_info` | JSON 拆表 |
| `GET /api/customer/v2/product/:skuId` | `detail.parameters[]` | `product_details.payload.parameters` | `product_parameter_info` | JSON 拆表 |
| `POST /api/customer/v2/order/draft` | `items[].skuId/qty` | 临时订单 JSON | `order_main_info` + `order_item_info` | 创建 DRAFT 订单 |
| `POST /api/customer/v2/order/draft` | `couponCode` | 订单扩展字段 | 后续接 `coupon_usage_info` | 本轮先保留参数，不应用优惠 |
| `POST /api/customer/v2/order/preview` | `items[].skuId/qty` | 订单预览内存对象 | `product_main_info` + `store_product_inventory` | 按地址匹配店铺并校验库存 |
| `POST /api/customer/v2/order/preview` | `selectedAddressText` | 预览参数 | 不落库 | 仅预览 |
| `POST /api/customer/v2/order/preview` | `lat/lng` | 预览参数 | `store_main_info.lat/lng/service_radius_km` | 用于匹配店铺 |
| `POST /api/customer/v2/order/preview` | `warehouse` | 匹配仓库对象 | `store_main_info` | 对外仍兼容 warehouse 字段 |
| `POST /api/customer/v2/order/preview` | `summary.goodsAmount/deliveryFee/totalAmount` | service 计算 | service 计算 | 不落库 |
| `POST /api/customer/v2/order/reserve` | `reservation.reservationToken` | `order_reservations.token` | `order_reservation_info.reservation_token` | 预留 token |
| `POST /api/customer/v2/order/reserve` | `items[]` | `order_reservations.items_json` | `order_reservation_item` | JSON 拆表 |
| `POST /api/customer/v2/order/reserve` | `summary.*` | `order_reservations.summary_json` | `order_reservation_info.goods_amount/delivery_fee/discount_amount/total_amount` | JSON 拆字段 |
| `POST /api/customer/v2/order/reserve` | `reservedStock` | `store_product_inventory.reserved_qty` | `store_product_inventory.reserved_stock` | 下单预留库存 |
| `POST /api/customer/v2/order/create` | `reservationToken` | `order_reservations.token` | `order_reservation_info.reservation_token` | 预留转正式订单 |
| `POST /api/customer/v2/order/create` | `order.orderId` | `orders.order_id` | `order_main_info.order_id` | 直接映射 |
| `POST /api/customer/v2/order/create` | `order.items[]` | `orders.items_json` | `order_item_info` | JSON 拆表 |
| `GET /api/customer/v2/order/:orderId` | `order.*` | `orders.* + orders.items_json` | `order_main_info + order_item_info` | service 层 DTO |
| `GET /api/customer/v2/orders` | `orders[]` | `orders` | `order_main_info` | 按用户和状态查询 |
| `POST /api/customer/v2/order/cancel` | `orderId/reason` | `orders.status` + 取消原因 | `order_main_info.status` | 取消后释放 reserved_stock |
| `POST /api/customer/v2/order/pay` | `orderId` | `orders.status/payment_json` | `order_main_info.status/paid_amount` | 当前 V2 为本地支付确认 |
| `POST /api/customer/v2/order/pay` | `stock` | `warehouse_catalog_items.stock/reserved` | `store_product_inventory.stock/reserved_stock` | 支付时扣减库存 |
| `POST /api/customer/v2/order/address/options` | `addresses[]` | `user_addresses` | `customer_address` | 扫描用户地址库并预览匹配结果 |
| `POST /api/customer/v2/order/address/update` | `selectedAddressText/lat/lng` | `orders.address_json` | `order_main_info.delivery_address/lat/lng/store_id` | 修改地址后重新匹配店铺 |
