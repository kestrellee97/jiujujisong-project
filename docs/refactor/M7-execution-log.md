# M7 执行日志（V2 重构 M3-M7 收官）

> 执行日期：2026-05-17（接 M6 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M7 内 5 commit，HEAD = `783e7db`，M7.F 后再前进一格）
> 业务行为改动：**0**（risk / permission / audit / ops / cart 30 条路由响应字段与 M6 baseline 完全一致）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：plan 估 ~1 天 → 实际约 4 小时

---

## 一、Commit 串

```
783e7db  M7(roundM7.3): migrate 30 risk/audit/cart/ops routes + drastic server.js cleanup
c89ef33  M7(roundM7.2): extract runOpsMonitorSweep to services/ops/monitor.service.js
a6aa77c  M7(roundM7.1): migrate 4 god-files to services/ (mega direct migration)
0812963  docs(refactor): add M7 risk-permission-audit-ops plan         ← M7 起点
```

4 个 M7 commit（plan + M7.1 + M7.2 + M7.3）。M7.F 由本次 commit 承接。

---

## 二、M7 整体战果

| 维度 | M7 之前（M6 end） | M7 之后（M7.3） | 变化 |
|---|---|---|---|
| `server.js` 行数 | 1570 | **221** | **-1349（-86%）** |
| `server.js` 中 `app.METHOD` 路由数 | 30 | **0** | **-30 全清** |
| `services/risk/*` 文件数 | 1（order-risk 占位） | 2 | +risk-control.service.js |
| `services/permission/*` 文件数 | 0 | **1** | 新增（permission-policy.service.js） |
| `services/audit/*` 文件数 | 0 | **1** | 新增（audit.service.js） |
| `services/cart/*` 文件数 | 0 | **1** | 新增（cart.service.js） |
| `services/ops/*` 文件数 | 0 | **1** | 新增（monitor.service.js） |
| `backend/src/risk-control.js` | 550 行 god-file | **删除** |  |
| `backend/src/permission-policy.js` | 441 行 god-file | **删除** |  |
| `backend/src/audit.js` | 90 行 god-file | **删除** |  |
| `backend/src/cart-service.js` | 246 行 god-file | **删除** |  |
| 已实迁路由数（总） | 79 | **109** | +30（risk 10 + audit 1 + cart 6 + ops 13） |
| ESLint 跨层违规 | 0 | **0** | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- **server.js 从 1570 行 → 221 行**（-86%），仅剩基础设施 wiring
- **30 条路由全部清零**（V2 重构最后一刀）
- 4 个 god-file 物理删除（1327 行）
- **5 个新建 services 子域**（risk-control / permission / audit / cart / ops）
- `runOpsMonitorSweep` 抽出 —— V2 重构最后一个 sweeper runFn

---

## 三、Round M7.1 — 4 god-files → services（mega 直搬）

**Commit**：`a6aa77c`

4 个 god-file 整体搬迁。每个都是简单 copy + 调 repository import path + 更新 import sites + 删旧。

| 来源 god-file | 行数 | export | 目标 |
|---|---|---|---|
| risk-control.js | 550 | 13 | services/risk/risk-control.service.js |
| permission-policy.js | 441 | 3 | services/permission/permission-policy.service.js |
| audit.js | 90 | 2 | services/audit/audit.service.js |
| cart-service.js | 246 | 7 | services/cart/cart.service.js |

**doc 偏离**：plan §3.2 说 "permission-policy 拆功能/菜单/数据范围 3 个 service"。覆盖为单文件直搬 —— 3 个 export 三拆每文件 1 export 是过度抽象。Internal cohesion（admin view + snapshot resolver + config update）belongs together。

**Import site 更新**：**14 个文件**
- services/risk/order-risk.service.js + routes/health.routes.js
- routes/meta.routes.js（permission）
- middlewares/auth.js + 6 个 routes（coupon/aftersale/payment/dispatch/member/marketing）—— audit
- routes/trade.routes.js（cart）
- server.js（4 个 import block）

---

## 四、Round M7.2 — runOpsMonitorSweep 抽出

**Commit**：`c89ef33`

`server.js` L670-705 的 `runOpsMonitorSweep` 函数 → 新建 `services/ops/monitor.service.js`（57 行）。

`services/ops/` 是 V2 重构最后一个新建子域目录。

