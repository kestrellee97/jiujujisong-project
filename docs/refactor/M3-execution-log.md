# M3 执行日志

> 执行日期：2026-05-15 → 2026-05-17（多 session / worktree 接力）
> 分支：`refactor/v2-layered`（HEAD = `cd4b44b`，Round F 后再前进一格）
> 业务行为改动：**0**（所有 25 条路由的响应字段与 M2 baseline 完全一致）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：4 天 → 约 3 天（跨 3 个独立 session，含一次 worktree 接力）

---

## 一、Commit 串

M3 主轴 17 个 commit + 配套 5 个 housekeeping commit，共 22 个 commit on `refactor/v2-layered`。

### M3 主轴 commit（17）

```
cd4b44b  M3(roundD.4):     migrate 6 wechat payment+refund callback routes
4ce0fb2  M3(roundD.3b):    migrate 6 aftersale routes
c354f32  M3(roundD.3a-2):  migrate 10 order routes
b4a2484  M3(roundD.3a-1/2):build coupon-exclusive-grant + payment-ledger placeholders, ext.
bf44d8f  M3(roundD.2):     migrate 3 trade routes
ccb6259  M3(roundD.1-4/4): runRefundReconcileSweep + runAfterSaleSlaSweep → aftersale.service.js
a2368fc  M3(roundD.1-3/4): runDispatchTimeoutReassignSweep → fulfillment.service.js
4769e88  M3(roundD.1-2/4): runOrderTimeoutSweep → state-machine.service.js
d4cf348  M3(roundD.1-1/4): inventory + aftersale-refund-ledger placeholders, dispatch/capacity rider pool
943826d  M3(roundC.5+C.6): extract aftersale.service (12 functions) + delete order.js
f9fb1f5  M3(roundC.4):     extract fulfillment.service (4 dispatch lifecycle functions)
c0db3e2  M3(roundC.3):     extract state-machine.service (15 exports + config state)
59efc77  M3(roundC.2):     extract order.service + dispatch/risk/marketing placeholders
a5f900c  M3(roundC.1):     extract reservation.service (11 + canFulfillAllItems)
9fe585e  M3(roundB.5):     switch 12 god-files to repositories/ (non-plan; C prereq)
00a454f  M3(roundB):       extract payment + trade services; isolate WeChat Pay V3 gateway
130b3e9  M3(roundA):       extract toOrderResponse, toAfterSaleResponse, broadcastOrderUpdate, runWithIdempotency
```

### 配套 housekeeping commit（5）

执行 M3 期间发现的 M2-era hidden bug 与基础设施补完，与 M3 同分支累计：

```
07a30e9  docs:                add M1/M2/M3 milestone plans + project design + go-live + README sync
9266a45  chore(backend):      add config seeds and OpenAPI v1 spec
c5d2bb7  fix(scripts):        add missing contract test scripts referenced by package.json
6251d5c  fix(repositories):   add missing relational-map-store dep
0b83d54  chore(gitignore):    ignore .DS_Store, db-journal, archive zip, WeChat IDE private config
```

`fix(repositories)` 与 `fix(scripts)` 是 M1 Round 2 与 M0 测试基础设施留下的"committed-but-incomplete"漏洞：
`repositories/map-store-repository.js` 引用了从未 commit 的 `relational-map-store.js`；`package.json` 引用了从未 commit 的 `scripts/contract-test.mjs`、`scripts/c-end-api-contract.mjs`。任何新 clone 都会在 `npm run contract` 等命令上失败。两个 fix 把缺失文件补回。

---

## 二、M3 整体战果

| 维度 | M3 之前（M2 end） | M3 之后（D.4） | 变化 |
|---|---|---|---|
| `server.js` 行数 | 6001 | **2585** | **-3416（-57%）** |
| `order.js` 行数 | 1188 | **删除** | -1188 |
| `payment.js` 行数 | 505 | **删除**（Round B） | -505 |
| `trade-center.js` 行数 | 88 | **删除**（Round B） | -88 |
| `services/` 目录数 | 0 | **8 个子域** | 新增 |
| `services/order/*` 文件数 | 0 | 6 | reservation/order/state-machine/fulfillment/presenter/order-store |
| `services/aftersale/*` 文件数 | 0 | 3 | aftersale.service + refund-ledger.service + presenter |
| `services/payment/*` 文件数 | 0 | 3 | payment.service + payment-ledger.service + gateways/wechat-pay-gateway |
| `services/inventory/*` 文件数 | 0 | 1 | stock-settle.service（占位）|
| `services/dispatch/*` 文件数 | 0 | 1 | capacity.service（占位）|
| `services/risk/*` 文件数 | 0 | 1 | order-risk.service（占位）|
| `services/marketing/*` 文件数 | 0 | 1 | pricing.service（占位）|
| `services/coupon/*` 文件数 | 0 | 1 | exclusive-grant.service（占位）|
| `services/trade/*` 文件数 | 0 | 1 | trade.service |
| `routes/` 已实迁路由数 | 17 | **42** | +25（trade 3 + order 10 + aftersale 6 + payment 6）|
| 在 server.js 中的 `app.get/post` 路由 | 92 | 67 | -25 |
| 跨域 helper 占位 service | 0 | 8 | 等待 M4-M7 深化 |
| ESLint 跨层规则违规 | 0 | **0** | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：

