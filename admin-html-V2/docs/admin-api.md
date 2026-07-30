# 酒局后台管理前端 API 文档

> 更新时间：2026.07.29

本文档用于 `admin-html-V2` 管理后台与后端服务对接，覆盖当前前端页面中的显式 Mock 数据，以及页面模板中写死的金额、数量、状态、日期、权限、业务规则、筛选项和配置项。

注意

- 所有 ID 均使用字符串，避免 JavaScript 大整数精度丢失。
- 所有金额均使用整数，单位为分。
- 所有时间均使用 RFC 3339 格式，例如 `2026-07-29T15:12:01+08:00`。
- 所有比例均返回数值，例如 `50.00`，不返回带 `%` 的字符串。
- 状态字段同时返回稳定的状态码和展示名称。
- 全门店接口不传 `store_id`；单门店接口必须传 `store_id`。
- 后端必须执行权限校验，不能只依赖前端隐藏或禁用按钮。

---

## 公共说明

### 请求域名

开发环境：`http://127.0.0.1:3201`

正式环境：由部署环境变量 `ADMIN_API_BASE_URL` 配置。

### Header 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| Authorization | string | true | Bearer Token，例如 `Bearer eyJ...` |
| Accept | string | true | 固定为 `application/json` |
| Content-Type | string | false | JSON 请求固定为 `application/json`；文件上传使用 `multipart/form-data` |
| X-Request-Id | string(64) | false | 前端生成的请求追踪 ID |

### 公共应答结构

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| code | integer | true | `0` 表示成功，非 `0` 表示失败 |
| message | string | true | 应答说明 |
| data | object/null | true | 业务数据 |
| request_id | string | true | 服务端请求追踪 ID |
| server_time | string | true | 服务端时间，RFC 3339 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "request_id": "req_20260729_001",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

### 公共分页结构

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| list | array | true | 当前页数据 |
| pagination | object | true | 分页信息 |
| pagination.page | integer | true | 当前页，从 1 开始 |
| pagination.page_size | integer | true | 每页数量 |
| pagination.total | integer | true | 总数据量 |
| pagination.total_pages | integer | true | 总页数 |
| pagination.has_next | boolean | true | 是否存在下一页 |

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM_ERROR | 请求参数错误 | 根据 `message` 修正请求参数 |
| 401 | UNAUTHORIZED | 登录状态失效 | 重新登录或刷新 Token |
| 403 | NO_PERMISSION | 当前账号无操作权限 | 检查账号角色、门店范围和功能权限 |
| 404 | RESOURCE_NOT_FOUND | 资源不存在 | 检查资源 ID 是否正确 |
| 409 | DATA_CONFLICT | 数据冲突或重复提交 | 刷新数据后重新操作 |
| 422 | BUSINESS_RULE_ERROR | 不符合业务规则 | 根据 `message` 调整业务数据 |
| 429 | FREQUENCY_LIMITED | 请求频率超限 | 降低调用频率 |
| 500 | SYSTEM_ERROR | 系统异常 | 使用相同参数稍后重试 |

---

# 一、认证与初始化

## 1. 管理员登录

管理员使用账号和密码登录后台，成功后返回访问令牌和当前用户信息。

## 接口说明

请求方式：【POST】`/api/admin/auth/login`

## 请求参数

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| username | string(64) | true | 管理员账号 |
| password | string(128) | true | 管理员密码 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| access_token | string | true | 访问令牌 |
| refresh_token | string | true | 刷新令牌 |
| expires_in | integer | true | 访问令牌有效时间，单位为秒 |
| user | object | true | 当前用户 |
| user.user_id | string | true | 用户 ID |
| user.username | string | true | 登录账号 |
| user.display_name | string | true | 展示名称 |
| user.avatar_url | string/null | true | 头像地址 |

请求示例：

```json
{
  "username": "admin",
  "password": "admin123456"
}
```

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "access_token": "access_token",
    "refresh_token": "refresh_token",
    "expires_in": 7200,
    "user": {
      "user_id": "10001",
      "username": "admin",
      "display_name": "系统管理员",
      "avatar_url": null
    }
  },
  "request_id": "req_001",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

## 2. 获取后台初始化数据

返回当前用户、商户、门店范围、导航、权限、顶部角标、功能开关和公共枚举。前端登录成功后调用一次。

## 接口说明

请求方式：【GET】`/api/admin/bootstrap`

## 请求参数

