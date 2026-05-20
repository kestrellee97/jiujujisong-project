# M11 — UI 视觉补齐（C 端 + admin 双端）

> 里程碑：M11
> 范围：把 `设计/` 高保真稿真正落地到 miniprogram + admin-miniprogram 的页面 wxml/wxss
> 业务行为改动：**0**（不动后端、不挪页面、不改路由）
> 估时：1-2 周（强依赖 Claude Design 补 8 屏的时间）
> 前置：M10 收口完成（refactor/v2-layered 上 7359f73 + 设计/ 已就绪）
> 解锁：M12（三端拆分，独立里程碑）

---

## 一、M11 目的与边界

**目的**：把 `设计/` 下 Claude Design 出的高保真视觉真正实现到当前 2 端 11 页。

**当前现状**：
- ✅ Token 体系（jjjs-tokens.wxss）100% 落地
- ✅ 几个 CSS class（jjjs-card / jjjs-tag / jjjs-notice）已用
- ❌ **页面结构没复制设计稿**：home.jsx 的红 hero + 兔子 + chips + grid + sticky cart bar 都没实现，miniprogram/pages/index 仍是 V1 列表式
- ❌ 6 个 wxml 业务组件（JJButton / JJCard / JJTag / JJNotice / JJBottle / JJTimeline）从未拆出
- ❌ 11 个 SVG inline icon 未实现到 miniprogram

**M11 不做的事（明确切割）**：
- 不动后端任何代码（routes/services/repositories 全不动）
- 不改 app.json pages 列表（仍 C 端 6 页 + admin 5 页）
- 不挪页面（dispatch-board 仍在 admin，M12 才迁 merchant）
- 不加 rider 角色（M12 才加）
- 不动数据库 schema

---

## 二、M11 vs M12 关系

| 维度 | M11 | M12 |
|---|---|---|
| 主旨 | **UI 视觉补齐** | **三端架构拆分** |
| 改架构 | ❌ | ✅ 新增 rider 角色 + 拆 merchant/rider 小程序 |
| 改接口 | ❌ | ✅ 调整 dispatch/accept 等 5-10 个接口权限 |
| 改 schema | ❌ | ❌（仍延后到 M13+） |
| 改 UI | ✅ 全部 11 页 | M12 内新页（商家 4-5 屏 + 骑手 5-8 屏）顺带做 UI |
| 时间 | 1-2 周 | 2-3 周 |

**M11 的设计约束**：dispatch-board 虽然 M11 仍在 admin，但视觉要"可迁性高"——见 brief §五。

---

## 三、Round 切分（5 轮）

### Round 0 — 抽 6 个 wxml 业务组件（基础设施，零外部依赖）

**时间**：1 天
**风险**：低

把 `设计/components/ui.jsx` 中的 JJButton/JJCard/JJTag/JJNotice/JJBottle/JJTimeline 改写为 wxml component（微信小程序自定义组件）。

```
miniprogram/components/
├── jj-button/         (button, primary/ghost/danger/text variants)
├── jj-card/           (container with shadow + radius + padding props)
├── jj-tag/            (small label, semantic colors)
├── jj-notice/         (top notice bar, 4 modes)
├── jj-bottle/         (酒瓶产品卡的核心视觉)
└── jj-timeline/       (订单履约时间轴)

admin-miniprogram/components/   ← 同样 6 个组件（复用方式：通过 npm 链接或硬拷贝）
```

每个组件包含 `index.js / index.json / index.wxml / index.wxss` 四件套。
**SVG icon**：11 个 inline SVG 单独抽 `components/jj-icon/icons/<name>.wxs`，wxml 里 `<jj-icon name="truck" color="brand"/>`。

**Round 0 验收**：组件能在测试页里独立渲染，每种 props 组合截图。

---

### Round 1 — C 端 home（V2 高保真落地的样板）

**时间**：1 天
**风险**：中（这是基线，后面其它页面照抄风格）

按 `设计/screens/home.jsx` 1:1 实现到 `miniprogram/pages/index/index.wxml`：
- Hero 卡（红渐变 + 兔子吉祥物 + 双行 slogan）
- 顶部 NoticeBar（3 mode：out-of-range / switched / oos）
- 地址 + 仓库卡（含距离/ETA/配送费/容量提示）
- 7 个分类 chips（横滑）
- 6 张产品大卡（JJBottle 网格）
- 底部 sticky cart bar（含数量/总价/去结算）

**Round 1 验收**：截图 vs 设计稿对照，差异 ≤ 5%。

---

### Round 2 — C 端 checkout-orders 已有设计的 4 页

**时间**：2 天
**前置**：Round 1 完成（建立样板）

按 `设计/screens/checkout-orders.jsx` 实现到：
- `miniprogram/pages/order-list/index`（订单列表 — 6 状态 tab + 订单卡）
- `miniprogram/pages/order-detail/index`（订单详情 — JJTimeline + 商品明细 + 操作按钮）

