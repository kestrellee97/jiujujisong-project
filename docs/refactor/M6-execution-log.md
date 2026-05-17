# M6 执行日志

> 执行日期：2026-05-17（接 M5 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M6 内 4 commit，HEAD = `7fa38b5`，M6.F 后再前进一格）
> 业务行为改动：**0**（marketing / coupon / member 17 条路由响应字段与 M5 baseline 完全一致）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：plan 估 ~1 天 → 实际约 3 小时

---

## 一、Commit 串

```
7fa38b5  M6(roundM6.3): migrate 17 marketing/coupon/member routes to routes/
9b3688b  M6(roundM6.2): coupon.js + member.js → services/{coupon,member}/ (merged)
d5e7347  M6(roundM6.1): split marketing.js into 4 sub-services + marketing-store singleton
2da0bee  docs(refactor): add M6 marketing-coupon-member plan          ← M6 起点
```

4 个 M6 commit（plan + M6.1 + M6.2 + M6.3）。M6.F 由本次 commit 承接。

---

## 二、M6 整体战果

| 维度 | M6 之前（M5 end） | M6 之后（M6.3） | 变化 |
|---|---|---|---|
| `server.js` 行数 | 2031 | **1570** | -461（-22.7%） |
| `server.js` 中 `app.METHOD` 路由数 | 47 | **30** | -17 |
| `services/marketing/*` 文件数 | 1（pricing.service 占位） | **6** | +5（marketing-store + 4 sub-service）|
| `services/coupon/*` 文件数 | 1（exclusive-grant 占位） | **2** | +1（coupon.service）|
| `services/member/*` 文件数 | 0 | **1** | 新增 member.service |
| `backend/src/marketing.js` | 832 行 god-file | **删除** | -832 |
| `backend/src/coupon.js` | 421 行 god-file | **删除** | -421 |
| `backend/src/member.js` | 311 行 god-file | **删除** | -311 |
| `routes/marketing.routes.js` | 4 行骨架 | 305 行（10 handler） | 填实 |
| `routes/coupon.routes.js` | 4 行骨架 | 74 行（2 handler） | 填实 |
| `routes/member.routes.js` | 4 行骨架 | 144 行（5 handler） | 填实 |
| 已实迁路由数（总） | 62 | **79** | +17 |
| 跨域 placeholder service | 8 | 8 | 不变（pricing / exclusive-grant 保持独立）|
| ESLint 跨层违规 | 0 | **0** | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- marketing 域首次完成 4 路 sub-service 拆分（full-reduction / ab-experiment / channel-attribution / new-user-gift）
- 引入 `services/marketing/marketing-store.js` 单例 mirror `services/order/order-store.js`，4 sub-service 共享 11 个 in-memory maps
- 三个 god-file 物理删除（marketing 832 + coupon 421 + member 311 = 1564 行）
- 17 条路由全部从 server.js 迁出到 routes/{marketing, coupon, member}.routes.js

---

## 三、Round M6.1 — marketing.js 拆 4 子 service + marketing-store 单例

**Commit**：`d5e7347`

按 plan §三 M6.1 把 832 行 15-export 的 `marketing.js` 按 4 个子领域拆开，引入共享 store 单例。

### marketing-store.js（53 行，单例）

| 角色 | 内容 |
|---|---|
| 调 | `createMarketingRepository()` 一次性（mirror services/order/order-store.js）|
| 导出 | 11 个 maps（fullReductionRules / abExperiments / abAssignments / abExperimentStats / abExposureEventIndex / abConversionEventIndex / channelStats / channelEventIndex / newUserGiftConfigMap / newUserGiftClaims） + `schedulePersist` |
| beforeExit hook | 清 persistTimer + 最终 flush |

### full-reduction.service.js（175 行 / 3 export）

| Export | 来源行 |
|---|---|
| `upsertFullReductionRule` | marketing.js L82-134 |
| `listFullReductionRules` | L136-148 |
| `resolveBestFullReductionRule` | L150-197 |

