# 酒局急送（LBS 前置仓履约）MVP

这是一个可落地的第一版骨架，品牌定位为“酒局急送”，目标是验证：

1. 用户定位后能否匹配到可履约前置仓。
2. 按仓展示可售商品与库存。
3. 下单前完成超区、库存、年龄确认等核心校验。

## 目录

- `backend`：本地 API（仓匹配、商品、下单预检）
- `miniprogram`：微信小程序原生骨架（定位 + 仓匹配 + 商品展示）
- `docs`：设计文档、接口文档、业务风险与解法

## 文档索引

请优先阅读以下文档：

1. `docs/project-design.md`：项目设计文档（模块边界、关系型数据库设计、开发阶段硬编码策略）
2. `docs/api-design.md`：接口设计文档（接口规范、核心领域 API、错误码与联调约定）
3. `docs/database-design.md`：数据库设计文档（C 端商城版）
4. `docs/risk-and-solution.md`：业务风险与解法
5. `backend/openapi/openapi.v1.yaml`：OpenAPI 3.0 接口契约文件
6. `docs/go-live-checklist.md`：上线前后检查清单（关系型正式版）
7. `docs/env-template.md`：预发/生产环境变量模板（可直接复制）
8. `docs/ops-console-test-runbook.md`：运营后台联调手册（角色切换、步骤、排错）
9. `docs/next-milestones.md`：V2 下一阶段执行清单（按里程碑推进）

## 发布流程（推荐）

1. 本地/CI 先跑：`contract -> smoke -> regression`
2. 用纯关系型模式再跑一轮（必须）：
   - `MALL_ENABLE_LEGACY_STATE_FALLBACK=false`
3. 按 `docs/env-template.md` 配好预发环境变量并发布
4. 按 `docs/go-live-checklist.md` 完成预发核验
5. 同步生产环境变量后发布生产，再执行一次上线清单

也可以直接参考仓库模板文件：
- `backend/config/env.staging.example`
- `backend/config/env.production.example`

## 本地启动

### 1) 启动 API

