# M9 执行日志（C 端剥离 + admin-miniprogram 独立项目）

> 执行日期：2026-05-17（接 M8 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M9 内 3 commit，HEAD = `dd76895`）
> 业务行为改动：**0**（页面物理迁移 + 配置文件裁剪，所有 backend API 与已存在的页面行为不变）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规（M3-M9 持续）
> 估时 vs 实际：plan §六估 1.5 天 → 实际约 1.5 小时（沙箱内只做文件操作，无微信开发者工具验证）

---

## 一、Commit 串

```
dd76895  M9(roundM9.2): clean C-end miniprogram — remove 5 ops pages + trim api/permission + 10 nav jumps
f1e6fe2  M9(roundM9.1): create admin-miniprogram/ skeleton (5 ops pages + utils + app/config)
0d4365b  docs(refactor): add M9 c-end-extract-admin-mp plan  ← M9 起点
```

3 个 M9 commit（plan + 2 实施 + 1 F 等下一格）。

---

## 二、M9 整体战果

| 维度 | M9 之前（M8 end） | M9 之后 | 变化 |
|---|---|---|---|
| 项目根目录小程序数 | 1（miniprogram/）| **2**（miniprogram/ + admin-miniprogram/）| +1 物理边界 |
| miniprogram/ pages 数 | 11 | **6** | -5（5 ops 页迁出）|
| admin-miniprogram/ pages 数 | 0 | **5** | 新建（ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts）|
| miniprogram/utils/api.js 行数 | 755 | **266** | -489（-64.8%）|
| miniprogram/utils/api.js export 数 | 96 | **28** | -68（删 cart / trade / member / dispatch / ops-config / risk / marketing-admin / state-machine / new-user-gift-mgmt 等）|
| miniprogram/utils/permission.js 行数 | 343 | **225** | -118（-34.4%，删 4 角色定义）|
| miniprogram/utils/permission.js 角色枚举 | 5（customer + 4 admin）| **1**（customer 独占）| -4 |
| admin-miniprogram/utils/api.js 行数 | 0 | **328** | 新建，32 export，与源同步 |
| admin-miniprogram/utils/permission.js 行数 | 0 | **320** | 新建，4 角色 |
| 跨页面 nav 跳到 ops 页 | 10 | **0** | 全删（详§四）|
| 跨层违规 baseline | 0 | 0 | 持续 |
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- **物理边界落地**：C 端 / admin 两个独立小程序项目，发布渠道分离、appid 各自独立
- **C 端 api.js 包体减 65%**（attack surface 显著缩小：ops/risk/admin-marketing 端点全无）
- **admin-miniprogram 与源 100% 同 endpoint path**（trim 用 Node AST，避免手抄路径错误）

---

## 三、Round M9.1 — admin-miniprogram 骨架建立

**Commit**：`f1e6fe2`
**新建文件**：29 个
**风险**：低（全部新增文件，无修改）

### 3.1 文件清单
```
admin-miniprogram/
├── app.js, app.json, app.wxss                  ← 直接拷贝 / app.json 5 页面
├── project.config.json                          ← 新建（appid placeholder）
├── sitemap.json                                 ← 直接拷贝
├── pages/
│   ├── ops-console/{index.js,json,wxml,wxss}    ← verbatim from miniprogram/
│   ├── dispatch-board/{index.js,json,wxml,wxss} ← verbatim
│   ├── qa-center/{index.js,json,wxml,wxss}      ← verbatim
│   ├── audit-logs/{index.js,json,wxml,wxss}     ← verbatim
│   └── order-state-alerts/{index.js,json,wxml,wxss} ← verbatim
├── styles/jjjs-tokens.wxss                      ← 直接拷贝
└── utils/
    ├── runtime.js                               ← 直接拷贝
    ├── api.js (328 lines, 32 exports)           ← Node AST 裁剪自源
    └── permission.js (320 lines, 4 roles)       ← 手写（沿 shape）
```

### 3.2 api.js 裁剪策略
源 `miniprogram/utils/api.js`（96 export）通过 `trim_admin_api.js` 脚本按 5 页面 import 集合裁剪：
- 解析所有 `export function NAME(`
- 与 `ADMIN_KEEP` 集合（32 函数）取交集
- 每个保留函数的 source slice **逐字节复制**（避免重写 endpoint 路径出错）
- header 与辅助函数（normalizeActor / request / requestByHttp / requestByCloudContainer）保留
- DEFAULT_ROLE 改为 `"ops"`，DEFAULT_OPERATOR 改为 `"miniapp_admin_ops"`

**经验教训**：第一次手写 admin api.js 时凭记忆改 endpoint 路径，发现 7 处错误：`getOpsDashboardOverview` 漏 windowMinutes 参数、`updateOrderStateMachineConfig` URL 错加 `/update`、`getPermissionPolicy` 写成 `/api/permission/policy`（正：`/api/meta/permissions`）、`listAuditLogs` 路径错（正：`/api/ops/audit/logs`）、`payOrder` 和 `cancelOrder` 写成 path-style（正：query-style POST）。复制后 0 错误。

