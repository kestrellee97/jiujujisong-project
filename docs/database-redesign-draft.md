# 数据库重构设计草案

> 版本：v1 草案  
> 目的：先统一业务实体和关系型表结构，后续再按本文档重构 repository / service / route / DTO。  
> 说明：`是否必填` 中的“是”表示数据库层建议 `NOT NULL`。

## 一、核心设计原则

1. 数据库存储业务事实，不直接存前端返回 DTO。
2. 商品主数据、规格价格、图文详情、店铺库存拆表管理。
3. 店铺库存必须精确到“商品 + 规格”维度。
4. 订单和售后商品行必须存规格级快照，避免后续商品信息修改影响历史订单。
5. Route 层只负责参数接收、鉴权、调用 Service、返回 DTO。
6. Service 层负责业务逻辑和 DTO 组装。
7. Repository 层只负责数据库读写。

## 二、关于 SKU ID 的说明

`sku_id` 通常表示 Stock Keeping Unit，即“库存计量单元”。

如果一个商品有多个规格，例如：

- 商品：格兰威特威士忌
- 规格 A：700ml
- 规格 B：1000ml

那么每个规格都应该是一个独立 SKU，因为价格、库存、订单明细、售后明细都需要精确到规格。

在本次设计里，可以这样理解：

- `product_main_info.id`：商品主信息 ID，代表“这个商品”。
- `product_spec_price_info.id`：商品规格价格 ID，代表“这个商品下的某个具体规格”。
- `sku_id`：业务上的 SKU 编码，可以放在 `product_spec_price_info.sku_id` 中。

所以你的理解基本正确：**规格表的一条记录就是一个 SKU**。  
但不建议直接把 `product_spec_price_info.id` 当作 `sku_id` 使用，因为：

- `id` 是数据库主键，偏内部。
- `sku_id` 是业务编码，可能需要给商家、订单、库存、接口长期引用。

推荐保留两个字段：

- `id`：规格记录主键。
- `sku_id`：规格业务编码，唯一。

## 三、商品相关表

### 表名：`product_category`

商品分类表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 分类ID | 分类唯一主键 | 是 | `TEXT PRIMARY KEY` |
| `category_name` | 分类名称 | 如啤酒、白酒、洋酒 | 是 | `TEXT` |
| `merchant_code` | 商家编码 | 商家侧分类编码，可选 | 否 | `TEXT` |
| `icon` | 分类图标 | 分类图标、图标名或图片地址 | 否 | `TEXT` |
| `sort_order` | 排序值 | 越小越靠前 | 是 | `INTEGER DEFAULT 0` |
| `status` | 分类状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`product_main_info`

商品主信息表。一个商品一条记录。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 商品主信息ID | 商品唯一主键 | 是 | `TEXT PRIMARY KEY` |
| `merchant_code` | 商家编码 | 商家侧商品编码 | 是 | `TEXT UNIQUE` |
| `product_name` | 商品名称 | 商品正式名称 | 是 | `TEXT` |
| `short_title` | 短标题 | 商品卡片或详情页短标题 | 否 | `TEXT` |
| `subtitle` | 副标题 | 商品详情页副标题 | 否 | `TEXT` |
| `category_id` | 商品分类ID | 关联 `product_category.id` | 是 | `TEXT` |
| `brand` | 品牌 | 商品品牌 | 否 | `TEXT` |
| `origin` | 产地 | 商品产地 | 否 | `TEXT` |
| `is_flash_sale` | 是否参加秒杀 | 商品级字段；该商品下所有规格一起参与秒杀 | 是 | `INTEGER DEFAULT 0` |
| `status` | 商品状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |
tips:创建时间和更新时间由后端来自动生成时间戳,INTEGER能够存储时间戳的长度吗


### 表名：`product_spec_price_info`

商品规格与价格信息表。一个商品可以有多个规格；每个规格对应一个 SKU。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 规格价格ID | 规格记录主键 | 是 | `TEXT PRIMARY KEY` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `sku_id` | SKU编码 | 规格级业务编码，唯一 | 是 | `TEXT UNIQUE` |
| `spec_name` | 规格名称 | 如 `500ml*12`、`700ml` | 是 | `TEXT` |
| `abv` | 酒精度/规格补充 | 如 `40%`、`5%vol` | 否 | `TEXT` |
| `sale_price` | 销售价 | 当前到手价 | 是 | `REAL DEFAULT 0` |
| `original_price` | 原价 | 划线价 | 是 | `REAL DEFAULT 0` |
| `per_order_limit` | 单次限购数量 | 单笔订单最多购买数量 | 否 | `INTEGER` |
| `status` | 规格状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |
todo: 酒精度数 abv放在商品主信息中,价格相关的字段类型应该是可以存储小数点后4位的数字类型 sku_id要保存的话,也应该由后端自动生成随机数字ID,且全局唯一,推荐时间相关算法


