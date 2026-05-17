# M8 执行日志（老代码清理 + server.js 最终瘦身）

> 执行日期：2026-05-17（接 M7 收尾后同 session 续）
> 分支：`refactor/v2-layered`（M8 内 9 commit，HEAD = `f0142d0`，M8.F 后再前进一格）
> 业务行为改动：**0**（11 个文件位置变更，0 业务逻辑修改）
> 测试结果：9 脚本全程绿，`lint:layers` 0 违规
> 估时 vs 实际：plan 估 0.5 天 → 实际约 2 小时

---

## 一、Commit 串

```
f0142d0  M8(roundM8.8): refresh ESLint baseline (V2 重构主体完成态)
93c7327  M8(roundM8.7): slim server.js to 73 lines (≤80 target met)
27229d2  M8(roundM8.6): split product-center.js → services/catalog/{catalog,inventory}.service.js + catalog-store
f08aac8  M8(roundM8.5): split c-end-shop.js → services/shop/ + services/address/
53521d0  M8(roundM8.4): move data.js → services/warehouse/data.service.js
73b74da  M8(roundM8.3): move idempotency.js → services/order/idempotency.service.js
35002ef  M8(roundM8.2): move relational-map-store.js → repositories/
a02c06d  M8(roundM8.1): migrate 6 utility files to utils/ (mega direct move)
7838c2f  docs(refactor): add M8 cleanup plan          ← M8 起点
```

9 个 M8 commit（plan + 8 实施 + 1 F）。

---

## 二、M8 整体战果

| 维度 | M8 之前（M7 end） | M8 之后 | 变化 |
|---|---|---|---|
| `server.js` 行数 | 221 | **73** | -148（-67%）✓ ≤80 target |
| `backend/src/` 根目录 .js 文件数 | 12 | **2** | 仅余 server.js + bootstrap.js |
| `services/` 子域数 | 16 | **19** | +3（shop / address / catalog）|
| `utils/` 文件数 | 3（M1） | **9** | +6（M8.1 mega move）|
| `repositories/` 文件数 | 16 | **17** | +1（relational-map-store）|
| 跨层违规 baseline 状态 | M0 一次性快照 0（保留 M0 元数据）| V2 完成态 0 | 元数据 finalize |
| 已迁移 god-files 累计 | 13 | **20** | +7（c-end-shop / product-center / idempotency / data / cart-service 之前 + 6 utilities 文件搬）|
| 测试脚本 / 全绿 | 9 / ✅ | 9 / ✅ | 持续 |

**关键里程碑**：
- backend/src/ **根目录终态**：只剩 `server.js` (73 行) + `bootstrap.js`（entrypoint），其它全部移到 services/ utils/ repositories/
- **server.js 突破 ≤80 行**（73）：纯基础设施 wiring，零业务逻辑
- **3 个新 services 子域**：shop / address / catalog（最后一波 god-file split）

---

## 三、Round M8.1 — 6 utility → utils/（mega）

**Commit**：`a02c06d`

6 个根目录 utility 文件直搬到 `utils/`：

| 文件 | 调用方 |
|---|---|
| logger.js | 18 |
| lbs.js | 10 |
| alerts.js | 4 |
| route.js | 3 |
| geo.js | 1 |
| geocoder.js | 1 |

**Import path 更新**：27 个文件，按 caller depth：
- 根目录（`./xxx.js`） → `./utils/xxx.js`
- 1 级子目录（`../xxx.js`） → `../utils/xxx.js`
- 2 级子目录（`../../xxx.js`） → `../../utils/xxx.js`

**中途修复**：sed 替换初版 over-adjusted intra-utils references（utils/route.js 内部 `./lbs.js` 被错误改成 `./utils/lbs.js`），M8.1 内 fixed。

---

## 四、Round M8.2 — relational-map-store.js → repositories/

**Commit**：`35002ef`

43 行 SQL helper（3 export：`ensureStoreTable / loadStoreMap / persistStoreGroup`）→ `repositories/relational-map-store.js`。

单个 caller：`repositories/map-store-repository.js` 的 import `../relational-map-store.js` → `./relational-map-store.js`（now same dir）。

**doc 偏离**：plan §3.2 "与 map-store-repository 合并"。M8.2 不合并，保留独立 SQL helper —— cleaner: SQL primitives separate from Map persistence pattern。

---

## 五、Round M8.3 — idempotency.js → services/order/idempotency.service.js

**Commit**：`73b74da`

151 行 idempotency cache 核心实现 → `services/order/idempotency.service.js`。

