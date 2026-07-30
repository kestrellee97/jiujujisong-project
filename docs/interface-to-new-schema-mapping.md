# 现有接口 -> 新库表字段映射清单

## 1. 文档目的

本文档用于回答两个问题：

1. 当前 `miniprogram`、`admin-miniprogram`、`admin-html` 已经在调用哪些接口。
2. 如果后端切换到新的关系型数据库设计，这些接口分别应该从哪些新表取数、组装哪些 DTO。

本文档暂不改代码，只定义映射关系和缺口。

---

## 2. 适用范围

### 2.1 当前实际调用方

- C 端小程序：[`miniprogram/utils/api.js`](E:\酒局小程序迭代\0520-M10\miniprogram\utils\api.js)
- 管理端小程序：[`admin-miniprogram/utils/api.js`](E:\酒局小程序迭代\0520-M10\admin-miniprogram\utils\api.js)
- 管理端 H5：[`admin-html/src/api.js`](E:\酒局小程序迭代\0520-M10\admin-html\src\api.js)

### 2.2 本文基于的新表

主干表来自：

- [`docs/database-redesign-final.md`](E:\酒局小程序迭代\0520-M10\docs\database-redesign-final.md)

已定义主干表：

- 商品域：`product_category`、`product_main_info`、`product_spec_price_info`、`product_media_info`、`product_text_info`、`product_parameter_info`
- 店铺域：`store_main_info`、`store_service_area`、`store_product_inventory`、`admin_account`、`admin_account_store`
- 订单域：`order_status_dict`、`order_main_info`、`order_item_info`、`order_payment_info`、`order_inventory_reservation`
- 售后域：`after_sale_main_info`、`after_sale_item_info`、`refund_info`

### 2.3 当前新库设计中仍缺失、但前端链路实际需要的支撑表

以下表虽然不在当前主文档里，但要让现有前后端完整打通，建议补齐：

- `content_banner_info`
- `user_main_info`
- `user_wechat_auth`
- `user_address_info`
- `member_profile`
- `member_points_ledger`
- `coupon_main_info`
- `coupon_user_claim`
- `coupon_order_usage`
- `order_status_log`
- `order_dispatch_info`
- `order_dispatch_track`
- `after_sale_progress_log`

---

## 3. 映射原则

### 3.1 商品主数据与店铺库存彻底分离

统一原则：

- 商品全局主数据放商品域表中维护
- 店铺仅维护该商品规格在本店的：
  - 库存
  - 预占库存
  - 上下架状态

也就是：

- `product_*` 负责“这个商品是什么”
- `store_product_inventory` 负责“这个店卖不卖、还有多少”

### 3.2 DTO 由 service 层组装，不回写为 JSON payload

接口返回给前端的结构体，不再直接落库为 `payload_json`。  
正确做法是：

- repository 只查关系表
- service 负责组装 DTO
- route 层只收参、校验、调用 service、返回结果

### 3.3 订单明细必须保留快照

下单后商品信息即使被商家修改，历史订单也必须不受影响。  
因此这些字段必须快照化，落在 `order_item_info`：

- `sku_id_snapshot`
- `product_name_snapshot`
- `spec_name_snapshot`
- `unit_price_scaled_snapshot`

建议补充：

- `actual_paid_amount_scaled_snapshot`

用于后续售后按实付均摊退款。

---

## 4. C 端接口映射

## 4.1 登录与用户身份

### `POST /api/auth/wechat-login`

#### 当前用途

- 小程序 `wx.login` 后，将 `code` 交给后端换取 `openid`
- 后端根据 `openid` 识别用户
- 后续地址、订单、售后都依赖这个用户身份

#### 新表映射

- `user_main_info`
- `user_wechat_auth`

#### 取数/落库建议

- `user_wechat_auth`：
  - `openid`
  - `unionid`
  - `session_key`
  - `last_login_at`
- `user_main_info`：
  - `id`
  - `nickname`
  - `avatar_url`
  - `status`

  tips:user_main_info和user_wechat_auth这两个表应该有关联关系吧,但是我没看出来你如何关联

#### DTO 输出建议

- `user.userId`
- `user.openid`
- `user.nickName`
- `user.avatarUrl`
- `actor.role`
- `actor.operator`