### 表名：`product_media_info`

商品图文信息表。存首页图、主图、轮播图、详情图等。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 图文ID | 图文记录主键 | 是 | `TEXT PRIMARY KEY` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `media_type` | 媒体类型 | `HOME_IMAGE` / `MAIN_IMAGE` / `GALLERY_IMAGE` / `DETAIL_IMAGE` | 是 | `TEXT` |
| `media_url` | 媒体地址 | 图片或资源 URL | 是 | `TEXT` |
| `sort_order` | 排序值 | 多图排序 | 是 | `INTEGER DEFAULT 0` |
| `status` | 状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`product_text_info`

商品文本信息表。存卖点、服务标签、详情文案、保障说明等。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 文本ID | 文本记录主键 | 是 | `TEXT PRIMARY KEY` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `text_type` | 文本类型 | `SELLING_POINT` / `SERVICE_TAG` / `DETAIL_TEXT` / `GUARANTEE` | 是 | `TEXT` |
| `content` | 文本内容 | 具体展示文案 | 是 | `TEXT` |
| `sort_order` | 排序值 | 多条文本排序 | 是 | `INTEGER DEFAULT 0` |
| `status` | 状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

tips:这个表大概率很少用到,但是还是放着吧

### 表名：`product_parameter_info`

商品参数信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 参数ID | 参数记录主键 | 是 | `TEXT PRIMARY KEY` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `param_name` | 参数名称 | 如规格、酒精度、产地 | 是 | `TEXT` |
| `param_value` | 参数值 | 如 `500ml*12`、`40%` | 是 | `TEXT` |
| `sort_order` | 排序值 | 参数展示顺序 | 是 | `INTEGER DEFAULT 0` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |
todo:这个参数表有点冗余了,应该把里面的参数名称放在主信息中.你还想到了什么参数信息吗

## 四、店铺相关表

### 表名：`store_main_info`

店铺主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 店铺ID | 店铺主键 | 是 | `TEXT PRIMARY KEY` |
| `store_name` | 店铺名称 | 前端展示名称 | 是 | `TEXT` |
| `city` | 城市 | 店铺所在城市 | 是 | `TEXT` |
| `lat` | 纬度 | 店铺中心点纬度 | 是 | `REAL` |
| `lng` | 经度 | 店铺中心点经度 | 是 | `REAL` |
| `business_hours` | 营业时间 | 如 `09:00-23:00` | 是 | `TEXT` |
| `status` | 店铺状态 | `ON` / `OFF` | 是 | `TEXT DEFAULT 'ON'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`store_service_area`

店铺服务范围表。支持两种服务范围：半径模式、多边形模式。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 服务范围ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 | `TEXT` |
| `is_point_area` | 是否使用多边形服务范围 | `0` 表示使用服务半径，`1` 表示使用多边形点位 | 是 | `INTEGER DEFAULT 0` |
| `service_radius` | 服务半径 | 非多边形模式下使用，单位 km | 是 | `REAL DEFAULT 5` |
| `point_order` | 点位顺序 | 多边形模式下点位顺序；半径模式可为 `0` | 是 | `INTEGER DEFAULT 0` |
| `lat` | 纬度 | 多边形点纬度；半径模式可为空 | 否 | `REAL` |
| `lng` | 经度 | 多边形点经度；半径模式可为空 | 否 | `REAL` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`store_product_inventory`

店铺商品规格库存表。库存必须精确到商品规格。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 库存ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 | `TEXT` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `product_spec_price_info_id` | 商品规格价格ID | 关联 `product_spec_price_info.id` | 是 | `TEXT` |
| `stock_qty` | 实际库存 | 当前库存数量 | 是 | `INTEGER DEFAULT 0` |
| `reserved_qty` | 预占库存 | 已下单未释放/未扣减数量 | 是 | `INTEGER DEFAULT 0` |
| `inventory_status` | 库存状态 | `ON` / `OFF`，表示该店是否售卖该规格 | 是 | `TEXT DEFAULT 'OFF'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

建议唯一约束：

```sql
UNIQUE(store_main_info_id, product_spec_price_info_id)
```

### 表名：`admin_account`

