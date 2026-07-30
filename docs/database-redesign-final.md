# 数据库重构后设计文档

> 版本：v1  
> 说明：本文档对应新增 migration `20260622_001_relational_business_redesign`。  
> 约定：时间字段使用毫秒级时间戳，SQLite `INTEGER` 可安全存储当前业务时间戳。价格/金额字段使用整数缩放存储，字段名带 `_scaled`，表示真实金额乘以 `10000` 后保存，用于支持小数点后 4 位并避免浮点误差。`sku_id` 是规格级业务编码，由后端生成并保证全局唯一；规格记录主键仍使用 `product_spec_price_info.id`。

## 商品相关表

### 表名：`product_category`

商品分类表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 分类ID | 分类唯一主键 | 是 |
| `category_name` | 分类名称 | 如啤酒、白酒、洋酒 | 是 |
| `merchant_code` | 商家编码 | 商家侧分类编码，可为空 | 否 |
| `icon` | 分类图标 | 分类图标、图标名或图片地址 | 否 |
| `sort_order` | 排序值 | 越小越靠前，默认 `0` | 是 |
| `status` | 分类状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`product_main_info`

商品主信息表。一个商品一条记录，商品级字段放在这里。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 商品主信息ID | 商品唯一主键 | 是 |
| `merchant_code` | 商家编码 | 商家侧商品编码，全局唯一 | 是 |
| `product_name` | 商品名称 | 商品正式名称 | 是 |
| `short_title` | 短标题 | 商品卡片或详情页短标题，可为空 | 否 |
| `subtitle` | 副标题 | 商品详情页副标题，可为空 | 否 |
| `category_id` | 商品分类ID | 关联 `product_category.id` | 是 |
| `brand` | 品牌 | 商品品牌，可为空 | 否 |
| `origin` | 产地 | 商品产地，可为空 | 否 |
| `abv` | 酒精度 | 商品级酒精度，如 `40%`、`5%vol`，可为空 | 否 |
| `is_flash_sale` | 是否参加秒杀 | 商品级字段；该商品下所有规格一起参与秒杀，`0/1` | 是 |
| `status` | 商品状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`product_spec_price_info`

商品规格与价格信息表。一个商品可以有多个规格，每个规格对应一个 SKU。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 规格价格ID | 规格记录主键 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `sku_id` | SKU编码 | 规格级业务编码，由后端生成，全局唯一 | 是 |
| `spec_name` | 规格名称 | 如 `500ml*12`、`700ml` | 是 |
| `sale_price_scaled` | 销售价 | 当前到手价乘以 `10000` 后保存 | 是 |
| `original_price_scaled` | 原价 | 划线价乘以 `10000` 后保存 | 是 |
| `per_order_limit` | 单次限购数量 | 单笔订单最多购买数量，`0` 表示不限购 | 是 |
| `status` | 规格状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`product_media_info`
product_media_info的字段如下:
id
product_main_info_id
HOME_IMAGE
MAIN_IMAGE
GALLERY_IMAGE
DETAIL_IMAGE
created_at
updated_at
商品图文信息表。存首页图、主图、轮播图、详情图等。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 图文ID | 图文记录主键 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `media_type` | 媒体类型 | `HOME_IMAGE` / `MAIN_IMAGE` / `GALLERY_IMAGE` / `DETAIL_IMAGE` | 是 |
| `media_url` | 媒体地址 | 图片或资源 URL | 是 |
| `sort_order` | 排序值 | 多图排序，默认 `0` | 是 |
| `status` | 状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`product_text_info`

商品文本信息表。存卖点、服务标签、详情文案、保障说明等。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 文本ID | 文本记录主键 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `text_type` | 文本类型 | `SELLING_POINT` / `SERVICE_TAG` / `DETAIL_TEXT` / `GUARANTEE` | 是 |
| `content` | 文本内容 | 具体展示文案 | 是 |
| `sort_order` | 排序值 | 多条文本排序，默认 `0` | 是 |
| `status` | 状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`product_parameter_info`

商品参数信息表。当前保留为扩展表；常用固定字段已尽量放入 `product_main_info`。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 参数ID | 参数记录主键 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `param_name` | 参数名称 | 扩展参数名称，如包装、保质期、适饮温度等 | 是 |
| `param_value` | 参数值 | 扩展参数值 | 是 |
| `sort_order` | 排序值 | 参数展示顺序，默认 `0` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

## 店铺相关表

### 表名：`store_main_info`

