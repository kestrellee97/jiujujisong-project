# M3 — Order / Trade / Payment 域重构（最重的一轮）

> 里程碑：M3
> 范围：order/trade/payment + aftersale 部分函数（物理上在 order.js 里）
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：4 天（按一天 6 小时有效编码）
> 前置：M2 收口完成（refactor/v2-layered 上 7217033）
> 解锁：M4（dispatch/warehouse 域）

---

## 一、M3 目的

把 backend 中**最复杂的三个业务域**（订单 / 交易 / 支付）从 server.js 与 god-files 中正式拆出，落到 `services/` 三层结构。这是 V2 重构第一次出现真正的 service 层。

**为什么 M3 是分水岭**：
- `order.js` 是单文件最大业务模块（1188 行，44 个 export 函数）
- `payment.js` 直接嵌入了微信 API HTTP 调用与签名（505 行），最该 gateway 隔离
- 21 条路由（trade 3 + order 11 + payment 6 + aftersale 5/6）依赖密集
- M1 留下的 4 个债（`broadcastOrderUpdate` / `toOrderResponse` / `runWithIdempotency` / `runOrderTimeoutSweep` 等）必须在 M3 偿还
- M2 留下的 1 个债（`/api/shop/home`、`/api/address/check` 依赖 `buildDispatchDecision` 等）依然推迟到 M4

---

## 二、目标目录结构（M3 完工时新增）

```
backend/src/services/
├── order/
│   ├── order.service.js           ← 订单 CRUD 与查询（getOrder/list*/count*）
│   ├── reservation.service.js     ← 库存预占与可用量计算
│   ├── state-machine.service.js   ← 状态机（markPaid/cancel/markFulfilling/markCompleted/expire）
│   ├── fulfillment.service.js     ← 履约（accept/reassign/updateStage/updateLocation）
│   └── presenter.js               ← toOrderResponse 等格式化（路由层组装时用）
│
├── aftersale/
│   ├── aftersale.service.js       ← 售后单（M3 临时承接 order.js 中的售后函数；M5 深化）
│   └── presenter.js               ← toAfterSaleResponse
│
├── trade/
│   └── trade.service.js           ← 移自 trade-center.js
│
├── payment/
│   ├── payment.service.js         ← 编排（注册回调/退款请求/签名计算）
│   ├── wechat-callback.service.js ← 回调处理 V2/V3/Mock 路由 handler 用
│   └── gateways/
│       └── wechat-pay-gateway.js  ← HTTP 请求 + RSA/V3 签名（双轨保留）
│
└── (其它 8 个领域目录由 M4-M7 建)

backend/src/utils/
├── ws-broadcast.js                ← broadcastOrderUpdate（依赖 toOrderResponse；M3 抽出）
└── idempotency.js                 ← runWithIdempotency 包装器（如 server.js 当前用）

(其它新增略)
```

`order.js`、`payment.js`、`trade-center.js` 三个文件 **M3 完成后物理删除**。

---

## 三、5 个 Round 切分（每个 Round 独立可测）

### Round A — 抽 server.js 通用助手（preparation）

**Commits**：1 个
**改动文件数**：~10
**风险**：低

把 server.js 中跨多个领域使用的 helper 先抽到合适位置，**不动业务规则**。处理 M1/M2 留下的债：

