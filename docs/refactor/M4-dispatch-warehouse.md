# M4 — Dispatch / Warehouse 域重构

> 里程碑：M4
> 范围：dispatch 11 路由 + 2 个 M2 留下的 dispatch-blocked 路由 + warehouse service 正名
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：~1 天（doc § 六 估 2 天；M3 留下的 placeholder 已 cover 大部分前置 → 实际工作量缩减）
> 前置：M3 收口完成（refactor/v2-layered HEAD = `cf11509`）
> 解锁：M5（aftersale/refund/finance 域）

---

## 一、M4 目的

把 server.js 中 dispatch / warehouse 相关代码正式抽到 `services/{warehouse,dispatch}/`，并把所有 dispatch 路由迁出 `server.js` 到 `routes/dispatch.routes.js`。M2 留下的 2 条 dispatch-blocked 路由（`/api/shop/home` + `/api/address/check`）一并清掉。

**为什么 M4 比 M3 轻**：
- M3 Round C.2 + D.1 已经把 `selectWarehouseByRules / getWarehouseCapacityStatus / calcAdjustedEta / 7 个 rider helper` 抽到 `services/dispatch/capacity.service.js` 占位（219 行）
- 11 路由 handler 也已经能调到 fulfillment.service.js / state-machine.service.js / order.service.js 的相关方法
- 实际剩余工作：1 个高层决策函数（`buildDispatchDecision`）抽出 + 13 个 route handler 物理迁移

---

## 二、目标目录结构（M4 完工时新增）

```
backend/src/services/
├── warehouse/                          ← 新增
│   └── warehouse.service.js            ← 高层决策入口（buildDispatchDecision 等）
├── dispatch/
│   └── capacity.service.js             ← M3 占位文件，M4 微调或保持
└── (其它 7 个 domain 由 M3 / M5-M7 各自承接)
```

无新建 `services/dispatch/dispatch.service.js`（编排层）—— M4.3 实迁完 11 路由后回看，如果 handler 体内确有重复编排（cross-service 多步调用模式），再决定是否提取。**不做就是不做**，避免空架子。

---

## 三、4 个子轮次切分

### M4.1 — Warehouse service 抽出 + dead code 清理

**Commits**：1 个
**改动文件数**：~3
**风险**：低

新建 `services/warehouse/warehouse.service.js`，把 `server.js` 中 `buildDispatchDecision`（L707，async 函数）整体搬入。该函数内部调 `selectWarehouseByRules` / `getWarehouseCapacityStatus` / `calcAdjustedEta`，三者已经在 `services/dispatch/capacity.service.js`，warehouse.service.js 走 import 调它们（**跨 service 同向，warehouse → dispatch capacity**，不构成反层）。

**顺手清理**：`server.js` L685 的 `findBestWarehouse` 是死代码（grep 验证零调用方），同 commit 删掉。

`server.js` 的 3 个 handler（`/api/dispatch/match` / `/api/shop/home` / `/api/address/check`）目前直接调本地 `buildDispatchDecision`；commit 后改为 import `from "./services/warehouse/warehouse.service.js"`。这一步不迁路由，handler 仍在 server.js，只改 import。

**M4.1 验收**：server.js 行数 2585 → ~2560；contract + smoke + rider-location-regression 全绿。

---

### M4.2 — Dispatch service 编排层（**可选，默认跳过**）

**预判**：M4.3 读 11 handler 后再决定。如果 handler 体内出现"调 3+ service 编排"模式重复 2 次以上，提取 `services/dispatch/dispatch.service.js`；否则跳过，handler 内 inline 调既有 service。

**默认**：跳过。

---

### M4.3 + M4.4 — 13 路由实迁（合并 1 commit）

**Commits**：1 个（按用户指示合并）
**改动文件数**：~4
**风险**：中

**11 dispatch 路由 → `routes/dispatch.routes.js`**：

| 路径 | 方法 | server.js 行 |
|---|---|---|
| `/api/dispatch/capacity/status` | GET | 1696 |
| `/api/dispatch/match` | POST | 1719 |
| `/api/riders` | GET | 2308 |
| `/api/dispatch/riders/workload` | GET | 2320 |
| `/api/dispatch/board` | GET | 2330 |
| `/api/dispatch/accept` | POST | 2348 |
| `/api/dispatch/reassign` | POST | 2379 |
| `/api/dispatch/timeout/reassign/run` | POST | 2411 |
| `/api/dispatch/stage` | POST | 2449 |
| `/api/dispatch/rider/location` | POST | 2479 |
| `/api/dispatch/track/:orderId` | GET | 2499 |

`routes/dispatch.routes.js` 4 行骨架 → ~500 行（含 imports + 11 handler）。

**2 个 M2-leftover 路由实迁**：

| 路径 | 方法 | 当前 | 目标 |
|---|---|---|---|
| `/api/shop/home` | GET | server.js L1729 | `routes/shop.routes.js` 追加（既有 3 条）|
| `/api/address/check` | POST | server.js L1754 | `routes/address.routes.js` 追加（既有 5 条）|

