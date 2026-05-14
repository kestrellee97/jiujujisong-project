# M0 — 准备：测试安全网与跨层规则

> 里程碑：M0
> 范围：补回归测试 + 配静态规则
> 业务代码改动：**0 行**（不动 backend/src 任何 .js，不动 miniprogram 任何文件）
> 估时：0.5 天（约 4 小时）
> 前置：无 | 解锁：M1-M10 全部可启动

---

## 一、M0 的目的

V2 重构选择「整块重写一次到位」，但当前测试覆盖只有 73%，5 个关键空白（订单状态机 / 履约完成 / 订单过期 / 售后进度 / 骑手定位）正好压在最重的 M3-M5 三个里程碑头上。M0 不动业务，先做两件事：

1. **快照当前行为**：用 5 个新脚本对着**现行 server.js** 跑通，把"今天的正确行为"用断言固化下来。重构期任何里程碑跑红这些脚本，就说明改坏了，立即 revert。
2. **加跨层守门**：给 backend/src 套一层 ESLint 规则，按项目结构设计文档的红线写死（如 routes 不能 require repositories）。M0 时给现有所有违规加 baseline 白名单（一次性放过），后续每个里程碑切到新结构时清理对应白名单——白名单清空之日，就是层级合规之时。

---

## 二、本里程碑产出物清单

### 2.1 新增文件（共 8 个）

| 文件 | 类型 | 说明 |
|---|---|---|
| `backend/scripts/order-state-machine-regression.mjs` | 测试脚本 | 状态机定义 + 配置变更 + 异常告警 |
| `backend/scripts/order-fulfillment-regression.mjs` | 测试脚本 | fulfill/start → complete → expire/run 全链 |
| `backend/scripts/aftersale-progress-regression.mjs` | 测试脚本 | 售后 progress 状态流转 |
| `backend/scripts/rider-location-regression.mjs` | 测试脚本 | 骑手位置上报 + track 查询 |
| `backend/scripts/permission-policy-regression.mjs` | 测试脚本 | 权限策略读 / 写 / 灰度生效 |
| `backend/.eslintrc.cjs` | 规则配置 | 跨层 import 限制规则 |
| `backend/.eslint-layer-baseline.json` | 白名单 | M0 时一次性记录现有违规 |
| `docs/refactor/M0-execution-log.md` | 执行记录 | M0 跑完后由我填写实际结果与脚本统计 |

### 2.2 修改文件（共 1 个）

| 文件 | 修改类型 | 说明 |
|---|---|---|
| `backend/package.json` | 加 npm script | 新增 7 条 script（5 个新脚本 + 2 个聚合 + lint） |

### 2.3 不修改的范围（重点声明）

- `backend/src/**` — 一行不动
- `miniprogram/**` — 一行不动
- `backend/openapi/**` — 不动
- `docs/*.md` 除 refactor/ 子目录外 — 不动
- 既有 4 个测试脚本 — 不动
- 数据库 / migration — 不动

---

## 三、5 个 Tier-1 测试脚本的详细规划

### 通用约定（与现有 4 脚本风格对齐）

```js
// 端口分配（避开既有 3110/3120/3121/3122）
const PORT = Number(process.env.<NAME>_PORT || <分配端口>);
const DB_PATH = join(process.cwd(), "data", `<name>-${Date.now()}-${rand}.db`);

// 启动方式：spawn src/bootstrap.js + 临时 SQLite
// 健康检查：waitForHealth() 轮询 /health
// 失败模型：throw Error，进程非零退出
// 清理:KEEP_DB=1 保留（调试用）
// 头：x-role + x-operator + content-type
```

端口分配：
| 脚本 | 端口 |
|---|---|
| order-state-machine-regression | 3130 |
| order-fulfillment-regression | 3131 |
| aftersale-progress-regression | 3132 |
| rider-location-regression | 3133 |
| permission-policy-regression | 3134 |

---

### 3.1 `order-state-machine-regression.mjs`

**覆盖接口**（来源：server.js 4706-4872）：
- `GET /api/ops/order-state-machine` （ops/admin）
- `POST /api/ops/order-state-machine/preview` （admin）
- `POST /api/ops/order-state-machine` （admin）
- `GET /api/ops/order-state-machine/alerts` （ops/finance/admin）