---

## 4.2 地址

### `GET /api/address/list`
### `POST /api/address/upsert`
### `POST /api/address/default`
### `POST /api/address/delete`
### `POST /api/address/reverse`
### `POST /api/address/check`

#### 当前用途

- 用户维护地址库
- 支付页选择地址
- 选择地址后重新匹配店铺与库存
- 逆解析仅作为参考，不是最终展示地址

#### 新表映射

- `user_address_info`
- `store_main_info`
- `store_service_area`
- `store_product_inventory`

#### `user_address_info` 建议字段

- `id`
- `user_id`
- `receiver_name`
- `receiver_phone`
- `province`
- `city`
- `district`
- `reference_address`
- `detail_address`
- `full_address`
- `lat`
- `lng`
- `is_default`
- `created_at`
- `updated_at`

#### 说明

- 前端展示地址时，统一展示 `full_address`
- `reference_address` 仅保存地图逆解析结果，供用户编辑时参考
- `check` 接口不直接依赖地址表本身，但依赖：
  - 店铺坐标
  - 服务范围
  - 店铺库存

#### DTO 输出建议

- 地址列表项：
  - `id`
  - `receiverName`
  - `phone`
  - `city`
  - `detail`
  - `fullAddress`
  - `lat`
  - `lng`
  - `isDefault`

---

## 4.3 首页

### `GET /api/shop/home`

#### 当前用途

- 首页顶部店铺信息
- 分类入口
- Banner
- 秒杀区前 4 个商品
- 本仓/推荐商品列表

#### 新表映射

- `store_main_info`
- `product_category`
- `content_banner_info`
- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `store_product_inventory`

#### DTO 组装建议

##### 店铺信息

来自：

- `store_main_info`

返回：

- `warehouse/store.id`
- `warehouse/store.name`
- `warehouse/store.city`
- `warehouse/store.businessHours`

##### 分类

来自：

- `product_category`

返回：

- `id`
- `name`
- `icon`
- `sortOrder`

##### Banner

来自：

- `content_banner_info`

建议字段：

- `id`
- `title`
- `subtitle`
- `image_url`
- `link_type`
- `link_value`
- `sort_order`
- `status`

##### 秒杀商品

来自：

- `product_main_info.is_flash_sale = 1`
- `product_spec_price_info`
- `product_media_info` 中 `HOME_IMAGE` / `MAIN_IMAGE`
- `store_product_inventory`

规则建议：

- 优先选全局参与秒杀的商品
- 如果首页不再强依赖定位匹配，则首页秒杀区可展示全局前 4 个秒杀商品
- 如果首页仍有店铺上下文，则增加店铺库存过滤
tips: 现在C端展示商品逻辑,应该改成展示全局商品,用户下单时,再根据用户下单,选择库存足够的最近店铺,锁库存,下单,如果没有足够库存了,就给C端返回库存不足,提示用户库存不足,如果没有匹配仓库,那么就给C端返回无匹配仓库,提示用户该地址超出配送范围
##### 推荐商品/商品卡片

来自：

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- 如页面处于店铺上下文，再关联 `store_product_inventory`
tips: 现在C端展示商品逻辑,应该改成展示全局商品,用户下单时,再根据用户下单,选择库存足够的最近店铺,锁库存,下单,如果没有足够库存了,就给C端返回库存不足,提示用户库存不足,如果没有匹配仓库,那么就给C端返回无匹配仓库,提示用户该地址超出配送范围
返回字段建议：

- `skuId`
- `productId`
- `name`
- `shortTitle`
- `subtitle`
- `categoryId`
- `categoryText`
- `abv`
- `homeImage`
- `salePrice`
- `originalPrice`
- `isFlashSale`
- `stock`
- `inventoryStatus`

---

## 4.4 商品详情页

### `GET /api/shop/product/:skuId`

#### 当前用途

- 商品主图
- 轮播图
- 详情图
- 卖点
- 服务标签
- 参数
- 推荐商品
- 价格与秒杀样式

