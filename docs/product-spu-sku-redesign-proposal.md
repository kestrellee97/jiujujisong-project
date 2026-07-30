# 商品 SPU/SKU 数据库重构方案草案

> 状态：草案，待业务确认后再落库实现。  
> 背景：当前 backend-V2 商品域主要以 `sku_id` 作为商品主键，`product_main_info` 同时承载商品基础信息、价格、规格、图片、详情等信息。该结构可以跑通单规格商品，但不适合后续多规格、多容量、多口味、店铺库存、秒杀价和 ERP 编码维护。

## 1. 设计目标

1. 商品基础信息按 SPU 维护。
2. 商品规格信息按 SKU 维护。
3. 店铺库存按 `store_id + sku_id` 维护。
4. C 端可以先展示全局商品，不依赖店铺上下文。
5. 用户下单选择地址后，再匹配最近可配送店铺，并检查对应 SKU 库存。
6. 商品价格要支持基础价、SKU 差价、后续活动价。
7. 图片、详情、参数等信息不再使用 JSON payload 存储，改为关系型表。
8. 管理端维护页面按实体表拆分：SPU、SKU、分类、图片/详情、库存。

## 2. 当前问题

### 2.1 现有商品结构以 SKU 为商品主体

当前 V2 里 `ProductMainInfo` 使用 `sku_id` 作为主键，类似：

```text
product_main_info.sku_id
product_main_info.name
product_main_info.sale_price
product_main_info.original_price
product_main_info.primary_category_id
product_main_info.secondary_category_id
product_media_info.sku_id
store_product_inventory.sku_id
```

这会导致：

- 同一个商品的多个规格无法自然归组。
- 商品基础信息会在多个 SKU 间重复。
- 商品详情图、卖点、参数不知道应该挂 SPU 还是 SKU。
- 秒杀价、会员价、优惠价继续扩展时容易污染主表。

### 2.2 业务上需要明确 SPU/SKU 分工

建议分工：

| 层级 | 含义 | 示例 | 维护重点 |
|---|---|---|---|
| SPU | 商品概念/商品主档 | 青岛经典啤酒 | 名称、品牌、分类、基础价格、主图、详情、参数 |
| SKU | 可购买规格 | 青岛经典 500ml*12 原味 | 容量、包装、口味、规格、相对 SPU 差价、SKU 图 |
| 店铺库存 | 某店铺下某 SKU 的库存 | 东城区首东国际店 + SKU001 | 库存、锁定库存、上下架 |

## 3. 表关系总览

```text
product_category 1 ── N product_sub_category

product_category 1 ── N product_spu_info
product_sub_category 1 ── N product_spu_info

product_spu_info 1 ── N product_sku_info
product_spu_info 1 ── N product_media_info
product_sku_info 1 ── N product_media_info
product_spu_info 1 ── N product_text_info
product_spu_info 1 ── N product_parameter_info

product_sku_info 1 ── N store_product_inventory
product_sku_info 1 ── N product_sku_price_activity
store_main_info 1 ── N store_product_inventory
```

## 4. 商品分类表

当前一级/二级分类结构可以保留。

### 4.1 一级分类：`product_category`

```sql
CREATE TABLE product_category (
  category_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(128) NOT NULL COMMENT '一级分类名称',
  icon VARCHAR(512) NOT NULL DEFAULT '' COMMENT '分类图标URL/key',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_category_status_sort (status, sort_order)
) COMMENT='商品一级分类表';
```

### 4.2 二级分类：`product_sub_category`

```sql
CREATE TABLE product_sub_category (
  sub_category_id VARCHAR(64) PRIMARY KEY,
  primary_category_id VARCHAR(64) NOT NULL COMMENT '所属一级分类ID',
  name VARCHAR(128) NOT NULL COMMENT '二级分类名称',
  icon VARCHAR(512) NOT NULL DEFAULT '' COMMENT '二级分类图标URL/key',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_sub_category_parent_status_sort (primary_category_id, status, sort_order),
  KEY idx_sub_category_status_sort (status, sort_order),
  CONSTRAINT fk_sub_category_parent
    FOREIGN KEY (primary_category_id) REFERENCES product_category(category_id)
) COMMENT='商品二级分类表';
```