**测试用例**：

| # | 用例 | 关键断言 |
|---|---|---|
| 1 | GET 拿到当前状态机定义 | `definition.states` 非空数组；包含至少 `UNPAID/PAID/FULFILLING/COMPLETED/CANCELLED/EXPIRED` 几个核心状态 |
| 2 | POST preview 合法迁移 `PAID → FULFILLING` | `nextState === "FULFILLING"`、`allowed === true` |
| 3 | POST preview 非法迁移 `COMPLETED → PAID` | `allowed === false` 且返回原因 |
| 4 | POST 修改一条迁移规则（如改超时分钟数） | 200；再 GET 验证生效 |
| 5 | POST 提交一份明显违规的配置（如缺失 PAID 状态） | 4xx + 错误码 |
| 6 | GET alerts 拿到告警列表 | `alerts` 是数组（首次为空允许） |
| 7 | 鉴权：customer 角色访问任意 ops/order-state-machine → 403 | 状态码 403 |

**前置数据准备**：无（纯配置接口）

---

### 3.2 `order-fulfillment-regression.mjs`

**覆盖接口**（来源：server.js 6423-6470）：
- `POST /api/order/fulfill/start`
- `POST /api/order/fulfill/complete`
- `POST /api/order/expire/run`

**测试用例**：

| # | 用例 | 关键断言 |
|---|---|---|
| 1 | 创建已支付订单 → fulfill/start | `order.status === "FULFILLING"`、有 `fulfillStartedAt` 时间戳 |
| 2 | 已 FULFILLING 订单再次 fulfill/start | 幂等或 4xx，断言不会变成奇怪状态 |
| 3 | fulfill/complete | `order.status === "COMPLETED"`，触发会员积分增加（验 `/api/member/profile`） |
| 4 | UNPAID 订单调 fulfill/complete | 4xx，状态不变 |
| 5 | 创建一个 UNPAID 订单 → expire/run | 该订单 `status === "EXPIRED"` |
| 6 | 同一 expire/run 重跑 | 不会把已 EXPIRED 改成其它，幂等 |
| 7 | PAID 订单不被 expire 误清 | 状态保持 PAID |

**前置数据准备**：复用 e2e-regression 的 `createPaidOrder()` helper（同文件内复制一份）

---

### 3.3 `aftersale-progress-regression.mjs`

**覆盖接口**（来源：server.js 5405）：
- `POST /api/aftersale/progress`（ops/warehouse/finance/admin）

**测试用例**：

| # | 用例 | 关键断言 |
|---|---|---|
| 1 | 创建已支付订单 → 申请售后 → 取得 afterSaleId | `ticket.afterSaleId` 存在 |
| 2 | progress 推到「待收货」 | `ticket.progress` 字段反映新状态 |
| 3 | progress 推到「已收货」 | 状态字段反映 |
| 4 | progress 推到「已发货」 | 状态字段反映；时间戳追加 |
| 5 | 非法状态值 | 4xx |
| 6 | 鉴权：customer 调 progress | 403 |
| 7 | 串场景：progress + review 组合后状态可达 APPROVED | `ticket.status === "APPROVED"` |

**前置数据准备**：复用 createPaidOrder + apply 售后

---

### 3.4 `rider-location-regression.mjs`

**覆盖接口**（来源：server.js 6194）：
- `POST /api/dispatch/rider/location`（ops/warehouse/admin）
- `GET /api/dispatch/track/:orderId`

**测试用例**：

| # | 用例 | 关键断言 |
|---|---|---|
| 1 | 拿到 riders 列表 | 至少 1 个 rider |
| 2 | 上报 rider 位置 | 200；时间戳记录 |
| 3 | 上报非法坐标（lat=200） | 4xx |
| 4 | 创建订单 + 派单给 rider + track 查询 | `track.location.lat/lng` 反映最新上报值 |
| 5 | 连续上报 3 个点 → track | 历史轨迹长度 ≥ 3 |
| 6 | 鉴权：customer 上报 | 403 |

