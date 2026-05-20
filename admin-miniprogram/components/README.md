# JJ wxml 组件库（M11 Round 0）

来源：`设计/components/ui.jsx` 6 个业务组件的微信小程序 wxml 实现。

依赖：`miniprogram/styles/jjjs-tokens.wxss`（已在 app.wxss `@import`），无外部包。

---

## 使用方式

在页面 `xxx.json` 注册：

```json
{
  "usingComponents": {
    "jj-button": "/components/jj-button/index",
    "jj-card": "/components/jj-card/index",
    "jj-tag": "/components/jj-tag/index",
    "jj-notice": "/components/jj-notice/index",
    "jj-bottle": "/components/jj-bottle/index",
    "jj-timeline": "/components/jj-timeline/index"
  }
}
```

---

## 组件清单与用法

### `<jj-button>` — 按钮（6 kind × 3 size）

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `kind` | String | `primary` | `primary` / `secondary` / `ghost` / `danger` / `danger-ghost` / `success` |
| `size` | String | `md` | `sm` / `md` / `lg` |
| `full` | Boolean | `false` | 撑满父容器宽度 |
| `disabled` | Boolean | `false` | 禁用 |
| `loading` | Boolean | `false` | 展示加载圈，不可点 |

```html
<jj-button kind="primary" size="lg" full bind:tap="handleSubmit">立即下单</jj-button>
<jj-button kind="ghost" size="sm" bind:tap="handleCancel">取消</jj-button>
<jj-button kind="danger-ghost" loading="{{submitting}}">删除地址</jj-button>
```

### `<jj-tag>` — 状态/分类标签

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `tone` | String | `default` | `default` / `brand` / `success` / `warning` / `error` / `info` |
| `subtle` | Boolean | `true` | `true` 浅底+文字着色 / `false` 深底+白字 |
| `text` | String | `""` | slot fallback 文本 |

```html
<jj-tag tone="brand">本仓有货</jj-tag>
<jj-tag tone="warning" subtle="{{false}}">库存紧张</jj-tag>
<jj-tag tone="error">已售罄</jj-tag>
```

### `<jj-notice>` — 顶部通知条

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `tone` | String | `info` | `info` / `warning` / `error` / `success` |
| `text` | String | `""` | slot fallback |
| `closable` | Boolean | `false` | 显示 × 关闭按钮 |

事件：`bind:close` — 用户点 × 触发。

```html
<jj-notice tone="error" closable bind:close="dismissError">
  当前地址超出 10km 配送范围
</jj-notice>
<jj-notice tone="info">
  <view slot="icon">📍</view>
  已为你切换到有货仓
</jj-notice>
```

### `<jj-card>` — 内容卡片（白底圆角阴影）

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `padding` | String | `var(--sp-4)` | CSS padding，可传 token 或具体值 |
| `radius` | String | `var(--r-lg)` | CSS border-radius |
| `tappable` | Boolean | `false` | 启用 active 缩放反馈 + tap 事件 |

事件：`bind:tap` — `tappable=true` 时触发。

```html
<jj-card padding="var(--sp-5)">
  <view>商品名 / 价格 / 数量</view>
</jj-card>

<jj-card tappable bind:tap="goDetail">
  <view>点击查看详情</view>
</jj-card>
```

### `<jj-bottle>` — 商品占位渐变色块

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `category` | String | `白酒` | 中央文字 |
| `tone` | String | `brand` | `brand` / `amber` / `crimson` / `golden` / `teal` / `slate` |
| `size` | Number | `144` | 正方形边长 rpx（默认 144rpx ≈ 72px 设计稿） |

```html
<jj-bottle category="啤酒" tone="brand" size="160"/>
<jj-bottle category="红酒" tone="crimson" size="120"/>
```

### `<jj-timeline>` — 垂直时间轴

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `items` | Array | `[]` | `[{ title, time?, desc?, state? }]` |
| `variant` | String | `dot` | `dot` 圆点 / `bar` 短条 |

`state` 取值：`done`（已完成，品牌色实心）/ `current`（当前，品牌色+光晕）/ `pending`（未开始，灰圈描边）

```html
<jj-timeline items="{{[
  { title: '已下单', time: '12:05', desc: '订单已创建', state: 'done' },
  { title: '已支付', time: '12:06', state: 'done' },
  { title: '骑手取货中', time: '12:18', state: 'current' },
  { title: '配送中', state: 'pending' },
  { title: '已送达', state: 'pending' }
]}}"/>
```

---

## 设计原则（M11 Round 0 时立的约定）

1. **零硬编码颜色**：所有 wxss 用 `var(--xxx)` token，不要写 `#E71619` 之类
2. **rpx 单位**：所有尺寸用 rpx，不用 px
3. **最小可点区 ≥ 88rpx**：button 强制最小高度（`var(--hit-area)`）
4. **可观察事件命名**：用 `tap` / `close` 等动词；不要用 `onTap` 等
5. **slot 优先**：内容尽量走 slot，避免把内容塞进 props（除非是简短文本，可作 fallback）

---

## 与现有 .jjjs-* class 的关系

旧的 `.jjjs-card / .jjjs-tag / .jjjs-notice` class 仍保留在 `styles/jjjs-tokens.wxss` 末尾，**作向后兼容**——M11 之前页面里用过它们的地方不需要立即改。新页面 / M11 Round 1+ 改造时优先用 `<jj-xxx>` 组件。

待所有 wxml 都迁完后（M11 完工时），可考虑删 `styles/jjjs-tokens.wxss` 里的旧 class 定义。

---

## admin-miniprogram 共用方式

M11 Round 0 决策 **A 硬拷贝**：`admin-miniprogram/components/` 是 miniprogram/components/ 的物理拷贝。

**同步规则**：本目录任何修改都必须 `cp -r miniprogram/components/jj-* admin-miniprogram/components/` 同步。

> M12 三端拆分时可能升级为 git submodule 或共享 npm package，届时再做。
