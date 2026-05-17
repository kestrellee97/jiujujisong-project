# M4 执行日志

> 执行日期：2026-05-17（接 M3 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M4 内 4 commit，HEAD = `271de11`，M4.F 后再前进一格）
> 业务行为改动：**0**（13 条路由响应字段与 M3 baseline 完全一致）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：plan 估 ~1 天 → 实际约 2 小时（M3 prework cover 程度高于预期）

---

## 一、Commit 串

```
271de11  M4(roundM4.3+M4.4): migrate 13 dispatch/shop/address routes to routes/
2dc70e8  M4(roundM4.1):      build services/warehouse/warehouse.service.js + delete findBestWarehouse
4facf07  docs(refactor):     add M4 dispatch-warehouse plan          ← M4 起点
```

3 个 M4 commit（plan 1 + M4.1 + M4.3+M4.4 合并）。M4.2 跳过（plan §三规划即为可选），M4.F 由本次 commit 承接。

---

## 二、M4 整体战果

| 维度 | M4 之前（M3 end） | M4 之后（M4.3+M4.4） | 变化 |
|---|---|---|---|
| `server.js` 行数 | 2585 | **2244** | -341（-13%） |
| `server.js` 中 `app.METHOD` 路由数 | 67 | **54** | -13 |
| `services/warehouse/*` 文件数 | 0 | 1 | 新增 `warehouse.service.js`（60 行） |
| `routes/dispatch.routes.js` | 4 行骨架 | **285 行** | 11 handler 填实 |
| `routes/shop.routes.js` | 60 行（3 handler） | 87 行（4 handler） | +/api/shop/home |
| `routes/address.routes.js` | 71 行（5 handler） | 83 行（6 handler） | +/api/address/check |
| 已实迁路由数（总） | 42 | **55** | +13 |
| 跨域 placeholder service | 8 | 8 | 不变（M4 不深化 placeholder，沿用 M3 抽象）|
| ESLint 跨层违规 | 0 | **0** | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- M2 留下的 2 条 dispatch-blocked 路由（`/api/shop/home`、`/api/address/check`）全部清掉
- dispatch 域 11 路由首次出现在 `routes/dispatch.routes.js`
- warehouse 域首次抽出（独立 service 文件，跨 service 调 capacity 而非反层）

---

## 三、Round M4.1 — warehouse.service 抽出 + 死代码清理

**Commit**：`2dc70e8`

新建 `services/warehouse/warehouse.service.js`（60 行），把 server.js 中 `buildDispatchDecision` 整体搬入。

| Helper | 来源 | 目标 | 备注 |
|---|---|---|---|
| `buildDispatchDecision` | server.js L707-744 | `services/warehouse/warehouse.service.js`（export） | 39 行函数逐字搬，零行为变化 |
| `findBestWarehouse` | server.js L685-688 | 删除 | 死代码（0 caller，仅 3 行 wrapper），同 commit 清掉 |

**依赖打通**：warehouse.service 调 `selectWarehouseByRules / getWarehouseCapacityStatus / calcAdjustedEta`（capacity.service，M3 Round C.2 已抽好）、`estimateDeliveryFee`（lbs.js）、`MAX_DELIVERY_DISTANCE_KM`（config/constants.js，M1 Round 1 已抽好）。**warehouse → dispatch.capacity 是同向 service-to-service import**，不构成反层。

**server.js delta**：2585 → 2540（-45 行）；3 个 handler（`/api/dispatch/match` / `/api/shop/home` / `/api/address/check`）保持原 handler 体不变，调用变成 import-resolved。

---

## 四、Round M4.2 — dispatch.service 编排层（跳过）

Plan §三 M4.2 标"可选，默认跳过；M4.3 实测后回看"。M4.3 实迁完 11 handler 之后回看：

- 11 handler 中每个都是 **route → 1-2 个 service** 的 clean composition
- 没有出现 "3+ service 跨域编排" 重复模式（cf. D.4 时 `handleWechatPaymentCallback` 那种 6+ 服务编排）
- handler 内调用：accept/reassign 各调 capacity.ensureRiderCapacityAvailable + fulfillment.acceptDispatch/reassignDispatch + presenter.broadcastOrderUpdate/toOrderResponse；stage 多调一个 fulfillment.issueMemberRewardForCompletedOrder。**所有调用都是 service-level 已成熟 API，无需中间编排层**

**结论**：`services/dispatch/dispatch.service.js` 不建。`services/dispatch/capacity.service.js` 单文件 219 行继续承担 dispatch 域全部业务（capacity + rider 池 + warehouse 选择规则）。M5+ 如果 dispatch 需求增加再回看是否拆分。