## 5. SPU 主表

SPU 存储商品基础信息和基础价格。

### 5.1 表：`product_spu_info`
修改:
product_spu_info要如下字段:
1.spu_id
2.spu_name
3.short_title
4.subtitle
5.primary_category_id
6.secondary_category_id
7.brand
8.origin
9.alcohol_degree
10.base_sale_price
11.status
12.sort_order
13.created_at
14.updated_at

```sql
CREATE TABLE product_spu_info (
  spu_id VARCHAR(64) PRIMARY KEY COMMENT 'SPU ID',
  merchant_code VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商家/ERP商品编码',

  spu_name VARCHAR(255) NOT NULL COMMENT '商品名称',
  short_title VARCHAR(255) NOT NULL DEFAULT '' COMMENT '短标题',
  subtitle VARCHAR(255) NOT NULL DEFAULT '' COMMENT '副标题',

  primary_category_id VARCHAR(64) NULL COMMENT '一级分类ID',
  secondary_category_id VARCHAR(64) NULL COMMENT '二级分类ID',

  brand VARCHAR(128) NOT NULL DEFAULT '' COMMENT '品牌',
  origin VARCHAR(128) NOT NULL DEFAULT '' COMMENT '产地',
  alcohol_degree VARCHAR(64) NOT NULL DEFAULT '' COMMENT '酒精度，例如 4.3%vol',

  base_sale_price DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '基础到手价',
  base_original_price DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '基础原价/划线价',

  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',
  sort_order INT NOT NULL DEFAULT 0,

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_spu_category_status (status, primary_category_id, secondary_category_id),
  KEY idx_spu_merchant_code (merchant_code),
  KEY idx_spu_updated (updated_at),

  CONSTRAINT fk_spu_primary_category
    FOREIGN KEY (primary_category_id) REFERENCES product_category(category_id),
  CONSTRAINT fk_spu_secondary_category
    FOREIGN KEY (secondary_category_id) REFERENCES product_sub_category(sub_category_id)
) COMMENT='商品SPU主表';
```

### 5.2 SPU 字段说明

| 字段 | 说明 |
|---|---|
| `spu_id` | 商品主档 ID，系统内部使用 |
| `merchant_code` | 商家/ERP 商品编码，便于后台和外部系统对账 |
| `spu_name` | C 端商品名主体 |
| `base_sale_price` | SPU 基础到手价 |
| `base_original_price` | SPU 基础原价/划线价 |
| `primary_category_id` | 一级分类 |
| `secondary_category_id` | 二级分类 |

## 6. SKU 表

SKU 存储具体可购买规格，以及相对 SPU 基础价格的差价。

### 6.1 表：`product_sku_info`
修改:product_sku_info表生成一下字段:
sku_id
spu_id
merchant_sku_code
sku_name(规格名称)
merchant_sku_code(商家编码)
sale_price_delta(相对SPU基础价的差价)
per_order_limit
status
updated_at
created_at

```sql
CREATE TABLE product_sku_info (
  sku_id VARCHAR(64) PRIMARY KEY COMMENT 'SKU ID',
  spu_id VARCHAR(64) NOT NULL COMMENT '所属 SPU ID',

  merchant_sku_code VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商家/ERP SKU编码',
  sku_name VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'SKU展示名，可为空时由SPU+规格拼接',

  capacity VARCHAR(64) NOT NULL DEFAULT '' COMMENT '容量，例如 500ml、1L',
  package_spec VARCHAR(64) NOT NULL DEFAULT '' COMMENT '包装规格，例如 12罐、6瓶',
  flavor VARCHAR(128) NOT NULL DEFAULT '' COMMENT '口味，例如 原味、白啤味',
  spec_text VARCHAR(255) NOT NULL DEFAULT '' COMMENT '完整规格展示，例如 500ml*12',

  sale_price_delta DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '相对SPU基础到手价差价',
  original_price_delta DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '相对SPU基础原价差价',

  sku_image VARCHAR(512) NOT NULL DEFAULT '' COMMENT 'SKU专属图；为空时使用SPU图片',
  per_order_limit INT NOT NULL DEFAULT 0 COMMENT '单次限购数量，0表示不限',

  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',
  sort_order INT NOT NULL DEFAULT 0,

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uk_spu_spec (spu_id, capacity, package_spec, flavor),
  KEY idx_sku_spu_status_sort (spu_id, status, sort_order),
  KEY idx_sku_merchant_code (merchant_sku_code),

  CONSTRAINT fk_sku_spu
    FOREIGN KEY (spu_id) REFERENCES product_spu_info(spu_id)
) COMMENT='商品SKU规格表';
```

