# 「酒局急送」V2 视觉补齐 — Claude Design 需求规格

> 给 Claude（带 design skill）的输入文件。用于补齐当前设计稿（`设计/`）未覆盖的 8 屏。
> 用法：把整份文档发给 Claude，请它**沿用 `设计/jjjs-tokens.wxss` token 体系 + `设计/components/ui.jsx` 业务组件**，逐屏产出高保真 jsx。
> 编制：2026-05-20 · 接续 V2 重构 M3-M10 已完成态

---

## 一、背景与上下文

「酒局急送」是基于 LBS 前置仓的即时送酒微信小程序，已完成后端 + 项目结构的 V2 重构（M3-M10）。

**视觉设计现状**：
- 已有设计稿（在 `设计/` 目录）：home / checkout-orders（含 checkout + orders + order-detail） / ops-dashboard（PC 版） / age-gate
- 已建立完整 token 体系（73+ token，`设计/jjjs-tokens.wxss`）
- 已建立 6 个业务组件（JJButton / JJCard / JJTag / JJNotice / JJBottle / JJTimeline）+ 11 个内联 SVG icon
- 已发布到 miniprogram（C 端 6 页 + admin-miniprogram 5 页），但**只有 token 落地了，页面结构层面仍是 V1 列表式**

**8 屏待补**（设计稿未覆盖且实际存在的页面）：

| # | 小程序 | 页面 | 路径 | 备注 |
|---|---|---|---|---|
| 1 | C 端 | 会员中心 | `miniprogram/pages/member-center/index` | 等级权益 + 积分 + 我的券 |
| 2 | C 端 | 售后申请 | `miniprogram/pages/aftersale/index` | 用户对已支付订单发起售后 |
| 3 | C 端 | 售后列表（含运营视角） | `miniprogram/pages/aftersale-list/index` | 兼用户/运营/财务三角色 |
| 4 | admin | 履约看板（**手机版**） | `admin-miniprogram/pages/dispatch-board/index` | 已有 PC 版 `ops-dashboard.jsx`，需手机适配 |
| 5 | admin | 运营总控台 | `admin-miniprogram/pages/ops-console/index` | 配置中心 + 监控指标 |
| 6 | admin | 验收中心 | `admin-miniprogram/pages/qa-center/index` | 工程师对发版进行验收 |
| 7 | admin | 审计日志 | `admin-miniprogram/pages/audit-logs/index` | 操作行为追踪 |
| 8 | admin | 订单状态告警 | `admin-miniprogram/pages/order-state-alerts/index` | 状态机异常告警 |

---

## 二、统一约束（所有 8 屏必须遵守）

1. **Token 复用**：所有色值/字号/圆角/间距/阴影**必须**用 `设计/jjjs-tokens.wxss` 已定义的 token（`var(--brand)` / `var(--ink-1)` / `var(--sp-3)` 等）。**禁止**新增任何硬编码颜色或新 token。
2. **组件复用**：优先用既有 6 组件（JJButton / JJCard / JJTag / JJNotice / JJBottle / JJTimeline）。如必须新增组件，用相同命名风格（JJxxx）+ 同样 props 抽象层级，并在设计稿里说明"建议加入组件库"。
3. **微信小程序适配**：
   - 单位 rpx（375 设计稿基准，1px = 2rpx）
   - 最小可点区 88×88rpx（硬性）
   - tabBar 不要画（C 端 / admin 都没启用 tabBar，走单页+navigateTo）
   - 状态栏 + 导航栏在 `app.json` 配置，**设计稿中需画在 frame 内但不要画完整状态栏 UI**（用既有 `WXMiniFrame` 容器）
4. **风格基调**：继承 home.jsx 的视觉：
   - 主红 `#E71619`（CTA / 价格 / 关键标识）
   - 暖白底 `#F7F4F1`（页面底）
   - 卡片白 + 1px 暖灰描边
   - 兔子吉祥物 `assets/rabbit-mascot.png` 在 hero/空态可用
5. **mode 状态机**：所有交互页要画出至少 2 种 mode（normal + 1 个异常态如 empty / error / loading）。
6. **输出格式**：每屏一个 `.jsx` 文件，放到 `设计/screens/补齐/<screen-name>.jsx`，结构跟 home.jsx 一致（顶层 export default function ScreenXxx({mode}) {}）。

---

## 三、每屏详细规格

### 屏 1：会员中心（C 端）

