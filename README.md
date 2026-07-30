# 0520-M10 酒局小程序迭代项目

本仓库是“酒局急送/酒局小程序”当前迭代工作区，包含 C 端小程序、Admin H5 管理端、Python 后端 V2、历史 Node 后端与设计/接口文档。

当前主线以 `backend-V2`、`miniprogram - V2`、`admin-html-V2` 为准。旧目录保留用于对照和迁移，不建议继续在旧项目上新增业务能力。

## 项目目录

| 目录 | 说明 | 当前状态 |
| --- | --- | --- |
| `backend-V2` | Python/FastAPI 后端 V2，当前主要后端服务 | 主线开发中 |
| `miniprogram - V2` | C 端微信小程序 V2 | 主线开发中 |
| `admin-html-V2` | Admin H5 V2，当前先以纯前端 Mock 页面重构 | 主线开发中 |
| `cert` | 微信支付商户证书、API V3 密钥文件等敏感配置 | 本地使用，严禁外传 |
| `微信支付` | 微信支付相关官方/整理文档 | 支付联调参考 |
| `docs` | 项目级设计、数据库、接口、支付、售后等文档 | 参考文档 |
| `backend` | 历史 Node 后端 | 仅迁移参考 |
| `miniprogram` | 历史 C 端小程序 | 仅迁移参考 |
| `admin-html` / `admin-html-cp` | 历史管理端页面 | 仅迁移参考 |
| `admin-miniprogram` | 管理端小程序/历史运营端 | 仅迁移参考 |

## 技术栈

| 项目 | 技术 |
| --- | --- |
| 后端 V2 | Python、FastAPI、SQLAlchemy、PyMySQL、Redis、微信支付 V3 |
| C 端小程序 | 微信小程序原生 WXML/WXSS/JS |
| Admin H5 V2 | Vite、原生前端页面、Mock 数据优先 |
| 数据库 | MySQL |
| 缓存/过期队列 | Redis |

## 快速启动

### 1. 启动 backend-V2

```powershell
cd E:\酒局小程序迭代\0520-M10\backend-V2
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 3201
```

开发服务地址：

```text
http://127.0.0.1:3201
```

常用管理端测试账号：

```text
账号：admin
密码：admin123456
```

如需手动执行数据库初始化/迁移：

```powershell
cd E:\酒局小程序迭代\0520-M10\backend-V2
python -c "from app.db.init_db import init_db; init_db(); print('migrated')"
```

如需启动预约库存过期释放 worker：

```powershell
cd E:\酒局小程序迭代\0520-M10\backend-V2
python -m app.jobs.reservation_expire_worker
```

说明：API 服务负责小程序/H5 的实时请求；worker 独立处理 Redis 中的预约单过期释放任务。

### 2. 启动 admin-html-V2

```powershell
cd E:\酒局小程序迭代\0520-M10\admin-html-V2
npm install
npm run dev
```

当前 `admin-html-V2` 先做纯前端页面重构，默认不依赖后端接口，页面数据以 Mock 为主。后端接口设计完成后再逐步对接真实接口。

### 3. 打开 C 端小程序 V2

使用微信开发者工具导入：

```text
E:\酒局小程序迭代\0520-M10\miniprogram - V2
```

当前小程序运行配置位于：

```text
miniprogram - V2\utils\runtime.js
```

本地联调时确认 `BASE_URL` 指向后端 V2：

```js
export const BASE_URL = "http://127.0.0.1:3201";
```

## 后端 V2 重点能力

- 微信小程序登录。
- 商品首页、banner、分类树、商品详情。
- 商品价格由后端计算，支持原始价、活动价、优惠券、订单优惠、配送费等金额拆分。
- 主订单 + 子订单结构，支持一个订单内多个 SKU 分属不同门店。
- 服务商支付/合单支付方向的微信支付 V3 接入。
- 支付状态查询接口，用于回调地址暂不可用时由前端轮询支付结果。
- 售后退款链路：用户申请售后、运营审核、后端发起微信退款、查询退款状态。
- 退款金额支持商品外费用自动带上，例如配送费。
- 库存预约：下单 reserve 时使用 `reserve_stock` 占用，支付成功后释放预约库存并扣减真实 `stock`。
- Redis 预约单过期队列 + 独立 worker 释放过期预约库存。
- 幂等处理：下单、支付、退款等关键链路有幂等保护基础。
- Admin V2 基础接口：登录、bootstrap、首页、分类、商品、门店、订单、评价、导入任务等。

## 重要接口文档

| 文档 | 说明 |
| --- | --- |
| `backend-V2\docs\admin-H5接口成功.md` | 后端 V2 已落地/规划的 Admin H5 V2 接口文档 |
| `backend-V2\docs\C端小程序接口成功.md` | 后端 V2 已落地/规划的 C 端小程序接口文档 |
| `admin-html-V2\docs\admin-api.md` | Admin H5 V2 前端期望接口模板 |
| `docs\admin-v2-db-upgrade-fields.md` | Admin V2 数据库升级字段设计 |
| `docs\wechat-service-provider-combine-pay-implementation.md` | 微信服务商合单支付设计 |
| `docs\wechat-profit-sharing-settlement-implementation.md` | 微信分账/服务费设计 |
| `docs\order-pricing-suborder-upgrade-plan.md` | 订单价格、优惠、子订单升级方案 |
| `docs\order-sub-aftersale-refund-implementation.md` | 子订单售后退款实现方案 |
| `backend-V2\docs\reservation-expire-worker.md` | Redis 预约单过期释放 worker 说明 |
| `backend-V2\docs\idempotency-hardening-plan.md` | 幂等强化方案 |