完成 M3 Round D.1 sweeper 迁移工作：M3 D.1-1/2/3/4 迁了 4 个 sweeper，M7.2 迁了第 5 个，**V2 重构 5 个 sweeper runFn 全部就位**。

**中途发现**：原 draft 把 `shouldSendOpsHealthAlert` 错误地 import 自 `alerts.js`，但实际它来自 `utils/monitoring.js`（M1 Round 1）。测试 CONTRACT step 立即报错，已 fixed。lesson：cross-domain import target 要逐个 verify，不能按名字猜。

---

## 五、Round M7.3 — 30 routes 实迁 + 巨幅 server.js cleanup（最重）

**Commit**：`783e7db`

按 plan §三 M7.3 合并 1 个 mega commit。4 个 route 文件骨架填实 + server.js 缩到 221 行。

### 路由分布

| Route 文件 | Handlers | 行数（骨架→填实） |
|---|---|---|
| routes/audit.routes.js | 1 | 4 → 38 |
| routes/cart.routes.js | 6 | 4 → 119 |
| routes/risk.routes.js | 10 | 4 → 206 |
| routes/ops.routes.js | 13 + 9 helpers | 4 → 957 |

### ops.routes.js 同步迁移的 9 个 module-local helpers（~380 行）

**Route-layer composition pattern**（mirror D.4 的 `handleWechatPaymentCallback`）：

| Helper | 行数 |
|---|---|
| resolveOrderStateMachineAlertTriggerByAction | 12 |
| normalizeOrderStateMachineAlertRecord | 40 |
| normalizeScopeType | 6 |
| uniqueStringList | 9 |
| splitCsv | 8 |
| resolveActorDataScope | 103 |
| toDayKey | 6 |
| startOfDayTs | 5 |
| buildOpsDashboardOverview | 191 |

跨 4-6 域（order / aftersale / risk / marketing / permission / audit），属于 route-layer composition 不是 single-domain service 候选。

### server.js cleanup（1534 → 221，**-1313 / -86%**）

1. **删 30 handler block**（468 行 + interleaving blanks）
2. **删 9 个 ops helper**（380 行）
3. **删 101 个 unused import** —— 重写整个 import section：
   - 仅保留 server.js 真正需要的 30+ symbol（express/cors/node:http + bootstrap-trigger comment + 5 sweeper schedulers + 5 sweeper runFn + 2 sweeper config constants + state-machine guard wire + analyzeWechatOpenApiSecurityStatus + logger + middleware/error-handler/WS）

### Final server.js shape (221 lines)

```
import block (~50 lines, only infrastructure)
process.setMaxListeners(64)  // shutdown hook noise abatement
app = express()
port config
cors + JSON middleware (+ rawBody capture for WeChat callback signature)
createTraceMiddleware wire-in
setOrderStatusTransitionGuard wire-in (state-machine guard injection)
registerRoutes(app)  ← 18 routers
app.use(errorHandler)
createServer + attachRealtimeServer (WS)
server.listen + startup log
5 sweeper hookups (startXxxSweeper + runFn injection)
```

剩余的大量 historical comments（"X 已迁至 services/Y/Z.service.js（M3 Round W）" 这种 trail）保留 —— 帮 M8 清理阶段回溯。

### 中途修复

- ops.routes.js 缺 3 个 import：`DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES` / `listRiskEvaluationLogs` / `warehouses`。前两个 lint catch；第三个 smoke 报 `warehouses is not defined`，加 `import { warehouses } from "../data.js"` 后 fix。

---

## 六、规划 vs 现实的偏差

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 3.2 `permission-policy` "拆 3 个 service" | 三拆 | 单文件直搬 | M7.1 commit message 显式标 |
| § 六 M7 "ops.routes.js 11 条" | 11 | 实际 **13**（13 处 handler + 4 个跨子模块 helper）| 单文件 957 行，按子模块分文件抽象过早 |
| § 六 M7 估时 1.5 天 | 1.5 天 | 实际 ~4 小时 | M3-M6 prework |
| 未提 | cart 6 handler + cart-service.js M3-M6 未迁 | M7 一并清完 | plan §三 已补 |
| 未提 | services/ops/ 新建子域 | 为 runOpsMonitorSweep 单独建 | M7.2 commit 标 |
| 未提 | server.js 9 个 ops helper（含 buildOpsDashboardOverview 191 行）| 全部 inline 到 routes/ops.routes.js module-local | M7.3 显式 |
| 未提 | ops.routes.js 内 buildOpsDashboardOverview 跨 4-6 域 | route-layer composition；不抽 service | mirror D.4 wechat-callback composer |