无。

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| user | object | true | 当前用户 |
| merchant | object | true | 当前商户 |
| merchant.merchant_id | string | true | 商户 ID |
| merchant.merchant_code | string | true | 商户编码，例如 `001lch001` |
| merchant.merchant_name | string | true | 商户名称 |
| scope | object | true | 数据权限范围 |
| scope.type | string | true | `ALL_STORES` 或 `STORE` |
| scope.store_ids | array[string] | true | 可管理门店 ID |
| stores | array[StoreOption] | true | 门店切换列表 |
| permissions | array[string] | true | 功能权限码 |
| navigation | array[NavigationItem] | true | 导航菜单 |
| header_counters | object | true | 顶部消息角标 |
| feature_flags | object | true | 功能开关 |
| enums | object | true | 公共状态和筛选枚举 |

### StoreOption

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | true | 门店 ID |
| store_name | string | true | 门店名称 |
| internal_code | string/null | true | 内部编码 |
| merchant_code | string | true | 商户编码 |
| business_status | string | true | `OPEN`、`CLOSED`、`OFFLINE` |
| business_status_label | string | true | 营业中、休息中、下线 |
| city_code | string | true | 城市编码 |
| city_name | string | true | 城市名称 |
| first_online_at | string/null | true | 首次上线时间 |

### NavigationItem

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| key | string | true | 导航唯一标识 |
| title | string | true | 导航名称 |
| icon | string | false | 图标标识 |
| visible | boolean | true | 是否显示 |
| enabled | boolean | true | 是否可用 |
| route | string/null | true | 前端路由 |
| children | array[NavigationItem] | true | 子导航 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "user": {
      "user_id": "10001",
      "display_name": "系统管理员"
    },
    "merchant": {
      "merchant_id": "merchant_001",
      "merchant_code": "001lch001",
      "merchant_name": "酒局急送"
    },
    "scope": {
      "type": "ALL_STORES",
      "store_ids": ["28053604", "6853711", "16604556"]
    },
    "stores": [],
    "permissions": [
      "dashboard.view",
      "hq_product.view",
      "hq_product.create",
      "hq_product.import",
      "hq_category.create",
      "hq_category.sort"
    ],
    "navigation": [],
    "header_counters": {
      "platform_message_unread_count": 4,
      "online_service_unread_count": 47,
      "alert_count": 4
    },
    "feature_flags": {
      "product_ai_analysis": true,
      "smart_category_sort": true,
      "excel_batch_create": true
    },
    "enums": {}
  },
  "request_id": "req_002",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

---

# 二、商家首页

## 3. 获取商家首页数据

获取全门店或单门店首页的通知、门店评分、待办、经营指标、等级分布和公告。

## 接口说明

请求方式：【GET】`/api/admin/dashboard`

## 请求参数

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | false | 单门店视角必填，全门店视角不传 |
| period | string | true | `TODAY` 或 `YESTERDAY` |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| scope | object | true | 当前数据范围 |
| updated_at | string | true | 数据更新时间 |
| banner | object/null | true | 首页顶部通知 |
| store_summary | object/null | true | 单门店评分摘要 |
| todo_groups | array[TodoGroup] | true | 待办分组 |
| metrics | array[Metric] | true | 经营指标 |
| store_level_distribution | array | true | 门店等级分布 |
| announcements | array[Announcement] | true | 公告列表 |
| unread_announcement_count | integer | true | 未读公告数 |
| promotion_cards | array | true | 右侧运营卡片 |

### TodoGroup

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| group_code | string | true | 分组编码 |
| group_name | string | true | 分组名称 |
| tone | string | true | 前端颜色标识 |
| items | array | true | 待办项 |
| items[].code | string | true | 待办编码 |
| items[].label | string | true | 待办名称 |
| items[].count | integer | true | 待办数量 |
| items[].tag | string/null | true | 额外标签，例如已过期 |
| items[].target_route | string/null | true | 点击目标 |

### Metric

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| code | string | true | 指标编码 |
| label | string | true | 指标名称 |
| value | number | true | 指标值；金额单位为分 |
| unit | string | true | `CENT`、`COUNT`、`RATE` |
| comparison | object/null | true | 对比数据 |
| comparison.type | string | false | 对比类型 |
| comparison.direction | string | false | `UP`、`DOWN`、`FLAT` |
| comparison.rate | number/null | false | 对比百分比 |
| comparison.label | string/null | false | 对比说明 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "scope": {
      "type": "STORE",
      "store_id": "16604556",
      "store_name": "酒局急送（慈云寺店）"
    },
    "updated_at": "2026-07-29T15:12:01+08:00",
    "banner": {
      "notice_id": "notice_001",
      "content": "新版首页上线啦",
      "dismissible": true,
      "dismissed": false
    },
    "store_summary": {
      "experience_score": 94.3,
      "display_score": 4.9,
      "level_code": "KING",
      "level_name": "王者",
      "benefit_count": 3
    },
    "todo_groups": [],
    "metrics": [
      {
        "code": "GMV",
        "label": "营业额",
        "value": 139370,
        "unit": "CENT",
        "comparison": {
          "type": "DAY_OVER_DAY",
          "direction": "UP",
          "rate": 135.62,
          "label": "较昨日"
        }
      }
    ],
    "store_level_distribution": [],
    "announcements": [],
    "unread_announcement_count": 3,
    "promotion_cards": []
  },
  "request_id": "req_003",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

