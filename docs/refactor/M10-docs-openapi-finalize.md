# M10 — 文档对齐与 OpenAPI 固化

> 里程碑：M10（V2 最终里程碑）
> 范围：`docs/api-design.md` + `backend/openapi/openapi.v1.yaml` + `docs/project-design.md` + `docs/next-milestones.md` 全面对齐 V2 终态；M3-M9 35+ 项 doc 偏离汇总归档
> 业务行为改动：**0**（纯文档）
> 估时：refactor-plan §六 估 0.5 天 → 沙箱内 docs only
> 前置：M9 收口完成（refactor/v2-layered HEAD = `3e2580a`）
> 解锁：V2 完整收官

---

## 一、M10 目的

按 refactor-plan §六 M10 把文档收口到 V2 终态，确保：

1. **`docs/api-design.md`** 与 `backend/src/routes/` 18 文件 **109 routes** 完全一致：删 ghost 路由（plan 写但未实现）+ 补缺失路由（执行期添加未及时更新 doc）
2. **`backend/openapi/openapi.v1.yaml`** 在保持 `contract-test.mjs` 8 path snippets 校验兼容前提下，扩展核心 C 端契约（components schemas + 主流程路径）
3. **`docs/project-design.md`** 目录结构图刷 V2 终态（13 子目录 + 双小程序根目录）
4. **`docs/next-milestones.md`** 标记 V2 重构（M3-M10）完整收官
5. **M3-M9 全部 doc 偏离归档**到统一 `docs/refactor/M3-M9-deviations.md`

---

## 二、摸底现状

### 2.1 api-design.md vs 实际路由 gap

```
backend/src/routes/ 实际 routes:   109
docs/api-design.md 当前覆盖 routes:  33
==========================================
  ghost (doc 写但未实现):           1  → POST /api/ops/inventory/batch/upsert
  missing (实际有但 doc 没列):     76  → 31 ops / 9 dispatch / 6 payment / 4 order /
                                          4 member / 4 marketing / 4 cart / 3 finance /
                                          2 trade / 2 aftersale / 2 address /
                                          1 trades / 1 riders / 1 risk / 1 orders / 1 meta
```

按 backend/src/routes/ 18 个文件分布：

| 路由文件 | 实际数 | doc 已覆盖 | gap |
|---|---|---|---|
| ops.routes.js          | 13 | 6 | -7 |
| dispatch.routes.js     | 11 | 1 | -10 |
| risk.routes.js         | 10 | 0 | -10 |
| order.routes.js        | 10 | 6 | -4 |
| marketing.routes.js    | 10 | 0 | -10 |
| aftersale.routes.js    | 10 | 5 | -5 |
| catalog.routes.js      |  7 | 3 | -4 |
| payment.routes.js      |  6 | 0 | -6 |
| cart.routes.js         |  6 | 1 | -5 |
| address.routes.js      |  6 | 3 | -3 |
| member.routes.js       |  5 | 0 | -5 |
| shop.routes.js         |  4 | 4 |  0 |
| trade.routes.js        |  3 | 0 | -3 |
| finance.routes.js      |  3 | 0 | -3 |
| coupon.routes.js       |  2 | 0 | -2 |
| meta.routes.js         |  1 | 0 | -1 |
| health.routes.js       |  1 | 1 |  0 |
| audit.routes.js        |  1 | 0 | -1 |
| **合计** | **109** | **33** | **-76** |

### 2.2 openapi.v1.yaml 现状

8 个 path（`/health` + 7 个核心 c-end）。`backend/scripts/contract-test.mjs` 在 `assertOpenApiDoc()` 中硬验证这 8 个 snippet 必须存在：

```js
const requiredPathSnippets = [
  "/health:", "/api/dispatch/match:", "/api/catalog:",
  "/api/order/preview:", "/api/order/reserve:", "/api/order/create:",
  "/api/order/pay:", "/api/aftersale/apply:"
];
```

→ M10 yaml 扩展时 **必须保留这 8 个 path 字面量**（contract test 兼容硬约束）。

### 2.3 project-design.md 目录树过期

当前 §4.2 列举的 `backend/src/data.js` / `state-store.js` / `product-center.js` / `order.js` / `payment.js` 等文件在 M3-M8 已物理迁移或删除。需要刷成 V2 终态（13 子目录 + 19 services 子域 + 9 utils + 17 repositories）。

§5.0 C 端隔离段（2026-05-12）说"qa-center / ops-console / dispatch-board / audit-logs / order-state-alerts 不注册到 C 端 app.json"——M9 已物理迁出到 `admin-miniprogram/`，需要更新为反映双小程序架构。

### 2.4 next-milestones.md 过期

更新时间 2026-05-08，还在描述 V1 时代的"里程碑 A/B/C"。M3-M10 完成后需要加 V2 完成标记。

### 2.5 M3-M9 doc 偏离统计

执行期记录（截至 M9.F）：

| 来源 | 偏离数 |
|---|---|
| M3 execution log § 偏离 | 9 |
| M4 execution log §六 | 2（新增） |
| M5 execution log §六 | 4（新增） |
| M6 execution log §六 | 5（新增） |
| M7 execution log §六 | 4（新增） |
| M8 execution log §十一 | 5（新增） |
| M9 execution log §五 | 4（新增） |
| **执行期累计** | **33** |

加上 plan 主体（refactor-plan §六各 M 描述偏离的 "doc/code drift"）：

- §3.2 列的 4 处 service 拆分偏离（M3 Round B / M6.1 / M7.1 / M8.6）
- §3.3 列的 3 处迁移路径偏离（M4.1 / M8.5）
- §四 admin/C 端文件清单 2 处过期（shop-state.js / config/feature-flags.js）