后台账号表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 账号ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `username` | 登录账号 | 唯一登录名 | 是 | `TEXT UNIQUE` |
| `password_hash` | 密码哈希 | 加密后密码 | 是 | `TEXT` |
| `salt` | 密码盐 | 密码加盐 | 是 | `TEXT` |
| `role` | 角色 | `admin` / `merchant` | 是 | `TEXT` |
| `display_name` | 显示名称 | 后台展示名称 | 否 | `TEXT` |
| `status` | 账号状态 | `ACTIVE` / `DISABLED` | 是 | `TEXT DEFAULT 'ACTIVE'` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`admin_account_store`

后台账号店铺授权表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 授权ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `admin_account_id` | 账号ID | 关联 `admin_account.id` | 是 | `TEXT` |
| `store_main_info_id` | 店铺ID | 关联 `store_main_info.id` | 是 | `TEXT` |
| `created_at` | 创建时间 | 授权创建时间 | 是 | `INTEGER` |

建议唯一约束：

```sql
UNIQUE(admin_account_id, store_main_info_id)
```

## 五、订单相关表

### 表名：`order_main_info`

订单主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 订单ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `order_no` | 订单号 | 对外展示订单号 | 是 | `TEXT UNIQUE` |
| `user_id` | 用户ID | 下单用户 | 是 | `TEXT` |
| `store_main_info_id` | 店铺ID | 履约店铺 | 是 | `TEXT` |
| `receiver_name` | 收件人 | 收货人姓名 | 是 | `TEXT` |
| `receiver_phone` | 手机号 | 收货人手机号 | 是 | `TEXT` |
| `receiver_address` | 收货地址 | 收货地址完整文本 | 是 | `TEXT` |
| `order_status` | 订单状态 | 待支付、已支付、履约中、完成、取消等 | 是 | `TEXT` |
| `total_amount` | 商品总额 | 优惠前金额 | 是 | `REAL DEFAULT 0` |
| `discount_amount` | 优惠金额 | 优惠券、满减等优惠金额 | 是 | `REAL DEFAULT 0` |
| `payable_amount` | 应付金额 | 最终应付金额 | 是 | `REAL DEFAULT 0` |
| `pay_expire_at` | 支付过期时间 | 待支付订单的过期时间 | 否 | `INTEGER` |
| `paid_at` | 支付时间 | 支付成功时间 | 否 | `INTEGER` |
| `completed_at` | 完成时间 | 订单完成时间 | 否 | `INTEGER` |
| `cancelled_at` | 取消时间 | 订单取消时间 | 否 | `INTEGER` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |
tips:建议order_status的类型是数字类型,新建一个order_status映射关系表,把每个数字的含义映射一下,或者放在后端的枚举中,解释每个数字的含义.

### 表名：`order_item_info`

订单商品明细表。必须绑定到规格级商品，并存规格级快照。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 订单商品ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 | `TEXT` |
| `product_main_info_id` | 商品主信息ID | 关联 `product_main_info.id` | 是 | `TEXT` |
| `product_spec_price_info_id` | 商品规格价格ID | 关联 `product_spec_price_info.id` | 是 | `TEXT` |
| `sku_id_snapshot` | SKU编码快照 | 下单时 SKU 编码 | 是 | `TEXT` |
| `product_name_snapshot` | 商品名称快照 | 下单时商品名称 | 是 | `TEXT` |
| `spec_name_snapshot` | 规格名称快照 | 下单时规格名称 | 是 | `TEXT` |
| `unit_price_snapshot` | 单价快照 | 下单时成交单价 | 是 | `REAL` |
| `qty` | 数量 | 购买数量 | 是 | `INTEGER` |
| `line_amount` | 小计金额 | 单价乘以数量 | 是 | `REAL` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
tips:价格相关的字段还是一样,需要能够存储小数点后4位的数字类型

### 表名：`order_payment_info`

订单支付信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 支付ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 | `TEXT` |
| `payment_no` | 支付单号 | 内部支付单号 | 是 | `TEXT UNIQUE` |
| `transaction_id` | 三方交易号 | 微信支付交易号 | 否 | `TEXT` |
| `payment_status` | 支付状态 | `PENDING` / `SUCCESS` / `FAILED` / `CLOSED` | 是 | `TEXT` |
| `paid_amount` | 支付金额 | 实际支付金额 | 是 | `REAL DEFAULT 0` |
| `paid_at` | 支付时间 | 支付成功时间 | 否 | `INTEGER` |
| `callback_at` | 回调时间 | 微信回调时间 | 否 | `INTEGER` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |
tips:需要注意,微信支付接口应该会返回时间戳,INGEGER是否可以存储微信返回的时间戳
### 表名：`order_inventory_reservation`