```bash
cd /Users/chuck/Claude/wechat-liquor-mall/backend
npm install
export QQ_MAP_KEY=你的腾讯地图Key
export WECHAT_CALLBACK_SIGN_SECRET=你的支付回调签名密钥
export ORDER_STOCK_DEDUCT_POLICY=PAY
export WECHAT_REFUND_MODE=MOCK
export WECHATPAY_PLATFORM_PUBLIC_KEY_PEM='-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----'
export WECHATPAY_PLATFORM_SERIAL=平台证书序列号
# 真实退款(V3)模式下需要：
# export WECHAT_REFUND_MODE=V3
# export WECHATPAY_MCH_ID=商户号
# export WECHATPAY_MCH_SERIAL=商户证书序列号
# export WECHATPAY_MCH_PRIVATE_KEY_PEM='-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----'
# export WECHATPAY_REFUND_NOTIFY_URL=https://你的域名/api/payment/wechat/refund/callback/v3
# 可选：平台证书轮换（多个序列号并存）
# export WECHATPAY_PLATFORM_SERIALS=serialA,serialB,serialC
# 可选：退款对账定时任务间隔（秒），默认 300
# export REFUND_RECONCILE_INTERVAL_SECONDS=300
# 可选：退款对账异常告警 webhook（支持钉钉/通用 webhook）
# export REFUND_ALERT_WEBHOOK_URL=https://xxx
# 可选：触发告警的最小错误数阈值，默认 1
# export REFUND_ALERT_ERROR_THRESHOLD=1
# 可选：幂等结果保留时长（秒），默认 86400
# export IDEMPOTENCY_TTL_SECONDS=86400
# 可选：权限策略版本与生效时间（用于前端策略缓存与排障）
# export PERMISSION_POLICY_VERSION=2026-04-22.v2
# export PERMISSION_POLICY_EFFECTIVE_AT=2026-04-22T00:00:00+08:00
# 可选：权限提示灰度百分比（0-100，默认 100）
# export PERMISSION_HINTS_V2_ROLLOUT=100
# 可选：售后 SLA（小时）与扫描/告警节奏
# export AFTERSALE_REVIEW_SLA_HOURS=24
# export AFTERSALE_PROCESS_SLA_HOURS=48
# export AFTERSALE_SLA_SWEEP_INTERVAL_SECONDS=600
# export AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES=240
# export AFTERSALE_SLA_ALERT_WEBHOOK_URL=https://xxx
# 可选：生产监控阈值与扫描/告警节奏
# export OPS_MONITOR_SWEEP_INTERVAL_SECONDS=60
# export OPS_MONITOR_WINDOW_MINUTES=5
# export OPS_MONITOR_ERROR_RATE_THRESHOLD=0.1
# export OPS_MONITOR_FORBIDDEN_THRESHOLD=30
# export OPS_MONITOR_5XX_THRESHOLD=10
# export OPS_MONITOR_ALERT_COOLDOWN_MINUTES=10
# export OPS_ALERT_WEBHOOK_URL=https://xxx
# 可选：订单状态机高风险配置告警（默认复用 OPS_ALERT_WEBHOOK_URL）
# export ORDER_STATE_MACHINE_ALERT_WEBHOOK_URL=https://xxx
# export ORDER_STATE_MACHINE_ALERT_COOLDOWN_MINUTES=10
# 可选：会员积分发放比例（每 1 元发放多少积分，默认 1）
# export MEMBER_POINTS_PER_CNY=1
# 可选：拥堵阈值（在途 PAID/FULFILLING 订单数）
# export WAREHOUSE_BUSY_ORDER_THRESHOLD=20
# export WAREHOUSE_SATURATED_ORDER_THRESHOLD=35
# 可选：骑手容量与超时自动改派
# export RIDER_MAX_ACTIVE_ORDERS=3
# export DISPATCH_WAITING_TIMEOUT_MINUTES=3
# export DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS=60
# 可选：风控阈值（实名、设备评分）
# export RISK_REQUIRE_REALNAME=false
# export RISK_BLOCK_SCORE_THRESHOLD=80
# export RISK_REVIEW_SCORE_THRESHOLD=60
# 可选：地址风控禁配关键词（逗号分隔）
# export ADDRESS_BLOCKED_KEYWORDS=学校,中学,小学,幼儿园
# 可选：延迟补偿券规则（超出 ETA + 阈值分钟后自动发券）
# export DELIVERY_DELAY_COMPENSATION_COUPON_CODE=DELAY8
# export DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES=20
npm run dev
```

回归测试（一键拉起临时服务并跑全链路）：

```bash
cd /Users/chuck/Claude/wechat-liquor-mall/backend
npm run regression
```

快速冒烟（轻量关键链路验收，适合提测前快速确认）：

```bash
cd /Users/chuck/Claude/wechat-liquor-mall/backend
npm run smoke
```

接口契约测试（OpenAPI 关键路径 + 响应字段校验）：

```bash
cd /Users/chuck/Claude/wechat-liquor-mall/backend
npm run contract
```

默认地址：`http://127.0.0.1:3100`

说明：
- 配置 `QQ_MAP_KEY` 后，ETA 与路线距离使用腾讯地图矩阵接口。
- 未配置时会自动降级为直线距离估算（可用于本地开发）。
- `ORDER_STOCK_DEDUCT_POLICY` 支持：
  - `CREATE`：创建订单即实扣库存（默认）
  - `PAY`：创建订单仅锁库存，支付成功后实扣
