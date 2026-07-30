# catalog.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/catalog.routes.js`

V2 实现：`backend-V2/app/modules/catalog/router.py`

说明：旧 catalog 域中的 SPU/SKU 规则、区域价、批次等部分来自内存 Map 或 JSON。V2 先将稳定字段拆成关系表：`catalog_spu`、`catalog_sku_rule`、`inventory_batch_info`；复杂促销规则后续可继续拆子表扩展。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `GET /api/catalog` | 无 | 旧接口直接返回 410 | 仍返回 410 | 提示使用 `/api/customer/v2/catalog` |
| `GET /api/catalog/spu` | `spus[].spuId` | `catalog_spus.spu_id` 或 `state/catalog.spus` | `catalog_spu.spu_id` | 直接映射 |
| `GET /api/catalog/spu` | `spus[].name` | `catalog_spus.name` | `catalog_spu.name` | 直接映射 |
| `GET /api/catalog/spu` | `spus[].brand` | `catalog_spus.brand` | `catalog_spu.brand` | 直接映射 |
| `GET /api/catalog/spu` | `spus[].category` | `catalog_spus.category` | `catalog_spu.category_id` | 字段规范化 |
| `GET /api/catalog/spu` | `spus[].skuIds[]` | `catalog_spus.sku_ids_json` | `catalog_sku_rule.spu_id -> sku_id` | JSON 拆关联 |
| `POST /api/ops/catalog/spu/upsert` | `spuId/name/brand/category/status` | `catalog_spus.*` | `catalog_spu.*` | 直接映射 |
| `GET /api/catalog/skus` | `skus[].skuId` | `catalog_sku_rules.sku_id` | `catalog_sku_rule.sku_id` | 直接映射 |
| `GET /api/catalog/skus` | `skus[].spuId` | `catalog_sku_rules.spu_id` | `catalog_sku_rule.spu_id` | 直接映射 |
| `GET /api/catalog/skus` | `skus[].name/abv/status` | `catalog_sku_rules.*` | `catalog_sku_rule.name/abv/status` | 直接映射 |
| `GET /api/catalog/skus` | `skus[].basePrice` | `catalog_sku_rules.base_price` | `catalog_sku_rule.base_price` | 直接映射 |
| `GET /api/catalog/skus` | `skus[].perOrderLimit` | `catalog_sku_rules.per_order_limit` | `catalog_sku_rule.per_order_limit` | 直接映射 |
| `GET /api/catalog/skus?warehouseId=` | `warehouseId` | `warehouse_catalog_items.warehouse_id` | `store_product_inventory.store_id` | 过滤店铺库存 SKU |
| `POST /api/ops/catalog/sku/upsert` | `skuId/spuId/name/abv/basePrice/perOrderLimit/status` | `catalog_sku_rules.*` | `catalog_sku_rule.*` | 直接映射 |
| `POST /api/ops/catalog/sku/upsert` | `regionalPrices` | `catalog_sku_rules.regional_prices_json` | 后续拆 `catalog_sku_regional_price` | 当前未启用，保留扩展点 |
| `POST /api/ops/catalog/sku/upsert` | `ladderPrices/activityPriceRules/giftRule/comboItems/addOnRules/specs` | `catalog_sku_rules.*_json` | 后续拆独立规则表 | 当前返回空结构，避免 payload 存储 |
| `GET /api/inventory/batches` | `warehouseId` | `inventory_batches_by_wh_sku.key` | `inventory_batch_info.store_id` | 仓库语义改店铺 |
| `GET /api/inventory/batches` | `skuId` | `inventory_batches_by_wh_sku.key` | `inventory_batch_info.sku_id` | 直接映射 |
| `GET /api/inventory/batches` | `batches[].batchNo` | `inventory_batches.batch_no` | `inventory_batch_info.batch_no` | 直接映射 |
| `GET /api/inventory/batches` | `batches[].expireAt` | `inventory_batches.expire_at` | `inventory_batch_info.expire_at` | 毫秒时间戳转 DateTime |
| `GET /api/inventory/batches` | `batches[].qty` | `inventory_batches.qty` | `inventory_batch_info.qty` | 直接映射 |
| `POST /api/ops/inventory/batch/upsert` | `warehouseId/skuId/batchNo/expireAt/qty` | `inventory_batches_by_wh_sku` | `inventory_batch_info.*` | key-value 拆表 |
