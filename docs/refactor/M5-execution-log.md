# M5 执行日志

> 执行日期：2026-05-17（接 M4 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M5 内 4 commit，HEAD = `0c8f170`，M5.F 后再前进一格）
> 业务行为改动：**0**（aftersale / finance / refund 接口字段与 M4 baseline 完全一致）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：plan 估 ~1 天 → 实际约 2 小时（M3/M4 prework 程度高）

---

## 一、Commit 串

```
0c8f170  M5(roundM5.3): migrate 7 aftersale-ops + finance routes to routes/
16f18b4  M5(roundM5.2): split aftersale.service into review/refund/sla + absorb aftersale-sla.js
310a8f3  M5(roundM5.1): finance.js -> services/finance/finance.service.js
22b5ff0  docs(refactor): add M5 aftersale-refund-finance plan         ← M5 起点
```

4 个 M5 commit（plan + M5.1 + M5.2 + M5.3）。M5.F 由本次 commit 承接。

---

## 二、M5 整体战果

| 维度 | M5 之前（M4 end） | M5 之后（M5.3） | 变化 |
|---|---|---|---|
| `server.js` 行数 | 2244 | **2031** | -213（-9.5%） |
| `server.js` 中 `app.METHOD` 路由数 | 54 | **47** | -7 |
| `services/aftersale/*` 文件数 | 3 | **5** | aftersale.service 删除 + review/refund/sla 三个新建 |
| `services/finance/*` 文件数 | 0 | 1 | finance.service.js |
| `backend/src/aftersale-sla.js` | 92 行（独立 god-file） | **删除** | 吸收到 sla.service.js |
| `backend/src/finance.js` | 431 行（god-file） | **删除** | 搬到 services/finance/ |
| `routes/finance.routes.js` | 4 行骨架 | 64 行（3 handler）| 填实 |
| `routes/aftersale.routes.js` | 395 行（6 handler） | 557 行（10 handler） | 追加 4 ops handler |
| 已实迁路由数（总） | 55 | **62** | +7 |
| 跨域 placeholder service | 8 | 8 | 不变（refund-ledger / payment-ledger / inventory 保持原样）|
| ESLint 跨层违规 | 0 | **0** | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- M3 临时收纳的 730 行 14-export `aftersale.service.js` 终于按 review/refund/sla 三责任拆开
- `aftersale-sla.js` 历史遗留 god-file 吸收到 sla.service.js 后物理删除
- `finance.js` 第二大 god-file（431 行）直接搬到 services/ 标准位置后删除
- aftersale 域内 ops 路由（refund-reconcile + sla 各 2 条）进入 routes/aftersale.routes.js，路由文件成为 aftersale 域完整路由表（10 条）
- finance 域首次出现独立路由文件 routes/finance.routes.js

---

## 三、Round M5.1 — finance.js → services/finance/finance.service.js

**Commit**：`310a8f3`

`backend/src/finance.js`（431 行 / 5 export）整体搬迁到 `services/finance/finance.service.js`，零行为变化。

| 来源 export | 来源行 | 目标 |
|---|---|---|
| `recordPaymentLedger` | finance.js L177-214 | finance.service.js |
| `recordRefundLedger` | L216-258 | 同 |
| `listFinanceLedger` | L260-401 | 同 |
| `getFinanceDailyReport` | L403-413 | 同 |
| `getFinanceMonthlyReport` | L415-425 | 同 |

内部 helper `now / nextLedgerId / toAmount / toTimestamp / normalizeCurrency / buildPaymentAccountingEntries / buildRefundAccountingEntries / upsertLedgerEntry` 全部保留为模块私有。

**Repository 路径调整**：搬到新位置后内部 `./repositories/finance-repository.js` 路径改为 `../../repositories/finance-repository.js`（一层 → 两层）。

**Import site 更新（3 个）**：
- `server.js`: `./finance.js` → `./services/finance/finance.service.js`
- `services/aftersale/refund-ledger.service.js`: `../../finance.js` → `../finance/finance.service.js`
- `services/payment/payment-ledger.service.js`: `../../finance.js` → `../finance/finance.service.js`

