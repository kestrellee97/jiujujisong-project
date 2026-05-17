# M7 — Risk / Permission / Audit / Ops 域重构（V2 最后一刀）

> 里程碑：M7
> 范围：4 个 god-file 搬到 services/ + 1 个 sweeper 抽出 + 30 个 handler 实迁
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：~1 天（doc § 六估 1.5 天；M3-M6 prework 程度高）
> 前置：M6 收口完成（refactor/v2-layered HEAD = `5b04790`）
> 解锁：M8（老代码清理 + server.js 瘦到 ≤ 80 行）

---

## 一、M7 目的

完成 V2 重构最后一刀 —— 把 server.js 中剩余的 risk / permission / audit / ops / cart 5 个域的代码全部搬到 services/ 和 routes/，把 server.js 从 1570 行瘦到 **~200-400 行**（仅保留 bootstrap + WS attach + 5 个 sweeper hookup + middleware/error-handler 注册等基础设施）。

M3-M7 完成后，**V2 重构主体工作收尾**。M8 进入清理阶段（删除 deprecated 文件、ESLint baseline 白名单清空），M9-M10 进入 C 端剥离 + 文档对齐。

---

## 二、目标目录结构（M7 完工时）

```
backend/src/services/
├── risk/
│   ├── order-risk.service.js       ← M3 占位保留
│   └── risk-control.service.js     ← 新增（直搬 risk-control.js 550 行）
├── permission/                     ← 新建目录
│   └── permission-policy.service.js ← 新增（直搬 permission-policy.js 441 行）
├── audit/                          ← 新建目录
│   └── audit.service.js            ← 新增（直搬 audit.js 90 行）
├── cart/                           ← 新建目录
│   └── cart.service.js             ← 新增（直搬 cart-service.js 246 行）
└── ops/                            ← 新建目录
    └── monitor.service.js          ← 新增（runOpsMonitorSweep 抽出）

backend/src/
├── risk-control.js                 ← 删除
├── permission-policy.js            ← 删除
├── audit.js                        ← 删除
└── cart-service.js                 ← 删除
```

---

## 三、5 个子轮次切分

### M7.1 — 4 god-files → services（mega 直搬）

**Commits**：1 个
**改动文件数**：~14
**风险**：低-中

按 plan §3.2 全部"直接搬迁"路径。4 个 god-file 并入 1 个 commit（每个都是简单整体复制 + import path 调整 + 删旧）。

#### risk-control.js (550 lines / 13 exports) → services/risk/risk-control.service.js

13 export 跨 5 sub-domain（policy / user-labels / device-profiles / city-compliance / evaluation）。**单文件直搬不再拆**（plan §3.2 是 "直接搬迁"；13 export 单文件合理）。

Import sites 更新（3 个）：
- `services/risk/order-risk.service.js` (../../risk-control.js → ./risk-control.service.js)
- `server.js`
- `routes/health.routes.js` (../risk-control.js → ../services/risk/risk-control.service.js)

#### permission-policy.js (441 lines / 3 exports) → services/permission/permission-policy.service.js

3 export：`getPermissionPolicyAdminView` / `resolvePermissionSnapshot` / `updatePermissionPolicyConfig`。**直搬不三拆**（plan §3.2 写 "拆功能/菜单/数据范围 3 个 service"，但 3 个 export 拆 3 个文件每个仅 1 export 过度抽象 —— doc 偏离显式标注）。

Import sites 更新（2 个）：
- `server.js`
- `routes/meta.routes.js` (../permission-policy.js → ../services/permission/permission-policy.service.js)

#### audit.js (90 lines / 2 exports) → services/audit/audit.service.js

`appendAuditLog` + `listAuditLogs`。直搬。

Import sites 更新（8 个）：
- `server.js`
- `middlewares/auth.js` (../audit.js → ../services/audit/audit.service.js)
- 6 个 routes：`routes/{coupon,aftersale,payment,dispatch,member,marketing}.routes.js`（每个 import path 切换）

#### cart-service.js (246 lines / 7 exports) → services/cart/cart.service.js