---

# 三、商品分类

## 4. 获取商品分类树

获取总部或单门店商品分类、商品数量、排序状态和分类操作权限。

## 接口说明

请求方式：【GET】`/api/admin/product-categories/tree`

## 请求参数

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| scope | string | true | `HQ` 或 `STORE` |
| store_id | string | false | `scope=STORE` 时必填 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| total_product_count | integer | true | 全部商品数量 |
| uncategorized_count | integer | true | 未分类商品数量 |
| primary_category_count | integer | true | 一级分类数量 |
| secondary_category_count | integer | true | 二级分类数量 |
| categories | array[CategoryNode] | true | 分类树 |
| permissions | object | true | 分类权限 |
| permissions.create_category | boolean | true | 是否允许新增分类 |
| permissions.sort_category | boolean | true | 是否允许分类排序 |

### CategoryNode

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| category_id | string | true | 分类 ID |
| parent_id | string/null | true | 父分类 ID |
| external_category_code | string/null | true | 外部分类编码 |
| name | string | true | 分类名称 |
| level | integer | true | 分类层级 |
| product_count | integer | true | 分类商品数 |
| sort_order | integer | true | 排序值 |
| pinned | boolean | true | 是否限时置顶 |
| smart_sort_enabled | boolean | true | 是否开启智能排序 |
| children | array[CategoryNode] | true | 子分类 |
| permissions | object | true | 当前分类操作权限 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "total_product_count": 745,
    "uncategorized_count": 1,
    "primary_category_count": 22,
    "secondary_category_count": 54,
    "categories": [
      {
        "category_id": "cat_100",
        "parent_id": null,
        "external_category_code": null,
        "name": "畅饮整箱",
        "level": 1,
        "product_count": 68,
        "sort_order": 5,
        "pinned": false,
        "smart_sort_enabled": true,
        "children": [
          {
            "category_id": "cat_101",
            "parent_id": "cat_100",
            "external_category_code": "1991759859075207187",
            "name": "畅饮冰啤S",
            "level": 2,
            "product_count": 36,
            "sort_order": 1,
            "pinned": false,
            "smart_sort_enabled": true,
            "children": [],
            "permissions": {}
          }
        ],
        "permissions": {
          "edit": true,
          "delete": true,
          "sort": true,
          "create_child": true
        }
      }
    ],
    "permissions": {
      "create_category": true,
      "sort_category": true
    }
  },
  "request_id": "req_004",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

## 5. 新建一级分类

## 接口说明

请求方式：【POST】`/api/admin/hq-product-categories`

## 请求参数

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| name | string(8) | true | 一级分类名称 |
| pinned | boolean | true | 是否限时置顶 |
| pin_rule | object/null | false | 限时置顶规则 |
| sync_scope | object | true | 同步范围 |
| sync_scope.type | string | true | `ALL_STORES` 或 `SELECTED_STORES` |
| sync_scope.store_ids | array[string] | true | 指定门店 ID |
| children | array | false | 同时创建的二级分类 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| category | CategoryNode | true | 已创建分类 |
| sync_task_id | string/null | true | 门店同步任务 ID |

## 6. 新建二级分类

## 接口说明

请求方式：【POST】`/api/admin/hq-product-categories/{parent_id}/children`

### Path 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| parent_id | string | true | 一级分类 ID |

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| children | array | true | 二级分类列表 |
| children[].name | string(8) | true | 二级分类名称 |
| children[].external_category_code | string | false | 外部分类编码 |
| children[].sort_order | integer | true | 排序值 |
| sync_scope | object | true | 同步范围 |

## 7. 保存分类排序

## 接口说明

请求方式：【PUT】`/api/admin/hq-product-categories/sort`

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| items | array | true | 排序列表 |
| items[].category_id | string | true | 分类 ID |
| items[].sort_order | integer | true | 排序值 |