- `MALL_DB_PATH`（可选）：SQLite 数据文件路径，默认 `backend/data/mall.db`
- `MALL_BOOTSTRAP_SEED_FILE`（可选）：仓库/商品初始化种子文件，默认 `backend/config/bootstrap.seed.json`
- `MALL_BOOTSTRAP_SEED_PROFILE`（可选）：按环境加载种子（`dev|staging|production`），当未设置 `MALL_BOOTSTRAP_SEED_FILE` 时生效
- `WECHAT_REFUND_MODE`（可选）：`MOCK` 或 `V3`，默认 `MOCK`
- 数据库迁移：服务启动时自动执行 `backend/src/migrations.js`，记录于 `schema_migrations`
- `IDEMPOTENCY_TTL_SECONDS`（可选）：幂等响应缓存 TTL，默认 86400 秒
- `x-trace-id`（请求头，可选）：链路追踪 ID；不传时后端自动生成并在响应头回传
- 本地开发可在 `backend/.env.local` 写入环境变量（`src/bootstrap.js` 启动时自动加载）
- 小程序账号密钥建议仅放后端环境变量：`WECHAT_MINI_APP_ID`、`WECHAT_MINI_APP_SECRET`
- 开放平台 API 密钥可放后端本地配置：`WECHAT_OPEN_API_AES_KEY`、`WECHAT_OPEN_API_PUBLIC_KEY_PATH`

### 2) 启动小程序

1. 用微信开发者工具导入目录：`/Users/chuck/Claude/wechat-liquor-mall/miniprogram`
2. 在 `project.config.json` 中填你自己的 `appid`
3. 打开首页，点击“获取定位并匹配仓”
4. 开发阶段如需脱离后端联调，可将 `miniprogram/config/feature-flags.js` 的 `useMockCheckout` 设为 `true`

## 当前能力（MVP）

- LBS 匹配最近可履约仓（基于配送半径 + 距离）
- 基于仓电子围栏（多边形）做可配送范围校验
- 路径 ETA：腾讯地图矩阵接口（无 key 自动降级）
- 地址链路：地图选址 + 逆地理解析 + 实时可配送校验
- 仓内商品查询
- 购物车多商品加减与金额汇总
- 下单预检（超区、库存可用量、年龄确认）
- 库存预占（TTL 5 分钟）与创建订单
- 订单状态机（模拟支付、开始履约、完成履约）与订单详情页
- 支付超时自动取消（后台定时扫描）+ 取消订单自动回补库存
- 微信支付回调模拟接口（用于联调支付通知）
- 支付成功后自动进入履约队列（`dispatchStatus=WAITING_ACCEPT`）
- 订单列表页（按状态筛选并跳转详情）
- 履约看板页（骑手接单/改派）
- 骑手轨迹上报与查询（配送阶段：PICKING/DELIVERING/DELIVERED）
- 履约看板轨迹地图（map + polyline）与动态 ETA
- WebSocket 实时推送（订单状态/骑手轨迹变化）
- 履约看板骑手 Marker 平滑移动动画（插值过渡）
- 订单详情页实时状态同步（按订单订阅）
- 简单配送费/预计送达时间计算
- 下单预检自动切仓（同地址下优先匹配有库存且 ETA 更优的仓）
- 最大履约配送距离限制（超过 10km 不履约，不推荐更远仓）
- 售后模块 MVP（退款/退货/补发/售后工单：申请、审核、推进、查询）
- 订单/库存锁/售后数据 SQLite 持久化（服务重启后保留）
- 会员营销基础闭环（会员档案、积分流水、领券后用券、完单自动发积分）
- 会员等级权益（等级专属券、配送优先级）+ 履约看板按优先级排序
- 运力拥堵感知（仓级在途单阈值，动态 ETA 提示）
- 骑手容量管理（骑手在途单上限校验）+ 超时自动改派
- 合规禁配地址校验（命中风险关键词地址禁止下单）
- 延迟送达自动补偿券（超出 ETA 阈值后自动发放）
- 商品中心基础能力（SPU/SKU、上下架、区域价、活动价、限购、阶梯价）
- 库存批次基础能力（批号/效期维护，批次数量回写仓库存）
- 购物车服务化（服务端持久化购物车）
- 交易中台骨架（多仓拆单创建交易单，子订单聚合查询）
- 订单状态机配置接口（基础配置与读取）
- 财务中心基础能力（支付/退款自动记账、财务台账查询、日结/月结报表）
- 营销增长基础能力（满减规则、A/B 分流、新人礼、渠道归因报表）
- 风控与合规基础能力（实名校验策略、黑白名单、设备指纹评分、城市售卖时段策略）
- A/B 实验效果看板基础能力（曝光/转化自动归因）
- 风控评估审计日志（按用户/城市/命中码快速检索）
- 运营后台 V2 基础能力（菜单+按钮+数据域权限、运营总览看板、配置中心聚合接口、可视化权限策略编辑、保存前差异预览与二次确认）
- 订单状态机可视化编辑（运营后台预览各状态出边，admin 可在线更新 states/transitions）
- 订单状态机强约束联动（支付/取消/接单履约/配送完结等真实状态变更统一校验，非法流转返回 `ORDER_STATE_MACHINE_DENIED`）
- 状态机预演与审计增强（保存前影响评估：关键流转缺失/状态外订单/进行中无出边；更新写入 before/after + diff 审计；高风险变更 webhook 告警）
- 小程序前台 UI 2.0（品牌化视觉、统一卡片层次、状态标签强化、关键页面动效与移动端可读性优化）
- 验收中心（小程序一键自检关键链路：LBS/下单/支付/售后/运营看板/监控摘要，支持失败项重试与 JSON 报告导出）