#### 新表映射

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_text_info`
- `product_parameter_info`
- `store_product_inventory`（若带店铺上下文）

#### 字段映射

| 前端字段 | 新表字段 |
|---|---|
| `skuId` | `product_spec_price_info.sku_id` |
| `name` | `product_main_info.product_name` |
| `shortTitle` | `product_main_info.short_title` |
| `subtitle` | `product_main_info.subtitle` |
| `brand` | `product_main_info.brand` |
| `origin` | `product_main_info.origin` |
| `abv` | `product_main_info.abv` |
| `salePrice` | `product_spec_price_info.sale_price_scaled` |
| `originalPrice` | `product_spec_price_info.original_price_scaled` |
| `isFlashSale` | `product_main_info.is_flash_sale` |
| `mainImage` | `product_media_info(media_type='MAIN_IMAGE')` |
| `images` | `product_media_info(media_type='GALLERY_IMAGE')` |
| `detailImages` | `product_media_info(media_type='DETAIL_IMAGE')` |
| `homeImage` | `product_media_info(media_type='HOME_IMAGE')` |
| `sellingPoints` | `product_text_info(text_type='SELLING_POINT')` |
| `serviceTags` | `product_text_info(text_type='SERVICE_TAG')` |
| `guarantee` | `product_text_info(text_type='GUARANTEE')` |
| `details` | `product_text_info(text_type='DETAIL_TEXT')` |
| `parameters` | `product_parameter_info` |

#### 推荐商品

可来自：

- 同分类商品 `product_main_info.category_id`
- 排除当前商品
- 按销量、更新时间、排序规则二选一

---

## 4.5 商品浏览/点单页

### `GET /api/catalog`

#### 当前用途

- 当前你已调整业务为：用户可先浏览全局商品，不强制先匹配店铺
- 只有在下单时按地址匹配店铺和库存

#### 新表映射

分两种模式：

### 模式 A：全局浏览

使用表：

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_category`

不依赖店铺库存，返回全局上架商品。


### 模式 B：店铺上下文浏览