`getUserCart` / `setUserCartAddress` / `addUserCartItem` / `updateUserCartItem` / `removeUserCartItem` / `clearUserCart` / `listCheckedCartItems`。直搬。

Import sites 更新（2 个）：
- `server.js`
- `routes/trade.routes.js` (../cart-service.js → ../services/cart/cart.service.js)

删除：`backend/src/{risk-control,permission-policy,audit,cart-service}.js`。

---

### M7.2 — runOpsMonitorSweep → services/ops/monitor.service.js

**Commits**：1 个
**改动文件数**：~3
**风险**：低

新建 `services/ops/monitor.service.js`。把 server.js L670 的 `async function runOpsMonitorSweep` 整体搬入，export。

server.js 的 sweeper hookup（L1567 `startOpsMonitorSweeper({ runFn: () => runOpsMonitorSweep(...) })`）保留 import 调用，路径切到新 service。

这是 V2 重构最后一个 sweeper runFn 迁出 —— M3 Round D.1 迁了 4 个，runOpsMonitorSweep 在 server.js 等到 M7，现在迁完。

`services/ops/` 是 V2 重构最后一个新建子域目录。

---

### M7.3 — 30 routes 实迁（mega）

**Commits**：1 个
**改动文件数**：~6
**风险**：中-高（30 handler 跨 4 个 route 文件）

#### 10 risk + compliance → routes/risk.routes.js（骨架→填）

| 路径 | 方法 |
|---|---|
| GET /api/ops/risk/policy | requireRoles ops/admin |
| POST /api/ops/risk/policy | + audit |
| GET /api/ops/risk/users | requireRoles |
| POST /api/ops/risk/user/upsert | + audit |
| GET /api/ops/risk/devices | requireRoles |
| POST /api/ops/risk/device/upsert | + audit |
| GET /api/ops/compliance/city-policies | requireRoles |
| POST /api/ops/compliance/city-policy/upsert | + audit |
| POST /api/risk/evaluate | requireRoles |
| GET /api/ops/risk/evaluations | requireRoles |

10 条全用 `services/risk/risk-control.service.js` exports。

#### 1 audit → routes/audit.routes.js（骨架→填）

GET /api/ops/audit/logs → `listAuditLogs` from `services/audit/audit.service.js`。

#### 13 ops → routes/ops.routes.js（骨架→填）

| 路径 | 方法 |
|---|---|
| GET /api/ops/wechat-open/security/status | requireRoles admin |
| GET /api/ops/permissions/policy | requireRoles admin |
| POST /api/ops/permissions/policy | + audit |
| GET /api/ops/dashboard/overview | requireRoles ops/finance/admin |
| GET /api/ops/config-center | requireRoles ops/finance/admin |
| POST /api/ops/config-center/risk-policy | + audit |
| POST /api/ops/config-center/new-user-gift | + audit |
| POST /api/ops/config-center/permission-policy | + audit |
| GET /api/ops/order-state-machine | requireRoles ops/admin |
| POST /api/ops/order-state-machine/preview | requireRoles admin |
| POST /api/ops/order-state-machine | + audit + alert |
| GET /api/ops/order-state-machine/alerts | requireRoles ops/finance/admin |
| GET /api/ops/metrics/summary | requireRoles ops/finance/admin |

跨域依赖巨多：permission.service + risk.service + new-user-gift.service + full-reduction.service + ab-experiment.service + state-machine.service + order.service (count + analytics) + monitor.service + audit + alerts + utils...

**module-local helpers**：从 server.js 搬 `resolveOrderStateMachineAlertTriggerByAction` + `normalizeOrderStateMachineAlertRecord` 作为 routes/ops.routes.js 私有函数（仅 1 个 handler /alerts 调）。

#### 6 cart → routes/cart.routes.js（骨架→填）

| 路径 | 方法 |
|---|---|
| GET /api/cart | resolveActor → getUserCart |
| POST /api/cart/address | resolveActor → setUserCartAddress |
| POST /api/cart/item | resolveActor → addUserCartItem |
| POST /api/cart/item/update | resolveActor → updateUserCartItem |
| POST /api/cart/item/remove | resolveActor → removeUserCartItem |
| POST /api/cart/clear | resolveActor → clearUserCart |

