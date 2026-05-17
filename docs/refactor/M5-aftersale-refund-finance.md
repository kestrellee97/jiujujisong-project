# M5 — Aftersale / Refund / Finance 域重构

> 里程碑：M5
> 范围：拆 M3 临时收纳的 `aftersale.service.js`（730 行 / 14 export）为 review/refund/sla 三子文件 + 吸收 `aftersale-sla.js`（92 行 / 4 export）+ `finance.js`（431 行）→ `services/finance/finance.service.js` + 7 个 ops/finance 路由实迁
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：~1 天（doc § 六 估 2 天；M3 prework 程度高，实际预计 ~3 小时）
> 前置：M4 收口完成（refactor/v2-layered HEAD = `ae1e948`）
> 解锁：M6（marketing/coupon/member 域）

---

## 一、M5 目的

完成 M3 推迟的 aftersale 域内部细分 + 完成 finance god-file 的标准化搬迁 + 把 ops 角度的 aftersale-refund / aftersale-sla 操作纳入域内路由文件。

**为什么 M5 比 M4 略重一些**：
- M3 临时收纳的 `aftersale.service.js` 730 行 14 export 需按 review/refund/sla 三责任拆开
- `aftersale-sla.js` 是历史遗留单文件，需吸收进 sla.service.js
- `finance.js` 是 431 行的 god-file，直接整体迁移（无内部拆分需求）
- 7 个 handler 跨 2 个 route 文件（finance.routes.js 骨架→3 个；aftersale.routes.js 既有 6→10）

---

## 二、目标目录结构（M5 完工时）

```
backend/src/services/aftersale/
├── aftersale.service.js          ← 删除（M5.2 拆成 3 个子文件）
├── review.service.js             ← 新增（ticket lifecycle: create/get/list/review/progress）
├── refund.service.js             ← 新增（refund execution + reconcile）
├── sla.service.js                ← 新增（吸收 aftersale-sla.js 4 个 export + runAfterSaleSlaSweep）
├── refund-ledger.service.js      ← 保留（M3 D.1-1 占位，aftersale ↔ finance 边界薄包装）
└── presenter.js                  ← 不动（M3 Round A）

backend/src/services/finance/
└── finance.service.js            ← 新增（直接搬自 backend/src/finance.js）

backend/src/
├── aftersale-sla.js              ← 删除（M5.2 吸收进 sla.service.js）
└── finance.js                    ← 删除（M5.1 搬到 services/finance/）
```

---

## 三、5 个子轮次切分

### M5.1 — finance.js → services/finance/finance.service.js

**Commits**：1 个
**改动文件数**：~5
**风险**：低

把 `backend/src/finance.js`（431 行 / 5 export：`recordPaymentLedger / recordRefundLedger / listFinanceLedger / getFinanceDailyReport / getFinanceMonthlyReport`）整体搬到 `services/finance/finance.service.js`，行为零变化。

**Import site 更新**（3 个）：
- `server.js`（多行 import block）→ 路径切到 `./services/finance/finance.service.js`
- `services/aftersale/refund-ledger.service.js#L16` → 路径切到 `../finance/finance.service.js`
- `services/payment/payment-ledger.service.js#L9` → 路径切到 `../finance/finance.service.js`

删除：`backend/src/finance.js`。

**M5.1 验收**：lint:layers 0 + test:all 9 全绿。

---

### M5.2 — aftersale.service 拆 3 子 + 吸收 aftersale-sla.js（最重）

**Commits**：1 个（mega commit，按 M4.3+M4.4 体例）
**改动文件数**：~9
**风险**：中（730 行拆 3 + 92 行 merge）

#### 拆分方案（按职责）

**`services/aftersale/review.service.js`** ~290 行：ticket lifecycle

| 来源 export | 来源行 |
|---|---|
| `createAfterSaleTicket` | aftersale.service L90-175 |
| `getAfterSaleTicket` | L177-179 |
| `listAfterSaleTickets` | L181-190 |
| `listAfterSaleTicketsForAnalytics` | L192-197 |
| `reviewAfterSaleTicket` | L199-243 |
| `progressAfterSaleTicket` | L245-343 |

含私有 helper：`canCreateAfterSale / toAmount / normalizeAfterSaleType / appendAfterSaleLog / now`。