## 微信支付配置说明

微信支付相关证书位于：

```text
cert\1114698158_20260728_cert
```

常用文件：

| 文件 | 用途 |
| --- | --- |
| `apiclient_cert.pem` | 商户 API 证书 |
| `apiclient_key.pem` | 商户 API 私钥 |
| `apiclient_cert.p12` | p12/pfx 格式证书 |
| `apiV3secret.txt` | 微信支付 API V3 密钥 |

后端读取的关键环境变量包括：

```text
WECHAT_PAY_ENABLED
WECHAT_PAY_MOCK_ENABLED
WECHAT_PAY_API_BASE
WECHAT_PAY_SERVICE_MCH_ID
WECHAT_PAY_SERVICE_APP_ID
WECHAT_PAY_MCH_SERIAL_NO
WECHAT_PAY_PRIVATE_KEY_PATH
WECHAT_PAY_API_V3_KEY_PATH
WECHAT_PAY_NOTIFY_URL
WECHAT_MINI_APP_ID
WECHAT_MINI_APP_SECRET
```

安全要求：

- 不要把证书、私钥、API V3 密钥、AppSecret 发给外部人员。
- 不要把真实 `.env` 内容复制到接口文档、截图或聊天记录中。
- 回调地址未备案/不可访问时，可以使用“前端支付后轮询后端查询支付状态”的方式测试支付链路。
- 退款接口必须由 Admin 登录态和后端权限控制触发，不能依赖 `x-operator` 这类可伪造字段作为唯一授权依据。

## 数据库说明

当前数据库使用 MySQL。后端启动/初始化时会通过 SQLAlchemy 模型创建新表，并通过 `app\db\init_db.py` 对已存在表补充新增字段。

重点升级方向：

- `created_at`、`updated_at` 统一改为时间戳写入策略。
- 商品原始价格保留为唯一基础价格，最终到手价由后端根据活动、优惠券、订单优惠、配送费计算。
- 分类关系支持一级/二级合并语义：通过 `parent_id` 区分层级。
- SPU 可以归属多个分类，使用关系表表达，不再只依赖单个 `category_id`。
- 订单拆分为主订单和门店子订单，子订单关联门店、二级商户、服务费率、活动、优惠券、配送费分摊。
- 售后退款金额包含商品金额和应退配送费等商品外费用。

## 联调建议

### 后端基础检查

```powershell
cd E:\酒局小程序迭代\0520-M10\backend-V2
python -m compileall app
```

### 常用接口检查

```text
GET  /api/health
POST /api/admin/auth/login
GET  /api/admin/bootstrap
GET  /api/admin/product-categories/tree
GET  /api/customer/v2/categories/tree
GET  /api/customer/v2/products
```

### C 端联调顺序

1. 微信登录。
2. 首页 banner、分类、商品图片。
3. 商品详情价格、发货门店、店铺资质。
4. 订单试算。
5. 校验可用/不可用优惠券。
6. 创建订单。
7. 发起微信支付。
8. 5 秒后或轮询查询支付状态。
9. 订单详情中文状态展示。
10. 确认收货。
11. 申请售后退款。

### Admin H5 联调顺序

1. 登录。
2. bootstrap 获取账号、门店视角、导航、权限。
3. 首页待办和数据总览。
4. 总部商品库。
5. 管理门店商品。
6. 管理门店分类。
7. 顾客评价。
8. 今日待办、预订单、全部订单。
9. 门店信息。
10. 售后审核和退款发起。

## 当前注意事项

- 根目录里存在多个历史项目，请优先使用 V2 目录。
- `admin-html-V2` 现阶段以页面还原和 Mock 数据为主，不要误以为所有按钮都已接入真实后端。
- `backend-V2` 的 Admin V2 接口已有基础骨架，复杂业务动作仍需继续补齐真实逻辑，例如 Excel 解析、批量搬品、同步门店等。
- 微信支付真实回调地址暂不可用时，优先测试支付状态查询和退款查询链路。
- 小程序开发者工具内如果图片无法展示，优先检查后端静态资源路径、`BASE_URL`、以及本地网络访问权限。
- C 端 WXSS 中按钮样式容易被微信默认样式覆盖，涉及 `.btn` 的样式建议加 `!important`。

## 开发约定

- 新功能优先在 V2 项目内新增接口/表，不在旧接口上强行兼容。
- 后端接口返回给前端的状态必须包含中文展示字段，前端不要直接展示 `pending`、`processing` 等原始状态码。
- 金额建议同时提供元和分两种字段：展示用元，计算/支付用分。
- 所有 ID 使用字符串，避免前端大整数精度问题。
- 用户、订单、售后、支付、退款等关键操作必须做权限校验和幂等保护。
- 支付和退款不能用前端传入的 operator 作为可信授权来源。
- 前端布局必须遵守防溢出原则：`border-box`、flex 子元素 `min-width: 0`、动态文字显式声明省略/换行策略、图片最大宽度限制。

## 推荐阅读路径

第一次接手本项目时建议按以下顺序看：

1. 本 README。
2. `backend-V2\docs\C端小程序接口成功.md`
3. `backend-V2\docs\admin-H5接口成功.md`
4. `docs\order-pricing-suborder-upgrade-plan.md`
5. `docs\order-sub-aftersale-refund-implementation.md`
6. `docs\wechat-service-provider-combine-pay-implementation.md`
7. `backend-V2\app\main.py`
8. `backend-V2\app\modules\customer_v2`
9. `backend-V2\app\modules\payment`
10. `backend-V2\app\modules\admin_v2`

