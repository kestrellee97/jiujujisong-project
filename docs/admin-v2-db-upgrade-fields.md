# admin-html-V2 数据库升级字段清单

> 对照文件：`admin-html-V2/docs/admin-api.md`  
> 对照后端：`backend-V2` 当前数据库模型  
> 目标：梳理 admin-html-V2 所需的原表新增字段、新建表字段，以及 C 端小程序响应字段可能需要调整的位置。  
> 约定：数据库中的 `created_at`、`updated_at` 继续使用整数时间戳；admin 接口响应时转换为 RFC 3339。

## 一、公共响应结构

admin-html-V2 新接口建议统一使用以下响应结构。现有 backend-V2 多数接口仍是 `{ ok: true }` 或异常 `detail` 结构，需要在 admin-v2 接口层统一封装。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| code | integer | 0 表示成功，非 0 表示失败 |
| message | string | 应答说明 |
| data | object/null | 业务数据 |
| request_id | string | 服务端请求追踪 ID |
| server_time | string | 服务端时间，RFC 3339 |

## 二、原表需要新增的字段

### 1. admin_account

用于支持 admin-html-V2 登录、顶部账号信息、权限和商户归属。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| avatar_url | VARCHAR(1024) | 管理员头像地址 |
| merchant_id | VARCHAR(64) | 所属商户主体 ID |
| role_code | VARCHAR(64) | 角色编码，替代当前仅 admin/merchant 的粗粒度角色 |
| permission_scope | VARCHAR(32) | 数据权限范围，ALL_STORES 或 STORE |
| last_login_at | BIGINT | 最近登录时间戳 |
| last_login_ip | VARCHAR(64) | 最近登录 IP |

### 2. admin_session

用于支持 `Authorization: Bearer Token` 和刷新令牌。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| session_id | VARCHAR(64) | 会话 ID，建议新增唯一索引 |
| access_token_hash | VARCHAR(255) | access token 哈希值，不明文落库 |
| refresh_token_hash | VARCHAR(255) | refresh token 哈希值，不明文落库 |
| refresh_expires_at | BIGINT | refresh token 过期时间戳 |
| revoked_at | BIGINT/null | 主动失效时间戳 |
| user_agent | VARCHAR(512) | 登录设备 UA |
| login_ip | VARCHAR(64) | 登录 IP |

> 当前 `admin_session.token` 可保留兼容旧逻辑，但 admin-v2 不建议继续直接用明文 token 主键。

### 3. store_main_info

用于支持门店切换、门店列表、门店详情、营业设置、资质展示。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| internal_code | VARCHAR(64) | 门店内部编码 |
| merchant_id | VARCHAR(64) | 所属商户主体 ID |
| merchant_code | VARCHAR(64) | 商户编码，例如 001lch001 |
| business_status | VARCHAR(32) | 营业状态，OPEN/CLOSED/OFFLINE |
| business_status_reason | VARCHAR(255) | 营业状态原因 |
| city_code | VARCHAR(32) | 城市编码 |
| city_name | VARCHAR(64) | 城市名称 |
| first_online_at | BIGINT/null | 首次上线时间戳 |
| store_url | VARCHAR(1024) | 门店链接 |
| logo_url | VARCHAR(1024) | 门店 Logo |
| signboard_images | TEXT | 门脸牌匾图片 JSON 数组 |
| store_video_url | VARCHAR(1024) | 门店实拍视频地址 |
| business_category | TEXT | 经营品类 JSON |
| delivery_methods | TEXT | 配送方式 JSON 数组 |
| preorder_settings | TEXT | 预订单设置 JSON |
| announcement | TEXT | 门店公告 |
| contact_phones | TEXT | 联系电话 JSON 数组 |
| return_address | TEXT | 退货地址 JSON |
| packing_fee | DECIMAL(10,2) | 打包费，数据库按元存储，接口按分返回 |

### 4. product_category_tree