删除：`backend/src/finance.js`（431 行 → 0）。

---

## 四、Round M5.2 — aftersale.service 拆三子 + 吸收 aftersale-sla.js（最重）

**Commit**：`16f18b4`（mega commit，9 文件改动）

按 plan §三 M5.2 把 730 行 14-export 的 `aftersale.service.js` 拆成 3 个职责清晰的子 service，同时吸收 92 行的 `aftersale-sla.js`。

### review.service.js — ticket lifecycle（301 行 / 6 export）

| 来源 export | 行数 |
|---|---|
| `createAfterSaleTicket` | 86 |
| `getAfterSaleTicket` | 3 |
| `listAfterSaleTickets` | 10 |
| `listAfterSaleTicketsForAnalytics` | 6 |
| `reviewAfterSaleTicket` | 45 |
| `progressAfterSaleTicket` | 99 |

含全部 5 个私有 helper（now / canCreateAfterSale / toAmount / normalizeAfterSaleType / appendAfterSaleLog）。

跨 service 依赖：`getOrder`（order.service）、`validateOrderExists`（state-machine.service）。

### refund.service.js — refund 执行 + 对账（339 行 / 7 export）

| 来源 export | 行数 |
|---|---|
| `requestAfterSaleRefund` | 42 |
| `markAfterSaleRefundCallback` | 47 |
| `listRefundReconcileCandidates` | 25 |
| `markAfterSaleRefundProbe` | 20 |
| `appendRefundReconcileRun` | 19 |
| `listRefundReconcileRuns` | 10 |
| `runRefundReconcileSweep` | 126 |

跨 service 依赖：payment.service（getWechatRefundMode + queryWechatRefundStatus）、refund-ledger.service、alerts.js（refund reconcile 告警）、logger.js。

### sla.service.js — SLA 检测（197 行 / 5 export）

| 来源 export | 来源 | 行数 |
|---|---|---|
| `runAfterSaleSlaSweep` | aftersale.service L645-730 | 86 |
| `shouldAlertAfterSale` | aftersale-sla.js L27 | 16 |
| `markAfterSaleAlerted` | aftersale-sla.js L42 | 13 |
| `appendAfterSaleSlaRun` | aftersale-sla.js L55 | 20 |
| `listAfterSaleSlaRuns` | aftersale-sla.js L75 | 10 |

backed by `createAfterSaleSlaRepository`（仓库层 M1 Round 2 已建好；从 aftersale-sla.js 继承的 alertState + runs map）。

跨 service 依赖：review.service（`listAfterSaleTickets`，sla → review 同向）、alerts.js、config/constants.js。

### 依赖图（M5.2 内验证单向）

```
review (no aftersale-internal deps)
refund (no aftersale-internal deps, forward to payment/refund-ledger)
sla    → review (listAfterSaleTickets)
```

Pre-写代码用 grep 验证：`refund` 函数 0 调 `review` 函数；`review` 函数 0 调 `refund` / `sla` 函数；`sla` 调 1 个 review 函数。

### Import site 更新（3 个文件）

- **server.js**：删除 `aftersale.service.js` 整个 import 块（7 names）+ `aftersale-sla.js` 整个 import 块（4 names）；新增 3 个 import 块（每个子 service 一个）
- **routes/aftersale.routes.js**：6-name import 拆成 review（5 names）+ refund（1 name = `requestAfterSaleRefund`）
- **routes/payment.routes.js**：`markAfterSaleRefundCallback` 路径从 `aftersale.service.js` → `refund.service.js`

### 删除

- `backend/src/services/aftersale/aftersale.service.js`（730 行 → 0）
- `backend/src/aftersale-sla.js`（92 行 → 0）

---

## 五、Round M5.3 — 7 aftersale-ops + finance 路由实迁

**Commit**：`0c8f170`

按 plan §三 M5.3 合并 1 个 commit。

### 3 finance 路由 → routes/finance.routes.js（骨架→填实）