**路径**：`miniprogram/pages/member-center/index`
**入口**：首页 hero 右上角 / 「我的」入口

**数据字段**（取自 `/api/member/profile` + `/api/member/benefits` + `/api/member/coupons`）：
- `level`: BRONZE / SILVER / GOLD / PLATINUM（4 级）
- `levelLabel`: 「青铜会员 / 白银会员 / 黄金会员 / 铂金会员」
- `points`: 累计积分
- `pointsNextLevel`: 离下一级还差多少积分
- `totalSpentAmount`: 累计消费 ¥
- `totalOrderCount`: 累计订单数
- `lastOrderAt`: 最近下单时间
- `benefitsSnapshot`: { deliveryFeeDiscount, priorityDispatch, exclusiveCouponCount }
- `coupons`: [{ code, name, discountAmount, minSpendAmount, validTo, status }]
- `pointsLedger`: 最近 10 条积分流水

**页面结构**：
- Hero 卡：暗红渐变背景 + 等级徽章（金/铂金用 `--gold`，其余用 `--brand-700`）+ 用户头像占位 + 等级文案
- 等级进度条：当前积分 / 下一级所需 + 进度条
- 数据卡片网格（2x2）：累计消费 / 累计订单 / 持有券数 / 最近下单
- 我的权益（卡片列表）：3 条权益 + 当前 ON/OFF 状态
- 我的优惠券（横滑卡片）：每张券显示金额/门槛/有效期/状态
- 积分流水（时间轴）：使用 JJTimeline

**mode**：
- `normal`：已登录会员
- `guest`：未登录态（hero 改成"登录领新人券"CTA）

### 屏 2：售后申请（C 端）

**路径**：`miniprogram/pages/aftersale/index`
**入口**：订单详情 → 「申请售后」按钮

**数据字段**：
- `orderId`：来源订单 ID
- `orderSummary`: { totalAmount, items[], deliveredAt }
- `availableTypes`: ["REFUND", "RETURN", "RESEND", "TICKET"]（按订单状态过滤）
- 表单字段：type / reason（带选项 + 自由输入）/ description / requestedAmount（仅 REFUND 显示）/ images（拟用，0-3 张）

**页面结构**：
- Hero：橙色 banner「申请售后」+ 关联订单号
- 订单摘要卡：商品缩略 list + 总金额 + 送达时间
- 售后类型选择：4 个 JJTag（subtle）二选一
- 原因下拉：质量问题 / 物流损坏 / 漏发 / 错发 / 其它（最后一项展开自由输入）
- 描述文本域（多行）
- 金额输入（仅 REFUND 类型，带 ≤ 订单实付金额校验）
- 图片上传位（占位，画 3 个虚框）
- 底部 sticky CTA：「提交申请」JJButton primary

**mode**：
- `normal`：填表
- `submitted`：提交成功，显示 JJNotice success + 工单号 + 跳转售后列表 CTA
- `failed`：提交失败，显示 JJNotice error + 重试按钮

### 屏 3：售后列表（C 端 + 运营双视图）

**路径**：`miniprogram/pages/aftersale-list/index`
**入口**：会员中心「我的售后」 / 运营登录后通用入口

**数据字段**：
- `role`: customer / ops / finance / admin（决定能看到的卡 + 操作）
- `tickets`: [{ afterSaleId, orderId, type, status, requestedAmount, approvedAmount, createdAt, applicant }]
- 状态枚举：APPLIED / APPROVED / PROCESSING / COMPLETED / REJECTED / CANCELLED

**页面结构**：
- Hero 卡：根据角色显示「我的售后」或「售后审核台」
- 角色 chips（admin 多看：customer / ops / finance）—— customer 角色隐藏此 chips
- 状态筛选 chips（全部 / 待审核 / 处理中 / 已完成 / 已拒绝）
- 售后单 list（每张卡）：
  - 顶部：工单号 + 类型 tag + 状态 tag
  - 中部：申请人 / 关联订单 / 申请金额 / 创建时间
  - 底部：操作按钮（按角色动态）—— ops/admin 有「审核」「推进」；finance 有「退款」；customer 仅「查看详情」
- 空态：兔子吉祥物 + 「暂无售后单」+ CTA

**mode**：
- `customer`：用户视图
- `ops`：运营审核视图
- `empty`：空态

### 屏 4：履约看板（admin 手机版 — 重新设计）

**路径**：`admin-miniprogram/pages/dispatch-board/index`
**入口**：admin 首屏