- **services/ 层首次出现**（M2 没建）
- **三大 god-file 全部物理删除**（order.js / payment.js / trade-center.js）
- **server.js 减半再减半**（6001 → 2585，比 doc 预期的 "约 4000 行" 还少 1400 行）
- **8 个跨域占位 service** 提前布点 —— C/D 期间为避免 server.js 残留死代码而建，M4-M7 各自深化

---

## 三、Round A — presenter helper preparation

**Commit**：`130b3e9`

| 函数 | 来源 | 目标 |
|---|---|---|
| `toOrderResponse` | server.js | `services/order/presenter.js` |
| `broadcastOrderUpdate` | server.js | `services/order/presenter.js` |
| `toAfterSaleResponse` | server.js | `services/aftersale/presenter.js` |
| `runWithIdempotency` | server.js | `middlewares/idempotency-wrapper.js` |

**与 doc 对比**：doc § 三 Round A 写 `utils/idempotency.js`，实际归属 `middlewares/idempotency-wrapper.js`。idempotency 是请求层包装（拦截 req + res，调 handler）—— **middleware 不是 util**。

---

## 四、Round B — payment + trade 域抽出

**Commit**：`00a454f`

新建 `services/payment/`：

- `payment.service.js` —— 编排（registerPaymentCallback / requestWechatRefund / verifyXxx 等）
- `gateways/wechat-pay-gateway.js` —— HTTP 请求 + V2/V3 签名

新建 `services/trade/trade.service.js` —— 移自 `trade-center.js`（88 行整体迁入）。

**删除**：`backend/src/payment.js`（505 行）、`backend/src/trade-center.js`（88 行）。

**双轨保留**：gateway 内按 env `WECHAT_REFUND_MODE` 自动选 V2/V3/MOCK，对外接口不变。M0 拍板。

**Doc § 三 B.1 偏差**：doc 设想新建 `services/payment/wechat-callback.service.js` 容纳回调 handler 逻辑。Round B 实际执行时 settled 在 `payment.service.js` + `gateways/wechat-pay-gateway.js` 双层，`wechat-callback.service.js` **从未创建**。回调编排逻辑临时留 server.js（直到 D.4 处理）。

---

## 五、Round B.5 — god-files 切 repository（不在 doc 原计划）

**Commit**：`9fe585e`

12 个 `backend/src/*.js` god-file 从直接调 `state-store.js` 切到 `repositories/createXxxRepository()` 工厂：

`aftersale-sla, audit, cart-service, coupon, finance, idempotency, marketing, member, order, permission-policy, product-center, risk-control`

**偏差性质**：B.5 不在 doc § 三 范围内。`repositories/` 抽象在 M1 Round 2 已建好（16 个 repository 文件），但 12 个 god-file 一直没切，依然直接 `import { loadStateEntries, saveStateSnapshot } from "./state-store.js"`。

这是 **M1 Round 2 留下的隐藏 tech debt**：抽象已就位但未启用。B.5 不是新引入，是补完。

**为什么 M3 阶段处理**：Round C 把 order.js 拆 5 个 service，5 个 service 共享同一组内存 Map（reservations / orders / pendingPaymentLocks / afterSales / refundReconcileRuns）。如果 5 个 service 各自 `import state-store.js`，每个都要复制 schedulePersist 模板 —— 重复且容易状态不一致。先切到 `createOrderRepository()` 工厂，5 个 service 共享一个 Map 实例，Round C 自然顺。

---

## 六、Round C — order.js 拆 5 个 service + 删除（最重）

5 个 commit，按职责分组拆 `order.js`（1188 行，43 个 export）：

### C.1 reservation.service (`a5f900c`)