### 3.3 permission.js 裁剪
ROLE_PERMISSIONS / MENU / BUTTON / DATA_SCOPE 4 套表与源 shape 完全一致，只剔除 customer 条目，保留 ops / warehouse / finance / admin 4 角色。runtime apply*/resolve* 函数 fallback 从 `ROLE_PERMISSIONS.customer` 改为 `ROLE_PERMISSIONS[DEFAULT_ROLE]` 即 ops。

### 3.4 验证（verify_admin_imports.js）
对 5 admin 页面所有 `import { ... } from "../../utils/{api,permission,runtime}"` 取所有名称，与 trimmed exports 集合比对 → **0 missing**。

### 3.5 验收
- `npm run lint:layers` 0 violations
- `npm run test:all` 9/9 全绿
- admin tree 29 files 完整 + app.json pages 列表与 5 pages dir 一一对应

---

## 四、Round M9.2 — C-end 清理

**Commit**：`dd76895`
**改动文件**：31 个（20 删 + 11 改）
**风险**：中（多页面同时改、跨文件 cross-cleanup）

### 4.1 删除 5 个 ops 页目录
```
miniprogram/pages/ops-console/        (4 files)
miniprogram/pages/dispatch-board/     (4 files)
miniprogram/pages/qa-center/          (4 files)
miniprogram/pages/audit-logs/         (4 files)
miniprogram/pages/order-state-alerts/ (4 files)
                                       = 20 files removed
```

### 4.2 修改 miniprogram/app.json
pages 列表 11 → 6：
- 保留：index / member-center / order-list / order-detail / aftersale / aftersale-list
- 删除：qa-center / dispatch-board / ops-console / order-state-alerts / audit-logs

### 4.3 修改 miniprogram/utils/api.js（755 → 266 行）
Node AST 脚本 `trim_cend_api.js` 按 6 C 端页面 import 集合裁剪：
- 保留 28 函数：`getActorContext` / `setActorContext` / `getPermissionPolicy` / `checkAddress` / `createOrder` / `getCatalog` / `matchWarehouse` / `previewOrder` / `reserveOrder` / `reverseAddress` / `claimMemberCoupon` / `getMemberBenefits` / `getMemberProfile` / `listMemberCoupons` / `listOrderItems` / `cancelOrder` / `completeOrderFulfilling` / `getOrderDetail` / `getRealtimeWsUrl` / `payOrder` / `payOrderByWechatCallback` / `startOrderFulfilling` / `applyAfterSale` / `listAfterSaleTickets` / `mockWechatRefundCallback` / `progressAfterSale` / `requestAfterSaleRefund` / `reviewAfterSale`
- 删除 68 函数：cart 7 + trade 3 + dispatch 8（除 matchWarehouse）+ ops-config 9 + risk 9 + marketing-admin 7 + state-machine 4 + new-user-gift-mgmt 3 + catalog-mgmt 6 + inventory-mgmt 2 + member-admin 1（adjustPoints）+ finance 5 + audit 1 + permission-admin 3
- header 注释加 C 端版本说明

### 4.4 修改 miniprogram/utils/permission.js（343 → 225 行）
ROLE_PERMISSIONS / MENU / BUTTON / DATA_SCOPE 4 套表删除 ops / warehouse / finance / admin 4 角色定义，只保留 customer 单条目。runtime apply*/resolve* shape 完全不变，DEFAULT_ROLE 仍为 `"customer"`。

### 4.5 删除 10 处 ops 页导航跳转
plan §三写"5 处"，实测 **10 处**——纯失算（plan §七已标偏离）。详细：

| 文件 | 删除方法 | 删除按钮（wxml）|
|---|---|---|
| `pages/order-list/index.js` | `onTapOpenDispatchBoard` / `OpenAuditLogs` / `OpenOpsConsole` / `OpenQaCenter` | 4 按钮 |
| `pages/aftersale-list/index.js` | `onTapOpenAuditLogs` | 1 button block (data-after-sale-id) |
| `pages/index/index.js` | `onTapOpenDispatchBoard` / `OpenOpsConsole` / `OpenQaCenter` | 3 按钮 |
| `pages/order-detail/index.js` | `onTapOpenDispatchBoard` / `OpenAuditLogs` | 2 按钮 |
| **合计** | **10 方法** | **10 按钮** |

清理通过 `clean_*.js` Node 脚本（line-range 删除 + 末尾 method 的尾随逗号修正）。

### 4.6 aftersale-list 多角色考量
该页同时承载 customer（read tickets）+ admin（review / progress / refund / mockCallback）。后者通过 `canReview` / `canProgress` 等 permission 字段 `wx:if` 门禁：C 端 customer 角色这些 flag 全为 `false`，对应按钮 wxml 不渲染。

因此**保留** `reviewAfterSale` / `progressAfterSale` / `requestAfterSaleRefund` / `mockWechatRefundCallback` 4 个 export 在 C 端 api.js（端点均为 `/api/aftersale/*` 非 `/api/ops/*`，backend 自身已 role-gated）。admin 用户走 admin-miniprogram，不接触此页。