| Helper | 当前位置 | 目标 |
|---|---|---|
| `broadcastOrderUpdate` | server.js | `services/order/presenter.js`（依赖 toOrderResponse，跟 presenter 同位） — 或独立 `utils/ws-broadcast.js`（更解耦） |
| `toOrderResponse` | server.js | `services/order/presenter.js` |
| `toAfterSaleResponse` | server.js | `services/aftersale/presenter.js` |
| `normalizeItems` | server.js | `services/order/order.service.js`（内部 helper） |
| `canFulfillAllItems` | server.js | `services/order/reservation.service.js` |
| `runWithIdempotency` | server.js | `utils/idempotency-wrapper.js` |
| `recordRefundFinanceLedger` | server.js | `services/aftersale/refund-ledger.service.js`（薄包装 finance 调用） |
| `issueMemberRewardForCompletedOrder` | server.js | `services/order/fulfillment.service.js` 内部 helper |
| `hitBlockedAddressKeyword` | server.js | `services/risk/address-blocklist.service.js`（risk 域，但 M3 临时放 services/order/） |
| `getWarehouseCapacityStatus` | server.js | `services/dispatch/capacity.service.js`（M4 域，M3 临时放 services/order/，M4 移走） |
| `ensureRiderCapacityAvailable` | server.js | `services/dispatch/capacity.service.js`（同上） |
| `calcAdjustedEta` | server.js | `services/dispatch/capacity.service.js`（同上） |

> Round A 的核心是：**不引入新业务行为，只是文件物理迁移 + 必要 import 串接**。每个抽出文件后跑 `contract + smoke` 验证。
>
> **broadcastOrderUpdate 抽出后 server.js 仍要继续调它**——只是改 import 路径。这与 M1 Round 3 ws-server.js 的 broadcastToOrderSubscribers 配合方式不变。

**Round A 验收**：server.js 行数 6001 → ~5500（减约 500 行）；测试全绿；lint 0 违规。

---

### Round B — payment 域 + trade 域

**Commits**：2 个（payment + trade 各一）
**改动文件数**：~12
**风险**：中（payment 涉及微信签名）

#### B.1 payment

新建 `services/payment/`：
- `gateways/wechat-pay-gateway.js`（5 个函数）：
  - `submitWechatRefundToApi(request)`：HTTP 请求 + V3 签名（移自 payment.js#submitWechatRefund）
  - `queryWechatRefundStatusFromApi(refundId)`（移自 payment.js#queryWechatRefundStatus）
  - `verifyV2CallbackSignature` / `verifyV3Signature` / `verifyWechatPaySerial`
- `payment.service.js`（编排）：
  - `registerPaymentCallback / requestWechatRefund / registerWechatRefundCallback`
  - `getWechatRefundMode`
  - `computeCallbackSignature / computeRefundCallbackSignature`
  - `submitWechatRefund` 改为薄包装：调 `submitWechatRefundToApi` + 持久化记录
- `wechat-callback.service.js`：
  - 把 server.js 中 `/api/payment/wechat/callback`、`callback/v3`、`callback/mock` 的 handler 逻辑提取（验签 + 标记订单 + audit）

**双轨保留**：gateway 内根据 env `WECHAT_REFUND_MODE` 自动选 V2/V3/MOCK，对外接口不变。这是 M0 拍板的关键决策。

删除：`backend/src/payment.js`（内容拆光）。

#### B.2 trade

新建 `services/trade/trade.service.js`：移自 `trade-center.js`（88 行，3 个函数 + 1 个 schedulePersist）逐字搬迁。

删除：`backend/src/trade-center.js`。

**Round B 验收**：testing focus on contract + regression（含 refund flow）+ payment-related smoke。

---

### Round C — order.js 拆四 + aftersale 临时收纳（最重）

**Commits**：4-5 个（按 service 拆分）
**改动文件数**：~25
**风险**：高（44 个 export 函数交叉依赖）

按 M1 摸排的职责分组拆 `order.js`（1188 行）：

#### C.1 reservation.service.js（~250 行）
含函数：`cleanupExpiredReservations`, `getReservedQty`, `getPaymentLockedQty`, `getAvailableStock`, `createReservation`, `inspectReservation`, `markReservationUsed`, `consumeReservation`, `createOrderFromReservation`, `lockStockForPendingPayment`, `releaseStockLock`

#### C.2 order.service.js（~180 行）
含函数：`getOrder`, `findOrderByReservationToken`, `listOrders`, `listOrdersForAnalytics`, `countOrdersByCustomer`, `countActiveOrdersByWarehouse`, `countRiderActiveOrders`, `listDispatchTimeoutOrders`, `markOrderStockRestored`, `markOrderMemberRewardIssued`