## 8. 同步分类到门店

## 接口说明

请求方式：【POST】`/api/admin/hq-product-categories/sync`

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| category_ids | array[string] | true | 需要同步的分类 |
| target_store_ids | array[string] | true | 目标门店 |
| sync_products | boolean | true | 是否同步商品关系 |
| sync_sort_order | boolean | true | 是否同步排序 |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| task_id | string | true | 异步任务 ID |
| status | string | true | `PENDING`、`PROCESSING`、`COMPLETED`、`FAILED` |
| total_store_count | integer | true | 目标门店数量 |

---

# 四、商品列表

## 9. 获取总部商品列表

## 接口说明

请求方式：【GET】`/api/admin/hq-products`

## 请求参数

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| keyword | string | false | 商品名称、品牌、条码或货号 |
| category_id | string | false | 分类 ID |
| status | string | false | 商品状态 |
| stock_status | string | false | 库存状态 |
| min_price | integer | false | 最低价格，单位为分 |
| max_price | integer | false | 最高价格，单位为分 |
| sort_by | string | false | 排序字段 |
| sort_order | string | false | `ASC` 或 `DESC` |
| page | integer | true | 页码 |
| page_size | integer | true | 每页数量 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| summary | object | true | 状态汇总 |
| summary.total_count | integer | true | 全部商品数 |
| summary.on_sale_count | integer | true | 售卖中商品数 |
| summary.sold_out_count | integer | true | 已售罄商品数 |
| summary.off_shelf_count | integer | true | 已下架商品数 |
| summary.draft_count | integer | true | 草稿数 |
| summary.recycle_bin_count | integer | true | 回收站数量 |
| notice | object/null | true | 商品页平台通知 |
| filters | object | true | 后端支持的筛选枚举 |
| permissions | object | true | 页面级权限 |
| list | array[HqProduct] | true | 商品列表 |
| pagination | object | true | 分页信息 |

### HqProduct

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| product_id | string | true | 商品 ID |
| spu_id | string | true | SPU ID |
| name | string | true | 商品名称 |
| main_image_url | string/null | true | 商品主图 |
| barcode | string/null | true | 条形码 |
| internal_product_code | string/null | true | 内部货号 |
| category | object | true | 分类信息 |
| hq_price | integer | true | 总部价格，单位为分 |
| store_statistics | object | true | 门店统计 |
| created_at | string | true | 创建时间 |
| status | string | true | 商品状态码 |
| status_label | string | true | 商品状态名称 |
| permissions | object | true | 商品操作权限 |

### 门店统计字段

`store_statistics.related`、`same_price`、`on_shelf`、`in_stock` 均返回：

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| count | integer | true | 符合条件门店数 |
| total | integer | true | 关联门店总数 |
| rate | number | true | 比例 |

## 10. 获取单门店商品列表

## 接口说明

请求方式：【GET】`/api/admin/stores/{store_id}/products`

## 请求参数

除 `store_id` 外，查询参数与总部商品列表一致，额外支持：

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| min_monthly_sales | integer | false | 最低月销量 |
| max_monthly_sales | integer | false | 最高月销量 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| summary | object | true | 全部、售卖中、售罄、下架、草稿、回收站数量 |
| permissions | object | true | 页面权限 |
| permissions.create_category | boolean | true | 单门店应为 `false` |
| permissions.sort_category | boolean | true | 单门店应为 `false` |
| list | array[StoreProduct] | true | 门店商品 |
| pagination | object | true | 分页 |

### StoreProduct

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_product_id | string | true | 门店商品 ID |
| hq_product_id | string/null | true | 关联总部商品 ID |
| store_id | string | true | 所属门店 ID |
| name | string | true | 商品名称 |
| main_image_url | string/null | true | 商品主图 |
| barcode | string/null | true | 条形码 |
| internal_product_code | string/null | true | 店内码/货号 |
| category | object | true | 店内分类 |
| price | integer | true | 销售价，单位为分 |
| discount_price | integer/null | true | 折扣价，单位为分 |
| monthly_sales | integer | true | 月销量 |
| stock | integer | true | 库存 |
| minimum_purchase_quantity | integer | true | 起购数 |
| status | string | true | 状态码 |
| status_label | string | true | 状态名称 |
| created_at | string | true | 创建时间 |
| permissions | object | true | 操作权限 |

---

# 五、新建商品

## 11. 获取新建商品元数据

返回表单字段限制、上传规则、默认值、类目、店内分类、单位和功能权限。用于替换前端写死的 45 字、15 字、200 字、图片数量、文件大小、默认库存等配置。