### 6.2 SKU 价格计算规则

```text
SKU 到手价 = SPU.base_sale_price + SKU.sale_price_delta
SKU 原价   = SPU.base_original_price + SKU.original_price_delta
```

示例：

| SPU 基础到手价 | SKU 差价 | 最终 SKU 到手价 |
|---:|---:|---:|
| 59.00 | 0.00 | 59.00 |
| 59.00 | 10.00 | 69.00 |
| 59.00 | -5.00 | 54.00 |

## 7. 商品图片表

图片可以挂 SPU，也可以挂 SKU。

- 大多数首页图、主图、轮播图、详情图挂 SPU。
- SKU 有特殊包装图时，挂 SKU。
- C 端取图优先级：SKU 图 > SPU 图 > 占位图。

### 7.1 表：`product_media_info`
tips:sku没有图片,只是用户点击购买时会出现一个弹窗,展示该SPU下的规格和规格对应的价格.所有图片都应该是SPU的图片,因此product_media_info的字段应该如下:
id
spu_id
home_image_url
main_image_url
carousel_image_urls(轮播图,可以上传多张图片,最多5张,通过多个图片通过分号";"分隔)
detail_image_urls(详情图,可以上传多张图片,最多30张,通过多个图片通过分号";"分隔)



```sql
CREATE TABLE product_media_info (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,

  owner_type ENUM('SPU','SKU') NOT NULL COMMENT '图片归属类型',
  owner_id VARCHAR(64) NOT NULL COMMENT 'SPU ID 或 SKU ID',

  media_type ENUM('HOME','MAIN','CAROUSEL','DETAIL') NOT NULL COMMENT '图片类型',
  url VARCHAR(512) NOT NULL COMMENT '图片 URL/key',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_media_owner_type_sort (owner_type, owner_id, media_type, status, sort_order)
) COMMENT='商品图片表';
```

### 7.2 图片类型说明

| `media_type` | 用途 |
|---|---|
| `HOME` | 首页/点单页展示图 |
| `MAIN` | 商品详情主图 |
| `CAROUSEL` | 商品详情轮播图 |
| `DETAIL` | 商品详情长图 |

## 8. 商品文案表

### 8.1 表：`product_text_info`

```sql
CREATE TABLE product_text_info (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  spu_id VARCHAR(64) NOT NULL COMMENT 'SPU ID',
  text_type ENUM('SELLING_POINT','SERVICE_TAG','DETAIL','GUARANTEE') NOT NULL,
  content TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_text_spu_type_sort (spu_id, text_type, sort_order),
  CONSTRAINT fk_text_spu
    FOREIGN KEY (spu_id) REFERENCES product_spu_info(spu_id)
) COMMENT='商品文案表';
```

### 8.2 文案类型说明

| `text_type` | 用途 |
|---|---|
| `SELLING_POINT` | 商品卖点 |
| `SERVICE_TAG` | 服务标签 |
| `DETAIL` | 商品详情文案 |
| `GUARANTEE` | 保障说明 |

## 9. 商品参数表

### 9.1 表：`product_parameter_info`

```sql
CREATE TABLE product_parameter_info (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  spu_id VARCHAR(64) NOT NULL COMMENT 'SPU ID',
  param_name VARCHAR(128) NOT NULL COMMENT '参数名',
  param_value VARCHAR(255) NOT NULL DEFAULT '' COMMENT '参数值',
  sort_order INT NOT NULL DEFAULT 0,

  KEY idx_param_spu_sort (spu_id, sort_order),
  CONSTRAINT fk_param_spu
    FOREIGN KEY (spu_id) REFERENCES product_spu_info(spu_id)
) COMMENT='商品参数表';
```