**Round 2 验收**：从首页 → 加购 → 下单 → 订单列表 → 订单详情走通；每步截图对照设计稿。

---

### Round 3 — 等 Claude Design 补 C 端 3 屏，落地

**前置**：Claude Design 输出 `设计/screens/补齐/member-center.jsx` + `aftersale.jsx` + `aftersale-list.jsx`（用户负责触发，参考 `docs/design/M11-claude-design-brief.md`）

**时间**：2 天（设计稿就位后）

按补出的 jsx 实现到：
- `miniprogram/pages/member-center/index`
- `miniprogram/pages/aftersale/index`
- `miniprogram/pages/aftersale-list/index`

**Round 3 验收**：每页截图 vs 补齐设计稿；走通申请售后端到端。

---

### Round 4 — 等 Claude Design 补 admin 5 屏，落地

**前置**：Claude Design 输出 `dispatch-board 手机版.jsx` + `ops-console.jsx` + `qa-center.jsx` + `audit-logs.jsx` + `order-state-alerts.jsx`

**时间**：3 天（设计稿就位后）

按补出的 jsx 实现到 `admin-miniprogram/pages/` 的 5 页。

**关键**：dispatch-board 按 M11 brief §五 的"可迁性高"约束设计——视觉不耦合 admin 全局。

**Round 4 验收**：5 页每页截图对照 + 角色切换走通（ops/warehouse/admin 3 种 role）。

---

### Round 5 — Age-gate 全局集成 + M11 执行日志

**时间**：1 天

- 把 `设计/screens/age-gate.jsx` 实现为 C 端 modal 组件（首次进入 + 商品详情进入时弹）
- 跟现有 `utils/permission.js` 集成（age 字段持久化到 localStorage + state）
- 写 `docs/refactor/M11-execution-log.md`

---

## 四、回归方式

**与 M1-M10 不同**：M11 改的是 UI 而非业务，**测试脚本不能验视觉**。回归依赖：

| 项 | 方法 |
|---|---|
| 后端 9 个测试脚本 | 每个 Round 末跑一次 `npm run test:all`，**不能挂**（M11 不动后端，挂了说明误改） |
| ESLint 跨层规则 | `npm run lint:layers` 仍跑，不能挂 |
| **视觉回归** | 截图对照（每 Round 后用微信开发者工具截 5-10 张 vs 设计稿） |
| **业务流程回归** | 手动走小程序关键路径：定位 → 加购 → 下单 → 支付 → 查订单 → 售后申请 → 售后列表 |
| **角色权限回归** | admin 5 页用不同 x-role 头切换，确保 ops/warehouse/admin 各自能看到正确内容 |

---

## 五、风险与回滚

| 风险 | 触发 | 回滚 |
|---|---|---|
| Round 0 组件库 props 抽象不到位，Round 1+ 频繁返工 | Round 1 实现 home 时发现 JJButton/JJCard 需要新 props | 不 revert，扩展组件 API，标记需要更新设计稿 |
| Round 1 截图 vs 设计稿差异 > 5% | 视觉走样 | 不 revert，与设计稿做差异表，确认是工程实现限制（如 wxml 不支持某些 css）还是误读 |
| Round 3/4 等设计稿等很久 | Claude Design 出稿延迟 | 不阻塞 — 先做 Round 0/1/2/5，Round 3/4 后做 |
| Round 4 dispatch-board 设计耦合 admin | 视觉评审发现耦合度高 | 评审前明确 brief §五 约束，设计师按约束出稿 |
| ESLint 跨层规则在 wxml/wxss 上不生效 | M11 改的是小程序前端代码，ESLint 只管 backend/src/** | OK — 后端 baseline 必须仍是 0；前端用截图回归代替 |

---

## 六、给 Claude Design 的需求规格

详见 `docs/design/M11-claude-design-brief.md`。
**Chuck 周末可以直接把 brief 发给 Claude（带 design skill）启动 8 屏补齐**。等设计稿就位后我接着做 Round 3/4。

---

## 七、需要你拍板的点（M11 启动前）

1. **Round 0 组件库的复用方式**：
   - A. 硬拷贝（miniprogram + admin 各一份，简单可控）
   - B. npm link / git submodule 共享（DRY 但工程链路复杂）
   - **推荐 A**（小程序生态对 npm 复用支持不好）

2. **截图回归工具**：
   - A. 手动用微信开发者工具截图，肉眼对照
   - B. 引入 visual regression（如 percy/playwright）—— 但小程序生态没现成方案
   - **推荐 A**（M11 期间不引新工具）

3. **是否需要先做 Round 0（组件库抽离）**，还是直接进 Round 1（home 实现）顺手把组件写在 page wxss 里？
   - A. Round 0 先抽组件，Round 1+ 复用（推荐——后期省事）
   - B. Round 1 内联，发现需要复用再抽（更快开始，但 Round 2 会重做）

4. **是否同意现在开始执行 M11 Round 0**？同意我就开 Round 0 抽 6 个 wxml 组件。
