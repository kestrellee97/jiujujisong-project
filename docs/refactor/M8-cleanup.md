# M8 — 老代码清理 + server.js 最终瘦身

> 里程碑：M8
> 范围：backend/src/ 根目录残留 11 个文件搬到正确位置 + server.js 瘦到 ≤80 行 + ESLint baseline 格式刷新
> 业务代码改动：**仅物理迁移与显式接口化**，业务规则与字段值零变化
> 估时：~半天（plan §六 估 0.5 天）
> 前置：M7 收口（V2 重构主体收官，refactor/v2-layered HEAD = `2055def`）
> 解锁：M9（C 端剥离）

---

## 一、M8 目的

M3-M7 完成了 server.js god-file 拆分 + 路由迁移主体工作。M8 清理"未迁移的旧文件"残留：

- `backend/src/` 根目录现状（M7 末 12 个 *.js 文件）→ M8 后剩 1 个（`server.js`）+ `bootstrap.js`（entrypoint）
- server.js 从 221 行 → ≤80 行（M7 末已经只有 112 code + 72 trail comments + 37 blanks；M8 砍 trail comments + 紧凑代码）
- ESLint baseline 已经是 0 违规（M0-M7 持续清零），M8 `--init` 刷新 JSON

M8 之后 backend/src/ 结构：
```
backend/src/
├── bootstrap.js             ← entrypoint
├── server.js                ← ≤80 lines wiring
├── bootstrap/               ← M1
├── config/                  ← M1
├── jobs/                    ← M1
├── middlewares/             ← M1-M2
├── realtime/                ← M1
├── repositories/            ← M1
├── routes/                  ← M2-M7 (18 domain files)
├── services/                ← M3-M8 (16 subdomains)
└── utils/                   ← M1 + M8 (8 files: monitoring/wechat-open-api-security/storage-meta + 6 M8 utilities)
```

---

## 二、9 个子轮次切分

### M8.1 — 6 utility → utils/（mega 直搬）

**Commits**：1
**改动文件数**：~35（6 新建 + 30+ import site）
**风险**：低

6 个 utility 文件按 plan §3.2 "直接搬迁 → utils/{geo,geocoder,lbs,route,logger,alerts}.js"：

| 文件 | 调用方数 | 目标 |
|---|---|---|
| logger.js | 18 | utils/logger.js |
| lbs.js | 10 | utils/lbs.js |
| alerts.js | 4 | utils/alerts.js |
| route.js | 3 | utils/route.js |
| geo.js | 1 | utils/geo.js |
| geocoder.js | 1 | utils/geocoder.js |

所有 import path：`./xxx.js` / `../xxx.js` → `./utils/xxx.js` / `../utils/xxx.js`。

### M8.2 — relational-map-store.js → repositories/

**Commits**：1
**改动文件数**：2
**风险**：低

`backend/src/relational-map-store.js`（43 行 / 3 export）只被 `repositories/map-store-repository.js` 调用，搬到 repositories/ 同级即可：路径 `../relational-map-store.js` → `./relational-map-store.js`。

### M8.3 — idempotency.js → services/order/idempotency.service.js

**Commits**：1
**改动文件数**：2
**风险**：低

`backend/src/idempotency.js`（151 行）只被 `middlewares/idempotency-wrapper.js` 调用。按 plan §3.2 → `services/order/idempotency.service.js`（薄包装）。

### M8.4 — data.js → services/warehouse/data.service.js

**Commits**：1
**改动文件数**：~11
**风险**：低-中（10 个 import site）

`backend/src/data.js` 现在是运行时 fixture（warehouses + catalogByWarehouse 等），不是 DDL seed（M1 Round 2 已把 DDL 移到 bootstrap/schema.js）。搬到 `services/warehouse/data.service.js` —— warehouse 域 owner。10 个 import site 全部切。

### M8.5 — c-end-shop.js 拆 services/shop/ + services/address/

**Commits**：1
**改动文件数**：~5
**风险**：中（430 行拆 2 个 service）

按 plan §3.2 拆分思路：

**`services/shop/shop.service.js`**（shop 展示部分）：
- `inferCategoryId`、`listShopCategories`、`listShopBanners`、`listShopProducts`、`getShopProduct`、`buildShopHome`、`enrichCartForShop`

**`services/address/address.service.js`**（用户地址 CRUD）：
- `listUserAddresses`、`upsertUserAddress`、`setDefaultUserAddress`、`deleteUserAddress`

Import site（3 个 routes）：
- routes/shop.routes.js → 切 shop.service
- routes/cart.routes.js → 切 shop.service（enrichCartForShop）
- routes/address.routes.js → 切 address.service

### M8.6 — product-center.js 拆 services/catalog/{catalog,inventory}.service.js

**Commits**：1
**改动文件数**：~5
**风险**：中（640 行拆 2 个 service）

按 plan §3.2 "拆 SPU/SKU 与 inventory"：

**`services/catalog/catalog.service.js`**（SPU/SKU 主体，6 export）：
- `listSpuCatalog`、`listSkuCatalog`、`upsertSpu`、`upsertSkuRule`、`getWarehouseCatalogItems`、`resolveSkuOrderLine`

**`services/catalog/inventory.service.js`**（库存批次，2 export）：
- `listInventoryBatches`、`upsertInventoryBatch`

Import site（3 个）：
- services/order/order.service.js
- routes/catalog.routes.js
- (c-end-shop.js / shop.service.js after M8.5)

### M8.7 — server.js slim ≤ 80 行

**Commits**：1
**改动文件数**：1
**风险**：低

