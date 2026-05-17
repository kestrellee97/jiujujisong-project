# V2 重构执行期 doc 偏离汇总（M3-M9 共 50 项）

> M10.3 收口：把 M3-M9 各 execution log §六/§七/§八 记录的 plan vs 现实偏离按里程碑 + 类别聚合归档。
> 来源：`docs/refactor/M{3..9}-execution-log.md`。

---

## 一、按里程碑分布

| 里程碑 | 偏离数 | 主类别 |
|---|---|---|
| M3  | 9 | service 拆分 / composer 归属 / 数量误判 |
| M4  | 7 | 估时偏低 / 死代码清理 / 选址迁出阶段差异 |
| M5  | 7 | service 拆分（review/refund/sla vs reconcile）/ 路由归属 |
| M6  | 8 | store 单例引入 / 跨域归类 / 子拆分粒度判断 |
| M7  | 7 | service 拆分不三分 / route 数误判 / 跨域 composer 留 route 层 |
| M8  | 7 | repo 合并不合并 / store 单例 mirror M6 模式 / baseline 元数据 |
| M9  | 5 | 5 vs 10 nav 跳转误判 / admin utils 清单过期 / api.js 裁剪策略 |
| **合计** | **50** | |

---

## 二、按类别分布

### 2.1 数量误判（11 项）

| 来源 | Plan 说 | 现实 | 原因 |
|---|---|---|---|
| M3 #3 | aftersale "5/6 条" 模糊 | 6 条 | plan 用词模糊 |
| M3 #9 | order.routes 11 条 | 10 条 | 漏除独立的 aftersale 6 条 |
| M5 #1 | aftersale 12 条路由 | 实际 7 条 | 6 条 ops/客户端 M3 D.3b 已迁完 |
| M7 #2 | ops.routes 11 条 | 13 条 | plan 数表错 |
| M8 #6 | server.js ≤ 80 行 | 73 行 | 超额完成 |
| M8 #7 | ESLint baseline 白名单清空 | 从 M1 起就空 | plan 设定时不知现状 |
| M9 #1 | C 端 5 处 nav 跳 | 实际 10 处 | plan 显著漏点 |
| M9 #2 | C 端 pages 14 个目录 | 实际 6 个 | 设计文档与现实差异 |
| M4 #3 | M4.3 估时 3-4 小时 | 实际 1 小时 | M3 prework cover 程度高 |
| M6 #4 | M6 估时 1.5 天 | 实际 ~3 小时 | M3-M5 prework cover |
| M7 #3 | M7 估时 1.5 天 | 实际 ~4 小时 | M3-M6 prework |

### 2.2 Service 拆分粒度（10 项）

| 来源 | Plan 说 | 现实 | 处理理由 |
|---|---|---|---|
| M3 #1 | services/payment/wechat-callback.service.js 容纳 composer | 不创建 | composer 跨 4 域，反层依赖，留 route-layer |
| M5 #2 | aftersale 三分 review/refund/reconcile | 实拆 review/refund/sla | reconcile 是 refund 子探测；sla 独立吸收历史遗留 |
| M5 #5 | refund-ledger 合 refund.service | 保留独立 49 行 | aftersale ↔ finance 边界薄包装 |
| M6 #1 | marketing 拆 4 子 service | 4 子 + marketing-store 单例 | 共享 state 必需，plan 未提 |
| M6 #6 | ab-experiment 子拆分 | 不拆 | ~370 行 + 7 export 单文件合理 |
| M6 #7 | member 子拆分 | 不拆 | ~311 行 + 6 export 单文件合理 |
| M6 #8 | dayKey/parseDayRange 抽 utils | duplicate | 小、纯、stateless，复制比 import 更清晰 |
| M7 #1 | permission-policy 拆 3 子 service | 单文件直搬 | 3 export 一对一拆是过度抽象 |
| M8 #4 | relational-map-store 合 map-store-repository | 保留独立 | cleaner: SQL primitives 与 Map persistence 分开 |
| M8 #5 | product-center 拆 SPU/SKU + inventory 2 子 | 拆 catalog + inventory + catalog-store 单例 | mirror M6 marketing-store pattern |

### 2.3 路由 / 归属归类（7 项）

| 来源 | Plan 说 | 现实 | 处理理由 |
|---|---|---|---|
| M3 #4 | aftersale 路由放 routes/order.routes.js | 独立 routes/aftersale.routes.js | M2 Round A 已建独立 router |
| M3 #5 | runWithIdempotency → utils/idempotency-wrapper | middlewares/idempotency-wrapper | middleware 不是 util |
| M5 #6 | 4 ops 路由放 ops.routes 还是 aftersale.routes | aftersale.routes（域内聚） | 售后 ops 操作和售后路径同域 |
| M6 #2 | coupon.js → services/marketing/coupon | services/coupon/（已存在） | 单独域 |
| M7 #6 | server.js 9 个 ops helper（含 buildOpsDashboardOverview 191 行）抽 services | 全部 inline routes/ops.routes module-local | composer 留 route 层 |
| M7 #7 | buildOpsDashboardOverview 跨 4-6 域 → service | route-layer composition | mirror D.4 wechat-callback composer |
| M3 #7 | 4 parse/header + 2 composer 搬家 | 全部 inline routes/payment.routes module-local | mirror D.4 |

### 2.4 文件 / 配置清单过期（5 项）