**约束**：现有 `设计/screens/ops-dashboard.jsx` 是 PC 4 列 Kanban + 侧栏 + 右侧地图，**手机版必须重新设计**。

**数据字段**：
- `orders`: [{ orderId, status, warehouseId, warehouseName, riderId, riderName, deliveryStage, customerName, etaMinutes, distanceKm, createdAt }]
- 状态：PAID（待接单）/ FULFILLING（履约中，含 deliveryStage: ACCEPTED/PICKING/DELIVERING/DELIVERED）
- `riders`: [{ riderId, riderName, activeOrderCount, online }]

**页面结构**：
- Hero 卡：今日 KPI（待接单数 / 履约中数 / 已完成数 / 异常数）
- 横滑 chips：状态筛选（全部 / 待接单 / 拣货中 / 配送中 / 已完成 / 异常）
- 订单卡 list（每张卡）：
  - 顶部：订单号 + 状态 tag（颜色按状态）
  - 中部：仓库 / 收货人 + 距离 + ETA
  - 骑手：头像占位 + 骑手名 + 在途数（如已派单）
  - 底部按钮：「派单」「改派」「联系骑手」「轨迹」（按状态动态）
- 右下浮动按钮：「地图视图」（切到全屏地图 + 订单大头针）

**mode**：
- `normal`：列表
- `map`：地图视图（地图占满 + 底部抽屉显示选中订单详情）
- `empty`：今日无单

### 屏 5：运营总控台（admin）

**路径**：`admin-miniprogram/pages/ops-console/index`
**入口**：admin 首屏

**数据字段**（取自 `/api/ops/dashboard/overview` + `/api/ops/config-center`）：
- KPI：今日 GMV / 订单数 / 完成率 / 退款率 / 客单价 / 履约时长
- 配置块：风控策略 / 新人礼 / 权限策略 / 状态机配置
- 监控：5min 错误率 / 403 数 / 5xx 数 + 历史告警

**页面结构**：
- Hero 卡：今日总览（GMV + 订单数）
- KPI 网格 2x3：6 个指标卡，每卡含数值 + 同比箭头 + 走势 mini chart 占位
- 折叠卡：配置中心（4 个 sub-card 列表，点击进入配置详情）
- 折叠卡：监控告警（最近 10 条，颜色区分 warning/error）

**mode**：
- `normal`：常态
- `alert`：有未确认告警时，hero 上方加红色 JJNotice

### 屏 6：验收中心（admin）

**路径**：`admin-miniprogram/pages/qa-center/index`
**入口**：admin 工程师角色入口

**数据字段**：
- `releases`: [{ version, releasedAt, releasedBy, status: PENDING_QA/PASSED/FAILED, checklistProgress }]
- `currentRelease.checklist`: [{ name, category, status: TODO/RUNNING/PASS/FAIL, lastRunAt, lastResult }]
- `artifacts`: [{ name, path, size, generatedAt }]

**页面结构**：
- Hero 卡：当前发版号 + 状态 + 进度条（已通过/总数）
- 摘要网格 2x2：通过数 / 失败数 / 待运行 / 关键产物数
- 检查项列表：按 category 分组（构建 / 单测 / 集成测 / 手工验收 / 上线检查）
- 关键产物 list（含下载链接）
- 报告预览（折叠 markdown）
- 底部按钮：「全部重跑」「标记 PASSED」「标记 FAILED + 备注」

**mode**：
- `running`：有正在跑的项，进度条动画
- `failed`：失败状态高亮，红色 banner

### 屏 7：审计日志（admin）

**路径**：`admin-miniprogram/pages/audit-logs/index`
**入口**：admin 首屏 / 从其它页跳"查看操作历史"

**数据字段**（取自 `/api/ops/audit/logs`）：
- `logs`: [{ id, at, operator, role, action, targetType, targetId, result: SUCCESS/DENIED/FAILED, message, meta }]
- 筛选：role / action / result / 时间范围

**页面结构**：
- Hero 卡：「审计日志」标题 + 今日操作数
- 筛选条件：role chips + action picker + result chips + 日期范围
- 日志 list（每条卡）：
  - 顶部：时间 + result tag（绿/黄/红）
  - 中部：operator + role + 操作动作
  - 底部：target + 失败原因（如有）
- 详情抽屉：点击展开完整 meta（json view）

**mode**：
- `normal`：列表
- `empty`：无匹配
- `loading`：分页加载