## 接口说明

请求方式：【GET】`/api/admin/products/create-metadata`

## 请求参数

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| scope | string | true | `HQ` 或 `STORE` |
| store_id | string | false | 单门店创建时必填 |

## 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| stores | array | true | 可关联门店；单门店创建时可为空 |
| platform_categories | array | true | 平台类目 |
| store_categories | array | true | 店内分类 |
| field_rules | object | true | 字段长度和必填规则 |
| upload_rules | object | true | 图片、视频上传规则 |
| defaults | object | true | 表单默认值 |
| options | object | true | 单位和状态选项 |
| permissions | object | true | 创建权限 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "stores": [],
    "platform_categories": [],
    "store_categories": [],
    "field_rules": {
      "product_name": {
        "required": true,
        "max_length": 45
      },
      "selling_point": {
        "required": false,
        "max_length": 15
      },
      "description": {
        "required": false,
        "max_length": 200
      },
      "category_name": {
        "max_length": 8
      }
    },
    "upload_rules": {
      "main_image": {
        "max_count": 10,
        "max_file_size": 20971520,
        "aspect_ratios": ["1:1"],
        "recommended_width": 1200,
        "recommended_height": 1200,
        "allowed_content_types": ["image/jpeg", "image/png", "image/webp"]
      },
      "detail_image": {
        "max_count": 40,
        "max_file_size": 20971520,
        "min_width": 640,
        "max_height": 50000
      },
      "video": {
        "max_count": 1,
        "max_file_size": 209715200,
        "aspect_ratios": ["1:1", "3:4", "16:9"],
        "allowed_extensions": [".mp4", ".mov", ".wmv", ".avi", ".mpg", ".mpeg"]
      }
    },
    "defaults": {
      "stock": 0,
      "minimum_purchase_quantity": 1,
      "weight_unit": "GRAM",
      "shelf_status": "ON_SHELF",
      "delivery_mode": "IN_STOCK",
      "sale_time_type": "ALL_BUSINESS_HOURS",
      "single_item_delivery_disabled": false,
      "recommended": false
    },
    "options": {
      "weight_units": [
        {
          "code": "GRAM",
          "label": "克"
        }
      ]
    },
    "permissions": {
      "create": true,
      "publish": true
    }
  },
  "request_id": "req_011",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

## 12. 搜索平台商品库

## 接口说明

请求方式：【GET】`/api/admin/platform-products/search`

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| keyword | string | true | 商品名称、条形码或品牌 |
| page | integer | true | 页码 |
| page_size | integer | true | 每页数量 |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| list | array | true | 平台商品 |
| list[].platform_product_id | string | true | 平台商品 ID |
| list[].name | string | true | 商品名称 |
| list[].brand | object/null | true | 品牌 |
| list[].barcode | string/null | true | 条形码 |
| list[].category | object | true | 平台类目 |
| list[].main_image_url | string/null | true | 主图 |
| list[].images | array[string] | true | 商品图片 |
| list[].attributes | array | true | 商品属性 |
| list[].specifications | array | true | 规格 |
| pagination | object | true | 分页 |

## 13. 获取文件上传凭证

## 接口说明

请求方式：【POST】`/api/admin/uploads/presign`

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| file_name | string | true | 文件名 |
| content_type | string | true | MIME 类型 |
| file_size | integer | true | 文件大小，单位字节 |
| purpose | string | true | `PRODUCT_MAIN_IMAGE`、`PRODUCT_DETAIL_IMAGE`、`PRODUCT_VIDEO` |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| upload_id | string | true | 上传记录 ID |
| upload_url | string | true | 对象存储上传地址 |
| method | string | true | 上传方法 |
| headers | object | true | 上传所需 Header |
| expires_at | string | true | 上传地址过期时间 |
| file_url | string | true | 上传完成后的访问地址 |

## 14. 新建总部商品

## 接口说明

请求方式：【POST】`/api/admin/hq-products`

## 15. 新建单门店商品

## 接口说明

请求方式：【POST】`/api/admin/stores/{store_id}/products`