当前已有 `parent_id`，但缺少总部/门店分类、智能排序、置顶和同步字段。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| scope | VARCHAR(16) | 分类范围，HQ 或 STORE |
| store_id | VARCHAR(64) | 门店分类所属门店；总部分类为空 |
| source_category_id | VARCHAR(64) | 从总部同步到门店时对应的总部分类 ID |
| external_category_code | VARCHAR(64) | 外部分类编码 |
| level | INTEGER | 分类层级，1 一级分类，2 二级分类 |
| product_count_cache | INTEGER | 商品数量缓存，列表快速展示用 |
| pinned | BOOLEAN | 是否置顶 |
| pin_rule | TEXT | 置顶规则 JSON |
| smart_sort_enabled | BOOLEAN | 是否开启智能排序 |
| last_synced_at | BIGINT/null | 最近同步到门店时间戳 |

### 5. catalog_spu

当前 `catalog_spu.category_id` 是单分类模型，admin-html-V2 需要一个 SPU 支持多个分类。建议保留旧字段，但新增管理所需基础字段。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| platform_product_id | VARCHAR(64) | 平台商品 ID，对应 admin API 中的平台商品标识 |
| short_name | VARCHAR(128) | 商品短名 |
| selling_point | VARCHAR(255) | 商品卖点 |
| description | TEXT | 商品文字详情 |
| delivery_mode | VARCHAR(32) | 发货模式 |
| sale_time | TEXT | 可售时间 JSON |
| single_item_delivery_disabled | BOOLEAN | 是否单点不送 |
| recommended | BOOLEAN | 是否力荐 |
| main_image_url | VARCHAR(1024) | 默认主图 |
| status_label | VARCHAR(64) | 状态中文展示名，可由 service 生成，也可缓存 |

### 6. catalog_sku_rule

用于承接商品规格字段。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| spec_name | VARCHAR(128) | 规格名称 |
| barcode | VARCHAR(64) | 条形码 |
| weight_value | INTEGER | 重量数值 |
| weight_unit | VARCHAR(16) | 重量单位 |
| internal_code | VARCHAR(64) | 货号或店内码 |
| minimum_purchase_quantity | INTEGER | 起购数量 |
| shelf_code | VARCHAR(64) | 货架码或位置 |
| original_price | DECIMAL(10,2) | 商品原始价格 |

### 7. product_main_info

该表目前是 C 端主要商品表，仍然以 `sku_id` 为主。为了不破坏旧逻辑，只补必要映射字段，后续逐步迁移到 SPU/SKU 结构。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| spu_id | VARCHAR(64) | 所属 SPU ID |
| platform_product_id | VARCHAR(64) | 平台商品 ID |
| barcode | VARCHAR(64) | 条形码 |
| spec_name | VARCHAR(128) | 规格名称 |
| weight_value | INTEGER | 重量数值 |
| weight_unit | VARCHAR(16) | 重量单位 |
| minimum_purchase_quantity | INTEGER | 起购数量 |
| shelf_code | VARCHAR(64) | 货架码或位置 |

> 注意：你之前要求商品价格避免混乱，长期应只保留原始价并由后端计算到手价。当前 `product_main_info` 仍有 `original_price` 和 `sale_price`，这属于历史字段冲突。admin-v2 不应继续依赖 `sale_price` 作为真实成交价。

### 8. store_product_inventory

用于支持单门店商品列表、库存、上下架、店内分类和店内售价。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| store_product_id | VARCHAR(64) | 门店商品关系 ID |
| spu_id | VARCHAR(64) | SPU ID |
| store_category_id | VARCHAR(64) | 店内分类 ID |
| store_price | DECIMAL(10,2) | 门店售价或门店覆盖价 |
| internal_code | VARCHAR(64) | 门店货号 |
| shelf_code | VARCHAR(64) | 门店货架码 |
| recommended | BOOLEAN | 是否门店力荐 |
| sale_time | TEXT | 门店可售时间 JSON |
| single_item_delivery_disabled | BOOLEAN | 是否单点不送 |
| published_at | BIGINT/null | 上架时间戳 |
| offline_at | BIGINT/null | 下架时间戳 |

### 9. product_review_info

