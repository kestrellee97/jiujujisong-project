# cart.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/cart.routes.js`

V2 实现：`backend-V2/app/modules/cart/router.py`

说明：旧购物车使用 `state_kv` 的 `cart:<userId>` JSON 保存整车。V2 拆为购物车主表 `cart_main_info` 和购物车明细表 `cart_item_info`。购物车展示商品信息从全局商品表读取，不再依赖先匹配店铺。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/cart` | `cart.userId` | `state_kv.key = cart:<userId>` | `cart_main_info.user_id` | JSON 拆表 |
| `GET /api/cart` | `cart.selectedAddressText` | `state_kv.value.selectedAddressText` | `cart_main_info.selected_address_text` | JSON 拆字段 |
| `GET /api/cart` | `cart.selectedCoords.lat` | `state_kv.value.selectedCoords.lat` | `cart_main_info.selected_lat` | JSON 拆字段 |
| `GET /api/cart` | `cart.selectedCoords.lng` | `state_kv.value.selectedCoords.lng` | `cart_main_info.selected_lng` | JSON 拆字段 |
| `GET /api/cart` | `cart.items[].skuId` | `state_kv.value.items[].skuId` | `cart_item_info.sku_id` | JSON 拆表 |
| `GET /api/cart` | `cart.items[].qty` | `state_kv.value.items[].qty` | `cart_item_info.qty` | JSON 拆表 |
| `GET /api/cart` | `cart.items[].checked` | `state_kv.value.items[].checked` | `cart_item_info.checked` | JSON 拆表 |
| `GET /api/cart` | `cart.shopItems[].name` | `enrichCartForShop()` 从商品 JSON/目录组装 | `product_main_info.name` | service 层 DTO 组装 |
| `GET /api/cart` | `cart.shopItems[].price` | `enrichCartForShop()` 从商品 JSON/目录组装 | `product_main_info.sale_price` | 全局商品价格 |
| `GET /api/cart` | `cart.shopItems[].originalPrice` | `enrichCartForShop()` 从商品 JSON/目录组装 | `product_main_info.original_price` | 全局商品原价 |
| `GET /api/cart` | `cart.shopItems[].homeImage/mainImage` | `product_details.payload.homeImage/mainImage` | `product_media_info.media_type=HOME/MAIN` | 图片拆表 |
| `GET /api/cart` | `cart.summary.count` | `state_kv.value.items[]` 汇总 | `cart_item_info.qty` 汇总 | service 层计算 |
| `GET /api/cart` | `cart.summary.amount` | `enrichCartForShop()` 汇总 | `cart_item_info.qty * product_main_info.sale_price` | service 层计算 |
| `POST /api/cart/address` | `selectedAddressText` | `state_kv.value.selectedAddressText` | `cart_main_info.selected_address_text` | JSON 拆字段 |
| `POST /api/cart/address` | `selectedCoords.lat/lng` | `state_kv.value.selectedCoords.lat/lng` | `cart_main_info.selected_lat/selected_lng` | JSON 拆字段 |
| `POST /api/cart/item` | `skuId` | `state_kv.value.items[].skuId` | `cart_item_info.sku_id` | 加购前校验 `product_main_info` |
| `POST /api/cart/item` | `qty` | `state_kv.value.items[].qty` | `cart_item_info.qty` | 已存在则累加 |
| `POST /api/cart/item` | `checked` | `state_kv.value.items[].checked` | `cart_item_info.checked` | 直接映射 |
| `POST /api/cart/item/update` | `skuId` | `state_kv.value.items[].skuId` | `cart_item_info.sku_id` | 定位购物车明细 |
| `POST /api/cart/item/update` | `qty` | `state_kv.value.items[].qty` | `cart_item_info.qty` | `qty<=0` 删除明细 |
| `POST /api/cart/item/update` | `checked` | `state_kv.value.items[].checked` | `cart_item_info.checked` | 直接映射 |
| `POST /api/cart/item/remove` | `skuId` | `state_kv.value.items[].skuId` | `cart_item_info.sku_id` | 删除该用户该 SKU 明细 |
| `POST /api/cart/clear` | `cart.items=[]` | `state_kv.value.items=[]` | 删除 `cart_item_info` 当前用户明细 | 主表保留地址信息 |