**`services/aftersale/refund.service.js`** ~310 行：refund 执行 + 对账

| 来源 export | 来源行 |
|---|---|
| `requestAfterSaleRefund` | L345-386 |
| `markAfterSaleRefundCallback` | L388-434 |
| `listRefundReconcileCandidates` | L436-460 |
| `markAfterSaleRefundProbe` | L462-481 |
| `appendRefundReconcileRun` | L483-501 |
| `listRefundReconcileRuns` | L503-512 |
| `runRefundReconcileSweep` | L518-643 |

含 `now` helper + 跨 service 调 `refund-ledger.service.js`、`payment.service.js#queryWechatRefundStatus`、alerts.js。

**`services/aftersale/sla.service.js`** ~180 行：SLA 检测 + 历史

| 来源 export | 来源 |
|---|---|
| `runAfterSaleSlaSweep` | aftersale.service L645-730 |
| `shouldAlertAfterSale` | aftersale-sla.js L27 |
| `markAfterSaleAlerted` | aftersale-sla.js L42 |
| `appendAfterSaleSlaRun` | aftersale-sla.js L55 |
| `listAfterSaleSlaRuns` | aftersale-sla.js L75 |

含 `now` helper + 共享 alertState/runs map（继续走 `repositories/aftersale-sla-repository.js`）。

#### Import site 更新（4+）

- **server.js**：`import { ... } from "./services/aftersale/aftersale.service.js"` 拆成 3 个 from 子 service 的 import 块；删除 `from "./aftersale-sla.js"` 整行（symbols 已转移到 sla.service.js）
- **routes/aftersale.routes.js**：6 个 import 从 `aftersale.service.js` 改路径，分别指向 review.service 或 refund.service
- **routes/payment.routes.js**：`markAfterSaleRefundCallback` 从 `aftersale.service.js` 改指向 `refund.service.js`
- **新建 3 个 service 内部**：跨 sub-service 调用走 import（如 refund.service 不依赖 review.service；sla.service 不依赖 refund.service）

#### 删除

- `backend/src/services/aftersale/aftersale.service.js`（730 → 0）
- `backend/src/aftersale-sla.js`（92 → 0）

**M5.2 验收**：lint:layers 0 + test:all 9 全绿，重点 aftersale-progress-regression。

---

### M5.3 — 7 handlers 实迁

**Commits**：1 个
**改动文件数**：~3
**风险**：低-中

#### 3 finance handlers → routes/finance.routes.js（骨架→填）

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/finance/ledger` | GET | L2129 |
| `/api/finance/report/daily` | GET | L2155 |
| `/api/finance/report/monthly` | GET | L2165 |

依赖：`listFinanceLedger / getFinanceDailyReport / getFinanceMonthlyReport`（M5.1 后从 services/finance/finance.service.js），`requireRoles` from auth middleware。

#### 4 ops/refund + ops/aftersale handlers → routes/aftersale.routes.js（追加）

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/ops/refund/reconcile/run` | POST | L1938 |
| `/api/ops/refund/reconcile/report/daily` | GET | L1974 |
| `/api/ops/aftersale/sla/run` | POST | L2020 |
| `/api/ops/aftersale/sla/report/daily` | GET | L2045 |

依赖：`runRefundReconcileSweep / runAfterSaleSlaSweep / listRefundReconcileRuns / listAfterSaleSlaRuns / appendRefundReconcileRun`（M5.2 后从 sub-service），`requireRoles + resolveActor + appendAuditLog`。

#### server.js 清理

- 删 7 个 handler（按 plan 体例 grep 行号确认后 Python deletion）
- 删 unused import：finance 5 个 + aftersale-sla 3 个 + aftersale.service 7 个等（最终按 grep "0 use after import block" 规则定）

**M5.3 验收**：
- `grep -cE 'app\.(get|post)\(' backend/src/server.js` 比 M5.2 末 - 7
- test:all 9 全绿
- contract 验证 7 个 endpoint 字段不变

---

### M5.F — M5 收尾

**Commits**：1 个

- 新建 `docs/refactor/M5-execution-log.md`（~200 行，M3/M4 体例）
- 更新 `docs/refactor-plan.md` § 六 M5 段加 ✓ 状态块

---