清除 72 行历史 trail 注释 + 紧凑 imports + 紧凑 sweeper hookup → 砍到 ≤80 行实际行数。

`server.js` M7 末构成：
- 17 行 imports（含一些 multi-line block）
- 8 行 app setup
- ~10 行 middleware + guard wire
- ~50 行 startup + 5 sweeper hookup
- **72 行历史 trail 注释**（M2-M7 移动记录）
- 37 行 blanks

M8 删除注释后预计 ~110 行；进一步 compact imports + sweeper hookup 可达 ~80。如有需要打包 sweeper hookup 进一个 helper（但增加抽象，weighing trade-off）。

### M8.8 — ESLint baseline 刷新

**Commits**：1
**改动文件数**：1
**风险**：0

`backend/.eslint-layer-baseline.json` 当前已是 `{"total": 0, "violations": []}` —— 但 generatedAt 是 M0（2026-05-14）+ note 写 "M1-M8 期间应单调下降至 0"。

M8.8 重跑 `npm run lint:layers:baseline:init` 刷新：
- `generatedAt` 更新到 M8 完成日期
- `note` 改成 "V2 重构主体完成（M0-M8），0 跨层违规"
- 文件结构不变

### M8.F — execution log + plan ✓

**Commits**：1

- 新建 `docs/refactor/M8-execution-log.md`
- 更新 `docs/refactor-plan.md` § 六 M8 段加 ✓ 状态块

---

## 三、风险与回滚

| 风险 | 触发场景 | 缓解 |
|---|---|---|
| **18 个 logger.js import site 切错** | M8.1 全工程 sed 替换可能匹配错路径 | 用 Python 精确 path-only 替换，verify 0 个旧路径残留 |
| **c-end-shop.js 拆 2 service 时 helper 在两边都需要** | 共享私有 helper（如 now / toAmount 等） | 跟 M5.2 / M6.1 体例：duplicate 私有 helper 到各自文件 |
| **product-center.js 拆 catalog/inventory 时跨子模块调** | catalog 函数可能调 inventory 函数（如 resolveSkuOrderLine 查批次） | grep 验证；如有跨调，inventory 函数 export 后 catalog 导入（单向 forward） |
| **server.js slim 后某 wire 漏配** | 删注释时不小心删代码 | Python 精确删 trail comment 行（startswith `// X 已迁至`），保留所有非 trail 注释 |

---

## 四、验收清单

- [ ] M8.1：6 utility 文件全部进 utils/，原位置删除，~30+ import site 切完
- [ ] M8.2：relational-map-store.js 进 repositories/，原位置删除
- [ ] M8.3：idempotency.js 进 services/order/，原位置删除
- [ ] M8.4：data.js 进 services/warehouse/，原位置删除
- [ ] M8.5：c-end-shop.js 拆 services/shop/ + services/address/，原位置删除
- [ ] M8.6：product-center.js 拆 services/catalog/{catalog,inventory}.service.js，原位置删除
- [ ] M8.7：server.js ≤ 80 行
- [ ] M8.8：.eslint-layer-baseline.json 刷新（generatedAt + note）
- [ ] `find backend/src -maxdepth 1 -name '*.js' | wc -l` ≤ 2（只剩 server.js + bootstrap.js）
- [ ] `npm run test:all` 9 脚本全绿
- [ ] `npm run lint:layers` 0 违规
- [ ] M8.F：execution log + plan ✓

---

## 五、不在 M8 范围

- **server.js 进一步抽象**（如 sweeper hookup 抽成 jobs/index.js）—— 不做，wiring code 留 server.js 更直观
- **C 端剥离**（admin-miniprogram）→ M9
- **`docs/api-design.md` / openapi 重写** → M10
- **第 3 方依赖升级 / Node 版本切换** → 不在 V2 重构范围
- **state-machine guard wire 抽到 bootstrap**（当前 server.js L72-78 注入）—— wire 量很小，留 server.js 更易追踪

---

## 六、与 refactor-plan 偏离对照（M8 plan 阶段已识别）

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 3.2 `data.js` "DDL → bootstrap，运行时缓存 → repo" | 拆 2 处 | M1 Round 2 已把 DDL 抽到 bootstrap/schema.js；data.js 现在是纯 fixture 数据（warehouses array），无运行时缓存 | 整体搬 services/warehouse/data.service.js |
| § 3.2 `c-end-shop.js` 拆 warehouse + shop 2 个 service | 2 子 | warehouse 部分 M4.1 已抽到 services/warehouse/warehouse.service.js（buildDispatchDecision）。M8.5 拆剩下的 shop + address 2 个子文件 | 沿用 M4.1 已抽，M8.5 处理剩下的 |
| § 3.2 `idempotency.js` "薄包装" | 薄包装 | M3 已建 middlewares/idempotency-wrapper.js；idempotency.js 本身（151 行）是核心实现，应进 services/order/ 而非"薄包装" | 整体搬 services/order/idempotency.service.js |
| § 3.2 6 utility 文件 → utils/ | 直接搬 | 无偏离 | — |
| § 3.2 `relational-map-store.js` "与 map-store-repository 合并" | 合并 | M8.2 不合并，保留独立（cleaner: SQL helper 单独文件，map-store-repository 走 import） | doc 偏离标注 |
| § 六 M8 "server.js ≤ 80 行" | 80 行硬限 | 实测预计 80-110 之间，硬撑到 80 需要打包 sweeper hookup 入 helper，trade-off | 努力达 80；如最终 80-95 间作为接受值 |