## 10. 店铺库存表

库存按 SKU 维护，不挂 SPU。

### 10.1 表：`store_product_inventory`

```sql
CREATE TABLE store_product_inventory (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  store_id VARCHAR(64) NOT NULL COMMENT '店铺ID',
  sku_id VARCHAR(64) NOT NULL COMMENT 'SKU ID',

  stock INT NOT NULL DEFAULT 0 COMMENT '实际库存',
  reserved_stock INT NOT NULL DEFAULT 0 COMMENT '锁定库存',
  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uk_store_sku (store_id, sku_id),
  KEY idx_inventory_store_status (store_id, status),
  KEY idx_inventory_sku_status (sku_id, status),

  CONSTRAINT fk_inventory_store
    FOREIGN KEY (store_id) REFERENCES store_main_info(id),
  CONSTRAINT fk_inventory_sku
    FOREIGN KEY (sku_id) REFERENCES product_sku_info(sku_id)
) COMMENT='店铺SKU库存表';
```

### 10.2 可售库存计算

```text
available_stock = max(0, stock - reserved_stock)
```

## 11. SKU 活动价表

秒杀价、会员价、促销价建议单独建表，不直接写入 SKU 主表。

### 11.1 表：`product_sku_price_activity`

```sql
CREATE TABLE product_sku_price_activity (
  activity_id BIGINT PRIMARY KEY AUTO_INCREMENT,
  sku_id VARCHAR(64) NOT NULL COMMENT 'SKU ID',

  activity_type ENUM('FLASH_SALE','MEMBER_PRICE','PROMOTION') NOT NULL,
  activity_sale_price DECIMAL(10,2) NOT NULL COMMENT '活动到手价',
  activity_original_price DECIMAL(10,2) NULL COMMENT '活动划线价，可为空',

  start_at DATETIME NULL,
  end_at DATETIME NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('ON','OFF','DELETED') NOT NULL DEFAULT 'ON',

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_activity_sku_type_status_time (sku_id, activity_type, status, start_at, end_at),
  KEY idx_activity_type_status_sort (activity_type, status, sort_order),

  CONSTRAINT fk_activity_sku
    FOREIGN KEY (sku_id) REFERENCES product_sku_info(sku_id)
) COMMENT='SKU活动价格表';
```

### 11.2 C 端价格优先级

建议 service 层统一计算：

```text
有效到手价 =
  当前有效活动价
  OR SKU到手价

SKU到手价 =
  SPU基础到手价 + SKU到手价差价
```

## 12. C 端 DTO 建议

### 12.1 商品列表 DTO

```json
{
  "spuId": "spu_qd_jd",
  "skuId": "sku_qd_jd_500_12",
  "name": "青岛经典啤酒",
  "shortTitle": "青岛经典 500ml*12",
  "subtitle": "酒精度 4.3%",
  "primaryCategoryId": "beer",
  "secondaryCategoryId": "qingdao",
  "specText": "500ml*12",
  "capacity": "500ml",
  "packageSpec": "12罐",
  "flavor": "原味",
  "salePrice": 59.00,
  "originalPrice": 89.00,
  "isFlashSale": true,
  "image": "/uploads/images/xxx.jpg"
}
```

### 12.2 商品详情 DTO

```json
{
  "spuId": "spu_qd_jd",
  "name": "青岛经典啤酒",
  "brand": "青岛",
  "origin": "中国",
  "primaryCategoryId": "beer",
  "secondaryCategoryId": "qingdao",
  "selectedSkuId": "sku_qd_jd_500_12",
  "skus": [
    {
      "skuId": "sku_qd_jd_500_12",
      "specText": "500ml*12",
      "capacity": "500ml",
      "packageSpec": "12罐",
      "flavor": "原味",
      "salePrice": 59.00,
      "originalPrice": 89.00,
      "skuImage": ""
    }
  ],
  "images": [],
  "detailImages": [],
  "sellingPoints": [],
  "serviceTags": [],
  "parameters": []
}
```

## 13. 典型查询

### 13.1 C 端商品列表