## 核心接口

- `POST /api/dispatch/match`：定位匹配最优仓
- `POST /api/address/check`：地址点位可配送校验
- `POST /api/address/reverse`：逆地理解析
- `GET /api/catalog?warehouseId=...`：仓内商品（含 `availableStock`）
- `GET /api/catalog/spu?status=&limit=`：SPU 列表
- `GET /api/catalog/skus?warehouseId=&status=&limit=`：SKU 规则列表（价格/限购/营销规则）
- `POST /api/ops/catalog/spu/upsert`：创建/更新 SPU（admin）
- `POST /api/ops/catalog/sku/upsert`：创建/更新 SKU 规则（admin）
- `GET /api/inventory/batches?warehouseId=&skuId=`：查询库存批次（批号/效期）
- `POST /api/ops/inventory/batch/upsert`：创建/更新库存批次（ops/warehouse/admin）
- `GET /api/meta/permissions`：角色权限策略（前端按钮权限控制）
- `GET /api/ops/permissions/policy`：查询当前权限策略配置（admin）
- `POST /api/ops/permissions/policy`：更新权限策略配置（admin）
- `GET /api/ops/dashboard/overview?windowDays=&windowMinutes=&warehouseId=&city=`：运营总览看板（GMV/转化/履约时效/退款率/投诉率）
- `GET /api/ops/config-center`：运营配置中心聚合查询（权限/风控/营销/履约/监控）
- `POST /api/ops/config-center/risk-policy`：配置中心更新风控策略（ops/admin）
- `POST /api/ops/config-center/new-user-gift`：配置中心更新新人礼策略（ops/admin）
- `POST /api/ops/config-center/permission-policy`：配置中心更新权限策略（admin）
- `GET /api/ops/coupons?status=&limit=`：优惠券列表（ops/finance/admin）
- `POST /api/ops/coupons/upsert`：创建/更新优惠券（admin）
- `GET /api/member/profile?limit=`：会员档案 + 积分流水（当前登录用户）
- `GET /api/member/benefits`：会员等级权益快照（当前等级、升级所需积分、配送优先）
- `POST /api/member/coupon/claim`：领取优惠券（当前登录用户）
- `GET /api/member/coupons`：查询已领取优惠券（当前登录用户）
- `POST /api/ops/member/points/adjust`：运营手工调整会员积分（ops/admin）
- `GET /api/marketing/full-reduction/rules`：查询满减活动规则
- `POST /api/ops/marketing/full-reduction/upsert`：创建/更新满减规则（ops/admin）
- `GET /api/ops/marketing/ab/experiments`：查询 A/B 实验配置（ops/admin）
- `POST /api/ops/marketing/ab/upsert`：创建/更新 A/B 实验（ops/admin）
- `POST /api/marketing/ab/assign`：按用户分桶返回实验分组
- `GET /api/ops/marketing/ab/report?experimentId=&fromDate=&toDate=&limit=`：A/B 实验曝光/转化报表（ops/admin）
- `GET /api/ops/marketing/channel/report?fromDate=&toDate=&channelCode=`：渠道归因日报
- `GET /api/marketing/new-user/gift/config`：查询新人礼配置
- `POST /api/ops/marketing/new-user/gift/config`：更新新人礼配置（ops/admin）
- `POST /api/marketing/new-user/gift/claim`：领取新人礼（仅首单前用户）
- `GET /api/ops/risk/policy`：查询风控策略（ops/admin）
- `POST /api/ops/risk/policy`：更新风控策略（ops/admin）
- `GET /api/ops/risk/users?label=&limit=`：查询黑白名单用户（ops/admin）
- `POST /api/ops/risk/user/upsert`：更新用户黑白名单（ops/admin）
- `GET /api/ops/risk/devices?limit=`：查询设备风险画像（ops/admin）
- `POST /api/ops/risk/device/upsert`：更新设备风险画像（ops/admin）
- `GET /api/ops/compliance/city-policies?city=&limit=`：查询城市售卖策略（ops/admin）
- `POST /api/ops/compliance/city-policy/upsert`：更新城市售卖策略（ops/admin）
- `POST /api/risk/evaluate`：风控试算（ops/admin）
- `GET /api/ops/risk/evaluations?allowed=&code=&userId=&city=&limit=`：风控评估审计日志查询（ops/admin）
- `GET /api/dispatch/capacity/status?warehouseId=`：查看仓当前运力状态（NORMAL/BUSY/SATURATED）
- `POST /api/ops/aftersale/sla/run`：手动触发售后 SLA 扫描与升级告警
- `GET /api/ops/aftersale/sla/report/daily?date=YYYY-MM-DD`：售后 SLA 日报
- `GET /api/ops/metrics/summary?windowMinutes=5`：生产监控聚合指标（2xx/4xx/403/5xx/耗时）
- `GET /api/ops/order-state-machine`：查询订单状态机配置（ops/admin，含 `graph` 可视化出边）
- `POST /api/ops/order-state-machine/preview`：预演状态机配置影响（admin，不落库）
- `POST /api/ops/order-state-machine`：更新订单状态机配置（admin）
- `POST /api/order/preview`：订单预检与计价（支持 `couponCode`）
- `POST /api/order/reserve`：预占库存（返回 `reservation.token`，支持 `couponCode`）
- `POST /api/order/create`：根据 `reservationToken` 创建订单
- `GET /api/cart`：查询当前用户购物车
- `POST /api/cart/address`：设置购物车下单地址与坐标
- `POST /api/cart/item`：新增购物车商品
- `POST /api/cart/item/update`：更新购物车商品数量/勾选
- `POST /api/cart/item/remove`：删除购物车商品
- `POST /api/cart/clear`：清空购物车
- `POST /api/trade/order/create-from-cart`：从购物车创建交易单（支持多仓拆单）
- `GET /api/trade/:tradeNo`：查询交易单及子订单
- `GET /api/trades?limit=`：查询当前用户交易单列表
- `GET /api/order/:orderId`：查询订单详情
- `GET /api/orders?status=&limit=`：查询订单列表
- `GET /api/riders`：查询骑手列表
- `GET /api/dispatch/riders/workload?includeInactive=1`：查询骑手实时负载与可用容量
- `GET /api/dispatch/board`：履约看板订单（待接单/履约中）
- `POST /api/dispatch/accept`：骑手接单
- `POST /api/dispatch/reassign`：改派骑手
- `POST /api/dispatch/timeout/reassign/run`：手动触发超时待接单自动改派（支持 dryRun）
- `POST /api/dispatch/stage`：更新配送阶段
- `POST /api/dispatch/rider/location`：上报骑手位置
- `GET /api/dispatch/track/:orderId`：查询订单轨迹
- `POST /api/order/pay`：订单状态 `PENDING_PAYMENT -> PAID`
- `POST /api/payment/wechat/callback`：微信支付回调（生产风格，需签名头）
- `POST /api/payment/wechat/callback/v3`：微信支付 V3 风格回调（RSA 验签）
- `POST /api/payment/wechat/callback/mock`：本地联调回调（免签名，仅开发）
- `POST /api/order/cancel`：取消待支付订单并回补库存
- `POST /api/order/fulfill/start`：订单状态 `PAID -> FULFILLING`
- `POST /api/order/fulfill/complete`：订单状态 `FULFILLING -> COMPLETED`
- `POST /api/order/expire/run`：手动触发一次超时订单扫描（调试用）
- `POST /api/aftersale/apply`：提交售后申请（REFUND/RETURN/RESEND/TICKET）
- `GET /api/aftersale/list?orderId=&status=&type=&limit=`：售后单列表（支持按类型筛选）
- `GET /api/aftersale/:afterSaleId`：售后单详情
- `POST /api/aftersale/review`：售后审核（APPROVE/REJECT）
- `POST /api/aftersale/refund/request`：发起微信退款请求（REFUND 类型）
- `POST /api/aftersale/progress`：售后推进
  - `REFUND`：`REFUND_DONE`
  - `RETURN`：`RETURN_PICKED` / `RETURN_RECEIVED` / `RETURN_RESTOCKED`
  - `RESEND`：`RESEND_SHIPPED` / `RESEND_DELIVERED`
  - `TICKET`：`TICKET_RESOLVED`