店铺主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 店铺ID | 店铺主键 | 是 |
| `store_name` | 店铺名称 | 前端展示名称 | 是 |
| `city` | 城市 | 店铺所在城市 | 是 |
| `lat` | 纬度 | 店铺中心点纬度 | 是 |
| `lng` | 经度 | 店铺中心点经度 | 是 |
| `business_hours` | 营业时间 | 如 `09:00-23:00` | 是 |
| `status` | 店铺状态 | `ON` / `OFF`，默认 `ON` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`store_service_area`

店铺服务范围表。支持半径模式和多边形模式。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 服务范围ID | 主键 | 是 |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 |
| `is_point_area` | 是否使用多边形服务范围 | `0` 表示使用服务半径，`1` 表示使用多边形点位 | 是 |
| `service_radius` | 服务半径 | 非多边形模式下使用，单位 km，默认 `5` | 是 |
| `point_order` | 点位顺序 | 多边形模式下点位顺序；半径模式为 `0` | 是 |
| `lat` | 纬度 | 多边形点纬度；半径模式可为空 | 否 |
| `lng` | 经度 | 多边形点经度；半径模式可为空 | 否 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`store_product_inventory`

店铺商品规格库存表。库存精确到商品规格。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 库存ID | 主键 | 是 |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `product_spec_price_info_id` | 商品规格价格ID | 关联 `product_spec_price_info.id` | 是 |
| `stock_qty` | 实际库存 | 当前库存数量，默认 `0` | 是 |
| `reserved_qty` | 预占库存 | 已下单未释放或未扣减数量，默认 `0` | 是 |
| `inventory_status` | 库存状态 | `ON` / `OFF`，表示该店是否售卖该规格，默认 `OFF` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

唯一约束：`store_main_info_id + product_spec_price_info_id`。

### 表名：`admin_account`

后台账号表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 账号ID | 主键 | 是 |
| `username` | 登录账号 | 唯一登录名 | 是 |
| `password_hash` | 密码哈希 | 加密后密码 | 是 |
| `salt` | 密码盐 | 密码加盐 | 是 |
| `role` | 角色 | `admin` / `merchant` | 是 |
| `display_name` | 显示名称 | 后台展示名称，可为空 | 否 |
| `status` | 账号状态 | `ACTIVE` / `DISABLED`，默认 `ACTIVE` | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`admin_account_store`

后台账号店铺授权表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 授权ID | 主键 | 是 |
| `admin_account_id` | 账号ID | 关联 `admin_account.id` | 是 |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 |
| `created_at` | 创建时间 | 授权创建时间 | 是 |

唯一约束：`admin_account_id + store_main_info_id`。

## 订单相关表

### 表名：`order_status_dict`

订单状态字典表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `status_code` | 状态编码 | 订单状态数字编码 | 是 |
| `status_name` | 状态名称 | 状态展示名，如待支付、已支付、履约中 | 是 |
| `status_desc` | 状态描述 | 状态含义说明，可为空 | 否 |
| `sort_order` | 排序值 | 状态展示顺序，默认 `0` | 是 |

### 表名：`order_main_info`

订单主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 订单ID | 主键 | 是 |
| `order_no` | 订单号 | 对外展示订单号，全局唯一 | 是 |
| `user_id` | 用户ID | 下单用户 | 是 |
| `store_main_info_id` | 店铺ID | 履约店铺 | 是 |
| `receiver_name` | 收件人 | 收货人姓名 | 是 |
| `receiver_phone` | 手机号 | 收货人手机号 | 是 |
| `receiver_address` | 收货地址 | 收货地址完整文本 | 是 |
| `order_status` | 订单状态 | 数字状态码，关联 `order_status_dict.status_code` | 是 |
| `total_amount_scaled` | 商品总额 | 优惠前金额乘以 `10000` 后保存 | 是 |
| `discount_amount_scaled` | 优惠金额 | 优惠券、满减等优惠金额乘以 `10000` 后保存 | 是 |
| `payable_amount_scaled` | 应付金额 | 最终应付金额乘以 `10000` 后保存 | 是 |
| `pay_expire_at` | 支付过期时间 | 待支付订单的过期时间 | 否 |
| `paid_at` | 支付时间 | 支付成功时间 | 否 |
| `completed_at` | 完成时间 | 订单完成时间 | 否 |
| `cancelled_at` | 取消时间 | 订单取消时间 | 否 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`order_item_info`

订单商品明细表。必须绑定到规格级商品，并存规格级快照。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 订单商品ID | 主键 | 是 |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 |
| `product_spec_price_info_id` | 商品规格价格ID | 关联 `product_spec_price_info.id` | 是 |
| `sku_id_snapshot` | SKU编码快照 | 下单时 SKU 编码 | 是 |
| `product_name_snapshot` | 商品名称快照 | 下单时商品名称 | 是 |
| `spec_name_snapshot` | 规格名称快照 | 下单时规格名称 | 是 |
| `unit_price_scaled_snapshot` | 单价快照 | 下单时成交单价乘以 `10000` 后保存 | 是 |
| `qty` | 数量 | 购买数量 | 是 |
| `line_amount_scaled` | 小计金额 | 单价乘以数量后再乘以 `10000` 保存 | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`order_payment_info`