**前置数据准备**：createPaidOrder + dispatch/accept

---

### 3.5 `permission-policy-regression.mjs`

**覆盖接口**（来源：server.js 3483, 3500）：
- `GET /api/ops/permissions/policy`（admin）
- `POST /api/ops/permissions/policy`（admin）

**测试用例**：

| # | 用例 | 关键断言 |
|---|---|---|
| 1 | GET 拿到当前 policy | `policy` 对象存在；`version` 字段存在 |
| 2 | POST 修改 `rolloutPercent: 50` | 200；GET 验证生效 |
| 3 | POST 提交未知字段 | 200 时被忽略 / 4xx 被拒绝（按当前实际行为快照即可） |
| 4 | 鉴权：ops 角色访问 POST | 403 |
| 5 | `/api/meta/permissions` 反映新 policy | `current` 字段同步更新 |

**前置数据准备**：无

---

## 四、ESLint 跨层规则

### 4.1 选型

用 `eslint` + `eslint-plugin-import` + 内置 `no-restricted-imports`，**不引第三方 npm 重器**。规则全部用相对路径模式匹配，零配置成本。

### 4.2 `backend/.eslintrc.cjs` 规则草案

```js
// 仅给出关键规则示意，完整版在 M0 执行时落地
module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  overrides: [
    {
      files: ["src/routes/**/*.js"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [
          { group: ["**/repositories/**"], message: "routes 不能直接 require repositories" },
          { group: ["**/bootstrap/**"], message: "routes 不能 require bootstrap" }
        ]}]
      }
    },
    {
      files: ["src/services/**/*.js"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [
          { group: ["**/bootstrap/**"], message: "services 不能 require bootstrap" }
        ]}],
        "no-restricted-syntax": ["error",
          { selector: "Identifier[name='req']", message: "services 层不应出现 req 变量" },
          { selector: "Identifier[name='res']", message: "services 层不应出现 res 变量" }
        ]
      }
    },
    {
      files: ["src/repositories/**/*.js"],
      rules: {
        "no-restricted-syntax": ["error",
          { selector: "Literal[value=/CREATE TABLE|DROP TABLE|ALTER TABLE/i]", message: "repositories 不得出现 DDL" }
        ]
      }
    },
    {
      files: ["src/utils/**/*.js"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [
          { group: ["**/repositories/**", "**/services/**"], message: "utils 必须是纯函数" }
        ]}]
      }
    }
  ]
};
```

### 4.3 Baseline 白名单方案

**问题**：M0 时新规则会把现有 server.js 等老代码全报红，影响后续 `npm run lint` 信号。

**方案**：用 `--no-error-on-unmatched-pattern` 跑一次拿到当前所有违规，存到 `backend/.eslint-layer-baseline.json`，运行时通过自写的薄包装脚本 `scripts/lint-layers.mjs` 比对：
- 当前违规数 ≤ baseline 数 → 通过
- 出现 baseline 之外的新违规 → 失败

每次里程碑切完一个领域，就把对应文件从 baseline 里删除，违规数应单调下降。

**baseline 文件结构**：
```json
{
  "generatedAt": "2026-05-14T...",
  "violations": [
    { "file": "src/server.js", "rule": "no-restricted-imports", "line": 12, "message": "..." },
    ...
  ]
}
```

`scripts/lint-layers.mjs` 伪逻辑：
```js
const current = runEslintAndCollect();
const baseline = readJson(".eslint-layer-baseline.json");
const baselineKeys = new Set(baseline.violations.map(v => `${v.file}:${v.rule}:${v.message}`));
const newOnes = current.filter(c => !baselineKeys.has(`${c.file}:${c.rule}:${c.message}`));
if (newOnes.length > 0) {
  console.error("New layer violations introduced:", newOnes);
  process.exit(1);
}
console.log(`Layer rules OK. Baseline: ${baseline.violations.length}, current: ${current.length}`);
```

---

## 五、`backend/package.json` 增量

