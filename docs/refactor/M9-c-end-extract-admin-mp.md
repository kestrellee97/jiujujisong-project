# M9 — C 端剥离 + admin-miniprogram

> 里程碑：M9
> 范围：5 个运营/履约页面从 miniprogram/ 物理剥离到独立 admin-miniprogram/ 项目；C 端 miniprogram/ 收口到只服务用户购物链路
> 业务行为改动：**0**（页面物理迁移，所有 backend API 不变）
> 估时：plan §六 估 1.5 天 → 沙箱内只做文件操作，无微信开发者工具验证
> 前置：M8 收口完成（refactor/v2-layered HEAD = `41f0e0f`）
> 解锁：M10（docs/openapi 收口）

---

## 一、M9 目的

按 refactor-plan §四 落实"C 端 vs admin 物理边界"：

- **admin-miniprogram/**（新建）—— 运营/履约 5 页面（ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts）+ 配套 utils
- **miniprogram/**（瘦身）—— 只剩用户购物链路 6 页面（index / member-center / order-list / order-detail / aftersale / aftersale-list）

后果：
- C 端小程序 appid 与 admin appid 各自独立，发布渠道分离
- C 端 api.js 不再嵌入 ops 端点（减少 attack surface + 包体减小）
- 运营/履约的灰度发布与 C 端解耦

---

## 二、目标目录结构（M9 完工时）

```
/Users/chuck/Claude/wechat-liquor-mall/
├── backend/                         ← M3-M8 完成
├── miniprogram/                     ← M9.2 后只剩 C 端
│   ├── pages/                       ← 6 个（index/member-center/order-list/order-detail/aftersale/aftersale-list）
│   ├── utils/api.js                 ← C 端端点 only
│   ├── utils/permission.js          ← customer 角色 only
│   ├── utils/runtime.js             ← 共享
│   ├── styles/                      ← 共享
│   └── app.{js,json,wxss}           ← 6 页面 pages list
└── admin-miniprogram/               ← M9.1 新建
    ├── pages/                       ← 5 个（ops-console/dispatch-board/qa-center/audit-logs/order-state-alerts）
    ├── utils/api.js                 ← ops 端点 only
    ├── utils/permission.js          ← ops/warehouse/finance/admin 角色 (customer 移除)
    ├── utils/runtime.js             ← 直接拷贝
    ├── styles/                      ← 直接拷贝
    └── app.{js,json,wxss}           ← 5 页面 pages list
```

---

## 三、4 个子轮次切分

### M9.1 — admin-miniprogram 骨架建立

**Commits**：1
**改动文件数**：~25 新建（5 ops 页 × 4 file each = 20，utils 3，styles 1，app 3，project.config + sitemap 2）
**风险**：低

按 refactor-plan §4.1 拷贝：
- 5 ops 页面目录（每个含 index.{js,json,wxml,wxss}）
- `utils/api.js`：以 miniprogram/utils/api.js 为基础裁剪 —— 保留 ops 端点（/api/ops/*、/api/dispatch/board 等），删除 C 端独有（/api/shop/*、/api/cart/* 等）
- `utils/permission.js`：保留 ops/warehouse/finance/admin 4 个角色，移除 customer 条目
- `utils/runtime.js`：直接拷贝（共享 traceId / 角色切换）
- `styles/jjjs-tokens.wxss`：直接拷贝
- `app.json`：pages 列表只列 5 ops 页（按 plan 顺序：ops-console / dispatch-board / qa-center / audit-logs / order-state-alerts）
- `app.js` + `app.wxss`：拷贝
- `project.config.json`：新建（projectname 改为 wechat-liquor-mall-admin，appid 留 placeholder）
- `sitemap.json`：拷贝（admin 通常不被索引，但保持结构一致）

### M9.2 — C-end 清理

**Commits**：1（per plan §4.3 "C 端 5 页面与 5 处导航跳转同一个 commit 删除（避免半成品）"）
**改动文件数**：~10
**风险**：低（删除性操作）

按 refactor-plan §4.2：

| 操作 | 文件 / 操作 |
|---|---|
| 删页面目录 | miniprogram/pages/{ops-console, dispatch-board, qa-center, audit-logs, order-state-alerts}/ |
| 删导航跳转 | miniprogram/pages/order-list/index.js 中 3 处（dispatch-board / audit-logs / qa-center）+ aftersale-list/index.js 1 处（audit-logs）= 4 处 |
| 收紧 utils/api.js | 删 ops 端点（grep `/api/ops/`、`/api/dispatch/board` 等）|
| 收紧 utils/permission.js | 角色枚举只保留 customer，删 ops/warehouse/finance/admin |
| 收紧 app.json | pages 列表删 5 ops 页（保留 6 customer 页）|

注：plan §4.2 写 "5 处导航跳转"，实测 4 处（order-list 3 + aftersale-list 1）—— 实际 4。

### M9.F — execution log + plan ✓

**Commits**：1

- 新建 docs/refactor/M9-execution-log.md
- 更新 docs/refactor-plan.md § 六 M9 段加 ✓ 状态块

---

## 四、风险与回滚

| 风险 | 触发 | 缓解 |
|---|---|---|
| **沙箱无法跑微信开发者工具验证** | M9 主要 frontend 文件操作，无 runtime 测试 | sync 到 macOS 后用户手动加载 admin-miniprogram；plan §4.3 第三步 |
| **C 端 api.js 错删了非 ops 端点** | 关键字 grep 可能误中 | 用 endpoint path 精确 match `/api/ops/` 前缀，逐条 review |
| **permission.js 收紧后 customer 角色定义变形** | 文件结构变化 | 保留 ROLE_PERMISSIONS/MENU/BUTTON/DATA_SCOPE 四套 export shape，只去掉非 customer 条目；runtime apply* 函数不变 |

---

## 五、验收清单

- [ ] M9.1：admin-miniprogram/ 目录存在，含 5 ops 页 + utils + app + project.config + sitemap
- [ ] M9.1：admin/utils/api.js 只含 ops 端点（grep verify）
- [ ] M9.1：admin/utils/permission.js 不含 customer 条目
- [ ] M9.2：miniprogram/pages/ 5 ops 页删除
- [ ] M9.2：miniprogram/app.json pages 列表 11 → 6
- [ ] M9.2：4 处导航跳删除（order-list 3 + aftersale-list 1）
- [ ] M9.2：miniprogram/utils/api.js 不含 ops 端点
- [ ] M9.2：miniprogram/utils/permission.js 只含 customer 角色
- [ ] `npm run test:all` 9 脚本全绿（含 c-end-api-contract）
- [ ] `npm run lint:layers` 0 违规
- [ ] M9.F：execution log + plan ✓

---

## 六、不在 M9 范围

- **admin-miniprogram 微信开发者工具实际加载验证**：沙箱无法跑，留 sync 到 macOS 后手动验证
- **C 端关键路径手动走查**（plan §4.3 第三步）：同上，留手动
- **docs/api-design + openapi.v1.yaml 重写**：M10

---

## 七、与 refactor-plan 偏离对照

| Plan 处 | 计划 | 现实 | 处理 |
|---|---|---|---|
| § 六 M9 "5 处导航跳转" | 5 | 实测 **4**（order-list 3 + aftersale-list 1）| commit message 标 |
| § 六 M9 验收 "C 端 pages 只剩 14 个目录" | 14 | 实测 C 端 pages **6** 个（design doc 提到的 14 个可能是历史规划与现实差异）| 验收按"删 5 ops 页 + 保留 6 customer 页"实际状态记录 |
| § 4.1 admin utils 含 `shop-state.js` | 提及 | miniprogram/utils/ 当前不含 shop-state.js（M6 era 创建过但已删除）| 不拷贝（M9 plan §三显式标）|
| § 4.1 admin config/feature-flags.js | 提及 | miniprogram/config/ 当前不存在 | 不创建（M9 plan §三显式标）|