`services/order/reservation.service.js` —— 库存预占 + 可用量计算。
11 个 export：`createReservation`, `inspectReservation`, `markReservationUsed`, `consumeReservation`, `createOrderFromReservation`, `getReservedQty`, `getPaymentLockedQty`, `getAvailableStock`, `lockStockForPendingPayment`, `releaseStockLock`, `cleanupExpiredReservations` + `canFulfillAllItems` (private from server.js)

### C.2 order.service + dispatch/risk/marketing placeholder (`59efc77`)

`services/order/order.service.js` —— CRUD + 查询。10 个 export（`getOrder`, `listOrders`, `countXxx` 等）。

**顺手建 3 个跨域 placeholder service**（避免 server.js 留下 helper 死代码）：
- `services/dispatch/capacity.service.js` —— `getWarehouseCapacityStatus`, `ensureRiderCapacityAvailable`, `calcAdjustedEta`（M4 深化）
- `services/risk/order-risk.service.js` —— `hitBlockedAddressKeyword`（M7 深化）
- `services/marketing/pricing.service.js` —— pricing helpers（M6 深化）

### C.3 state-machine.service (`c0db3e2`)

`services/order/state-machine.service.js` —— 状态机。15 个 export：`markOrderPaid`, `cancelOrder`, `markOrderFulfilling`, `markOrderCompleted`, `expirePendingPaymentOrders`, `runOrderTimeoutSweep`, `ensureOrderStateTransition`, `getAllowedNextStates`, `normalizeOrderStateMachineConfig`, `buildOrderStateMachineGraph`, `buildOrderStateMachineImpact`, `buildOrderStateMachineDiff`, `trySendOrderStateMachineRiskAlert`, `setOrderStateMachineConfig`, `getOrderStateMachineConfig` + `setOrderStatusTransitionGuard`

包含 server.js 里的 mutable state（`orderStateMachineConfig` + critical transitions）。

### C.4 fulfillment.service (`f9fb1f5`)

`services/order/fulfillment.service.js` —— 履约。4 个 dispatch lifecycle：`acceptDispatch`, `reassignDispatch`, `updateDeliveryStage`, `updateRiderLocation`。

### C.5 + C.6 aftersale.service + 删 order.js (`943826d`)

`services/aftersale/aftersale.service.js` —— 临时收纳 order.js 里的 12 个售后函数（`createAfterSaleTicket`, `listAfterSaleTickets`, `reviewAfterSaleTicket`, `progressAfterSaleTicket`, `requestAfterSaleRefund`, `markAfterSaleRefundCallback`, `listRefundReconcileCandidates`, `markAfterSaleRefundProbe`, `appendRefundReconcileRun`, `listRefundReconcileRuns`, ...）。M5 再细分 review/refund/sla 子 service。

**`backend/src/order.js` 删除**（1188 → 0）。

---

## 七、Round D — 路由实迁 + sweeper runFn 迁出

9 个 commit。

### D.1 — sweeper runFn 迁出（4 个 commit）

| Sweeper | 迁到 | Commit |
|---|---|---|
| `runOrderTimeoutSweep` | `services/order/state-machine.service.js` | `4769e88` (D.1-2) |
| `runDispatchTimeoutReassignSweep` | `services/order/fulfillment.service.js` | `a2368fc` (D.1-3) |
| `runRefundReconcileSweep` | `services/aftersale/aftersale.service.js` | `ccb6259` (D.1-4) |
| `runAfterSaleSlaSweep` | `services/aftersale/aftersale.service.js` | `ccb6259` (D.1-4) |

**D.1-1 (`d4cf348`)** 是前置：建 `services/inventory/stock-settle.service.js` + `services/aftersale/refund-ledger.service.js` 占位、给 `services/dispatch/capacity.service.js` 加 rider pool helper —— 为 D.3a 准备依赖。

留 server.js 的 sweeper：`runOpsMonitorSweep`（M7 ops 域）。

### D.2 — 3 trade 路由（`bf44d8f`）

`/api/trade/order/create-from-cart`, `/api/trade/:tradeNo`, `/api/trades` 实迁到 `routes/trade.routes.js`。

`splitCartItemsByWarehouse` helper 抽到 route 文件 module-local。

### D.3a — order 路由（2 个 commit，拆分原因风险高）

- **D.3a-1 (`b4a2484`)** —— 9 个跨域 helper 离开 server.js。新建 `services/coupon/exclusive-grant.service.js` 与 `services/payment/payment-ledger.service.js` 占位；扩 `fulfillment.service.js`（加 `issueMemberRewardForCompletedOrder`）+ `stock-settle.service.js`（加 `ensureStockDeductedBeforePay`）。
- **D.3a-2 (`c354f32`)** —— 10 个 order handler 搬到 `routes/order.routes.js`：`preview / reserve / create / cancel / GET :orderId / GET orders / pay / fulfill/start / fulfill/complete / expire/run`。