### 屏 8：订单状态告警（admin）

**路径**：`admin-miniprogram/pages/order-state-alerts/index`
**入口**：admin 首屏

**数据字段**（取自 `/api/ops/order-state-machine/alerts`）：
- `alerts`: [{ id, ts, severity: LOW/MID/HIGH, action, before, after, message, acked }]
- 筛选：severity / 已确认/未确认

**页面结构**：
- Hero 卡：未确认告警数（大红字）+ 趋势 mini chart
- 筛选 chips：severity（全 / HIGH / MID / LOW）/ 状态（全 / 未确认 / 已确认）
- 告警 list（每条卡）：
  - 顶部：时间 + severity tag（红/橙/灰）+ 已确认勾选
  - 中部：action 描述 + before → after 状态对比
  - 底部按钮：「确认」「查看完整 diff」
- 详情抽屉：完整 before/after diff（结构化展示）

**mode**：
- `normal`：列表
- `empty`：无告警

---

## 四、给 Claude Design 的执行步骤

请按以下顺序产出（每屏完成后我可单独审核）：

1. **Round 1（C 端 3 屏）**：member-center → aftersale → aftersale-list
2. **Round 2（admin 3 屏）**：dispatch-board 手机版 → ops-console → order-state-alerts
3. **Round 3（admin 2 屏）**：qa-center → audit-logs

每屏交付：
- `.jsx` 文件放 `设计/screens/补齐/<screen-name>.jsx`
- 若引入新组件，更新 `设计/components/ui.jsx` 并在文档说明
- 至少 2 种 mode 的预览

**禁止**：
- 改变已有 jjjs-tokens.wxss
- 重新发明颜色 / 字号 / 圆角
- 增加超过 1 个新组件 / 屏

---

## 五、M11 vs M12 边界（重要：影响设计决策）

V2 重构后续将分两个里程碑：

| 里程碑 | 范围 | 时间 |
|---|---|---|
| **M11** | 视觉补齐（本文档）—— **不动架构**：sticking with 当前 2 端（C 端 `miniprogram` + 运营后台 `admin-miniprogram`） | 1-2 周 |
| **M12** | 三端拆分 —— 后端加 `rider` 角色 + 新建 `merchant-miniprogram` + 新建 `rider-miniprogram`，**把 dispatch-board 从 admin 迁出到 merchant**，并新增骑手端 5-8 屏 | 2-3 周 |

**对 8 屏设计的影响**：

- **屏 4 dispatch-board**：M11 时仍画在 admin（按"履约看板手机版"出），但**设计要素必须可独立**——
  - 不要把 admin 全局导航 / 配置中心入口塞进 dispatch-board 内
  - hero 区只写「履约看板」不写「运营后台 · 履约看板」（避免品牌耦合）
  - 角色字段用 `warehouse`（前置仓店长），不要假定 `ops/admin`
  - 这样 M12 时整个文件可以无修改拷贝到 `merchant-miniprogram/pages/dispatch-board/`
- **屏 5-8（ops-console / qa-center / audit-logs / order-state-alerts）**：纯运营/管理角色，M12 保留在 admin，设计无特殊约束
- **C 端 3 屏（member-center / aftersale / aftersale-list）**：C 端用户视角，M11/M12 都不动位置

**M12 时将补出的 8-10 屏（暂不在本 brief 范围）**——
- 商家端（merchant）：库存看板 / 商品上下架 / 订单履约确认 / 商家中心
- 骑手端（rider）：待接单列表 / 配送中导航 / 状态推进 / 完成确认 / 个人收入

---

## 六、提交对话模板（直接复制粘贴）

> 你好，这是「酒局急送」V2 视觉补齐的需求规格（含 8 屏详细字段、复用约束）。
> 已有的高保真设计稿在 `设计/` 目录（home / checkout-orders / ops-dashboard / age-gate 已完成）。
> 请：
> 1. 先读 `设计/jjjs-tokens.wxss` 与 `设计/components/ui.jsx` 摸清 token + 组件库
> 2. 按本文档 §三 的 8 屏规格逐屏出 jsx
> 3. 严格沿用 token 与 6 个业务组件（JJButton / JJCard / JJTag / JJNotice / JJBottle / JJTimeline）
> 4. 第一轮先出 C 端 3 屏（member-center / aftersale / aftersale-list），我审核后再出 admin 5 屏
> 5. 每屏画 2-3 种 mode，按 home.jsx 同样深度