使用表：

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_category`
- `store_product_inventory`

返回当前店铺下可售商品及库存。

tips:不需要店铺上下文浏览

#### DTO 输出建议

- `skuId`
- `productId`
- `name`
- `shortTitle`
- `categoryId`
- `categoryText`
- `homeImage`
- `salePrice`
- `originalPrice`
- `isFlashSale`
- `stock`
- `inventoryStatus`

---

## 4.6 下单链路

### `POST /api/order/preview`
### `POST /api/order/reserve`
### `POST /api/order/create`
### `POST /api/order/address/options`
### `POST /api/order/address/update`

#### 当前用途

- 地址确认后匹配可履约店铺
- 校验库存
- 生成计价结果
- 预占库存
- 创建订单
- 修改待支付订单地址时重新匹配店铺与库存

#### 新表映射

- `user_address_info`
- `store_main_info`
- `store_service_area`
- `store_product_inventory`
- `product_main_info`
- `product_spec_price_info`
- `order_inventory_reservation`
- `order_main_info`
- `order_item_info`

#### `preview` 需要输出的核心 DTO

- 匹配后的店铺信息
- 是否切换店铺
- 店铺库存是否足够
- 商品计价明细
- 汇总金额
- 预计送达时间

#### 字段来源建议

##### 商品单价

- `product_spec_price_info.sale_price_scaled`
- `product_spec_price_info.original_price_scaled`

##### 店铺库存

- `store_product_inventory.stock_qty`
- `store_product_inventory.reserved_qty`
- `store_product_inventory.inventory_status`

##### 订单汇总

计算，不直接存表：

- `goodsTotalAmount`
- `discountAmount`
- `payableAmount`

##### 预计送达

建议由 service 计算：

- 店铺距离
- 基础配送时间
- 忙闲系数

---

## 4.7 订单列表与订单详情

### `GET /api/orders`
### `GET /api/order/:orderId`
### `POST /api/order/pay`
### `POST /api/order/cancel`
### `POST /api/order/fulfill/start`
### `POST /api/order/fulfill/complete`

#### 当前用途

- 订单列表
- 订单详情
- 支付状态
- 配送状态
- 售后摘要
- 时间轴

#### 新表映射

- `order_main_info`
- `order_item_info`
- `order_payment_info`
- `order_status_log`
- `order_dispatch_info`
- `order_dispatch_track`
- `after_sale_main_info`
- `after_sale_item_info`
- `refund_info`
- `store_main_info`

#### 订单列表项 DTO 建议

- `orderId`
- `orderNo`
- `status`
- `storeName`
- `createdAt`
- `payableAmount`
- `actualPaidAmount`
- `itemCount`
- `itemsPreview`
- `afterSaleSummary`

#### 订单详情 DTO 建议

- 主信息：`order_main_info`
- 商品明细：`order_item_info`
- 支付信息：`order_payment_info`
- 状态时间轴：`order_status_log`
- 配送信息：`order_dispatch_info`
- 配送轨迹：`order_dispatch_track`
- 售后摘要：`after_sale_main_info + after_sale_item_info + refund_info`

#### 必补字段建议

在 `order_main_info` 建议追加：

- `actual_paid_amount_scaled`
- `selected_address_id`
- `receiver_lat`
- `receiver_lng`

在 `order_item_info` 建议追加：

- `actual_paid_amount_scaled_snapshot`

这是售后按实付退款的前提。

---

## 4.8 会员

### `GET /api/member/profile`
### `GET /api/member/benefits`

#### 新表映射

- `member_profile`
- `member_points_ledger`
- `coupon_user_claim`
- `coupon_main_info`

#### DTO 输出建议

- `level`
- `points`
- `totalEarnedPoints`
- `totalSpentAmount`
- `totalOrderCount`
- `pointsLedger`
- `benefits`

---

## 4.9 优惠券

### `POST /api/member/coupon/claim`
### `GET /api/member/coupons`

#### 新表映射

- `coupon_main_info`
- `coupon_user_claim`
- `coupon_order_usage`

#### 说明

虽然当前优惠券业务暂缓，但接口与页面结构仍在，建议数据库层保留标准结构，不要再把券信息塞进订单 summary JSON。

---

## 4.10 售后

### `POST /api/aftersale/apply`
### `GET /api/aftersale/list`
### `GET /api/aftersale/:afterSaleId`
### `POST /api/aftersale/remind`

#### 当前用途

- 用户申请售后
- 用户查看售后列表
- 用户查看售后进度
- 用户催处理

#### 新表映射

- `after_sale_main_info`
- `after_sale_item_info`
- `refund_info`
- `after_sale_progress_log`

#### 售后申请所需字段

申请时要基于：

- `order_item_info.actual_paid_amount_scaled_snapshot`
- 已售后完成数量

计算：

- 最大可申请数量
- 本次申请退款金额

#### DTO 输出建议

- `afterSaleId`
- `afterSaleNo`
- `orderId`
- `type`
- `status`
- `requestedAmount`
- `approvedAmount`
- `items`
- `progressLogs`
- `remindCount`
- `lastRemindedAt`

#### 必补逻辑

- 一个订单商品行如果已完成部分售后，新的可申请数量 = 原数量 - 已完成售后数量
- `progressLogs` 不能再从同一个申请页面临时拼，应来自独立日志表

---

## 5. 管理端接口映射

## 5.1 后台账号

### `POST /api/admin/auth/login`
### `GET /api/admin/auth/me`
### `GET /api/admin/accounts`
### `POST /api/admin/accounts/upsert`
### `POST /api/admin/accounts/delete`

#### 新表映射

- `admin_account`
- `admin_account_store`

#### DTO 输出建议

- `accountId`
- `username`
- `displayName`
- `role`
- `status`
- `authorizedStores`

---

## 5.2 店铺 CRUD

### `GET /api/admin/warehouses`
### `POST /api/admin/warehouses/upsert`
### `POST /api/admin/warehouses/delete`

#### 新表映射

- `store_main_info`
- `store_service_area`

#### DTO 输出建议

- `id`
- `storeName`
- `city`
- `lat`
- `lng`
- `businessHours`
- `serviceRadius`
- `serviceAreaPolygon`
- `status`

---

## 5.3 全局商品 CRUD

### `GET /api/admin/product-details`
### `POST /api/admin/product-details/upsert`
### `POST /api/admin/product-details/delete`

#### 新表映射

- `product_main_info`
- `product_spec_price_info`
- `product_media_info`
- `product_text_info`
- `product_parameter_info`

#### 说明

这里已经不应该再是“按店铺一份商品详情”。  
应该是全局唯一一份商品详情。

#### DTO 输出建议

- `productId`
- `skuId`
- `merchantCode`
- `productName`
- `shortTitle`
- `subtitle`
- `categoryId`
- `brand`
- `origin`
- `abv`
- `isFlashSale`
- `salePrice`
- `originalPrice`
- `homeImage`
- `mainImage`
- `galleryImages`
- `detailImages`
- `sellingPoints`
- `serviceTags`
- `guarantee`
- `parameters`

---

## 5.4 店铺库存 CRUD

### `GET /api/admin/catalog`
### `POST /api/admin/catalog/upsert`
### `POST /api/admin/catalog/delete`

#### 新表映射

- `store_product_inventory`
- 只读关联：
  - `product_main_info`
  - `product_spec_price_info`

#### 说明

这个接口只应该维护：

- `store_main_info_id`
- `product_spec_price_info_id`
- `stock_qty`
- `reserved_qty`
- `inventory_status`

不应该再编辑：

- 商品名
- 商品价格
- 商品详情图

这些应归全局商品维护。

---

## 5.5 分类与 Banner

### `GET /api/admin/categories`
### `POST /api/admin/categories/upsert`
### `POST /api/admin/categories/delete`

映射：

- `product_category`

### `GET /api/admin/banners`
### `POST /api/admin/banners/upsert`
### `POST /api/admin/banners/delete`

映射：

- `content_banner_info`

---

## 5.6 管理端订单与履约

### `GET /api/admin/orders`
### `GET /api/admin/orders/:orderId`
### `POST /api/admin/orders/progress`
### `GET /api/dispatch/board`
### `POST /api/dispatch/accept`
### `POST /api/dispatch/stage`
### `GET /api/dispatch/track/:orderId`

#### 新表映射

- `order_main_info`
- `order_item_info`
- `order_status_log`
- `order_dispatch_info`
- `order_dispatch_track`
- `store_main_info`
- `admin_account`

#### 特别说明

你当前业务里“骑手就是登录后台的账号”，因此：

- `order_dispatch_info.accepted_by_admin_id` 可直接指向 `admin_account.id`
- 不一定必须单独建 `rider` 表

但如果未来要扩展专职配送员，再单独抽 `rider_profile`。

---

## 5.7 管理端售后

### `GET /api/aftersale/list`
### `POST /api/aftersale/review`
### `POST /api/aftersale/progress`
### `POST /api/aftersale/refund/request`

#### 新表映射

- `after_sale_main_info`
- `after_sale_item_info`
- `refund_info`
- `after_sale_progress_log`

---

## 6. 当前新库设计的主要缺口清单

## 6.1 缺少用户主档与微信授权拆分

当前必须补：

- `user_main_info`
- `user_wechat_auth`

否则微信登录、头像昵称、openid 绑定、地址归属都没有规范落点。

## 6.2 缺少用户地址正式表

当前必须补：

- `user_address_info`

否则支付页选择地址、地址库、新增地址、默认地址都无法规范落地。

## 6.3 缺少 Banner 表

当前必须补：

- `content_banner_info`

否则首页广告位仍只能沿用旧 `shop_banners`。

## 6.4 缺少会员与积分表

当前建议补：

- `member_profile`
- `member_points_ledger`

## 6.5 缺少订单/售后进度日志表

当前必须补：

- `order_status_log`
- `after_sale_progress_log`

否则前端时间轴和进度节点只能继续从状态字段硬拼。

## 6.6 缺少配送信息与轨迹表

当前建议补：

- `order_dispatch_info`
- `order_dispatch_track`

否则 admin 小程序“待接单 / 待配送 / 路线轨迹”仍然会过度依赖 `orders.payload` 式扩展字段。

---

## 7. 推荐的落地顺序

1. 先补齐支撑表设计
2. 再写 repository 查询接口
3. 再定义 service DTO
4. 最后替换 route 层实现

不建议直接一边改 route 一边改库，否则很容易重复返工。