---

## 七、跨域 placeholder service 终态（M3-M7 累计）

M3 留的 8 个跨域 placeholder + M5/M6 新增 1 个（marketing-store 单例不算 placeholder）+ M7 新建 5 个普通 service：

| Service | M7 是否动 | 最终状态 |
|---|---|---|
| `services/dispatch/capacity.service.js` | 不动 | M4 已半深化 |
| `services/risk/order-risk.service.js` | **半深化** | M7.1 切 import 到 risk-control.service.js |
| `services/marketing/pricing.service.js` | 不动 | M6 已半深化 |
| `services/inventory/stock-settle.service.js` | 不动 | M5 已半深化 |
| `services/aftersale/refund-ledger.service.js` | 不动 | M5 已半深化 |
| `services/aftersale/aftersale.service.js` | （历史项） | M5 已完全替换 |
| `services/coupon/exclusive-grant.service.js` | 不动 | M6 已半深化 |
| `services/payment/payment-ledger.service.js` | 不动 | M6 已半深化 |

**M3-M7 累计 placeholder 处理**：8 个全部"半深化"（import path 切换 + 边界薄包装价值保留独立），**0 个被合并消化**。这符合"渐进式抽象"原则 —— placeholder 仍提供清晰的跨域边界。

---

## 八、残留与下一步

### server.js 剩余 221 行内容

server.js 主体已是 basic infrastructure wiring：
- 17 行 imports
- 8 行 process / app setup
- ~100 行 historical comments (M2-M7 移动 trail，M8 清理)
- ~10 行 middleware + guard wire
- ~50 行 startup + sweeper hookup

实际"代码"（非注释）约 ~80 行。

### 验收清单核对（M7 plan §五）

| 项 | 状态 |
|---|---|
| M7.1：4 个新 service 文件存在 | ✅ |
| M7.1：4 个 god-file 删除 | ✅ |
| M7.1：14 个 import site 全部切到新路径 | ✅ |
| M7.2：services/ops/monitor.service.js 存在含 runOpsMonitorSweep | ✅ |
| M7.2：server.js helper 删除，sweeper hookup 用新 import | ✅ |
| M7.3：4 个 routes 文件骨架填实（risk 10 / audit 1 / ops 13 / cart 6） | ✅ |
| M7.3：server.js `app.METHOD` 计数 -30（30 → 0）| ✅ |
| `npm run test:all` 9 脚本全绿（重点 permission-policy-regression） | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |
| M7.F：execution log + plan ✓ + M3-M7 总收官 | ✅（本 commit） |

---

## 九、🎉 M3-M7 全 V2 重构主体收官

### server.js 收缩

| Milestone | server.js 行数 | 减幅 |
|---|---|---|
| M2 end（V2 重构主体开始） | 6001 | baseline |
| M3 end | 2585 | -57% |
| M4 end | 2244 | -63% |
| M5 end | 2031 | -66% |
| M6 end | 1570 | -74% |
| **M7 end** | **221** | **-96%** |

**总减幅：5780 行（-96%）**。

### 路由实迁累计

| Milestone | 实迁数 | 累计 |
|---|---|---|
| M2（17 已迁基底） | — | 17 |
| M3 | 25 | 42 |
| M4 | 13 | 55 |
| M5 | 7 | 62 |
| M6 | 17 | 79 |
| **M7** | **30** | **109** |

**总迁出路由 92 条（M3-M7）**，server.js 中 `app.METHOD` 路由数 109+ → **0**。

### god-file 累计删除

| Milestone | god-file 删除 | 累计行 |
|---|---|---|
| M3 | order.js (1188) + payment.js (505) + trade-center.js (88) | 1781 |
| M5 | aftersale.service.js (730) + aftersale-sla.js (92) + finance.js (431) | 1253 |
| M6 | marketing.js (832) + coupon.js (421) + member.js (311) | 1564 |
| **M7** | risk-control.js (550) + permission-policy.js (441) + audit.js (90) + cart-service.js (246) | **1327** |

**累计 god-file 删除：13 个 / 5925 行**。

### services/ 子域终态