### 4.7 验证
- `verify_cend.js` 检查 6 C 端页面 imports → **0 missing**
- 全 miniprogram 树 grep 5 ops 页名 → **0 dangling refs**
- `npm run lint:layers` 0 violations
- `npm run test:all` 9/9 全绿（含 `c-end-api-contract` 脚本继续跑通）

---

## 五、与 refactor-plan 偏离对照

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M9 "5 处导航跳转" | 5 | **10**（order-list 4 + aftersale-list 1 + index 3 + order-detail 2）| 该 plan 显著漏点；M9.2 全部清理 + 本 log §四.5 标注 |
| § 六 M9 验收 "C 端 pages 只剩 14 个目录" | 14 | 实测 **6**（设计文档与现实差异）| 验收按"删 5 ops 页 + 保留 6 customer 页"实际状态记录 |
| § 4.1 admin utils 含 `shop-state.js` | 提及 | miniprogram/utils/ 当前不含 shop-state.js（M6 era 创建过已删除）| 不拷贝（plan §三显式标）|
| § 4.1 admin config/feature-flags.js | 提及 | miniprogram/config/ 不存在 | 不创建（plan §三显式标）|
| § 4.2 C 端 utils/api.js "ops 端点 only" 删除 | grep `/api/ops/` | 实际还需删除 dispatch（非 board 的）/ cart / trade / member-admin / state-machine / new-user-gift-mgmt 等多个非 `/api/ops/` 前缀的 admin 函数 | 改为按 "6 customer 页 import 集合取并集" 精确裁剪 |

---

## 六、🎉 项目根目录终态（M9 完成）

```
wechat-liquor-mall/
├── backend/                         ← M3-M8 完成（73-line server.js）
├── miniprogram/                     ← C 端独立小程序（M9.2 收口）
│   ├── pages/                       (6 dirs: index/member-center/order-list/order-detail/aftersale/aftersale-list)
│   ├── utils/api.js                 (266 lines, 28 exports)
│   ├── utils/permission.js          (225 lines, customer-only)
│   ├── utils/runtime.js
│   ├── styles/jjjs-tokens.wxss
│   ├── assets/
│   └── app.{js,json,wxss}           (6-page pages list)
├── admin-miniprogram/               ← admin 独立小程序（M9.1 新建）
│   ├── pages/                       (5 dirs: ops-console/dispatch-board/qa-center/audit-logs/order-state-alerts)
│   ├── utils/api.js                 (328 lines, 32 exports)
│   ├── utils/permission.js          (320 lines, 4 admin roles)
│   ├── utils/runtime.js
│   ├── styles/jjjs-tokens.wxss
│   └── app.{js,json,wxss} + project.config.json + sitemap.json
└── docs/refactor/                   ← M0-M9 plan + execution log
```

---

## 七、验收清单核对

| 项 | 状态 |
|---|---|
| M9.1：admin-miniprogram/ 目录存在含 5 ops 页 + utils + app + project.config + sitemap | ✅ 29 files |
| M9.1：admin/utils/api.js 只含 admin 必需端点 | ✅ 32 exports, 0 missing on 5 pages import |
| M9.1：admin/utils/permission.js 不含 customer 条目 | ✅ 4 admin roles only |
| M9.2：miniprogram/pages/ 5 ops 页删除 | ✅ 20 files removed |
| M9.2：miniprogram/app.json pages 列表 11 → 6 | ✅ |
| M9.2：导航跳转删除 | ✅ 10 处（plan 漏点 5 处）|
| M9.2：miniprogram/utils/api.js 不含 admin/ops 端点 | ✅ 96 → 28 exports |
| M9.2：miniprogram/utils/permission.js 只含 customer | ✅ 343 → 225 lines |
| `npm run test:all` 9 脚本全绿（含 c-end-api-contract）| ✅ |
| `npm run lint:layers` 0 违规 | ✅ |

---

## 八、不在 M9 范围

- **admin-miniprogram 微信开发者工具实际加载验证**：沙箱无法跑，留 sync 到 macOS 后用户在微信开发者工具中：①填充真实 admin appid 替换 `touristappid` placeholder；②加载 admin-miniprogram/ 目录；③逐页面打开（ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts）确认渲染正常
- **C 端关键路径手动走查**（plan §4.3 第三步）：同上，留手动 —— 用户扫码进入 C 端小程序，跑一遍 index → 选仓 → 浏览 → 下单 → 订单详情 → 售后申请的完整链路
- **docs/api-design + openapi.v1.yaml 重写**：M10 任务，统一收口 API 契约文档

---

## 九、下一步：M10 — 文档对齐与 OpenAPI 固化

按 `docs/refactor-plan.md` § 六 M10：
- 重写 `docs/api-design.md`：基于 V2 终态的 `backend/src/routes/` 18 文件 109 routes
- 固化 `docs/api/openapi.v1.yaml`：与 backend/scripts/c-end-api-contract.mjs / contract-test.mjs 对齐
- 更新 `docs/project-design/` 目录结构图：反映 backend/src/ 13 子目录 + 双小程序根目录格局

V2 重构主体（M3-M8）+ C 端/admin 物理分离（M9）至此完成。M10 处理文档收口。