| 路径 | 方法 | server.js 旧行 |
|---|---|---|
| `/api/finance/ledger` | GET | L2129-2153 |
| `/api/finance/report/daily` | GET | L2155-2163 |
| `/api/finance/report/monthly` | GET | L2165-2173 |

`routes/finance.routes.js` 4 行骨架 → 64 行（imports + 3 handler）。

### 4 ops 路由追加 routes/aftersale.routes.js（6 → 10 条）

| 路径 | 方法 | server.js 旧行 |
|---|---|---|
| `/api/ops/refund/reconcile/run` | POST | L1938-1972 |
| `/api/ops/refund/reconcile/report/daily` | GET | L1974-2018 |
| `/api/ops/aftersale/sla/run` | POST | L2020-2043 |
| `/api/ops/aftersale/sla/report/daily` | GET | L2045-2087 |

文件头注释更新："D.3b 实迁 6 + M5.3 追加 4 = 10 条 aftersale-domain 路由"。

**域内聚选择**：4 个 ops 路由没去 `routes/ops.routes.js`（M7 territory），落在 `routes/aftersale.routes.js`。理由：路径 `/api/ops/refund/reconcile/*` 与 `/api/ops/aftersale/sla/*` 都是 ops 视角的 aftersale 子操作，与 customer aftersale 路由共享 service 调用与 audit log 模式，单文件域内聚胜过按 actor 类型分文件。`routes/ops.routes.js` 留 M7 装 dashboard + 跨域 ops handler。

### server.js 清理（2244 → 2031）

- **2 contiguous handler block 删除**：
  - L1938-2088：H1-H4 + trailing blank（151 行）
  - L2129-2174：H5-H7 + trailing blank（46 行）
  - 中间 L2089-2128 是 ops/metrics 和 ops/audit/logs handler，未触
- **16 unused import 行删除**：
  - 2 个整 import 块（payment.service `getWechatRefundMode`-only + finance.service 3 members 全部 unused）
  - 4 refund.service members（保留 `runRefundReconcileSweep` —— sweeper hookup at L2026）
  - 4 sla.service members（保留 `runAfterSaleSlaSweep` —— sweeper hookup at L2036）

---

## 六、规划 vs 现实的偏差

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M5 "12 条路由" | 设想 12 条 | 实际 **7 条**（其他 6 条 aftersale 客户端 + ops 路由 M3 D.3b 已迁完） | M5 plan §七 #1 已提前标注；M5.3 commit message 显式标 |
| § 六 M5 "aftersale.service / refund.service / refund reconciliation" 三分 | 设想 review/refund/reconcile 三分 | **review/refund/sla** —— reconcile 函数全部归 refund 子文件（reconcile 本质是 refund 的探测/重试子逻辑）；sla 独立是为吸收 `aftersale-sla.js` 历史遗留单文件 | M5 plan §七 #2 已提前标注 |
| § 3.2 `aftersale-sla.js` "拆出 SLA 检测函数到 `jobs/aftersale-sla.sweeper.js`" | SLA 检测进 sweeper | **SLA 检测进 `services/aftersale/sla.service.js`**；jobs/aftersale-sla.sweeper.js 仅作 scheduler 框架（M1 Round 3 已建好，只接 runFn 参数） | M5 plan §七 #3 已提前标注 |
| § 3.2 `finance.js` "直接搬迁" | 搬 | M5.1 直接搬 services/finance/finance.service.js | 无偏离 |
| § 七 M5 plan 内未提 | refund-ledger.service.js 合入 refund.service.js 与否 | **保留独立**（49 行单 export，aftersale ↔ finance 边界薄包装） | M5 plan §六 显式标 |
| § 七 M5 plan 内未提 | 4 ops 路由放 ops.routes.js 还是 aftersale.routes.js | **aftersale.routes.js**（域内聚） | M5.3 commit message 标 |
| § 七 M5 plan 内未提 | sla.service.js → review.service.js 依赖 | `runAfterSaleSlaSweep` 调 `listAfterSaleTickets` —— grep 验证后 sla.service.js 加 import；单向 forward 不构成反层 | M5.2 commit + 本 log § 四"依赖图"节标 |