6 条全用 `services/cart/cart.service.js` exports。

#### server.js 清理

按 D.3a-2/D.3b/D.4/M5.3/M6.3 同套路：删 30 handler block + 0-use-after-block 规则清理 unused import。

---

### M7.F — M7 收尾 + M3-M7 总收官

**Commits**：1 个

- 新建 `docs/refactor/M7-execution-log.md`（M3-M6 体例）
- 更新 `docs/refactor-plan.md` § 六 M7 段加 ✓ 状态块
- **总收官章节**：M3-M7 全 V2 重构主体工作回顾（行数、路由数、god-file 累计、services 子域终态、整体回顾、下一步 M8/M9/M10）

---

## 四、风险与回滚

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **audit 8 个 import site 切错** | 8 个文件改 path，最易漏 | 用 grep 全工程一次性 sed 替换，再 verify 0 个旧路径残留 |
| **state-machine alert 复杂 handler** | /api/ops/order-state-machine 含 preview/post/alerts，跨多域调用 | handler body 整段 copy-paste；alert helpers 作为 module-local 跟搬迁 |
| **runOpsMonitorSweep 内部依赖** | 它调 getOpsMetricsSummary / shouldSendOpsHealthAlert 等 | 切 import 路径，body 逐字搬，sweeper hookup 保持调 runFn |
| **cart 6 handler 在 server.js 中段** | L1160-1247 不连续？ | python 验证；逐 handler 边界精确化 |
| **server.js M7 完工后行数** | 预期 ~200-400 | 实测后补 doc 偏离记录 |

---

## 五、验收清单

- [ ] M7.1：4 个新 service 文件存在（risk-control / permission-policy / audit / cart）
- [ ] M7.1：4 个 god-file 删除
- [ ] M7.1：14 个 import site 全部切到新路径
- [ ] M7.2：`services/ops/monitor.service.js` 存在含 `runOpsMonitorSweep`
- [ ] M7.2：server.js 的 helper 删除，sweeper hookup 用新 import
- [ ] M7.3：4 个 routes 文件骨架填实（risk 10 / audit 1 / ops 13 / cart 6）
- [ ] M7.3：server.js `app.METHOD` 计数 -30（30 → 0）
- [ ] `npm run test:all` 9 脚本全绿（重点 permission-policy-regression）
- [ ] `npm run lint:layers` 0 违规
- [ ] M7.F：execution log + plan ✓ + M3-M7 总收官

---

## 六、不在 M7 范围（推迟到 M8）

- **删除遗留代码 / state-store 老路径清理** → M8
- **server.js 瘦到 ≤ 80 行**（plan §六 M8 目标）→ M8
- **ESLint baseline 白名单清空** → M8

---

## 七、与 refactor-plan 偏离对照（M7 plan 阶段已识别）

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 3.2 permission-policy "拆功能/菜单/数据范围 3 个 service" | 三拆 | **直搬单文件** —— 3 export 三拆每文件 1 export，过度抽象 | M7.1 commit message 显式标 |
| § 六 M7 "ops.routes.js 是大文件（11 条），按子模块组织" | 11 条 | **13 条**（含 wechat-open-security + permissions + dashboard + config-center 4 + state-machine 4 + metrics）；按 single-file 组织（按子模块分文件抽象过早 —— 单文件 ~600-800 行合理）| M7.3 commit 显式 |
| § 六 M7 估时 1.5 天 | 1.5 天 | 实际预计 ~3-4 小时 | M3-M6 prework |
| § 3.1 risk.routes.js "9 条" | 9 | **10 条**（含 /api/risk/evaluate + 4 ops/risk/* + 2 ops/compliance/* + ops/risk/evaluations + ops/risk/users/devices）| 实际 10，无偏离意义 |
| 未提 | cart 6 handler M3-M6 没碰 | 跟 M7 一起做 | M7 plan §三 显式补 |
| 未提 | services/ops/ 新建子域 | 为 runOpsMonitorSweep 单独建 | M7.2 commit 标 |
