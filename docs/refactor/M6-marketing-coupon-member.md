# M6 — Marketing / Coupon / Member 域重构

> 里程碑：M6
> 范围：拆 `marketing.js`（832 行）为 4 个 sub-service + `coupon.js`（421）/`member.js`（311）直接搬迁 + 17 个路由实迁
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：~1 天（plan §六估 1.5 天；M3/M4/M5 prework 较多）
> 前置：M5 收口完成（refactor/v2-layered HEAD = `ad4c519`）
> 解锁：M7（risk/permission/audit/ops 域）

---

## 一、M6 目的

完成 V2 重构里 marketing/coupon/member 三个 god-file 的拆分与搬迁，把 3 个域的全部 17 条路由从 server.js 迁到 routes/。

**为什么 marketing 要拆 4 个子文件而 coupon/member 直接搬**：
- marketing.js 832 行 15 export，跨 4 个互相独立的子领域（满减规则 / AB 实验 / 渠道归因 / 新人礼），每个子领域有独立的 maps + reports + handlers
- coupon.js 421 行 7 export，单一概念（优惠券 lifecycle），不需要再拆
- member.js 311 行 6 export，单一概念（会员资料/福利/积分），不需要再拆

---

## 二、目标目录结构

```
backend/src/services/marketing/
├── marketing-store.js                   ← 新增（单例，mirror order-store.js）
├── full-reduction.service.js            ← 新增
├── ab-experiment.service.js             ← 新增
├── channel-attribution.service.js       ← 新增
├── new-user-gift.service.js             ← 新增
└── pricing.service.js                   ← 保留（M3 Round C.2 占位；import path 调整）

backend/src/services/coupon/
├── coupon.service.js                    ← 新增（直接搬 coupon.js）
└── exclusive-grant.service.js           ← 保留（M3 Round D.3a-1 占位；import path 调整）

backend/src/services/member/
└── member.service.js                    ← 新增（直接搬 member.js）

backend/src/
├── marketing.js                         ← 删除
├── coupon.js                            ← 删除
└── member.js                            ← 删除
```

---

## 三、5 个子轮次切分

### M6.1 — marketing.js 拆 4 子 + marketing-store 单例

**Commits**：1 个（mega）
**改动文件数**：~10
**风险**：中（4 子文件 + 单例 state 共享 + 5 个外部 import site）

#### marketing-store.js（~30 行，单例）

把 marketing-repository 的 `createMarketingRepository()` 调用一次性放这里，导出所有 maps + 一组 schedulePersist 工具。4 子 service 按需 import。Mirror `services/order/order-store.js` 体例。

#### full-reduction.service.js（~165 行 / 3 export）

| Export | 来源行 |
|---|---|
| `upsertFullReductionRule` | marketing.js L82-134 |
| `listFullReductionRules` | L136-148 |
| `resolveBestFullReductionRule` | L150-197 |

State：`fullReductionRules` map。

#### ab-experiment.service.js（~370 行 / 7 export）

| Export | 来源行 |
|---|---|
| `upsertAbExperiment` | L241-278 |
| `listAbExperiments` | L280-287 |
| `assignAbExperiment` | L289-370 |
| `recordAbExposure` | L398-444 |
| `recordAbConversion` | L446-497 |
| `recordAbOrderPaidConversion` | L499-547 |
| `getAbExperimentReport` | L633-685 |

State：`abExperiments / abAssignments / abExperimentStats / abExposureEventIndex / abConversionEventIndex`。

#### channel-attribution.service.js（~140 行 / 2 export）

| Export | 来源行 |
|---|---|
| `recordChannelEvent` | L549-611 |
| `getChannelReport` | L687-729 |

State：`channelStats / channelEventIndex`。

#### new-user-gift.service.js（~120 行 / 3 export）

| Export | 来源行 |
|---|---|
| `getNewUserGiftConfig` | L742-748 |
| `updateNewUserGiftConfig` | L750-777 |
| `claimNewUserGift` | L779-824 |

State：`newUserGiftConfigMap / newUserGiftClaims`。

#### Import site 更新（5 个文件）

- `services/marketing/pricing.service.js`: `../../marketing.js` → `./full-reduction.service.js`（resolveBestFullReductionRule）
- `services/payment/payment-ledger.service.js`: `../../marketing.js` → `../marketing/{ab-experiment,channel-attribution}.service.js`
- `services/order/order.service.js`: `../../marketing.js` → `../marketing/channel-attribution.service.js`
- `server.js`: 整个 import 块拆 4 个新 import
- `routes/health.routes.js`: `../marketing.js` → `../services/marketing/new-user-gift.service.js`

删除：`backend/src/marketing.js`。

---

### M6.2 — coupon + member 直搬（合并）

**Commits**：1 个
**改动文件数**：~9
**风险**：低（纯搬迁，无内部拆分）

#### coupon.js → services/coupon/coupon.service.js

7 export 整体搬迁。内部 helper 全部保留。Repository import 路径调整：`./repositories/coupon-repository.js` → `../../repositories/coupon-repository.js`。

Import site 更新（4 个）：
- `services/coupon/exclusive-grant.service.js`: `../../coupon.js` → `./coupon.service.js`
- `services/order/order.service.js`: `../../coupon.js` → `../coupon/coupon.service.js`
- `services/inventory/stock-settle.service.js`: `../../coupon.js` → `../coupon/coupon.service.js`
- `server.js`: 整个 import 块路径更新