#### C.3 state-machine.service.js（~250 行）
含函数：`setOrderStatusTransitionGuard`, `markOrderPaid`, `cancelOrder`, `markOrderFulfilling`, `markOrderCompleted`, `expirePendingPaymentOrders`，外加 server.js 中的 `ensureOrderStateTransition` + `getAllowedNextStates` + `normalizeOrderStateMachineConfig` + `buildOrderStateMachineGraph` + `buildOrderStateMachineImpact` + `buildOrderStateMachineDiff` + `trySendOrderStateMachineRiskAlert`

#### C.4 fulfillment.service.js（~250 行）
含函数：`acceptDispatch`, `reassignDispatch`, `updateDeliveryStage`, `updateRiderLocation`

#### C.5 services/aftersale/aftersale.service.js（~280 行，临时收纳）
含函数（来自 order.js）：`createAfterSaleTicket`, `getAfterSaleTicket`, `listAfterSaleTickets`, `listAfterSaleTicketsForAnalytics`, `reviewAfterSaleTicket`, `progressAfterSaleTicket`, `requestAfterSaleRefund`, `markAfterSaleRefundCallback`, `listRefundReconcileCandidates`, `markAfterSaleRefundProbe`, `appendRefundReconcileRun`, `listRefundReconcileRuns`

> aftersale 严格说属 M5 范围，但函数物理上在 order.js 里——M3 把它们临时收纳到 services/aftersale/aftersale.service.js，M5 再深化（拆 review/refund/sla 三个子 service）。

#### C.6 删除 `order.js`（1188 行 → 0）

**ESLint 风险**：services 之间互相调用是允许的，但要避免循环依赖（如 reservation.service 调 state-machine.service 调回 reservation.service）。M3 抽分时**显式列出每个 service 的 import 来源**，确保单向依赖。

**Round C 验收**：单独跑 5 次测试（每个 service 拆完后），最后一次跑全套 9 脚本 + lint。

---

### Round D — 实迁 20 条路由 + sweeper runFn 迁移

**Commits**：3 个（trade routes / order routes / payment routes）
**改动文件数**：~7
**风险**：中

实迁路由：

| 文件 | 路由数 | 路径 |
|---|---|---|
| `routes/trade.routes.js` | 3 | `/api/trade/order/create-from-cart`、`/api/trade/:tradeNo`、`/api/trades` |
| `routes/order.routes.js` | 11 | `/api/order/preview`、`reserve`、`create`、`cancel`、`/:orderId`、`/api/orders`、`pay`、`fulfill/start`、`fulfill/complete`、`expire/run` + `/api/aftersale/*` 5 条（aftersale 路由 M3 一并迁，因为它们调 aftersale.service） |
| `routes/payment.routes.js` | 6 | `/api/payment/wechat/callback{,/v3,/mock}`、`/api/payment/wechat/refund/callback{,/v3,/mock}` |

**aftersale 路由迁移注意**：M3 把它们也迁了——因为 service 函数已经在 services/aftersale/。M5 再做 aftersale 域内部的优化（review/refund/sla 拆细）。

#### D.1 sweeper runFn 迁移

M1 Round 3 留下的 5 个 sweeper：
```js
startOrderTimeoutSweeper({ runFn: runOrderTimeoutSweep });
startDispatchReassignSweeper({ runFn: () => runDispatchTimeoutReassignSweep({...}) });
startRefundReconcileSweeper({ runFn: () => runRefundReconcileSweep({...}) });
startAfterSaleSlaSweeper({ runFn: () => runAfterSaleSlaSweep({...}) });
startOpsMonitorSweeper({ runFn: () => runOpsMonitorSweep({...}) });
```