- `POST /api/payment/wechat/refund/callback`：微信退款回调（生产风格，需签名头）
- `POST /api/payment/wechat/refund/callback/v3`：微信退款 V3 回调（RSA 验签）
- `POST /api/payment/wechat/refund/callback/mock`：微信退款回调模拟（成功/失败）
- `POST /api/ops/refund/reconcile/run`：手动触发退款对账与自动补偿
- `GET /api/ops/refund/reconcile/report/daily?date=YYYY-MM-DD`：退款对账日报
- `GET /api/finance/ledger?from=&to=&type=&orderId=&afterSaleId=&limit=`：财务台账查询（支付/退款）
- `GET /api/finance/report/daily?date=YYYY-MM-DD`：财务日结报表（支付/退款/净流入）
- `GET /api/finance/report/monthly?month=YYYY-MM`：财务月结报表（支付/退款/净流入）
- `GET /api/ops/audit/logs?action=&operator=&from=&to=&limit=`：操作审计日志
- `GET /api/ops/wechat-open/security/status`：微信开放平台密钥加载状态（仅 admin，脱敏）

写接口幂等（推荐）：

- 以下接口支持请求头 `x-idempotency-key`：`/api/order/create`、`/api/order/pay`、`/api/order/cancel`、`/api/aftersale/apply`、`/api/aftersale/refund/request`
- 同 key + 同请求体会返回首个响应重放（`idempotent=true,replayed=true`）
- 同 key + 不同请求体会返回 `409 IDEMPOTENCY_KEY_REUSED`
- 退款发起接口额外加了售后单级并发锁：同一个 `afterSaleId` 同时只能有一个退款请求在处理中