**doc 偏离**：plan §3.2 "薄包装"。实际 `middlewares/idempotency-wrapper.js`（M3 Round A）已经是薄包装；idempotency.js 是核心实现。M8.3 把核心实现搬到 plan 指定的 services/order/。

---

## 六、Round M8.4 — data.js → services/warehouse/data.service.js

**Commit**：`53521d0`

191 行 fixture（warehouses array + catalogByWarehouse map + upsertCatalogItem + updateCatalogStock）→ `services/warehouse/data.service.js`。10 个 import site 更新。

**doc 偏离**：plan §3.2 "DDL → bootstrap，运行时缓存 → repo"。M1 Round 2 已把 DDL 抽出，data.js 剩下全是 fixture 数据（无运行时缓存）。M8.4 整体搬到 warehouse 域 owner 位置。

---

## 七、Round M8.5 — c-end-shop.js 拆 shop + address

**Commit**：`f08aac8`

430 行 god-file 按职责拆 2 子 service：

**services/shop/shop.service.js**（~210 行 / 7 export）—— shop 展示组装：
`inferCategoryId / listShopCategories / listShopBanners / listShopProducts / getShopProduct / buildShopHome / enrichCartForShop`。Schema：shop_categories + shop_banners。

**services/address/address.service.js**（~120 行 / 4 export）—— 用户地址 CRUD：
`listUserAddresses / upsertUserAddress / setDefaultUserAddress / deleteUserAddress`。Schema：user_addresses。

`ensureShopSchema` 一拆二（shop schema + address schema 各自 ensure）—— domain ownership 清晰。

**doc 偏离**：plan §3.2 "c-end-shop.js 拆 warehouse + shop"。warehouse 部分（buildDispatchDecision）M4.1 已抽出；M8.5 拆剩下的 shop + address。

---

## 八、Round M8.6 — product-center.js 拆 catalog + inventory + store

**Commit**：`27229d2`

640 行 god-file 拆 3 个文件 + 1 个 store 单例（mirror marketing-store pattern）：

**services/catalog/catalog-store.js**（~40 行）—— 共享 store（spus / skuRules / inventoryBatchesByWhSku maps + schedulePersist）

**services/catalog/catalog.service.js**（~520 行 / 6 export）—— SPU/SKU + 价格 + 展示：
`listSpuCatalog / listSkuCatalog / upsertSpu / upsertSkuRule / getWarehouseCatalogItems / resolveSkuOrderLine` + `refreshCatalogStockByBatches` (exported for inventory to call)

**services/catalog/inventory.service.js**（~80 行 / 2 export）—— 仓库批次：
`listInventoryBatches / upsertInventoryBatch` —— upsertInventoryBatch 调 catalog.service.refreshCatalogStockByBatches（inventory → catalog 单向 forward）

**中途修复**：catalog.service.js 初稿包含重复 `parseRuleTs` 定义（COMMON_HELPERS 一份 + extracted block 一份），lint catch 后删重复。

---

## 九、Round M8.7 — server.js slim 221 → 73 行 ✓

**Commit**：`93c7327`

| 维度 | M7 end | M8.7 |
|---|---|---|
| total | 221 | **73** |
| blank | 37 | 7 |
| comment | 72 | **2**（只剩文件头 2 行） |
| code | 112 | **64** |

清理 + 紧凑动作：
- 删 72 行 historical trail comments（"X 已迁至 services/Y/Z（M3 Round W）" 完整记录在 docs/refactor/M*-execution-log.md）
- 23 个 import 行（部分 multi-name compact）
- 5 sweeper hookup：抽 `envSec(key, def)` helper 复用 3 个 env-driven intervalMs
- `if (process.getMaxListeners() < 64) process.setMaxListeners(64)` inline single line
- `express.json` verify callback inline
- openApiSecurity log: ternary single call `(sec.ready ? logInfo : logWarn)(eventName, fields)`

server.js 最终结构（73 行）：
- 23 lines imports
- 2 lines app setup
- 3 lines state-machine guard wire
- 5 lines middleware + routes register
- 2 lines WS attach
- 14 lines server.listen + startup log
- 1 helper（envSec）+ 5 sweeper hookups（~20 lines）
- 0 业务逻辑

---

## 十、Round M8.8 — ESLint baseline 刷新

**Commit**：`f0142d0`

- generatedAt: `2026-05-14T09:54:53.551Z` (M0) → `2026-05-17` (M8)
- note: M0 期望 "M1-M8 期间应单调下降至 0" → V2 完成态 "0 跨层违规，M0 baseline 14 条 → M1 Round 2 reset 0 → M2-M8 持续维持"
- total: 0 → 0（始终如一）
- violations: [] → []（始终如一）