合计 **~42 项**。M10 汇总到 `docs/refactor/M3-M9-deviations.md`。

---

## 三、5 个子轮次切分

### M10.1 — api-design.md 重写

**Commits**：1
**改动文件**：1（docs/api-design.md 重写）
**风险**：低（doc only）

按 backend/src/routes/ 18 文件分组，逐条列出 109 routes（method + path + 简要描述 + 关键请求/响应字段）。
- 删除 ghost 路由：`POST /api/ops/inventory/batch/upsert`（doc 列但 routes/ 无；实际路径是 `POST /api/ops/catalog/sku/upsert`）
- 修正 `POST /api/order/cancel` 注释（M3 后请求体改为 `{orderId, reason}`）
- 修正 `POST /api/cart/item` etc 写法（M3 重构后多个子路径）

### M10.2 — openapi.v1.yaml 刷新

**Commits**：1
**改动文件**：1（backend/openapi/openapi.v1.yaml 扩展）
**风险**：低（保留 8 path snippets）

- 保留现有 8 path + GeoInput / HealthResponse / 已有 schemas
- 新增 components.schemas：`Address` / `OrderPreviewRequest` / `OrderPreviewResponse` / `OrderCreateRequest` / `OrderCreateResponse` / `AfterSaleApplyRequest` / `AfterSaleApplyResponse` / `Error`
- 给现有 8 path 的 `requestBody` / `responses` 补充 schema $ref（之前是 inline 简述）
- 不扩展到全部 109 path（M10 时间预算 0.5 天；扩展全量会爆超）—— 留 next-milestones 标记 "openapi 渐进完善" 作为 V2 后续运营事项

### M10.3 — project-design + next-milestones + 偏离汇总

**Commits**：1（合并 3 个 doc 改动）
**改动文件**：3（project-design.md / next-milestones.md / 新建 M3-M9-deviations.md）
**风险**：低

- `docs/project-design.md`：§4.2 改成 V2 终态目录树（backend/src/ 13 子目录 + services/ 19 子域 + utils/ 9 + repositories/ 17 + routes/ 18 / 109 routes）；§5.0 改为双小程序架构（C 端 + admin-miniprogram）
- `docs/next-milestones.md`：顶部加 V2 完成标记 + 简要战果；后续运营事项保留
- `docs/refactor/M3-M9-deviations.md`（新建）：聚合 35 项执行期偏离 + plan 主体偏离 ≈ 42 项，按里程碑 / 类别（service 拆分 / 路径迁移 / admin 文件清单 / 数量误判）分类

### M10.F — execution log + plan ✓

**Commits**：1
**改动文件**：2（M10-execution-log.md 新建 + refactor-plan.md M10 ✓）

---

## 四、风险与回滚

| 风险 | 触发 | 缓解 |
|---|---|---|
| **openapi schema 形状选错** | M10.2 扩展 components 时给某 endpoint 错配 schema 名 | 只扩展现有 8 path 的 schema 化，不引入新 path → 0 新增 contract test 攻击面 |
| **api-design.md 描述 endpoint 字段与实现不符** | doc 重写时手抄请求/响应字段 | 优先用 routes/handler/service 实际参数列表 + contract-test.mjs 已断言字段；存疑的标 "（与 routes/xxx.routes.js 对齐）" 引用 |
| **doc 偏离漏统计** | M10.3 汇总不完整 | 不强求完整 42 项—— 标 "执行期记录 35+ 项，plan 主体偏离 ~7 项"，给出文档归档位置即可 |

---

## 五、验收清单

- [ ] M10.1：api-design.md 109 routes 全覆盖（grep `^### \`` 计数）
- [ ] M10.1：删除 ghost 路由 `POST /api/ops/inventory/batch/upsert`
- [ ] M10.2：openapi.v1.yaml 保留 8 path snippets（`contract-test.mjs assertOpenApiDoc` 通过）
- [ ] M10.2：components.schemas 至少 8 个新增（OrderPreview/Create/AfterSale 等核心 c-end 流）
- [ ] M10.3：project-design.md §4.2 反映 V2 终态目录树
- [ ] M10.3：project-design.md §5.0 反映双小程序架构（M9 完成态）
- [ ] M10.3：next-milestones.md 顶部 V2 完成标记
- [ ] M10.3：M3-M9-deviations.md 至少汇总 30+ 项偏离
- [ ] `npm run test:all` 9 脚本全绿（含 contract-test.mjs assertOpenApiDoc）
- [ ] `npm run lint:layers` 0 violations
- [ ] M10.F：refactor-plan.md §六 M10 ✓

---

## 六、不在 M10 范围

- **openapi.v1.yaml 扩展到全部 109 path**：留 next-milestones 标 "V2 后续运营 — openapi 渐进完善"（每个新增 c-end 路径 PR 时补对应 spec section）
- **执行期 SDK 生成 / Postman 集合导出**：openapi 完整后再处理
- **api-design.md 国际化（英文版）**：超 M10 范围

---

## 七、与 refactor-plan 偏离对照

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M10 "重写 openapi.v1.yaml" | 重写 | 改为"刷新 + 扩展 schemas"（保留 8 path snippets 兼容 contract test）| 标本 plan §三 M10.2 |
| § 六 M10 "更新 project-design.md 目录结构图" | 更新 | 同 + §5.0 双小程序 | scope 扩展 |
| § 六 M10 0.5 天 估时 | 0.5 天 | 沙箱内估约 1.5 小时（doc only，无 backend code 改动）| 在估时范围内 |