当前评价表只支持总评分和文字内容，admin-html-V2 需要回复、申诉、有效性和评分细项。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| store_id | VARCHAR(64) | 所属门店 ID |
| product_rating | DECIMAL(3,1) | 商品评分 |
| packaging_rating | DECIMAL(3,1) | 包装评分 |
| delivery_rating | DECIMAL(3,1) | 配送评分 |
| masked_name | VARCHAR(128) | 脱敏用户名称 |
| merchant_reply_content | TEXT | 商家回复内容 |
| merchant_reply_operator | VARCHAR(64) | 回复操作人 |
| merchant_reply_at | BIGINT/null | 回复时间戳 |
| appeal_status | VARCHAR(32) | 申诉状态 |
| appeal_reason | VARCHAR(255) | 申诉原因 |
| valid_status | VARCHAR(32) | 有效性状态 |
| is_timeout_delivery | BOOLEAN | 是否超时送达 |

### 10. order_main_info

用于支持 admin 订单列表和筛选。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| display_sequence | INTEGER | 页面展示序号 |
| order_type | VARCHAR(32) | 订单类型，NORMAL/PREORDER |
| expected_delivery_at | BIGINT/null | 预计送达时间戳 |
| completed_at | BIGINT/null | 订单完成时间戳 |
| cancel_reason | VARCHAR(255) | 取消原因 |
| reject_reason | VARCHAR(255) | 拒单原因 |
| invoice_status | VARCHAR(32) | 发票状态 |
| tags | TEXT | 订单标签 JSON 数组 |
| manual_accept_required | BOOLEAN | 是否需要手动接单 |

## 三、建议新建表

### 1. merchant_info

商户主体表，用于后台初始化、门店归属和权限范围。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| merchant_id | VARCHAR(64) | 商户主体 ID |
| merchant_code | VARCHAR(64) | 商户编码 |
| merchant_name | VARCHAR(128) | 商户名称 |
| merchant_type | VARCHAR(32) | 商户类型，PLATFORM/STORE_OWNER |
| contact_name | VARCHAR(64) | 联系人 |
| contact_phone | VARCHAR(32) | 联系电话 |
| status | VARCHAR(32) | 状态 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 2. admin_role_info

管理后台角色表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| role_code | VARCHAR(64) | 角色编码 |
| role_name | VARCHAR(64) | 角色名称 |
| description | VARCHAR(255) | 角色说明 |
| status | VARCHAR(32) | 状态 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 3. admin_role_permission_info

角色权限表，用于后端真实校验按钮和接口权限。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| id | BIGINT | 自增主键 |
| role_code | VARCHAR(64) | 角色编码 |
| permission_code | VARCHAR(128) | 权限编码，例如 hq_product.create |
| created_at | BIGINT | 创建时间戳 |

### 4. admin_navigation_config

后台导航配置表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| nav_id | VARCHAR(64) | 导航 ID |
| parent_id | VARCHAR(64) | 父级导航 ID |
| nav_key | VARCHAR(64) | 导航唯一标识 |
| title | VARCHAR(64) | 导航名称 |
| icon | VARCHAR(64) | 图标标识 |
| route | VARCHAR(255) | 前端路由 |
| sort_order | INTEGER | 排序 |
| permission_code | VARCHAR(128) | 展示所需权限 |
| scope | VARCHAR(32) | ALL_STORES/STORE/BOTH |
| visible | BOOLEAN | 是否显示 |
| enabled | BOOLEAN | 是否启用 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 5. catalog_spu_category_relation

SPU 多分类关联表，解决一个 SPU 属于多个分类的问题。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| id | BIGINT | 自增主键 |
| spu_id | VARCHAR(64) | SPU ID |
| category_id | VARCHAR(64) | 分类 ID |
| scope | VARCHAR(16) | HQ 或 STORE |
| store_id | VARCHAR(64) | 门店 ID，总部分类为空 |
| sort_order | INTEGER | 分类内排序 |
| is_primary | BOOLEAN | 是否主分类 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 6. admin_product_media_info