---

## 七、跨域 placeholder service 现状（M3 留下，M5 部分整合）

M3 留的 8 个跨域 placeholder 在 M5 期间：

| Placeholder | M5 是否动 | 状态 |
|---|---|---|
| `services/dispatch/capacity.service.js` | 不动 | M4 已半深化（warehouse.service 调它） |
| `services/risk/order-risk.service.js` | 不动 | 等 M7 |
| `services/marketing/pricing.service.js` | 不动 | 等 M6 |
| `services/inventory/stock-settle.service.js` | 不动 | 等 M6+（aftersale 退款流程涉及库存回填但 stock-settle 已经足够清晰）|
| `services/aftersale/refund-ledger.service.js` | **半深化** | M5.1 路径切到 services/finance/；占位本身保持独立（边界薄包装价值） |
| `services/aftersale/aftersale.service.js` | **完全替换** | M5.2 拆成 review/refund/sla 三子文件后**物理删除** |
| `services/coupon/exclusive-grant.service.js` | 不动 | 等 M6 |
| `services/payment/payment-ledger.service.js` | **半深化** | M5.1 路径切到 services/finance/；占位本身保持独立 |

---

## 八、残留与下一步

### 留 server.js 的代码（M5 不在范围内）

- ops handlers 剩余（约 9 条，dashboard + config-center + metrics + audit）→ M7
- marketing handlers → M6
- member / coupon handlers → M6
- risk / permission handlers → M7
- audit handlers（部分）→ M7
- runOpsMonitorSweep 留 server.js → M7
- 业务实体配置（cart-service / coupon / member 等 god-file imports）→ M6 各自迁

### 验收清单核对（plan §五）

| 项 | 状态 |
|---|---|
| M5.1：`services/finance/finance.service.js` 存在含 5 export | ✅ |
| M5.1：`backend/src/finance.js` 删除 | ✅ |
| M5.1：3 个 import site 全部切到新路径 | ✅ |
| M5.2：3 个 sub-service 文件存在（review / refund / sla） | ✅ |
| M5.2：`services/aftersale/aftersale.service.js` 删除 | ✅ |
| M5.2：`backend/src/aftersale-sla.js` 删除 | ✅ |
| M5.2：4 个 import site 全部切到新路径 | ✅ |
| M5.3：3 个 finance handler 出现在 `routes/finance.routes.js` | ✅ |
| M5.3：4 个 ops handler 出现在 `routes/aftersale.routes.js`（追加） | ✅ |
| M5.3：server.js `app.METHOD` 计数 - 7 | ✅（54 → 47） |
| `npm run test:all` 9 脚本全绿（aftersale-progress-regression + refund callback flow） | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |
| M5.F：`docs/refactor/M5-execution-log.md` 创建 | ✅（本文件） |
| M5.F：`docs/refactor-plan.md` M5 段加 ✓ | ✅（M5.F commit） |

---

## 九、下一步：M6 — Marketing / Coupon / Member 域重构

按 `docs/refactor-plan.md` § 六 M6：

**范围**：
- `marketing.js`（832 行）拆 4 个 sub-service：full-reduction / ab-experiment / channel-attribution / new-user-gift
- `coupon.js`（421 行）→ `services/marketing/coupon.service.js`（直接搬）
- `member.js`（311 行）→ `services/member/member.service.js`（直接搬）
- routes/marketing + routes/coupon + routes/member 实迁

**M3-M5 留的 placeholder 在 M6 深化**：
- `services/marketing/pricing.service.js`（M3 Round C.2 placeholder）→ 与 marketing 4 子 service 整合
- `services/coupon/exclusive-grant.service.js`（M3 Round D.3a-1 placeholder）→ 与 coupon.service 整合

**预期 M6 后**：server.js 从 2031 → 约 1500-1700 行；marketing / coupon / member 三个域全部从 god-file 搬到 services/。

M6 规划文档（M0-M5 体例）将在 M5 收口后用户确认后产出（`docs/refactor/M6-marketing-coupon-member.md`）。