---

## 五、Round M4.3 + M4.4 合并 — 13 路由实迁

**Commit**：`271de11`

按 plan 用户指示，M4.3（11 dispatch）与 M4.4（2 M2-leftover）合并 1 commit。

### 11 dispatch 路由 → routes/dispatch.routes.js

按 server.js 出现顺序：

| 路径 | 方法 | server.js 旧行 | 行数 |
|---|---|---|---|
| `/api/dispatch/capacity/status` | GET | 1651-1672 | 22 |
| `/api/dispatch/match` | POST | 1674-1682 | 9 |
| `/api/riders` | GET | 2263-2273 | 11 |
| `/api/dispatch/riders/workload` | GET | 2275-2283 | 9 |
| `/api/dispatch/board` | GET | 2285-2301 | 17 |
| `/api/dispatch/accept` | POST | 2303-2332 | 30 |
| `/api/dispatch/reassign` | POST | 2334-2364 | 31 |
| `/api/dispatch/timeout/reassign/run` | POST | 2366-2402 | 37 |
| `/api/dispatch/stage` | POST | 2404-2432 | 29 |
| `/api/dispatch/rider/location` | POST | 2434-2452 | 19 |
| `/api/dispatch/track/:orderId` | GET | 2454-2469 | 16 |

handler 体全部逐字搬到 `routes/dispatch.routes.js`（4 行骨架 → 285 行）。无新增 helper 或 module-local state（不像 D.3b 的 `inFlightRefundRequests` 或 D.4 的 4 parse/header + 2 composer）。

### 2 个 M2-leftover 路由

| 路径 | 方法 | server.js 旧行 | 目标 |
|---|---|---|---|
| `/api/shop/home` | GET | 1684-1704 | `routes/shop.routes.js`（追加，3 → 4 条） |
| `/api/address/check` | POST | 1709-1717 | `routes/address.routes.js`（追加，5 → 6 条） |

两者都依赖 `buildDispatchDecision`，M4.1 抽到 warehouse.service 后即可正常 import。文件头注释更新："M2 Round B/C 实迁了 3/5 条，M4.4 补上最后 1 条"。

### server.js 清理

- **2 个 contiguous block 删除**：L1651-1721（H1-H4 + stale leftover comments）+ L2263-2470（H5-H13 + trailing blank）
- **17 个 unused import 行删除**：含 `parseLatLng / buildDispatchDecision / buildShopHome / acceptDispatch / issueMemberRewardForCompletedOrder / reassignDispatch / updateDeliveryStage / updateRiderLocation / getOrder / listOrders / ensureRiderCapacityAvailable / getWarehouseCapacityStatus / listRiderWorkloads / riders / broadcastOrderUpdate / toOrderResponse` + 2 个 orphaned 注释
- **保留 imports**：`runDispatchTimeoutReassignSweep`（L2230 sweeper hookup）、`DISPATCH_WAITING_TIMEOUT_MINUTES`（L928 + L2231 ops handler）、`warehouses`（L491 某 ops handler）、`pickRiderForTimeoutDispatch`（M5+ 待用）

server.js: 2540 → 2244（-296）。

---

## 六、规划 vs 现实的偏差（M4 阶段已识别 + 新增）

延续 M3 doc 偏离列表，M4 新增 / 确认：

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 三 M4.1 风险 | 标"低" + 提到 `MAX_DELIVERY_DISTANCE_KM` 需查 | Step 0 查到已在 `config/constants.js`（M1 Round 1 已抽）→ 零风险 | 已 amend plan commit `4facf07`，§ 五验收清单加 "app.METHOD 计数对照 (-13)" 一项 |
| § 三 M4.2 编排层 | 可选，待 M4.3 后回看 | M4.3 后回看：handler 编排不重复，**不建**`services/dispatch/dispatch.service.js` | 本 log § 四 显式记录 |
| § 三 M4.3 估时 | ~3-4 小时 | 实际约 1 小时（含 13 handler precise 行号 + Python deletion + import 清理）| M3 prework 程度高于 plan 预期 |
| § 七 偏离 #1（已在 plan 中标） | doc § 六 "落实 §3.3 #3 c-end-shop 选址迁出" | 选址 logic 早已在 M3 Round C.2 抽到 capacity.service | M4.1 只做"正名"到 warehouse.service |
| § 七 偏离 #2（已在 plan 中标） | doc § 六 "接口路径与「接口设计文档(1).md」逐字段对账" | M4 不做（属 M10 范围） | 保留与现有 baseline 一致即可 |
| **新增** | plan §三 M4.1 "切 3 handler 的 import 路径" | 实际上 M4.1 commit 已经把 import 切好；M4.3+M4.4 删 handler 时这些 import 自然成为 unused 一并清理 | 流程上更顺，没冲突 |
| **新增** | plan 未提的 `findBestWarehouse` 死代码删除 | M4.1 同 commit 顺手清掉（3 行函数，0 caller） | commit message 显式标 |