商品媒体表，支持多主图、详情图、视频和排序。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| media_id | VARCHAR(64) | 媒体 ID |
| spu_id | VARCHAR(64) | SPU ID |
| sku_id | VARCHAR(64) | SKU ID，可为空 |
| upload_id | VARCHAR(64) | 上传记录 ID |
| media_type | VARCHAR(32) | MAIN_IMAGE/DETAIL_IMAGE/COVER_VIDEO |
| url | VARCHAR(1024) | 媒体 URL |
| sort_order | INTEGER | 排序 |
| status | VARCHAR(32) | 状态 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 7. admin_product_attribute_info

商品属性表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| id | BIGINT | 自增主键 |
| spu_id | VARCHAR(64) | SPU ID |
| attr_key | VARCHAR(64) | 属性键 |
| attr_name | VARCHAR(64) | 属性名称 |
| attr_value | VARCHAR(255) | 属性值 |
| sort_order | INTEGER | 排序 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 8. admin_store_product_relation

总部商品和门店商品关系表。比直接扩展库存表更清晰，建议后续以此表承接门店商品上下架、分类和门店覆盖配置。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| store_product_id | VARCHAR(64) | 门店商品关系 ID |
| store_id | VARCHAR(64) | 门店 ID |
| spu_id | VARCHAR(64) | SPU ID |
| sku_id | VARCHAR(64) | SKU ID |
| store_category_id | VARCHAR(64) | 店内分类 ID |
| sale_price | DECIMAL(10,2) | 门店展示价或覆盖价 |
| status | VARCHAR(32) | ON_SHELF/OFF_SHELF/DRAFT |
| stock_status | VARCHAR(32) | 库存状态 |
| internal_code | VARCHAR(64) | 店内码或货号 |
| shelf_code | VARCHAR(64) | 货架码 |
| recommended | BOOLEAN | 是否力荐 |
| sale_time | TEXT | 门店可售时间 JSON |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 9. admin_upload_presign_info

上传凭证表，支持 `/api/admin/uploads/presign`。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| upload_id | VARCHAR(64) | 上传记录 ID |
| file_name | VARCHAR(255) | 原始文件名 |
| content_type | VARCHAR(128) | MIME 类型 |
| file_size | BIGINT | 文件大小，字节 |
| purpose | VARCHAR(64) | 上传用途 |
| upload_url | VARCHAR(1024) | 预签名上传地址 |
| method | VARCHAR(16) | 上传方法 |
| headers_json | TEXT | 上传所需 Header JSON |
| file_url | VARCHAR(1024) | 上传完成后的访问地址 |
| expires_at | BIGINT | 凭证过期时间戳 |
| uploader_id | VARCHAR(64) | 上传人 ID |
| status | VARCHAR(32) | PENDING/UPLOADED/EXPIRED |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 10. product_import_task_info

Excel 批量新建商品导入任务表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| import_id | VARCHAR(64) | 导入任务 ID |
| scope | VARCHAR(16) | HQ 或 STORE |
| store_id | VARCHAR(64) | 门店 ID |
| file_name | VARCHAR(255) | 上传文件名 |
| file_url | VARCHAR(1024) | 原始文件地址 |
| base_info_mode | VARCHAR(32) | 基础信息录入模式 |
| image_info_mode | VARCHAR(32) | 图片信息录入模式 |
| status | VARCHAR(32) | PARSING/READY_FOR_REVIEW/CREATING/COMPLETED/FAILED |
| total_rows | INTEGER | 总行数 |
| valid_rows | INTEGER | 有效行数 |
| invalid_rows | INTEGER | 无效行数 |
| error_file_url | VARCHAR(1024) | 错误文件地址 |
| created_by | VARCHAR(64) | 创建人 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 11. product_import_row_info

Excel 导入明细行表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| id | BIGINT | 自增主键 |
| import_id | VARCHAR(64) | 导入任务 ID |
| row_number | INTEGER | Excel 行号 |
| valid | BOOLEAN | 是否有效 |
| raw_data | TEXT | 原始行数据 JSON |
| normalized_product | TEXT | 标准化商品 JSON |
| errors | TEXT | 错误列表 JSON |
| warnings | TEXT | 警告列表 JSON |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 12. admin_async_task_info