State：fullReductionRules。私有 helper：common (`now/normalizeCode/toAmount/toBoolean/toTs`) + `toRuleView`。

### ab-experiment.service.js（480 行 / 7 export）

7 个 export，跨 5 个 map（abExperiments / abAssignments / abExperimentStats / abExposureEventIndex / abConversionEventIndex）。
私有 helper：common + `normalizeVariants / hashString / selectVariant / dayKey / getOrCreateAbStats / parseDayRange`。

### channel-attribution.service.js（187 行 / 2 export）

| Export | 来源行 |
|---|---|
| `recordChannelEvent` | L549-611 |
| `getChannelReport` | L687-729 |

State：channelStats / channelEventIndex。
私有 helper：common + `dayKey / parseDayRange` —— 跟 ab-experiment **duplicated**（小、纯、stateless，不抽 utils）。

### new-user-gift.service.js（147 行 / 3 export）

| Export | 来源行 |
|---|---|
| `getNewUserGiftConfig` | L742-748 |
| `updateNewUserGiftConfig` | L750-777 |
| `claimNewUserGift` | L779-824 |

State：newUserGiftConfigMap / newUserGiftClaims。
私有：DEFAULT_NEW_USER_GIFT_CONFIG const + common helpers。

### Import site 更新（5 个文件）

| 文件 | 旧 | 新 |
|---|---|---|
| `services/marketing/pricing.service.js` | `../../marketing.js` (1 name) | `./full-reduction.service.js` |
| `services/payment/payment-ledger.service.js` | `../../marketing.js` (2 names) | `../marketing/ab-experiment.service.js` + `../marketing/channel-attribution.service.js` |
| `services/order/order.service.js` | `../../marketing.js` (1 name) | `../marketing/channel-attribution.service.js` |
| `server.js` | `./marketing.js` (11 names) | 拆 4 子 service import |
| `routes/health.routes.js` | `../marketing.js` (1 name) | `../services/marketing/new-user-gift.service.js` |

删除：`backend/src/marketing.js`。

### 依赖图（M6.1 验证单向）

```
marketing-store (无依赖)
↓
full-reduction / ab-experiment / channel-attribution / new-user-gift
↓ （跨域 callers）
pricing.service / order.service / payment-ledger.service / health.routes / server.js
```

无 sub-service 之间互相调用。**严格单向**。

---

## 四、Round M6.2 — coupon.js + member.js 直搬合并

**Commit**：`9b3688b`

按 plan §三 M6.2 把 coupon.js + member.js 直接搬到 services/，**合并 1 个 commit**（两者都是简单直搬，无内部拆分）。

### coupon.js (421 行 / 7 export) → services/coupon/coupon.service.js

7 export 整体搬迁：`listCoupons / upsertCoupon / quoteCouponDiscount / claimCouponForUser / listUserCoupons / consumeCouponForOrder / releaseCouponForOrder`。

Repository import 路径调整：`./repositories/` → `../../repositories/`。

### member.js (311 行 / 6 export) → services/member/member.service.js

6 export 整体搬迁：`getMemberProfile / getMemberBenefitsSnapshot / getMemberDispatchPriority / listMemberPointsLedger / adjustMemberPoints / recordMemberOrderCompletion`。

Repository import 路径调整。

### Import site 更新（7 个）

| 文件 | 旧 → 新 |
|---|---|
| `services/coupon/exclusive-grant.service.js` | `../../coupon.js` → `./coupon.service.js` |
| `services/order/order.service.js` | `../../coupon.js` → `../coupon/coupon.service.js` + `../../member.js` → `../member/member.service.js` |
| `services/order/fulfillment.service.js` | `../../member.js` → `../member/member.service.js` |
| `services/inventory/stock-settle.service.js` | `../../coupon.js` → `../coupon/coupon.service.js` |
| `server.js` | `./coupon.js` + `./member.js` 两个 import block 路径切换 |

删除：`backend/src/coupon.js` + `backend/src/member.js`（732 行合计）。

---

## 五、Round M6.3 — 17 handlers 实迁