**plan §六 M8 'ESLint baseline 白名单清空' 验收**：实际白名单从 M1 Round 2 起就一直是空，M8.8 是元数据 finalize 性质。

---

## 十一、规划 vs 现实的偏差

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 3.2 `data.js` "DDL→bootstrap/runtime→repo" | 拆 2 处 | DDL 在 M1 R2 已搬；data.js 剩纯 fixture | M8.4 整体搬 warehouse |
| § 3.2 `c-end-shop.js` 拆 warehouse + shop | 2 子 | warehouse 部分 M4.1 已抽；M8.5 拆剩 shop + address | OK |
| § 3.2 `idempotency.js` "薄包装" | 薄包装 | 薄包装在 M3 已建 middleware；core impl 由 M8.3 搬 | OK |
| § 3.2 `relational-map-store` "合并 map-store-repository" | 合并 | M8.2 保留独立 | doc 偏离 |
| § 3.2 `product-center.js` "拆 SPU/SKU + inventory" 2 子 | 2 子 | 实际 3 个文件（catalog + inventory + catalog-store 单例）| store 单例 mirror M6 marketing-store；plan 没说但 marketing-store M6 已确立 pattern |
| § 六 M8 "server.js ≤80 行" | 80 硬限 | 73 行 | ✓ 达标 |
| § 六 M8 "ESLint baseline 白名单清空" | 清空 | 实际从 M1 起就是空；M8.8 只刷新元数据 | 实质等价 |

---

## 十二、🎉 backend/src/ 终态（M8 完成）

```
backend/src/
├── bootstrap.js              ← entrypoint（保留）
├── server.js                 ← 73 行 infrastructure wiring
├── .eslint-layer-baseline.json  ← 0 violations
│
├── bootstrap/                ← M1 R2（DB / schema / seeds）
├── config/                   ← M1 R1（constants.js + 28 constants）
├── jobs/                     ← M1 R3（5 sweeper schedulers）
├── middlewares/              ← M1-M3（auth / trace / error-handler / idempotency-wrapper）
├── realtime/                 ← M1 R3（ws-server）
├── repositories/             ← M1 R2 + M8（17 文件：domain repos + state-store + map-store + relational-map-store）
├── routes/                   ← M2-M7（18 文件，109 routes）
├── services/                 ← M3-M8（19 子域）
└── utils/                    ← M1 + M8（9 文件：monitoring/storage-meta/wechat-open-api-security/alerts/geo/geocoder/lbs/logger/route）
```

**services/ 19 子域**（M8 后终态）：
- core domains: order (7) / aftersale (5) / payment (3) / trade (1)
- physical: dispatch (1) / warehouse (2) / inventory (1)
- commerce: catalog (3) / shop (1) / address (1) / cart (1) / coupon (2) / member (1) / marketing (6)
- meta: risk (2) / permission (1) / audit (1) / finance (1) / ops (1)

---

## 十三、验收清单核对

| 项 | 状态 |
|---|---|
| M8.1：6 utility → utils/（27 import site 切完）| ✅ |
| M8.2：relational-map-store → repositories/ | ✅ |
| M8.3：idempotency.js → services/order/ | ✅ |
| M8.4：data.js → services/warehouse/（10 import site）| ✅ |
| M8.5：c-end-shop.js 拆 shop + address | ✅ |
| M8.6：product-center.js 拆 catalog + inventory（+ catalog-store 单例）| ✅ |
| M8.7：server.js ≤80 行 ✅ 73 行 | ✅ |
| M8.8：.eslint-layer-baseline.json 刷新 | ✅ |
| `find backend/src -maxdepth 1 -name '*.js' \| wc -l` ≤ 2 | ✅ 实际 2（server.js + bootstrap.js）|
| `npm run test:all` 9 脚本全绿 | ✅ |
| `npm run lint:layers` 0 违规 | ✅ |

---

## 十四、下一步：M9 — C 端剥离 + admin-miniprogram

按 `docs/refactor-plan.md` § 六 M9：

**范围**：
- 按 §四 落地 admin-miniprogram 项目骨架
- 删除 C 端 5 个运营/履约页面 + 5 处导航
- 跑 c-end-api-contract + 手动 C 端关键路径
- 验收：admin-miniprogram 在微信开发者工具能加载、5 页面能进入；C 端 pages/ 只剩页面设计文档列出的 14 个目录

**M9 之后 M10** 文档对齐与 OpenAPI 固化（重写 api-design + openapi.v1.yaml + 更新 project-design 目录结构图）。

V2 重构主体（M3-M8）至此完成；M9-M10 处理 C 端 + 文档收口。