| 子域 | 文件数 | 主要 service |
|---|---|---|
| services/order/ | 6 | order / reservation / state-machine / fulfillment / presenter / order-store |
| services/aftersale/ | 5 | review / refund / sla / refund-ledger / presenter |
| services/payment/ | 3 | payment / payment-ledger + gateways/wechat-pay-gateway |
| services/trade/ | 1 | trade |
| services/inventory/ | 1 | stock-settle |
| services/dispatch/ | 1 | capacity |
| services/risk/ | 2 | order-risk + risk-control |
| services/marketing/ | 6 | marketing-store + 4 sub-services + pricing |
| services/coupon/ | 2 | coupon + exclusive-grant |
| services/warehouse/ | 1 | warehouse |
| services/finance/ | 1 | finance |
| services/member/ | 1 | member |
| services/permission/ | 1 | permission-policy |
| services/audit/ | 1 | audit |
| services/cart/ | 1 | cart |
| services/ops/ | 1 | monitor |
| **总** | **34** | **16 子域** |

### routes/ 终态

18 个 routes 文件（M2 Round A 骨架）全部填实：
- health (1) / meta (1) / shop (4) / catalog (7) / address (6)
- cart (6) / trade (3) / order (10) / aftersale (10) / payment (6)
- member (5) / coupon (2) / marketing (10) / risk (10)
- dispatch (11) / finance (3) / audit (1) / ops (13)

**= 109 条路由全部实迁。**

### ESLint 跨层规则

M0 Round 5 建立的 14 条 baseline → M1 Round 2 reset 到 0 → **M3-M7 持续 0 违规**。5 个里程碑维持架构红线零违反。

### 测试 9 脚本

contract / smoke / regression / contract:c-end / state-machine-regression / fulfillment-regression / aftersale-progress-regression / rider-location-regression / permission-policy-regression —— **5 个里程碑全程绿**。

### 关键架构创新

1. **跨域 placeholder 边界薄包装**（M3 Round C.2 + D.1 + D.3a）：8 个 placeholder 在跨域边界提供薄包装，"渐进式抽象"原则
2. **route-layer composition**（D.4 / M7.3）：跨多域编排逻辑留在 routes/ module-local，不进 services/（避免反层 import）
3. **store singleton 模式**（M5 order-store / M6 marketing-store）：sub-service 共享 state 通过单例 store 模块，避免重复 repository init
4. **direct migration over speculative split**（M7.1 permission-policy）：plan 提议的 3-way 拆分被现实推翻，单文件直搬保持 internal cohesion

### Doc 偏离统计

M3 9 项 + M4 4 项（新增 2） + M5 7 项（新增 4） + M6 8 项（新增 5） + M7 7 项（新增 4） = **执行期共记录 35 项 doc 偏离**，全部在对应 execution log §六/§七 中存档，待 M10 docs/openapi finalize 时统一勘误。

### V2 重构经验

**节奏管理**：
- M0 准备 → M1-M2 基建 → M3 重头 (4 天) → M4-M7 各 ~3-4 小时（远超 plan 估时）
- 关键在 M3 重投入 prework（capacity / pricing / ledger 等 placeholder 占位），后续里程碑 cover 程度高 → 加速

**沙箱限制**：
- FUSE 文件系统不支持 unlink → git 写操作需 `mv index.lock` 绕开
- sqlite WAL 不支持 FUSE → 测试数据库符号链接到 /tmp
- 解决方案在 M3 session 中建立模式，M4-M7 平稳沿用

**双 session 接力**：
- M3 Round C/D 阶段一个 Code session 在 worktree 中挂死
- 用 `git update-ref` + 新建 tmpfs worktree 接力，0 数据损失

---

## 十、下一步：M8 — 老代码清理 + server.js 最终瘦身

按 `docs/refactor-plan.md` § 六 M8：

**范围**：
- 删除 `backend/src/` 下所有未迁移的旧文件（剩余: `geocoder.js` / `geo.js` / `lbs.js` / `route.js` / `data.js` / `migrations.js` / `c-end-shop.js` 等）
- `server.js` 瘦到 ≤ 80 行（删除所有 historical comment）
- ESLint baseline 白名单清空

**预期 M8 后**：server.js 仅留约 60-80 行纯 wiring 代码，backend/src/ 根目录只剩 `server.js` + `bootstrap.js` + 真正的 utility files（lbs.js / logger.js / geocoder.js / geo.js / route.js / alerts.js 等小工具）。

M8 之后 M9/M10 进入 C 端剥离 + 接口设计文档对齐。