`runOrderTimeoutSweep`（订单支付超时清理）→ `services/order/state-machine.service.js#runOrderTimeoutSweep`
`runDispatchTimeoutReassignSweep` → `services/order/fulfillment.service.js#runDispatchTimeoutReassignSweep`（dispatch 域 M4 才拆，M3 临时放 fulfillment）
`runRefundReconcileSweep` → `services/aftersale/refund.service.js#runRefundReconcileSweep`（M5 深化）
`runAfterSaleSlaSweep` → `services/aftersale/sla.service.js#runAfterSaleSlaSweep`（M5 深化）
`runOpsMonitorSweep` → `services/ops/monitor.service.js#runOpsMonitorSweep`（M7）— **暂留 server.js**

server.js 末尾改成 import + 调用：
```js
import { runOrderTimeoutSweep } from "./services/order/state-machine.service.js";
import { runDispatchTimeoutReassignSweep } from "./services/order/fulfillment.service.js";
// ...
```

**Round D 验收**：全套 test:all + lint:layers，重点关注 trade（regression）+ aftersale（aftersale-progress-regression）+ payment 回调（regression 中含 refund callback）。

---

### Round E — order-creation-orchestrator（可选，建议推迟）

**Commits**：1 个（如果做）
**改动文件数**：~3
**风险**：高（引入新行为，不只是重构）

新建 `services/order/order-creation-orchestrator.js`：
- 把 `/api/trade/order/create-from-cart` 路由内部的 6 个 service 编排（cart → reservation → risk → marketing → member → idempotency）抽出到独立 orchestrator
- 引入 saga 补偿模型：每步压栈一个 compensate；失败时反向执行

**风险点**：
- 当前 server.js `/api/trade/order/create-from-cart` 是事务性强的逻辑，重写 orchestrator 改变内部步骤顺序可能引入回归
- saga 补偿引入新错误处理路径，可能有意想不到的副作用

**M3 决策**：建议**Round E 延后到 M3 之后单独处理**（或者完全推后到 M10）。M3 内只做物理拆分，行为完全不变。这样 M3 的回归风险可控。

**如果你坚持 M3 含 Round E**，请在 §九 节的「待你确认事项」标明，我们一起讨论。

---

### Round F — M3 收尾

**Commits**：1 个
**内容**：
- 写 `docs/refactor/M3-execution-log.md`
- 删除 `order.js`、`payment.js`、`trade-center.js` 三个空文件（如还存在）
- 更新 `docs/refactor-plan.md` 标注 M3 完成

---

## 四、文件级映射表（重点 30 个）

### server.js 中的 helper（迁出）

| 函数 | 当前行 | 目标 |
|---|---|---|
| `broadcastOrderUpdate` | 1061 | `services/order/presenter.js` |
| `normalizeItems` | 1076 | `services/order/order.service.js`（私有） |
| `canFulfillAllItems` | 1095 | `services/order/reservation.service.js`（私有） |
| `getWarehouseCapacityStatus` | 1148 | `services/dispatch/capacity.service.js`（M4 域，M3 临时驻 fulfillment） |
| `ensureRiderCapacityAvailable` | 1205 | 同上 |
| `recordRefundFinanceLedger` | 1309 | `services/aftersale/refund-ledger.service.js` |
| `calcAdjustedEta` | 1342 | 同 capacity（M4） |
| `hitBlockedAddressKeyword` | 1351 | `services/risk/address-blocklist.service.js`（M7，M3 临时驻 order/） |
| `toOrderResponse` | 1790 | `services/order/presenter.js` |
| `toAfterSaleResponse` | 1837 | `services/aftersale/presenter.js` |
| `issueMemberRewardForCompletedOrder` | 1930 | `services/order/fulfillment.service.js`（私有） |
| `runOrderTimeoutSweep` | 2465 | `services/order/state-machine.service.js` |
| `runDispatchTimeoutReassignSweep` | 2480 | `services/order/fulfillment.service.js` |
| `runRefundReconcileSweep`、`runAfterSaleSlaSweep`、`runOpsMonitorSweep` | 后续行 | aftersale.service.js / monitor.service.js（M5/M7） |
| `validateAndPriceOrder`、`buildPaymentPayload`（如存在） | ~1565 | `services/order/order.service.js` |
| `runWithIdempotency` | server.js 内 | `utils/idempotency-wrapper.js` |
| `getAllowedNextStates`、`ensureOrderStateTransition`、`normalizeOrderStateMachineConfig`、`buildOrderStateMachineGraph`、`buildOrderStateMachineImpact`、`buildOrderStateMachineDiff`、`trySendOrderStateMachineRiskAlert` | 605-1060 内 | `services/order/state-machine.service.js` |
| `markPaymentSuccess`（如存在） | 3000+ | `services/payment/payment.service.js` |