---

## 七、跨域 placeholder service 现状（M3 留下，M4 未深化）

M4 不动 placeholder（plan §六 已明示），M3 留下的 8 个 placeholder 状态原样保持：

| Placeholder | M4 是否深化 | 等待里程碑 |
|---|---|---|
| `services/dispatch/capacity.service.js` | **半深化**（M4.1 通过 warehouse.service 间接调它，但 capacity 本身没改动） | 后续 M5+ 如真需要再细分 capacity / rider-pool / warehouse-selection |
| `services/risk/order-risk.service.js` | 不深化 | M7 |
| `services/marketing/pricing.service.js` | 不深化 | M6 |
| `services/inventory/stock-settle.service.js` | 不深化 | M5+ |
| `services/aftersale/refund-ledger.service.js` | 不深化 | M5 |
| `services/aftersale/aftersale.service.js`（临时收纳） | 不深化 | M5 |
| `services/coupon/exclusive-grant.service.js` | 不深化 | M6 |
| `services/payment/payment-ledger.service.js` | 不深化 | M5 / M6 |

---

## 八、残留与下一步

### 留 server.js 的代码（M4 不在范围内）

- ops handlers（~11 条）→ M7
- finance handlers → M5
- marketing handlers → M6
- member / coupon handlers → M6
- risk / permission / audit handlers → M7
- ops sweeper：`runOpsMonitorSweep` 留 server.js → M7
- 业务实体配置（`ORDER_STATE_MACHINE_DEFAULT` 等已抽，`warehouses` 仍在 data.js 被 server.js 直接引用）→ 长期保留 data.js 风格

### 验收清单核对（plan §五）

| 项 | 状态 |
|---|---|
| M4.1：`services/warehouse/warehouse.service.js` 存在含 `buildDispatchDecision` | ✅ |
| M4.1：`server.js` 删除 `findBestWarehouse` 死代码 | ✅ |
| M4.1：3 个 handler import 切到 warehouse.service.js | ✅（M4.1 commit；M4.3+M4.4 中 3 个 handler 已搬出，import 一并清理） |
| M4.3：11 dispatch 路由全部从 server.js 消失，出现在 `routes/dispatch.routes.js` | ✅ |
| M4.4：`/api/shop/home` 出现在 `routes/shop.routes.js`，`/api/address/check` 出现在 `routes/address.routes.js` | ✅ |
| M4.3+4：server.js 中相关 `app.get/post` 全部为 0 条 | ✅（grep 验证） |
| M4.3+4：`grep -cE 'app\.(get\|post)\(' backend/src/server.js` 比 M4.1 结束时减少 13 | ✅（67 → 54）|
| `npm run test:all` 9 脚本全绿 | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |
| `npm run contract` + `contract:c-end` 响应字段与 M3 baseline 完全一致 | ✅ |
| M4.F：`docs/refactor/M4-execution-log.md` 创建 | ✅（本文件） |
| M4.F：`docs/refactor-plan.md` M4 段状态块加 ✓ | ✅（M4.F commit） |

---

## 九、下一步：M5 — Aftersale / Refund / Finance 域重构

按 `docs/refactor-plan.md` § 六 M5：

**范围**：
- `aftersale-sla.js` + 售后/退款相关 12 条路由
- 拆 aftersale.service 为 review/refund/sla 三个子 service（M3 临时收纳的 12 个函数细分）
- finance handlers 实迁到 `routes/finance.routes.js`

**M3/M4 留下的 placeholder 在 M5 深化**：
- `services/aftersale/aftersale.service.js`（M3 Round C.5 临时收纳，~280 行 + 2 sweeper）→ 拆 review/refund/sla 三个子 service
- `services/aftersale/refund-ledger.service.js`（M3 D.1-1 占位）→ 与 finance 整合
- `services/payment/payment-ledger.service.js`（M3 D.3a-1 占位）→ 与 finance 整合
- `services/inventory/stock-settle.service.js`（M3 D.1-1 占位）→ 在 M5 决定是否细化（aftersale 退款流程涉及库存回填）

**预期 M5 后**：server.js 从 2244 → 约 1900 行；aftersale.service.js 从单文件 → 3 子 service。

M5 规划文档（M0/M1/M2/M3/M4 体例）将在 M4 收口后用户确认后产出（`docs/refactor/M5-aftersale-refund-finance.md`）。