```jsonc
{
  "scripts": {
    "dev": "node src/bootstrap.js",
    "smoke": "node scripts/smoke-keyflows.mjs",
    "regression": "node scripts/e2e-regression.mjs",
    "contract": "node scripts/contract-test.mjs",
    "contract:c-end": "node scripts/c-end-api-contract.mjs",

    // 新增 7 条 ↓
    "regression:state-machine": "node scripts/order-state-machine-regression.mjs",
    "regression:fulfillment":   "node scripts/order-fulfillment-regression.mjs",
    "regression:aftersale":     "node scripts/aftersale-progress-regression.mjs",
    "regression:rider":         "node scripts/rider-location-regression.mjs",
    "regression:permission":    "node scripts/permission-policy-regression.mjs",
    "test:all":                 "npm run contract && npm run smoke && npm run regression && npm run contract:c-end && npm run regression:state-machine && npm run regression:fulfillment && npm run regression:aftersale && npm run regression:rider && npm run regression:permission",
    "lint:layers":              "node scripts/lint-layers.mjs"
  },
  "devDependencies": {
    "eslint": "^8.57.0"
  }
}
```

> 注：仅添加 ESLint 一个 devDependency，不引 import-plugin（用内置规则即可覆盖需求）。

---

## 六、Git 工作流

1. 从 main 拉分支：`git checkout -b refactor/v2-layered`
2. M0 内分 3 个 commit：
   - `M0(test): add 5 tier-1 regression scripts`
   - `M0(lint): add cross-layer eslint rules + baseline`
   - `M0(docs): M0 execution log`
3. M0 完成后**不 merge 回 main**，refactor/v2-layered 一直存活到 M10。
4. 期间 main 有 hotfix → `git rebase main`（约定每周一同步）。

---

## 七、验收标准

M0 完成必须同时满足：

- [ ] 5 个新脚本对**当前 main 分支的 server.js** 全绿（`npm run regression:*` 各跑一次）
- [ ] 既有 4 脚本不受影响（`npm run contract && npm run smoke && npm run regression && npm run contract:c-end` 全绿）
- [ ] `npm run test:all` 一键跑通全部 9 个脚本
- [ ] `npm run lint:layers` 输出 baseline 数量与 0 新增违规
- [ ] `docs/refactor/M0-execution-log.md` 填写：每个脚本的最终用例数、跑通时长、baseline 违规总数、git 提交哈希

---

## 八、回滚预案

M0 不动业务代码，理论无风险。但为防万一：
- 任何新脚本影响既有 4 脚本（如端口冲突、临时 db 写到错误位置）→ 当 commit 直接 `git revert`
- ESLint 配置导致 `npm install` 失败或 IDE 报错 → 将 `.eslintrc.cjs` 内容清空但保留文件（避免后续里程碑找不到位置）

---

## 九、不在本里程碑做（明确切割）

以下事项**不在 M0 范围**，避免 scope creep：
- 不创建 `backend/src/routes/` 等新目录骨架（属于 M1+）
- 不修改 `server.js` 任何代码（哪怕只是格式化）
- 不抽 utils（属于 M1）
- 不动 miniprogram（运营页剥离属于 M9）
- 不重写 OpenAPI（属于 M10）
- 不补 contract-test.mjs 缺失的 26 个接口断言（M0 只补 5 个 Tier-1，其余 Tier-2/3 视后续需要再决定）

---

## 十、需要你确认的点（M0 启动前）

1. **端口范围 3130-3134** 是否与你本地或团队其它服务冲突？
2. **`refactor/v2-layered` 分支命名**是否符合团队惯例？
3. **ESLint 8.x** 是否可接受（项目目前没有 eslint 依赖，新引入；9.x flat config 改动较大，倾向 8.x 稳定）？
4. **5 个脚本的用例覆盖**是否需要再加 / 删？特别是 §3.1 用例 #5「明显违规配置」与 §3.5 用例 #3「未知字段」——这两条是「快照当前行为」性质，当前 server.js 实际怎么响应我们就怎么断言，重构后必须保持一致；如果你认为当前行为本身有问题（比如应该报错却没报），可以在这里提出，M0 会按"修正后"的预期写断言（但这意味着 M0 已经触动了一点点行为，需要再讨论）。
5. **是否同意 M0 现在开始执行**？给个 👍 我就动手。