订单库存预占表。库存预占同样精确到规格。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 预占ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `reservation_token` | 预占令牌 | 下单确认使用 | 是 | `TEXT` |
| `order_main_info_id` | 订单ID | 创建订单后绑定，预占阶段可为空 | 否 | `TEXT` |
| `store_main_info_id` | 店铺ID | 预占店铺 | 是 | `TEXT` |
| `product_main_info_id` | 商品主信息ID | 关联商品 | 是 | `TEXT` |
| `product_spec_price_info_id` | 商品规格价格ID | 关联规格 | 是 | `TEXT` |
| `sku_id_snapshot` | SKU编码快照 | 预占时 SKU 编码 | 是 | `TEXT` |
| `reserved_qty` | 预占数量 | 锁定库存数量 | 是 | `INTEGER` |
| `reservation_status` | 预占状态 | `ACTIVE` / `CONFIRMED` / `RELEASED` / `EXPIRED` | 是 | `TEXT` |
| `expires_at` | 过期时间 | 预占过期时间 | 是 | `INTEGER` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

## 六、售后相关表

### 表名：`after_sale_main_info`

售后主信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 售后ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `after_sale_no` | 售后单号 | 对外展示单号 | 是 | `TEXT UNIQUE` |
| `order_main_info_id` | 订单ID | 关联 `order_main_info.id` | 是 | `TEXT` |
| `user_id` | 用户ID | 申请用户 | 是 | `TEXT` |
| `after_sale_type` | 售后类型 | `REFUND` / `RETURN` / `RESEND` | 是 | `TEXT` |
| `after_sale_status` | 售后状态 | 申请、审核、处理中、完成、拒绝等 | 是 | `TEXT` |
| `reason` | 售后原因 | 用户填写原因 | 否 | `TEXT` |
| `requested_amount` | 申请金额 | 用户申请退款金额 | 是 | `REAL DEFAULT 0` |
| `approved_amount` | 审核金额 | 实际批准金额 | 是 | `REAL DEFAULT 0` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`after_sale_item_info`

售后商品明细表。必须绑定到规格级商品。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 售后商品ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `after_sale_main_info_id` | 售后ID | 关联 `after_sale_main_info.id` | 是 | `TEXT` |
| `order_item_info_id` | 订单商品ID | 关联原订单商品行 | 是 | `TEXT` |
| `product_main_info_id` | 商品主信息ID | 关联商品 | 是 | `TEXT` |
| `product_spec_price_info_id` | 商品规格价格ID | 关联规格 | 是 | `TEXT` |
| `sku_id_snapshot` | SKU编码快照 | 售后时 SKU 编码快照 | 是 | `TEXT` |
| `product_name_snapshot` | 商品名称快照 | 售后时商品名称 | 是 | `TEXT` |
| `spec_name_snapshot` | 规格名称快照 | 售后时规格名称 | 是 | `TEXT` |
| `qty` | 售后数量 | 退款、退货、换货数量 | 是 | `INTEGER` |
| `refund_amount` | 退款金额 | 该商品行退款金额 | 是 | `REAL DEFAULT 0` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |

### 表名：`refund_info`

退款信息表。

| 字段名 | 字段中文名称 | 字段描述 | 是否必填 | 建议类型 |
|---|---|---|---|---|
| `id` | 退款ID | 主键 | 是 | `TEXT PRIMARY KEY` |
| `after_sale_main_info_id` | 售后ID | 关联售后 | 是 | `TEXT` |
| `order_main_info_id` | 订单ID | 关联订单 | 是 | `TEXT` |
| `refund_no` | 退款单号 | 内部退款单号 | 是 | `TEXT UNIQUE` |
| `third_refund_no` | 三方退款单号 | 微信退款单号 | 否 | `TEXT` |
| `refund_status` | 退款状态 | `REQUESTED` / `SUCCESS` / `FAILED` | 是 | `TEXT` |
| `refund_amount` | 退款金额 | 实际退款金额 | 是 | `REAL DEFAULT 0` |
| `requested_at` | 发起时间 | 退款发起时间 | 是 | `INTEGER` |
| `done_at` | 完成时间 | 退款完成时间 | 否 | `INTEGER` |
| `created_at` | 创建时间 | 毫秒时间戳 | 是 | `INTEGER` |
| `updated_at` | 更新时间 | 毫秒时间戳 | 是 | `INTEGER` |