## 四、风险与回滚

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **aftersale state 共享 Map 丢失** | M5.2 拆 service 后 afterSales / refundReconcileRuns 索引断 | 三子 service 都 import 同一 `order-store.js` 单例；测试用 reserve→pay→aftersale→refund 路径验证 |
| **跨 sub-service import 循环** | review/refund/sla 互相调 | 设计单向：review ← (refund + sla) ← (refund-ledger)；任何反向 import 立即 revert |
| **runRefundReconcileSweep 巨函数搬错** | 126 行函数 + 6 个 helper + 3 个 alert 调用 | 整段 copy-paste；逐行 diff 校对；refund callback flow 测试覆盖 |
| **finance 路径切错** | refund-ledger / payment-ledger 引用 finance 函数路径 | M5.1 切完先跑 npm run smoke，确认 ledger 正常入账 |
| **aftersale-sla.js 删除后 jobs/aftersale-sla.sweeper.js 失效** | 间接依赖 | sweeper 只通过 `runFn` 参数接收，不直接 import；server.js 改 import 路径即可 |

---

## 五、验收清单

- [ ] M5.1：`services/finance/finance.service.js` 存在含 5 export
- [ ] M5.1：`backend/src/finance.js` 删除
- [ ] M5.1：3 个 import site 全部切到新路径
- [ ] M5.2：3 个 sub-service 文件存在（review / refund / sla）
- [ ] M5.2：`services/aftersale/aftersale.service.js` 删除
- [ ] M5.2：`backend/src/aftersale-sla.js` 删除
- [ ] M5.2：4 个 import site（server.js + routes/{aftersale,payment} + 子 service 内部）全部切到新路径
- [ ] M5.3：3 个 finance handler 出现在 `routes/finance.routes.js`
- [ ] M5.3：4 个 ops handler 出现在 `routes/aftersale.routes.js`（追加）
- [ ] M5.3：server.js `app.METHOD` 计数比 M5.2 末 - 7
- [ ] `npm run test:all` 9 脚本全绿（重点 aftersale-progress-regression + regression refund callback flow）
- [ ] `npm run lint:layers` 0 违规
- [ ] M5.F：`docs/refactor/M5-execution-log.md` 创建
- [ ] M5.F：`docs/refactor-plan.md` M5 段加 ✓

---

## 六、不在 M5 范围（明确切割）

- **`refund-ledger.service.js` 合入 `refund.service.js`** —— 推迟，作为 aftersale ↔ finance 薄包装边界保留独立文件，便于改 finance 接口时定位
- **`payment-ledger.service.js` 合并**：D.3a-1 已 settled，M5 不动
- **`services/inventory/stock-settle.service.js` 占位深化**：M3 D.1-1 placeholder；aftersale 退款流程涉及库存回填但本轮不重写，沿用 M3 抽象
- **ops.routes.js 其他 ops handler** → M7 统一组织
- **member / coupon / marketing handlers** → M6
- **risk / permission / audit handlers** → M7

---

## 七、与 refactor-plan 偏离对照（M5 阶段已识别）

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M5 "12 条路由" | 设想 12 条 | 实际 **7 条**（3 finance + 4 ops/refund + ops/aftersale）；其他 6 条 aftersale 客户端路由 M3 D.3b 已迁完 | M5 实迁 7 条，commit message 显式标注 |
| § 六 M5 "拆 aftersale.service / refund.service / refund reconciliation" | 三分 | 实际拆 **review / refund / sla**（reconcile 函数全部归 refund 子 service） | sla 独立的理由是吸收 `aftersale-sla.js`；refund 含 reconcile 是因为 reconcile 全部是 refund 状态的子逻辑（probe/run/runs） |
| § 3.2 `aftersale-sla.js` "与 order 售后部分合并" + "拆出 SLA 检测函数到 jobs/aftersale-sla.sweeper.js" | 抽 SLA 函数到 sweeper | 实际拆 SLA 函数到 `services/aftersale/sla.service.js`；jobs/aftersale-sla.sweeper.js 已在 M1 Round 3 抽好，仅作为 scheduler 框架 | M5 沿用 M1 已有 sweeper 框架，把业务函数 sla.service 承载 |
| § 3.2 `finance.js` "直接搬迁" | 搬 | M5.1 直接搬 services/finance/finance.service.js | 无偏离 |