两者都依赖 `buildDispatchDecision`，M4.1 抽到 warehouse.service 后即可正常 import。

**imports 清理**：搬完 13 handler 后逐个 grep server.js 残留 import，按 D.3a-2 / D.3b 同 "0 use 才删" 规则处理。

**M4.3+M4.4 验收**：全套 test:all + lint:layers；重点关注 `regression:rider`（rider-location-regression）+ `regression`（含 dispatch board / accept / reassign / track 全套流）。

---

### M4.F — M4 收尾

**Commits**：1 个

- 新建 `docs/refactor/M4-execution-log.md`（按 M3 log 体例缩水版，~150 行）
- 更新 `docs/refactor-plan.md` § 六 M4 段添加 ✓ 状态块（与 M0-M3 一致体例）

---

## 四、风险与回滚

| 风险 | 触发场景 | 缓解 / 回滚 |
|---|---|---|
| **buildDispatchDecision 返回结构改变** | M4.1 搬迁时 inadvertently 改字段 | 整段 copy-paste，逐行 diff 校对；rider-location + dispatch board 路径走完才放心 |
| **死代码 findBestWarehouse 删了反而有隐式调用** | 跨 module 隐式 require | grep `findBestWarehouse` 全 backend 再次确认（已确认仅有定义 + 注释提及）|
| **13 handler 迁移中错配 requireRoles** | 路由 middleware 顺序漏对齐 | 每个 handler 在 routes/dispatch.routes.js 内逐字对照 server.js 旧代码的 requireRoles 数组 |
| **/api/shop/home 字段值差异** | 当前 handler 用 `...buildShopHome(...)` 解构，迁出后字段顺序可能变 | response shape 用对象字面量保持原 key 顺序；contract:c-end 验证字段集 |
| **未发现的 import 残留** | server.js 删 handler 后 import 名变成死引用 | M4.3+4 完工后 lint:layers + node --check + grep 验证 |

---

## 五、验收清单

- [ ] M4.1：`services/warehouse/warehouse.service.js` 存在，含 `buildDispatchDecision`（或重命名后的等价 export）
- [ ] M4.1：`server.js` 删除 `findBestWarehouse` 死代码
- [ ] M4.1：3 个 handler import 切到 warehouse.service.js
- [ ] M4.3：11 dispatch 路由全部从 server.js 消失，出现在 `routes/dispatch.routes.js`
- [ ] M4.4：`/api/shop/home` 出现在 `routes/shop.routes.js`，`/api/address/check` 出现在 `routes/address.routes.js`
- [ ] M4.3+4：server.js 中 `app.get/post(.*"/api/(dispatch|riders|shop/home|address/check)` 全部为 0 条
- [ ] M4.3+4：`grep -cE 'app\.(get|post)\(' backend/src/server.js` 比 M4.1 结束时减少 13（11 dispatch + shop/home + address/check）
- [ ] `npm run test:all` 9 脚本全绿（重点 `regression:rider` + `regression`）
- [ ] `npm run lint:layers` 0 违规
- [ ] `npm run contract` + `contract:c-end` 响应字段与 M3 baseline 完全一致
- [ ] M4.F：`docs/refactor/M4-execution-log.md` 创建
- [ ] M4.F：`docs/refactor-plan.md` M4 段状态块加 ✓

---

## 六、不在 M4 范围（明确切割）

- **§3.3 #1 c-end-shop 直接 import 解耦** —— 现状 c-end-shop 已经 import `services/order/reservation.service.js`（M3 Round C.1 后），方向同向已合规。doc 设想包装 `order-inventory.service.js` 多一层是可选优化，**M4 不做**，留 M6 catalog/inventory 阶段统一处理
- **`services/inventory/stock-settle.service.js` 占位深化** → M5+
- **`services/dispatch/capacity.service.js` 内部拆分**（如 capacity vs rider-pool）→ 现状 219 行尚不拥挤，不拆
- **新建 `services/dispatch/dispatch.service.js` 编排层** → M4.2 已说默认跳过；如 M4.3 中发现确有重复编排再补
- **c-end-shop.js 拆 services/shop/shop.service.js** → doc §3.2 设想，但当前 c-end-shop.js 430 行 + routes/shop.routes.js + routes/address.routes.js 已经满足"shop 展示组装"边界，**不在 M4 范围**

---

## 七、与 M3 doc 偏离对照（M4 计划阶段已识别 2 项）

| Doc 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M4 描述 "落实 §3.3 #3：c-end-shop 的选址逻辑迁出" | 设想从 c-end-shop 抽 | 实际 `selectWarehouseByRules` 等选址逻辑早在 M3 Round C.2 抽到 `services/dispatch/capacity.service.js` | M4 只做"正名"（搬到 warehouse.service.js 并 import capacity 中的具体 helper），不再二次抽 |
| § 六 M4 描述 "路径与「接口设计文档(1).md」逐字段对账" | M4 校验 | M4 内本身不做接口设计对账（属于 M10 docs/openapi finalize 范围）| 此 plan 不做接口设计文档对账，仅保字段与现有 baseline 一致 |