删除：`backend/src/coupon.js`。

#### member.js → services/member/member.service.js

6 export 整体搬迁。Repository import 路径调整。

Import site 更新（3 个）：
- `services/order/order.service.js`: `../../member.js` → `../member/member.service.js`
- `services/order/fulfillment.service.js`: `../../member.js` → `../member/member.service.js`
- `server.js`: 整个 import 块路径更新

删除：`backend/src/member.js`。

---

### M6.3 — 17 handlers 实迁

**Commits**：1 个（mega，跨 3 个 route 文件）
**改动文件数**：~4
**风险**：中（17 个 handler 跨 3 文件 + import 清理）

#### marketing 10 → routes/marketing.routes.js（骨架→填）

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/marketing/full-reduction/rules` | GET | 1184 |
| `/api/ops/marketing/full-reduction/upsert` | POST | 1197 |
| `/api/ops/marketing/ab/experiments` | GET | 1236 |
| `/api/ops/marketing/ab/upsert` | POST | 1247 |
| `/api/marketing/ab/assign` | POST | 1277 |
| `/api/ops/marketing/ab/report` | GET | 1301 |
| `/api/ops/marketing/channel/report` | GET | 1319 |
| `/api/marketing/new-user/gift/config` | GET | 1332 |
| `/api/ops/marketing/new-user/gift/config` | POST | 1340 |
| `/api/marketing/new-user/gift/claim` | POST | 1372 |

#### coupon 2 → routes/coupon.routes.js（骨架→填）

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/ops/coupons` | GET | 1004 |
| `/api/ops/coupons/upsert` | POST | 1015 |

#### member 5 → routes/member.routes.js（骨架→填）

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/member/profile` | GET | 1064 |
| `/api/member/benefits` | GET | 1074 |
| `/api/member/coupon/claim` | POST | 1083 |
| `/api/member/coupons` | GET | 1110 |
| `/api/ops/member/points/adjust` | POST | 1120 |

server.js cleanup：删 17 handler block + unused import（按 0-use-after-block 规则）。

---

### M6.F — M6 收尾

**Commits**：1 个

- 新建 `docs/refactor/M6-execution-log.md`（~250 行，M3/M4/M5 体例）
- 更新 `docs/refactor-plan.md` § 六 M6 段加 ✓ 状态块

---

## 四、风险与回滚

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **4 子 service 共享 state 失同步** | 各自 call createMarketingRepository() | marketing-store.js 单例确保唯一 `createMarketingRepository()` 调用；子 service 只 import maps |
| **resolveBestFullReductionRule 跨域调** | pricing.service 依赖 marketing 内部 | pricing.service 改 import 路径到 full-reduction.service.js，单向 forward |
| **AB 实验 stats 索引断** | 7 个 ab 函数共享 5 个 map，拆错可能 fragment | 全部 7 个 ab 函数留同一个文件（ab-experiment.service.js），不细分 |
| **新人礼 claim 与 coupon 联动** | claimNewUserGift 可能调 coupon 函数 | 跨域 forward import（new-user-gift → coupon.service）允许 |
| **server.js import block 残留** | 17 handler 删完后 import 名残留 | M6.3 完后 grep "0 use after block" 规则清理 |

---

## 五、验收清单

- [ ] M6.1：4 子 service + marketing-store.js 存在
- [ ] M6.1：`backend/src/marketing.js` 删除
- [ ] M6.1：5 个 import site 全部切到子 service
- [ ] M6.2：`services/coupon/coupon.service.js` + `services/member/member.service.js` 存在
- [ ] M6.2：`backend/src/coupon.js` + `member.js` 删除
- [ ] M6.2：7 个 import site 全部切到新路径
- [ ] M6.3：3 个 routes 文件填实（marketing 10 + coupon 2 + member 5）
- [ ] M6.3：server.js `app.METHOD` 计数 -17（47 → 30）
- [ ] `npm run test:all` 9 脚本全绿
- [ ] `npm run lint:layers` 0 违规
- [ ] M6.F：execution log + plan ✓ 完成

---

## 六、不在 M6 范围（明确切割）

- **`pricing.service.js` 合入 4 子文件** —— 保留独立（M3 占位边界薄包装）
- **`exclusive-grant.service.js` 合入 coupon.service.js** —— 保留独立（同上）
- **进一步 ab-experiment 子拆分**（experiment def vs assignment vs report）—— 单文件 7 export 体量合理（~370 行），不拆
- **member 拆 profile / benefits / points 子文件** —— 单文件 6 export 合理（~311 行），不拆
- **risk / permission / audit / ops handlers** → M7

---

## 七、与 refactor-plan 偏离对照（M6 plan 阶段已识别）

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M6 "marketing.js 拆 4 个 service" | 4 子 | 实际 4 子 + marketing-store.js 单例（plan 未提共享 state 方案）| 单例 mirror order-store.js 体例 |
| § 3.2 coupon.js → `services/marketing/coupon.service.js` | 跨域归类 | **实际放 `services/coupon/coupon.service.js`** —— services/coupon/ 已存在（exclusive-grant 占位），domain 命名一致 | M6.2 commit 显式标 |
| § 3.2 member.js → `services/member/member.service.js` | 直接搬 | 无偏离 | — |
| § 六 M6 估时 1.5 天 | 1.5 天 | 实际预计 ~3 小时 | M3-M5 prework cover 程度高 |