### `order.js` 函数迁移映射

44 个 export 全部按 §三 Round C 的 5 个 service 子文件分配。

### `payment.js` 函数迁移映射

12 个 export 按 §三 Round B.1 拆分到 `services/payment/`。

### `trade-center.js` 函数迁移映射

3 个 export 全部移至 `services/trade/trade.service.js`。

---

## 五、20+1 条路由实迁清单

| 路径 | 方法 | 目标文件 | M3 阶段 |
|---|---|---|---|
| `/api/trade/order/create-from-cart` | POST | `routes/trade.routes.js` | Round D |
| `/api/trade/:tradeNo` | GET | `routes/trade.routes.js` | Round D |
| `/api/trades` | GET | `routes/trade.routes.js` | Round D |
| `/api/order/preview` | POST | `routes/order.routes.js` | Round D |
| `/api/order/reserve` | POST | `routes/order.routes.js` | Round D |
| `/api/order/create` | POST | `routes/order.routes.js` | Round D |
| `/api/order/cancel` | POST | `routes/order.routes.js` | Round D |
| `/api/order/:orderId` | GET | `routes/order.routes.js` | Round D |
| `/api/orders` | GET | `routes/order.routes.js` | Round D |
| `/api/order/pay` | POST | `routes/order.routes.js` | Round D |
| `/api/order/fulfill/start` | POST | `routes/order.routes.js` | Round D |
| `/api/order/fulfill/complete` | POST | `routes/order.routes.js` | Round D |
| `/api/order/expire/run` | POST | `routes/order.routes.js` | Round D |
| `/api/aftersale/list` | GET | `routes/aftersale.routes.js` | Round D（一并迁，因 service 已在 services/aftersale/） |
| `/api/aftersale/:afterSaleId` | GET | `routes/aftersale.routes.js` | Round D |
| `/api/aftersale/apply` | POST | `routes/aftersale.routes.js` | Round D |
| `/api/aftersale/review` | POST | `routes/aftersale.routes.js` | Round D |
| `/api/aftersale/progress` | POST | `routes/aftersale.routes.js` | Round D |
| `/api/aftersale/refund/request` | POST | `routes/aftersale.routes.js` | Round D |
| `/api/payment/wechat/callback` | POST | `routes/payment.routes.js` | Round D |
| `/api/payment/wechat/callback/v3` | POST | `routes/payment.routes.js` | Round D |
| `/api/payment/wechat/callback/mock` | POST | `routes/payment.routes.js` | Round D |
| `/api/payment/wechat/refund/callback` | POST | `routes/payment.routes.js` | Round D |
| `/api/payment/wechat/refund/callback/v3` | POST | `routes/payment.routes.js` | Round D |
| `/api/payment/wechat/refund/callback/mock` | POST | `routes/payment.routes.js` | Round D |

**总计 25 条**（trade 3 + order 10 + aftersale 6 + payment 6）。比 M3 plan 中 `21` 多——含 aftersale 6 条和 payment 6 条全计入 M3 Round D。

---

## 六、回归依赖矩阵

| Round | 必跑测试 | 重点关注 |
|---|---|---|
| A（helper 抽离） | contract + smoke | broadcastOrderUpdate 输出字段 |
| B.1（payment + gateway 抽） | contract + smoke + regression | refund callback flow（V2/V3/Mock） |
| B.2（trade 抽） | regression | /api/trade/order/create-from-cart 输出 |
| C.1（reservation） | regression | /api/order/reserve、/api/order/preview |
| C.2（order）| regression | /api/order/create、/api/order/cancel |
| C.3（state-machine） | state-machine-regression + fulfillment-regression | 各种 markXxx 函数行为 |
| C.4（fulfillment） | rider-location-regression | dispatch/accept、stage、location |
| C.5（aftersale 临时收纳） | aftersale-progress-regression | REFUND/RETURN/RESEND 三条流 |
| D（路由实迁） | **test:all 全套** + lint:layers | 25 条路由全验 |