**Commit**：`7fa38b5`

按 plan §三 M6.3 合并 1 个 commit。3 个 route 文件骨架→填实。

### 10 marketing → routes/marketing.routes.js（4 行骨架 → 305 行）

`/api/marketing/full-reduction/rules` + `/api/ops/marketing/full-reduction/upsert` + `/api/ops/marketing/ab/{experiments,upsert,report}` + `/api/marketing/ab/assign` + `/api/ops/marketing/channel/report` + `/api/marketing/new-user/gift/{config,claim}` + `/api/ops/marketing/new-user/gift/config`。

跨域依赖（marketing.routes.js 顶部 import）：
- middlewares: auth (`resolveActor`, `requireRoles`)
- audit.js: `appendAuditLog`
- 4 marketing sub-services 全部
- `services/coupon/coupon.service.js`: `claimCouponForUser`, `upsertCoupon` （new-user-gift/claim 副作用）
- `services/member/member.service.js`: `adjustMemberPoints` （new-user-gift/claim 副作用）
- `services/order/order.service.js`: `countOrdersByCustomer` （eligibility check）

### 2 coupon → routes/coupon.routes.js（4 → 74 行）

`/api/ops/coupons` + `/api/ops/coupons/upsert`。imports: auth + audit + coupon.service。

### 5 member → routes/member.routes.js（4 → 144 行）

`/api/member/profile` + `/api/member/benefits` + `/api/member/coupon/claim` + `/api/member/coupons` + `/api/ops/member/points/adjust`。

跨域：member.service + coupon.service + exclusive-grant.service（points/adjust 自动发等级券）+ audit。

### server.js 清理（2035 → 1570，-465）

- **1 个 contiguous handler block 删除**：L1008-1449（17 handler + 16 个 separator blank，总 442 行）
- **23 个 unused import 行删除**：
  - coupon.service 整 import block 8 行（含 quoteCouponDiscount + releaseCouponForOrder 这俩已经在 M3 D.3a-2 / M3 Round C.1 阶段从 server.js 路径上不再调用，但 import 残留至 M6）
  - member.service 整 import block 6 行
  - 2 个 full-reduction member（保留 `listFullReductionRules` —— L869 `/api/ops/config-center` 用，M7 territory）
  - 3 个 ab-experiment member（保留 `listAbExperiments` —— L870 同上）
  - 1 个 channel-attribution standalone import line
  - 1 个 new-user-gift member（保留 `getNewUserGiftConfig` L893 + `updateNewUserGiftConfig` L943 —— ops/config-center 内嵌使用，M7）
  - `countOrdersByCustomer` from order.service block
  - `grantExclusiveCouponsForUser` standalone line

---

## 六、规划 vs 现实的偏差

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M6 "marketing.js 拆 4 个 service" | 4 子 | 实际 4 子 **+ marketing-store.js 单例** —— plan 未提共享 state 方案 | M6 plan §七 #1 已提前标注；M6.1 commit message 显式标 marketing-store 引入理由 |
| § 3.2 coupon.js → `services/marketing/coupon.service.js` | 跨域归类 | **实际放 `services/coupon/coupon.service.js`** —— services/coupon/ 已存在 | M6 plan §七 #2 提前标；M6.2 commit message 标 |
| § 3.2 member.js "直接搬迁" | 搬 | 无偏离 | — |
| § 六 M6 估时 1.5 天 | 1.5 天 | 实际 ~3 小时 | M3-M5 prework cover 程度高于预期 |
| § 3.2 marketing.js "拆 4 个 service" 但没指共享 state | 单文件 | M6.1 mirror order-store.js 体例引入 marketing-store.js singleton | 共享 state 必需；commit message 记录设计理由 |
| § 七 M6 plan 内未提 | ab-experiment 子拆分 | 不拆（~370 行 + 7 export 单文件合理） | M6 plan §六明确标"不在 M6 范围" |
| § 七 M6 plan 内未提 | member 子拆分 | 不拆（~311 行 + 6 export 单文件合理） | M6 plan §六明确标 |
| § 七 M6 plan 内未提 | dayKey / parseDayRange 在 ab + channel 两子 service 各自 duplicate | 不抽 utils（小、纯、stateless） | M6 execution log § 三显式标 |