统一异步任务表，用于分类同步、批量创建、导入确认等。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| task_id | VARCHAR(64) | 任务 ID |
| task_type | VARCHAR(64) | 任务类型 |
| status | VARCHAR(32) | PENDING/PROCESSING/COMPLETED/FAILED |
| progress | DECIMAL(5,2) | 进度百分比 |
| total_count | INTEGER | 总数量 |
| success_count | INTEGER | 成功数量 |
| failed_count | INTEGER | 失败数量 |
| processing_count | INTEGER | 处理中数量 |
| request_json | TEXT | 任务请求 JSON |
| result_json | TEXT | 任务结果 JSON |
| error_code | VARCHAR(64) | 错误码 |
| error_message | VARCHAR(512) | 错误说明 |
| created_by | VARCHAR(64) | 创建人 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |
| completed_at | BIGINT/null | 完成时间戳 |

### 13. review_appeal_info

评价申诉表。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| appeal_id | VARCHAR(64) | 申诉 ID |
| review_id | VARCHAR(64) | 评价 ID |
| store_id | VARCHAR(64) | 门店 ID |
| reason | VARCHAR(255) | 申诉原因 |
| description | TEXT | 申诉说明 |
| images | TEXT | 申诉图片 JSON 数组 |
| status | VARCHAR(32) | PENDING/APPROVED/REJECTED/CANCELLED |
| operator_id | VARCHAR(64) | 操作人 |
| review_remark | VARCHAR(512) | 审核备注 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

### 14. admin_platform_notice

后台首页公告、平台消息、右侧运营卡片数据。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| notice_id | VARCHAR(64) | 公告 ID |
| title | VARCHAR(128) | 公告标题 |
| content | TEXT | 公告内容 |
| notice_type | VARCHAR(32) | ANNOUNCEMENT/BANNER/PROMOTION |
| image_url | VARCHAR(1024) | 图片地址 |
| target_route | VARCHAR(255) | 点击跳转路由 |
| scope | VARCHAR(32) | ALL_STORES/STORE |
| store_ids | TEXT | 目标门店 JSON 数组 |
| dismissible | BOOLEAN | 是否可关闭 |
| status | VARCHAR(32) | 状态 |
| start_at | BIGINT/null | 开始时间戳 |
| end_at | BIGINT/null | 结束时间戳 |
| created_at | BIGINT | 创建时间戳 |
| updated_at | BIGINT | 更新时间戳 |

## 四、C 端小程序响应字段可能需要变动的地方

### 1. 商品列表和商品详情

admin-v2 商品升级后，C 端不能再简单把 `product_main_info.sale_price` 当作最终价。建议 C 端商品 DTO 调整如下。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| product_id | string | SPU ID，新增，商品详情主标识 |
| sku_id | string | SKU ID，保留，用于加购和下单 |
| name | string | 商品名称 |
| spec_name | string | 当前规格名称 |
| original_price | number | 原始价，单位元；也可改为 original_price_cents |
| sale_price | number | 后端根据活动、优惠券、门店价计算后的到手价 |
| sale_price_cents | integer | 建议新增，单位分，避免前端浮点误差 |
| price_source | string | 价格来源，BASE/STORE/ACTIVITY/COUPON/COMBINED |
| discount_summary | object | 优惠摘要 |
| main_image_url | string | 商品主图 |
| images | array[string] | 商品轮播图 |
| detail_images | array[string] | 商品详情图 |
| cover_video_url | string/null | 商品视频 |
| store | object | 发货门店信息 |
| store.store_id | string | 门店 ID |
| store.store_name | string | 门店名称 |
| store.business_license_url | string | 营业执照图片 |
| store.business_status | string | 营业状态 |
| stock | integer | 可售库存 |
| stock_status | string | IN_STOCK/LOW_STOCK/SOLD_OUT |
| minimum_purchase_quantity | integer | 起购数量 |
| single_item_delivery_disabled | boolean | 是否单点不送 |

### 2. 分类商品展示