可观测性（已启用）：

- 后端统一输出 JSON 结构化日志（`http.request`、`payment.callback*`、`refund.callback*`、`refund.reconcile_*` 等）
- 每个请求都会返回 `x-trace-id`，便于前后端和日志平台按链路排障

权限策略下发（版本化 + 灰度）：

- `GET /api/meta/permissions` 返回：
- `version`：策略版本号（支持环境变量覆盖）
- `effectiveAt`：策略生效时间
- `current`：当前角色基础权限位
- `currentMenu`：当前角色菜单权限位
- `currentButtons`：当前角色按钮权限位
- `currentDataScope`：当前角色数据域配置（`ALL/WAREHOUSE/CITY/SELF`）
- `features`：功能开关集合
- `experiments`：灰度实验位（当前含 `permissionHintsV2`）
- `cohort`：灰度分桶信息（稳定分流，按 `role + operator`）

售后 SLA 与监控：

- 自动任务会扫描售后单：
- `APPLIED` 超过 `AFTERSALE_REVIEW_SLA_HOURS` 触发审核超时升级
- `APPROVED/PROCESSING` 超过 `AFTERSALE_PROCESS_SLA_HOURS` 触发处理超时升级
- 告警有冷却时间，防止重复轰炸（`AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES`）
- 生产监控会按窗口聚合错误率/403/5xx 并按阈值触发告警（`OPS_MONITOR_*`）