### D.3b — 6 aftersale 路由（`4ce0fb2`）

`/api/aftersale/{list, :id, apply, review, progress, refund/request}` 实迁到 `routes/aftersale.routes.js`。

**`inFlightRefundRequests` Set 同步搬家**：从 server.js L281 module-level 移到 `routes/aftersale.routes.js` 模块作用域。仅 `refund/request` handler 使用（3 处），并发语义保持不变。

### D.4 — 6 wechat callback 路由（`cd4b44b`）

`/api/payment/wechat/{callback, callback/v3, callback/mock, refund/callback, refund/callback/v3, refund/callback/mock}` 实迁到 `routes/payment.routes.js`。

**同步迁移**：

- 4 个 parse/header helper（`parseWechatCallbackBody`, `parseWechatRefundCallbackBody`, `getCallbackHeaders`, `getWechatPayV3Headers`） —— route 文件 module-local
- 2 个 composer helper（`handleWechatPaymentCallback` 172 行 + `handleWechatRefundCallback` 75 行） —— route 文件 module-local，**不**新建 `services/payment/wechat-callback.service.js`（见 § 八 偏差 #1）

---

## 八、规划 vs 现实的偏差（9 项）

| # | Doc 处 | 计划 | 现实 | 处理 |
|---|---|---|---|---|
| 1 | § 三 B.1 | 新建 `services/payment/wechat-callback.service.js` 容纳 composer | **从未创建**。Round B.1 settled 在 payment.service + gateway 双层；D.4 composer 留 routes/payment.routes.js module-local | 反层依赖避免：composer 跨 order/aftersale/inventory/payment 4 域，放 `services/payment/` 会让 payment 反向 import 上层 service，违反单向依赖原则。route-layer 是 composer 的正确归属。 |
| 2 | § 三 Round E | saga orchestrator 可选 | **不做**，推迟到 M10 之后或独立 milestone | 风险高、改行为；与 M3 "只搬不改" 原则冲突 |
| 3 | § 一 line 19 | aftersale "5/6 条" 模糊 | **实际 6 条** | D.3b commit message 显式标 6；§ 五详表也是 6 |
| 4 | § 三 line 174 | aftersale 路由放 `routes/order.routes.js` | **独立 `routes/aftersale.routes.js`** | M2 Round A 已建独立 router，沿用 |
| 5 | § 三 Round A 表格 | `runWithIdempotency` → `utils/idempotency-wrapper.js` | **`middlewares/idempotency-wrapper.js`** | middleware 不是 util；正确归属 |
| 6 | doc 未提 | `inFlightRefundRequests` 模块状态搬家 | D.3b 与 refund/request handler 一起迁到 routes/aftersale.routes.js | commit message 标注 |
| 7 | doc 未提 | 4 个 parse/header + 2 composer 搬家 | D.4 全部 inline 到 routes/payment.routes.js module-local | commit message 标注 |
| 8 | doc 未提 | god-files 切 repository（B.5） | 实际作为 Round C 前置必要工作执行 | 本 log § 五 记录 |
| 9 | § 三 § 六 § 九 描述 | `routes/order.routes.js 11 条` | **实际 10 条**（aftersale 6 条独立到 routes/aftersale.routes.js） | 路由总数 25 与 § 五详表对齐 |

---

## 九、跨域 placeholder service 现状

M3 Round C / D 期间为了 server.js 与 route 层能干净，建了 **8 个 placeholder service** —— 函数物理位置合规（在 `services/<domain>/`），但**深化**留给对应 milestone 做。

| Placeholder | 创建时机 | 当前职责 | 深化目标 |
|---|---|---|---|
| `services/dispatch/capacity.service.js` | C.2 + D.1-1 | warehouse capacity / rider pool / adjusted ETA | M4 dispatch 域 |
| `services/risk/order-risk.service.js` | C.2 | address keyword blocklist | M7 risk 域 |
| `services/marketing/pricing.service.js` | C.2 | pricing helpers + channel code normalize | M6 marketing 域 |
| `services/inventory/stock-settle.service.js` | D.1-1 | stock deduct/restore + settlement | 待领（M4 / M5）|
| `services/aftersale/refund-ledger.service.js` | D.1-1 | finance ledger 薄包装 | M5 aftersale + finance 整合 |
| `services/aftersale/aftersale.service.js` | C.5（临时收纳） | 12 个 aftersale 函数 + 2 sweeper runFn | M5 拆 review/refund/sla 三个子 service |
| `services/coupon/exclusive-grant.service.js` | D.3a-1 | exclusive coupon grant 入口 | M6 coupon 域 |
| `services/payment/payment-ledger.service.js` | D.3a-1 | payment finance ledger + paid channel event | M5 finance 或 M6 整合 |