| 来源 | Plan 说 | 现实 | 处理 |
|---|---|---|---|
| M4 #1 | M4.1 风险 "查 MAX_DELIVERY_DISTANCE_KM" | M1 R1 已抽 config/constants.js | 标"零风险" + plan amend |
| M4 #4 | "落实 §3.3 #3 c-end-shop 选址迁出" | M3 Round C.2 已抽 capacity.service | M4.1 仅"正名"到 warehouse.service |
| M8 #1 | data.js "DDL→bootstrap + runtime→repo" 2 处 | DDL 已 M1 R2 搬；剩纯 fixture | M8.4 整体搬 warehouse |
| M9 #3 | admin utils 含 shop-state.js | M6 era 创建过已删 | 不拷贝 |
| M9 #4 | admin config/feature-flags.js | miniprogram/config/ 不存在 | 不创建 |

### 2.5 路径修正 / 迁移阶段差异（3 项）

| 来源 | Plan 说 | 现实 | 处理 |
|---|---|---|---|
| M8 #2 | c-end-shop 拆 warehouse + shop | warehouse M4.1 已抽；M8.5 拆剩 shop+address | OK，阶段差异 |
| M8 #3 | idempotency 薄包装 | 薄包装 M3 已建；core impl M8.3 搬 | OK |
| M9 #5 | C 端 utils/api.js "ops 端点 only" | 还需删 dispatch/cart/trade/member-admin/state-machine/new-user-gift-mgmt 多个非 /api/ops 前缀 | 改为按 6 customer 页 import 集合精确裁剪 |

### 2.6 Plan 未提的新工作（10 项）

| 来源 | 内容 | 处理 |
|---|---|---|
| M3 #6 | inFlightRefundRequests 模块状态搬家 | D.3b 与 refund/request handler 一起迁 routes/aftersale |
| M3 #8 | god-files 切 repository | M3 Round B.5 前置工作执行 |
| M4 #6 | M4.1 切 3 handler 的 import 路径 | 实际 commit 已切；M4.3+M4.4 删 handler 时自动清理 |
| M4 #7 | findBestWarehouse 死代码删除 | M4.1 顺手清掉 3 行函数 |
| M4 #2 | services/dispatch/dispatch.service.js 可选编排层 | M4.3 后回看：不重复编排，**不建** |
| M5 #4 | finance.js "直接搬迁" | 无偏离（M5.1 直搬 services/finance/） |
| M5 #7 | sla.service.js → review.service.js 依赖 | runAfterSaleSlaSweep 调 listAfterSaleTickets；单向 forward 不反层 |
| M6 #3 | member.js "直接搬迁" | 无偏离 |
| M6 #5 | marketing.js 拆 4 子但 plan 没指共享 state | M6.1 mirror order-store 体例引入 marketing-store |
| M7 #4 | cart 6 handler + cart-service.js M3-M6 未迁 | M7 一并清完 |
| M7 #5 | services/ops/ 新建子域（runOpsMonitorSweep）| M7.2 单独建 |

### 2.7 Saga / Orchestrator 推迟（1 项）

| 来源 | Plan 说 | 现实 |
|---|---|---|
| M3 #2 | Round E saga orchestrator 可选 | 不做，推迟到 V2 之后或独立 milestone（风险高、改行为；M3 "只搬不改" 原则冲突） |

---

## 三、共性观察

1. **Service 拆分粒度**：plan 阶段倾向"按文档单元拆"（如 permission-policy 三 export 拆三）；实际执行倾向"按内聚拆"（粒度小、内聚高的单元保留单文件）—— 10 项偏离都是这个 trade-off。

2. **Composer 归属**：跨域 composer（D.4 wechat-callback / M7.3 ops dashboard）留在 route-layer 而非新建 service 子域 —— 反层依赖是核心理由，plan 表述未明确这条原则但实际执行一致。

3. **Store 单例 pattern**：M3 order-store / M6 marketing-store / M8 catalog-store 三处出现，plan 都未提；mirror pattern 在 M6 commit message 显式确立后被 M8 复用。

4. **数量估算偏低**：M3-M9 中 7 处 plan 估计的"路由数 / 跳转数 / 估时"低于实际 —— 主因是 plan 编写时间早（M0/M1 时期）且未在 M3+ 实际推进中持续更新。

5. **Prework 复利**：M4-M9 估时显著低于 plan，主因 M3 重构主体（saga 拆分 + repository 抽取 + middlewares 落地）让后续里程碑常常发现"plan 想做的事 prework 已完成"（M4 #1 / M4 #4 / M8 #1 / M8 #3）。

---

## 四、本汇总文件与各 execution log 的关系

本文件不取代各 execution log 的偏离原文。详细背景 / commit message / 当时拍板的理由请回到原 log：

- M3：`docs/refactor/M3-execution-log.md` §八
- M4：`docs/refactor/M4-execution-log.md` §六
- M5：`docs/refactor/M5-execution-log.md` §六
- M6：`docs/refactor/M6-execution-log.md` §六
- M7：`docs/refactor/M7-execution-log.md` §六
- M8：`docs/refactor/M8-execution-log.md` §十一
- M9：`docs/refactor/M9-execution-log.md` §五

本文件用途：
- M10 收口时一次性 audit（确认无遗漏）
- V2 后续 retrospective / postmortem 引用源
- 后续重构若沿用类似 plan vs 现实 trade-off 表格的话，可作 baseline