### Body 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_ids | array[string] | false | 总部商品关联门店；单门店接口不传 |
| name | string(45) | true | 商品名称 |
| platform_category_id | string | true | 平台类目 ID |
| store_category_id | string | true | 店内分类 ID |
| main_images | array | true | 商品主图 |
| main_images[].upload_id | string | true | 上传记录 ID |
| main_images[].url | string | true | 图片 URL |
| main_images[].sort_order | integer | true | 图片顺序 |
| cover_video | object/null | false | 封面视频 |
| selling_point | string(15) | false | 商品卖点 |
| selling_point_display | object | true | 卖点展示时间 |
| description | string(200) | false | 文字详情 |
| detail_images | array | true | 详情图片 |
| specifications | array[ProductSpecification] | true | 商品规格 |
| delivery_mode | string | true | 发货模式 |
| sale_time | object | true | 可售时间 |
| single_item_delivery_disabled | boolean | true | 是否单点不送 |
| recommended | boolean | true | 是否添加力荐标签 |
| attributes | array | true | 商品属性 |
| status | string | true | `ON_SHELF` 或 `OFF_SHELF` |

### ProductSpecification

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| spec_name | string | true | 规格名称 |
| barcode | string/null | true | 条形码 |
| price | integer | true | 价格，单位为分 |
| stock | integer | true | 库存 |
| weight.value | integer | true | 重量值 |
| weight.unit | string | true | 重量单位 |
| internal_code | string/null | true | 店内码/货号 |
| minimum_purchase_quantity | integer | true | 起购数 |
| shelf_code | string/null | true | 货架码/位置 |
| status | string | true | 上下架状态 |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| product_id | string | true | 商品 ID |
| status | string | true | 商品状态 |
| created_at | string | true | 创建时间 |
| store_publish_results | array | true | 各门店发布结果 |

---

# 六、Excel 批量新建商品

## 16. 获取批量新建初始化数据

## 接口说明

请求方式：【GET】`/api/admin/product-imports/metadata`

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| scope | string | true | `HQ` 或 `STORE` |
| store_id | string | false | 单门店批量新建时必填 |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| workflow | object | true | 创建步骤 |
| template | object | true | Excel 模板 |
| agreement | object | true | 平台商品信息协议 |
| defaults | object | true | 默认录入方式 |
| upload_rules | object | true | Excel 上传规则 |
| links | object | true | 教程和规则链接 |
| counters | object | true | 草稿、失败、处理中数量 |