```sql
SELECT
  spu.spu_id,
  spu.spu_name,
  spu.short_title,
  spu.subtitle,
  sku.sku_id,
  sku.spec_text,
  sku.capacity,
  sku.package_spec,
  sku.flavor,
  spu.base_sale_price + sku.sale_price_delta AS sale_price,
  spu.base_original_price + sku.original_price_delta AS original_price
FROM product_spu_info spu
JOIN product_sku_info sku ON sku.spu_id = spu.spu_id
WHERE spu.status = 'ON'
  AND sku.status = 'ON'
ORDER BY spu.sort_order ASC, sku.sort_order ASC;
```

### 13.2 地址匹配店铺后检查库存

```sql
SELECT *
FROM store_product_inventory
WHERE store_id = ?
  AND sku_id = ?
  AND status = 'ON'
  AND stock - reserved_stock >= ?;
```

### 13.3 查询 SPU 下全部 SKU

```sql
SELECT
  sku.*,
  spu.base_sale_price + sku.sale_price_delta AS sale_price,
  spu.base_original_price + sku.original_price_delta AS original_price
FROM product_sku_info sku
JOIN product_spu_info spu ON spu.spu_id = sku.spu_id
WHERE sku.spu_id = ?
  AND sku.status != 'DELETED'
ORDER BY sku.sort_order ASC;
```

## 14. 现有数据迁移建议

当前每条旧 `product_main_info.sku_id` 可以先迁成：

| 旧字段 | 新表 | 新字段 |
|---|---|---|
| `product_main_info.sku_id` | `product_sku_info` | `sku_id` |
| `product_main_info.sku_id` | `product_spu_info` | 临时生成 `spu_${sku_id}` |
| `product_main_info.name` | `product_spu_info` | `spu_name` |
| `product_main_info.merchant_code` | `product_spu_info` | `merchant_code` |
| `product_main_info.sale_price` | `product_spu_info` | `base_sale_price` |
| `product_main_info.original_price` | `product_spu_info` | `base_original_price` |
| `product_main_info.abv` | `product_sku_info` | `spec_text` 或后续拆容量/规格 |
| `product_media_info.sku_id` | `product_media_info` | `owner_type='SPU'`, `owner_id=spu_id` |
| `store_product_inventory.sku_id` | `store_product_inventory` | `sku_id` 保持不变 |

迁移初期：

1. 一条旧 SKU 先生成一条 SPU 和一条 SKU。
2. 后台再提供“合并 SPU”能力，把多个 SKU 合并到同一个 SPU 下。
3. 订单、售后、库存继续使用 `sku_id`，减少对交易链路的冲击。

## 15. Admin H5 维护页面建议

### 15.1 SPU 维护

字段：

- SPU ID
- 商家/ERP 商品编码
- 商品名称
- 短标题
- 副标题
- 一级分类
- 二级分类
- 品牌
- 产地
- 酒精度
- 基础到手价
- 基础原价
- 图片
- 详情图
- 卖点
- 服务标签
- 商品参数
- 状态

### 15.2 SKU 维护

字段：

- SKU ID
- 所属 SPU
- 商家/ERP SKU 编码
- SKU 名称
- 容量
- 包装规格
- 口味
- 完整规格展示
- 到手价差价
- 原价差价
- SKU 图片
- 单次限购
- 状态

### 15.3 店铺库存维护

字段：

- 店铺
- SKU
- 商品名称
- 规格
- 实际库存
- 锁定库存
- 可售库存
- 上下架状态

## 16. 待确认问题

1. SPU 基础价是否一定需要存在？还是价格完全放 SKU？
2. `merchant_code` 是 SPU 级 ERP 编码，SKU 是否还需要独立 `merchant_sku_code`？
3. SKU 规格字段是否固定为：容量、包装、口味？是否需要可扩展规格属性表？
4. 首页展示商品时，是展示 SPU 还是展示默认 SKU？
5. 秒杀活动是按 SKU 参加，还是允许整个 SPU 下所有 SKU 参加？
6. 购物车是否只允许加入 SKU？建议是。
7. 商品详情页默认选中哪个 SKU？按 `sort_order` 第一条，还是显式字段 `default_sku_id`？