---

## 七、回滚预案

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **支付回调签名不一致** | Round B 抽 wechat-pay-gateway 后签名顺序/编码改变 | gateway 内的签名串生成逻辑**逐字搬迁，不重写**；revert B.1 commit 并对比 git diff 找差异 |
| **order 状态机变更** | Round C.3 改写 state-machine 后状态字段含义偏差 | 5 个 Tier-1 测试中 order-state-machine-regression 全程跑；任何状态字段值变化立即 revert |
| **库存预占内存索引失真** | Round C.1 改写 reservation 后 getReservedQty 计算偏差 | reservation.service.js **逐字搬 order.js 中函数体**，不改循环结构；regression 用 reserve→pay→complete 路径验证库存数 |
| **路由参数解析差异** | Round D 实迁路由后参数读取代码漏对齐 | 对比新 router 的参数读取代码与 server.js 旧代码 |
| **循环依赖** | Round C 5 个 service 互相 import | 按 §四 §三 列出的依赖方向严格执行；任何 `node --check` 报循环 import 立即 revert |
| **M1 留下的 sweeper runFn 找不到** | Round D sweeper 启动时 `runOrderTimeoutSweep` undefined | server.js 末尾的 import 改为新 service 路径；测试中 dispatch_timeout_reassign_sweep 等日志事件应正常出现 |

每个 Round 至少一个 commit，方便细粒度 revert。M3 完工应有约 12-15 个 commit。

---

## 八、ESLint 跨层规则的预期触发

M3 期间 routes 层会大量调用 services。**没有违规**。

潜在违规点：
- services 不能 import bootstrap / 不能用 req/res — 已设规则
- services 之间互相 import 是允许的 — 但要小心循环依赖

如果 Round D 中某个 router 不小心 import 了 repository（像 M2 Round B 那次），ESLint 会立即拦下。

---

## 九、不在本里程碑做（明确切割）

- **不抽 dispatch 域**：`buildDispatchDecision`、`selectWarehouseByRules`、`findBestWarehouse` 仍在 server.js（M4）
- **不动 risk / marketing / member / coupon / finance**（M5-M6）
- **不实现 saga orchestrator**（除非用户在 §十 明确要求）
- **不优化数据库 schema**（按"结构重构优先 DB 设计延后"原则）
- **不动 miniprogram**

---

## 十、需要你确认的点（M3 启动前）

1. **是否含 Round E（saga orchestrator）**？建议**不含**，M3 风险已经够大。Round E 延后到 M10 之后或独立 milestone。
2. **broadcastOrderUpdate 的位置**：放 `services/order/presenter.js`（与 toOrderResponse 同位）vs 独立 `utils/ws-broadcast.js`？我推荐**前者**——broadcastOrderUpdate 的存在意义就是包装 toOrderResponse，放一起更内聚。
3. **aftersale 函数 M3 临时收纳到 `services/aftersale/aftersale.service.js`**（M5 再细分 review/refund/sla），还是 M3 一步到位拆细？我推荐**临时收纳**，避免 M3 范围爆炸。
4. **Round 节奏**：5 个 Round 按计划走（A→B→C→D→F），还是合并几个减少测试节奏？我推荐**保持 5 个 Round**，因为风险高，细粒度 revert 救命。
5. **payment 双轨**：M0 拍板「保留 V2/V3 双轨」。M3 Round B 严格遵守——gateway 内按 env `WECHAT_REFUND_MODE` 自动选，对外接口不变。
6. **是否同意现在开始执行 M3**？同意我就按 Round A 步骤开始：先抽 server.js 中的 12 个 helper 到合适位置。