订单支付信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 支付ID | 主键 | 是 |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 |
| `payment_no` | 支付单号 | 内部支付单号，全局唯一 | 是 |
| `transaction_id` | 三方交易号 | 微信支付交易号，可为空 | 否 |
| `payment_status` | 支付状态 | `PENDING` / `SUCCESS` / `FAILED` / `CLOSED` | 是 |
| `paid_amount_scaled` | 支付金额 | 实际支付金额乘以 `10000` 后保存 | 是 |
| `paid_at` | 支付时间 | 支付成功时间；微信返回字符串时间时由后端转换为毫秒时间戳 | 否 |
| `callback_at` | 回调时间 | 微信回调时间；由后端转换为毫秒时间戳 | 否 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`order_inventory_reservation`

订单库存预占表。库存预占精确到规格。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 预占ID | 主键 | 是 |
| `reservation_token` | 预占令牌 | 下单确认使用 | 是 |
| `order_main_info_id` | 订单ID | 创建订单后绑定，预占阶段可为空 | 否 |
| `store_main_info_id` | 店铺ID | 预占店铺 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联商品 | 是 |
| `product_spec_price_info_id` | 商品规格价格ID | 关联规格 | 是 |
| `sku_id_snapshot` | SKU编码快照 | 预占时 SKU 编码 | 是 |
| `reserved_qty` | 预占数量 | 锁定库存数量 | 是 |
| `reservation_status` | 预占状态 | `ACTIVE` / `CONFIRMED` / `RELEASED` / `EXPIRED` | 是 |
| `expires_at` | 过期时间 | 预占过期时间 | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

## 售后相关表

### 表名：`after_sale_main_info`

售后主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 售后ID | 主键 | 是 |
| `after_sale_no` | 售后单号 | 对外展示单号，全局唯一 | 是 |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 |
| `user_id` | 用户ID | 申请用户 | 是 |
| `after_sale_type` | 售后类型 | `REFUND` / `RETURN` / `RESEND` | 是 |
| `after_sale_status` | 售后状态 | 申请、审核、处理中、完成、拒绝等 | 是 |
| `reason` | 售后原因 | 用户填写原因，可为空 | 否 |
| `requested_amount_scaled` | 申请金额 | 用户申请退款金额乘以 `10000` 后保存 | 是 |
| `approved_amount_scaled` | 审核金额 | 实际批准金额乘以 `10000` 后保存 | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`after_sale_item_info`

售后商品明细表。必须绑定到规格级商品。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 售后商品ID | 主键 | 是 |
| `after_sale_main_info_id` | 售后ID | 关联 `after_sale_main_info.id` | 是 |
| `order_item_info_id` | 订单商品ID | 关联原订单商品行 | 是 |
| `product_main_info_id` | 商品主信息ID | 关联商品 | 是 |
| `product_spec_price_info_id` | 商品规格价格ID | 关联规格 | 是 |
| `sku_id_snapshot` | SKU编码快照 | 售后时 SKU 编码快照 | 是 |
| `product_name_snapshot` | 商品名称快照 | 售后时商品名称 | 是 |
| `spec_name_snapshot` | 规格名称快照 | 售后时规格名称 | 是 |
| `qty` | 售后数量 | 退款、退货、换货数量 | 是 |
| `refund_amount_scaled` | 退款金额 | 该商品行退款金额乘以 `10000` 后保存 | 是 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |

### 表名：`refund_info`

退款信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 |
|---|---|---|---|
| `id` | 退款ID | 主键 | 是 |
| `after_sale_main_info_id` | 售后ID | 关联售后 | 是 |
| `order_main_info_id` | 订单ID | 关联订单 | 是 |
| `refund_no` | 退款单号 | 内部退款单号，全局唯一 | 是 |
| `third_refund_no` | 三方退款单号 | 微信退款单号，可为空 | 否 |
| `refund_status` | 退款状态 | `REQUESTED` / `SUCCESS` / `FAILED` | 是 |
| `refund_amount_scaled` | 退款金额 | 实际退款金额乘以 `10000` 后保存 | 是 |
| `requested_at` | 发起时间 | 退款发起时间 | 是 |
| `done_at` | 完成时间 | 退款完成时间 | 否 |
| `created_at` | 创建时间 | 后端自动生成的毫秒时间戳 | 是 |
| `updated_at` | 更新时间 | 后端自动生成的毫秒时间戳 | 是 |