## 实时推送（WebSocket）

- 连接地址：`ws://127.0.0.1:3100/ws`
- 连接成功后会收到：`{ "type": "connected", "ts": 1710000000000 }`

客户端订阅消息：

- 订阅所有订单：`{ "action": "subscribe_all" }`
- 订阅单个订单：`{ "action": "subscribe_order", "orderId": "order_xxx" }`
- 取消单订单订阅：`{ "action": "unsubscribe_order", "orderId": "order_xxx" }`
- 心跳：`{ "action": "ping" }`

服务端推送消息：

- 订单更新：`{ "type": "order_update", "reason": "order_paid", "order": {...}, "ts": 1710000000000 }`
- 心跳响应：`{ "type": "pong", "ts": 1710000000000 }`

## 支付回调签名（生产风格）

`/api/payment/wechat/callback` 需要以下 header：

- `x-wechat-signature`
- `x-wechat-timestamp`
- `x-wechat-nonce`

签名算法（HMAC-SHA256）：

`signature = HMAC_SHA256(secret, orderId|transactionId|timestamp|nonce)`

其中 `secret` 来自 `WECHAT_CALLBACK_SIGN_SECRET`。

退款回调签名（`/api/payment/wechat/refund/callback`）：

`signature = HMAC_SHA256(secret, afterSaleId|refundId|success(1/0)|timestamp|nonce)`

`/api/aftersale/refund/request` 会按 `WECHAT_REFUND_MODE` 发起退款：
- `MOCK`：本地受理（联调模式）
- `V3`：真实调用微信 `v3/refund/domestic/refunds`

退款对账补偿：
- 服务启动后会按 `REFUND_RECONCILE_INTERVAL_SECONDS` 定时扫描 `refundStatus=PROCESSING`
- 扫描会查询微信退款状态并自动补偿：
  - 微信成功 -> 本地置为 `REFUNDED/COMPLETED`
  - 微信失败 -> 本地置为 `FAILED/APPROVED`
- 当单次对账 `errors >= REFUND_ALERT_ERROR_THRESHOLD` 时，发送 webhook 告警

## 微信支付 V3 验签

`/api/payment/wechat/callback/v3` 与 `/api/payment/wechat/refund/callback/v3` 需要以下 header：

- `Wechatpay-Signature`
- `Wechatpay-Timestamp`
- `Wechatpay-Nonce`
- `Wechatpay-Serial`

验签明文：

`timestamp + "\n" + nonce + "\n" + rawBody + "\n"`

算法：`RSA-SHA256`，公钥来自 `WECHATPAY_PLATFORM_PUBLIC_KEY_PEM`。

证书轮换建议：
- 单证书：配置 `WECHATPAY_PLATFORM_SERIAL`
- 轮换期：配置 `WECHATPAY_PLATFORM_SERIALS=old,new`，服务端会接受列表中任一序列号

## 角色权限（MVP）

- 通过请求头传递角色与操作者：
  - `x-role`：`customer|ops|warehouse|finance|admin`
  - `x-operator`：操作人标识（工号/系统名）
- 关键接口权限：
  - 售后审核：`ops/admin`
  - 售后推进：`ops/warehouse/finance/admin`（`REFUND_DONE` 仅 `finance/admin`）
  - 发起退款：`finance/admin`
  - 对账执行与日报：`ops/finance/admin`
  - 调度操作：`ops/warehouse/admin`

## 下一步建议

1. 接入真实地图与路径时效（高德/腾讯）
2. 接入实名认证与年龄核验链路
3. 接入支付、订单状态机、骑手调度
4. 增加活动价、满减、会员价和库存锁定

## 设计协作

- Claude Design 设计任务书：`docs/claude-design-brief.md`
