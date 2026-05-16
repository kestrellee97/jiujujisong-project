# 酒局急送数据库设计文档（C 端商城版）

更新时间：2026-05-12

## 1. 设计原则

1. 主业务实体使用关系型表，不再用 `key/value` 存储。
2. 仓库、商品、库存、订单、购物车、地址、优惠券都要有明确表结构。
3. `state_kv` 仅保留历史兼容和灰度迁移兜底，不作为新业务表。
4. 时间字段统一使用毫秒时间戳，金额字段统一使用 `REAL`（后续迁移 MySQL 时可改 `DECIMAL`）。

## 2. C 端核心表

### 2.1 users

```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  openid TEXT UNIQUE,
  nick_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.2 user_addresses

```sql
CREATE TABLE IF NOT EXISTS user_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  receiver_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  detail TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.3 banners

```sql
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT,
  link_type TEXT,
  link_value TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_show INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.4 categories

```sql
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ON',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.5 goods_spu

```sql
CREATE TABLE IF NOT EXISTS goods_spu (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  cover_url TEXT,
  status TEXT NOT NULL DEFAULT 'ON',
  sales INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.6 goods_sku

```sql
CREATE TABLE IF NOT EXISTS goods_sku (
  id TEXT PRIMARY KEY,
  spu_id TEXT NOT NULL,
  sku_name TEXT NOT NULL,
  price REAL NOT NULL,
  original_price REAL,
  abv TEXT,
  specs_json TEXT,
  status TEXT NOT NULL DEFAULT 'ON',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.7 warehouse_catalog_items

已落地，用于表达“某仓某 SKU 的价格与库存”：

```sql
CREATE TABLE IF NOT EXISTS warehouse_catalog_items (
  warehouse_id TEXT NOT NULL,
  sku_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  stock INTEGER NOT NULL,
  abv TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ON',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (warehouse_id, sku_id)
);
```

### 2.8 cart_items

```sql
CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sku_id TEXT NOT NULL,
  qty INTEGER NOT NULL,
  selected INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.9 orders / order_items

订单主表记录交易状态，明细表记录下单时商品快照。

```sql
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  status TEXT NOT NULL,
  total_amount REAL NOT NULL,
  delivery_fee REAL NOT NULL DEFAULT 0,
  address_snapshot_json TEXT NOT NULL,
  pay_expire_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  sku_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  qty INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
```

## 3. 已落地与待落地

1. 已落地：`warehouses`、`warehouse_service_area_points`、`warehouse_catalog_items`、订单/售后/支付/营销/风控等关系表。
2. 2026-05-13 已落地 C 端关系表：`shop_categories`、`shop_banners`、`user_addresses`。
3. 购物车当前落在 `trade_carts`，接口层已返回商品增强结构；后续如需更强查询能力，可从整车快照继续拆为 `cart_items` 明细表。
4. 小程序本地状态只作为网络异常兜底，不再作为商品、分类、地址、购物车的主数据源。