如果使用新分类模型，C 端分类接口建议从简单一二级分类切换为树结构。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| category_id | string | 分类 ID |
| parent_id | string/null | 父分类 ID |
| name | string | 分类名称 |
| level | integer | 分类层级 |
| icon | string | 分类图标 |
| product_count | integer | 分类下商品数量 |
| sort_order | integer | 排序 |
| children | array | 子分类列表 |
| products | array | 当前分类商品列表；可按需懒加载 |

### 3. 下单确认页价格校验

C 端订单提交页需要由后端返回最终可支付金额，不再由前端自行拼价格。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| quote_id | string | 价格试算 ID |
| items | array | 商品明细 |
| items[].sku_id | string | SKU ID |
| items[].store_id | string | 门店 ID |
| items[].qty | integer | 数量 |
| items[].original_amount | number | 原始商品金额，单位元 |
| items[].discount_amount | number | 商品分摊优惠金额，单位元 |
| items[].payable_amount | number | 商品应付金额，单位元 |
| goods_original_amount | number | 商品原始总额 |
| activity_discount_amount | number | 活动优惠总额 |
| coupon_discount_amount | number | 优惠券优惠总额 |
| share_discount_amount | number | 订单级优惠分摊金额 |
| delivery_fee | number | 配送费 |
| payable_amount | number | 最终应付金额 |
| available_coupons | array | 当前订单可用优惠券 |
| unavailable_coupons | array | 当前订单不可用优惠券 |

### 4. 创建订单入参

创建订单必须带上后端试算结果中的优惠券、活动和价格确认信息。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| quote_id | string | 价格试算 ID |
| address_id | string | 收货地址 ID |
| items | array | 下单商品 |
| items[].sku_id | string | SKU ID |
| items[].qty | integer | 数量 |
| items[].activity_id | string/null | 活动 ID |
| items[].coupon_id | string/null | 商品级优惠券 ID |
| order_coupon_ids | array[string] | 订单级优惠券 ID 列表 |
| delivery_mode | string | 配送方式 |
| remark | string | 用户备注 |

### 5. 订单列表和订单详情

admin-v2 增加了主订单、子订单、配送费分摊、售后退款字段后，C 端订单详情也应避免展示原始状态码。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| order_id | string | 主订单 ID |
| status | string | 订单状态码，前端逻辑使用 |
| status_label | string | 订单状态中文，页面展示使用 |
| payment_status | string | 支付状态码 |
| payment_status_label | string | 支付状态中文 |
| delivery_status | string | 配送状态码 |
| delivery_status_label | string | 配送状态中文 |
| sub_orders | array | 子订单列表 |
| sub_orders[].order_sub_id | string | 子订单 ID |
| sub_orders[].store_id | string | 门店 ID |
| sub_orders[].store_name | string | 门店名称 |
| sub_orders[].items | array | 子订单商品 |
| amount | object | 金额汇总 |
| amount.goods_original_amount | number | 商品原始总额 |
| amount.discount_amount | number | 优惠总额 |
| amount.delivery_fee | number | 配送费 |
| amount.payable_amount | number | 应付金额 |
| amount.paid_amount | number | 实付金额 |
| permissions | object | 当前订单允许的操作 |

### 6. 售后退款

配送费改为自动带入退款后，C 端售后金额展示需要明确商品退款和配送费退款。

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| after_sale_id | string | 售后单 ID |
| refund_amount | number | 总退款金额 |
| goods_refund_amount | number | 商品退款金额 |
| delivery_fee_refund_amount | number | 配送费退款金额 |
| refund_delivery_fee | boolean | 是否退配送费 |
| status | string | 售后状态码 |
| status_label | string | 售后状态中文 |
| refund_status | string | 退款状态码 |
| refund_status_label | string | 退款状态中文 |
| progress | array | 售后进度 |

## 五、实施优先级建议

| 字段名 | 类型 | 描述 |
| --- | --- | --- |
| P0 | string | 先做鉴权响应结构、门店字段、商品 SPU/SKU、分类 scope/store_id、多分类关系 |
| P1 | string | 再做门店商品关系、上传凭证、Excel 导入、异步任务 |
| P2 | string | 最后做评价申诉、首页公告、经营指标缓存和更细的权限配置 |