**特征共同点**：物理位置正确，命名表达职责，但内部实现仍是从 server.js 原样搬运的 helper 函数集合。没有形成完整 service 抽象（比如 sla 子 service、refund 子 service 这种细分）。M4-M7 各自深化时再做。

---

## 十、残留与下一步

### 留 server.js 的代码（不在 M3 范围）

**业务实体配置**：
- `riders` array → M4 dispatch 域
- `ORDER_STATE_MACHINE_DEFAULT` + critical transitions defaults → 已在 C.3 抽到 state-machine.service，server.js 不再有
- 其他常量配置散落 → M7 (config-center) 或 各自域

**未迁路由**（按 doc § 三 §九）：
- `/api/shop/home`、`/api/address/check`（`buildDispatchDecision` 依赖）→ M4
- aftersale ops handler：`/api/ops/refund/reconcile/run`、`/api/ops/aftersale/sla/run` → M5 或 M7
- dispatch handlers（11 条）→ M4
- ops handlers（~11 条）→ M7
- marketing handlers → M6
- finance handlers → M5
- member / coupon handlers → M6
- 其余 routes/* 骨架文件待填实

**sweepers**：`runOpsMonitorSweep` 留 server.js → M7

### 验收清单核对

| 项 | 状态 |
|---|---|
| `order.js` / `payment.js` / `trade-center.js` 全部物理删除 | ✅ |
| `services/` 层首次出现，含 order/aftersale/payment/trade 4 个核心域 + 4 个占位域 | ✅ |
| 25 条路由迁到 `routes/` 对应文件（trade 3 + order 10 + aftersale 6 + payment 6）| ✅ |
| `routes/{trade,order,aftersale,payment}.routes.js` 4 个文件填实 | ✅ |
| `npm run test:all` 全 9 脚本绿 | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |
| 接口字段（CONTRACT_OK/SMOKE_OK/REGRESSION_OK 等）与 M2 baseline 完全一致 | ✅ |
| WeChat Pay V2/V3 双轨保留（gateway 内 env 切换） | ✅ |
| WS payment callback / refund callback 验签链路保持 V2/V3/Mock 三轨 | ✅ |

### 挂死 worktree 调查

Round C / D 主体在 `.claude/worktrees/objective-bassi-699463/` 一个独立 Code session 中执行。该 session 完成到 D.3a-1（commit `b4a2484`）后**挂死 1+ 小时**，无法 kill。

接管：从 M3 工作主分支开 `/tmp/d3a2-work` 沙箱 worktree，从 `b4a2484` 起继续做 D.3a-2 → D.4，全部 fast-forward 回 `refactor/v2-layered`。

**当前状态**：
- 私有分支 `claude/objective-bassi-699463` 保留，指向 `b4a2484`
- 工作 dir `.claude/worktrees/objective-bassi-699463/` 物理文件保留待事后调查
- 所有 14 个 worktree session 的 commit 已 reachable from `refactor/v2-layered`，**零数据损失**
- 想清理：`git worktree remove --force` + `git branch -D claude/objective-bassi-699463`

---

## 十一、下一步：M4 — Dispatch / Warehouse 域重构

按 `refactor-plan.md` § 六 M4：

**范围**：
- 抽 warehouse service
- 11 条 dispatch 路由实迁到 `routes/dispatch.routes.js`
- `buildDispatchDecision` 抽出（unblock `/api/shop/home` + `/api/address/check`，M2 留下的 2 条路由）
- C-end-shop 的选址逻辑迁出（plan § 3.3 #3）

**M3 留下的 placeholder 在 M4 深化**：
- `services/dispatch/capacity.service.js` —— 已含 warehouse capacity + rider pool + adjusted ETA。M4 在此基础上深化，加 warehouse 主服务 + dispatch 决策抽象。

**预期 M4 后**：server.js 从 2585 → 约 2000 行；2 条 M2 留下的路由（shop/home + address/check）也实迁完。

M4 规划文档将在 M3 收口（Round F）后用户确认后产出（`docs/refactor/M4-dispatch-warehouse.md`）。