---

## 七、跨域 placeholder service 现状（M3 留下，M6 部分整合）

| Placeholder | M6 是否动 | 状态 |
|---|---|---|
| `services/dispatch/capacity.service.js` | 不动 | M4 已半深化 |
| `services/risk/order-risk.service.js` | 不动 | M7 |
| `services/marketing/pricing.service.js` | **半深化** | M6.1 切 import 到 full-reduction.service；本身保持独立（继续做跨域薄包装边界）|
| `services/inventory/stock-settle.service.js` | 不动 | 等 M7+ |
| `services/aftersale/refund-ledger.service.js` | 不动 | M5 已半深化 |
| `services/aftersale/aftersale.service.js` | M5 已完全替换 | （历史项）|
| `services/coupon/exclusive-grant.service.js` | **半深化** | M6.2 切 import 到 coupon.service.js；本身保持独立（D.3a-1 占位边界薄包装）|
| `services/payment/payment-ledger.service.js` | **半深化** | M6.1 切 import 到 ab-experiment + channel-attribution；本身保持独立 |

---

## 八、残留与下一步

### 留 server.js 的代码（M6 不在范围内）

server.js 1570 行，剩 30 条 handler，按 domain 分组待 M7 处理：
- ops/dashboard + ops/config-center + ops/metrics/summary（含 listFullReductionRules / listAbExperiments / getNewUserGiftConfig / updateNewUserGiftConfig 内嵌使用）→ M7
- ops/wechat-open/security/status → M7
- ops/permissions/policy（M7 risk/permission 主体）→ M7
- ops/risk/* + ops/compliance/* → M7
- risk/evaluate + ops/risk/users + ops/risk/devices + ops/risk/evaluations → M7
- ops/audit/logs → M7
- 业务实体配置（state machine guards 等剩余 helper）→ 长期保留 / M7 收尾

### 验收清单核对（M6 plan §五）

| 项 | 状态 |
|---|---|
| M6.1：4 子 service + marketing-store.js 存在 | ✅ |
| M6.1：marketing.js 删除 | ✅ |
| M6.1：5 个 import site 全部切到子 service | ✅ |
| M6.2：coupon.service.js + member.service.js 存在 | ✅ |
| M6.2：coupon.js + member.js 删除 | ✅ |
| M6.2：7 个 import site 全部切到新路径 | ✅ |
| M6.3：3 个 routes 文件填实（marketing 10 + coupon 2 + member 5） | ✅ |
| M6.3：server.js `app.METHOD` 计数 -17（47→30） | ✅ |
| `npm run test:all` 9 脚本全绿 | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |
| M6.F：execution log + plan ✓ 完成 | ✅（本 commit） |

---

## 九、下一步：M7 — Risk / Permission / Audit / Ops 域重构

按 `docs/refactor-plan.md` § 六 M7：

**范围**：
- `risk-control.js`（550 行）拆 risk-policy / risk-evaluation / compliance 等
- `permission-policy.js`（441 行）拆 permission-policy / menu-policy / role-data-scope
- `audit.js`（90 行）搬到 services/audit/
- 30 条 ops 路由（含 dashboard / config-center / metrics / risk / compliance / audit / wechat-open-security）实迁到 `routes/{ops,risk,audit}.routes.js`
- `runOpsMonitorSweep` 留 server.js 的最后一个 sweeper runFn 迁出
- M3 留下的 occured-risk placeholder + ops/marketing 占位 import 整合

**预期 M7 后**：server.js 从 1570 → 约 200-400 行（仅保留 bootstrap + WS attach + sweeper hookup 等基础设施）。

M7 规划文档（M0-M6 体例）将在 M6 收口后用户确认后产出（`docs/refactor/M7-risk-permission-audit-ops.md`）。