应答示例：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "workflow": {
      "current_step": "UPLOAD_EXCEL",
      "steps": [
        {"code": "UPLOAD_EXCEL", "label": "上传Excel", "order": 1},
        {"code": "PREVIEW", "label": "预览与完善信息", "order": 2},
        {"code": "CREATING", "label": "创建中", "order": 3},
        {"code": "COMPLETED", "label": "创建完成", "order": 4}
      ]
    },
    "template": {
      "template_id": "template_v3",
      "file_name": "批量创建模板.xlsx",
      "version": "3.0",
      "updated_at": "2026-01-30T00:00:00+08:00",
      "download_url": "https://..."
    },
    "agreement": {
      "agreement_id": "platform_product_info",
      "agreement_name": "平台商品信息使用协议",
      "agreement_url": "https://..."
    },
    "defaults": {
      "base_info_mode": "PLATFORM",
      "image_info_mode": "PLATFORM"
    },
    "upload_rules": {
      "allowed_extensions": [".xlsx", ".xls"],
      "max_file_size": 10485760
    },
    "links": {
      "tutorial_url": "https://...",
      "return_rule_url": "https://..."
    },
    "counters": {
      "draft_count": 0,
      "failed_task_count": 0,
      "processing_task_count": 0
    }
  },
  "request_id": "req_016",
  "server_time": "2026-07-29T16:30:00+08:00"
}
```

## 17. 上传并解析 Excel

## 接口说明

请求方式：【POST】`/api/admin/product-imports`

Content-Type：`multipart/form-data`

### Form 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| file | file | true | `.xlsx` 或 `.xls` 文件 |
| scope | string | true | `HQ` 或 `STORE` |
| store_id | string | false | 单门店导入时必填 |
| base_info_mode | string | true | `PLATFORM` 或 `MANUAL` |
| image_info_mode | string | true | `PLATFORM` 或 `MANUAL` |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| import_id | string | true | 导入任务 ID |
| status | string | true | `PARSING`、`READY_FOR_REVIEW`、`FAILED` |
| file_name | string | true | 文件名 |
| total_rows | integer | true | 总行数 |
| valid_rows | integer | true | 有效行数 |
| invalid_rows | integer | true | 无效行数 |
| created_at | string | true | 创建时间 |

## 18. 查询 Excel 解析结果

## 接口说明

请求方式：【GET】`/api/admin/product-imports/{import_id}`

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| import_id | string | true | 导入任务 ID |
| status | string | true | 当前状态 |
| progress | number | true | 处理进度 |
| summary | object | true | 总数、有效数、无效数 |
| rows | array | true | 解析后的商品行 |
| rows[].row_number | integer | true | Excel 行号 |
| rows[].valid | boolean | true | 是否有效 |
| rows[].raw_data | object | true | 原始数据 |
| rows[].normalized_product | object/null | true | 标准化商品 |
| rows[].errors | array | true | 错误列表 |
| rows[].warnings | array | true | 警告列表 |
| error_file_url | string/null | true | 错误文件地址 |

## 19. 确认批量创建

## 接口说明

请求方式：【POST】`/api/admin/product-imports/{import_id}/confirm`

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| task_id | string | true | 创建任务 ID |
| status | string | true | 任务状态 |

## 20. 查询批量创建进度

## 接口说明

请求方式：【GET】`/api/admin/product-imports/{import_id}/progress`

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| status | string | true | 任务状态 |
| progress | number | true | 完成百分比 |
| total_count | integer | true | 总商品数 |
| success_count | integer | true | 成功数 |
| failed_count | integer | true | 失败数 |
| processing_count | integer | true | 处理中数量 |
| failure_record_url | string/null | true | 失败记录下载地址 |

---

# 七、顾客评价

## 21. 获取评价概览

## 接口说明

请求方式：【GET】`/api/admin/reviews/summary`

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | false | 单门店视角传门店 ID |
| date | string | true | 统计日期，`YYYY-MM-DD` |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| stat_date | string | true | 统计日期 |
| bad_count | integer | true | 差评数 |
| medium_count | integer | true | 中评数 |
| good_count | integer | true | 好评数 |
| medium_bad_rate | number | true | 中差评率 |
| pending_reply_count | integer | true | 待回复数 |
| pending_appeal_count | integer | true | 待申诉数 |
| total_review_count | integer | true | 总评价数 |

## 22. 获取评价列表

## 接口说明

请求方式：【GET】`/api/admin/reviews`

查询参数包括：`store_id`、`rating`、`reply_status`、`appeal_status`、`valid_status`、`start_date`、`end_date`、`page`、`page_size`。

评价项必须返回：

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| review_id | string | true | 评价 ID |
| order_id | string | true | 订单 ID |
| customer.masked_name | string | true | 脱敏用户名称 |
| ratings | object | true | 总分、商品、包装、配送评分 |
| content | string | true | 评价正文 |
| created_at | string | true | 评价时间 |
| product | object | true | 商品信息 |
| store | object | true | 门店信息 |
| merchant_reply | object/null | true | 商家回复 |
| appeal | object | true | 申诉状态 |
| validity | object | true | 有效状态 |
| permissions | object | true | 回复、修改、申诉、发券权限 |

---

# 八、订单

## 23. 获取订单列表

## 接口说明

请求方式：【GET】`/api/admin/orders`

查询参数包括：`store_id`、`order_type`、`status`、`tags`、`start_time`、`end_time`、`delivery_date`、`sort_by`、`sort_order`、`page`、`page_size`。

订单项必须返回：

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| order_id | string | true | 订单编号 |
| display_sequence | integer | true | 页面展示序号 |
| order_type | string | true | 普通订单或预订单 |
| status | string | true | 状态码 |
| status_label | string | true | 状态名称 |
| placed_at | string | true | 下单时间 |
| expected_delivery_at | string/null | true | 预计送达时间 |
| completed_at | string/null | true | 完成时间 |
| store | object | true | 所属门店 |
| customer | object | true | 脱敏顾客信息 |
| delivery | object/null | true | 配送和骑手信息 |
| items | array | true | 商品明细 |
| amount | object | true | 金额明细，全部单位为分 |
| tags | array[string] | true | 订单标签 |
| permissions | object | true | 取消、退款、聊天、查看地址等权限 |

## 24. 获取订单汇总

## 接口说明

请求方式：【GET】`/api/admin/orders/summary`

### Query 参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | false | 单门店视角传门店 ID |
| date | string | true | 统计日期 |

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| manual_accept_order | object | true | 手动接单状态 |
| total_order_count | integer | true | 总订单数 |
| estimated_income | integer | true | 预计收入，单位为分 |
| status_counts | object | true | 各订单状态数量 |
| date_groups | array | true | 预订单日期分组 |
| invoice | object | true | 发票统计 |
| after_sale_performance | object/null | true | 售后表现 |
| settings | object | true | 订单设置 |

售后时长统一返回秒数，前端负责格式化。

---

# 九、门店管理

## 25. 获取门店列表

## 接口说明

请求方式：【GET】`/api/admin/stores`

查询参数包括：`keyword`、`store_id`、`internal_code`、`business_status`、`page`、`page_size`。

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| summary | object | true | 全部、营业中、休息中、下线数量 |
| business_duration_statistics | object | true | 营业时长统计 |
| audit_statistics | object | true | 审核统计 |
| todo_count | integer | true | 待办数量 |
| list | array[Store] | true | 门店列表 |
| pagination | object | true | 分页 |

### Store

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | true | 门店 ID |
| store_name | string | true | 门店名称 |
| internal_code | string/null | true | 内部编码 |
| business_status | string | true | 营业状态码 |
| business_status_label | string | true | 营业状态名称 |
| business_status_reason | string/null | true | 状态原因 |
| city_code | string | true | 城市编码 |
| city_name | string | true | 城市名称 |
| business_hours | array | true | 营业时间 |
| delivery_methods | array | true | 配送方式 |
| created_at | string | true | 创建时间 |

## 26. 获取门店详情

## 接口说明

请求方式：【GET】`/api/admin/stores/{store_id}`

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| store_id | string | true | 门店 ID |
| store_name | string | true | 门店名称 |
| internal_code | string/null | true | 内部编码 |
| store_url | string | true | 门店链接 |
| logo_url | string/null | true | 门店 Logo |
| signboard_images | array[string] | true | 门脸牌匾图片 |
| store_video_url | string/null | true | 门店视频 |
| business_category | object | true | 经营品类 |
| address | object | true | 地址和经纬度 |
| business_hours | array | true | 营业时间 |
| preorder_settings | object | true | 预订单设置 |
| announcement | string | true | 门店公告 |
| contact_phones | array[string] | true | 联系电话 |
| return_address | object | true | 退货地址 |
| packing_fee | integer | true | 打包费，单位为分 |
| permissions | object | true | 各信息块编辑权限 |

---

# 十、异步任务

## 27. 查询异步任务

分类同步、Excel 导入、批量商品创建等操作共用任务查询接口。

## 接口说明

请求方式：【GET】`/api/admin/tasks/{task_id}`

### 应答参数

| 参数名 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| task_id | string | true | 任务 ID |
| task_type | string | true | 任务类型 |
| status | string | true | `PENDING`、`PROCESSING`、`COMPLETED`、`FAILED` |
| progress | number | true | 进度百分比 |
| total_count | integer | true | 总数 |
| success_count | integer | true | 成功数 |
| failed_count | integer | true | 失败数 |
| created_at | string | true | 创建时间 |
| completed_at | string/null | true | 完成时间 |
| result | object/null | true | 任务结果 |
| error_code | string/null | true | 错误码 |
| error_message | string/null | true | 错误说明 |

---

# 十一、接口清单

| 序号 | 请求方式 | 接口 |
| --- | --- | --- |
| 1 | POST | `/api/admin/auth/login` |
| 2 | GET | `/api/admin/bootstrap` |
| 3 | GET | `/api/admin/dashboard` |
| 4 | GET | `/api/admin/product-categories/tree` |
| 5 | POST | `/api/admin/hq-product-categories` |
| 6 | POST | `/api/admin/hq-product-categories/{parent_id}/children` |
| 7 | PUT | `/api/admin/hq-product-categories/sort` |
| 8 | POST | `/api/admin/hq-product-categories/sync` |
| 9 | GET | `/api/admin/hq-products` |
| 10 | GET | `/api/admin/stores/{store_id}/products` |
| 11 | GET | `/api/admin/products/create-metadata` |
| 12 | GET | `/api/admin/platform-products/search` |
| 13 | POST | `/api/admin/uploads/presign` |
| 14 | POST | `/api/admin/hq-products` |
| 15 | POST | `/api/admin/stores/{store_id}/products` |
| 16 | GET | `/api/admin/product-imports/metadata` |
| 17 | POST | `/api/admin/product-imports` |
| 18 | GET | `/api/admin/product-imports/{import_id}` |
| 19 | POST | `/api/admin/product-imports/{import_id}/confirm` |
| 20 | GET | `/api/admin/product-imports/{import_id}/progress` |
| 21 | GET | `/api/admin/reviews/summary` |
| 22 | GET | `/api/admin/reviews` |
| 23 | GET | `/api/admin/orders` |
| 24 | GET | `/api/admin/orders/summary` |
| 25 | GET | `/api/admin/stores` |
| 26 | GET | `/api/admin/stores/{store_id}` |
| 27 | GET | `/api/admin/tasks/{task_id}` |

