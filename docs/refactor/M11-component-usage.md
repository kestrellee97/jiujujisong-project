# M11 组件规范与使用说明

更新时间：2026-05-20

## 1. 范围

本阶段只推进组件规范，不做页面视觉实装。等 Claude Design 定版后，再按页面优先级替换：`首页 -> 商品/下单 -> 订单 -> 会员 -> 售后 -> 后台`。

组件目录：

- C 端：`miniprogram/components/`
- 后台端：`admin-miniprogram/components/`

两端目前采用硬拷贝策略。修改任意 `jj-*` 组件后，需要同步到另一端。

## 2. 基础原则

1. 组件只承载视觉与交互原子能力，不直接调用 API。
2. 颜色、间距、圆角、阴影优先使用 `styles/jjjs-tokens.wxss` token。
3. 页面需要局部样式扩展时使用 `custom-class`，不要直接依赖组件内部 class。
4. 内容优先走 slot；短文案可使用 `text` 作为 fallback。
5. 事件名使用动词，当前只开放 `tap`、`close`。
6. 页面实装前不新增强业务耦合属性，避免设计稿定版后返工。

## 3. 组件 API

### `jj-button`

用途：页面主按钮、次按钮、危险操作、成功状态操作。

属性：

| 属性 | 类型 | 默认 | 可选值 |
|---|---|---|---|
| `kind` | String | `primary` | `primary` / `secondary` / `ghost` / `danger` / `danger-ghost` / `success` |
| `size` | String | `md` | `sm` / `md` / `lg` |
| `full` | Boolean | `false` | - |
| `disabled` | Boolean | `false` | - |
| `loading` | Boolean | `false` | - |
| `custom-class` | ExternalClass | - | 页面自定义 class |

事件：

| 事件 | 说明 |
|---|---|
| `tap` | 非 `disabled/loading` 状态下触发 |

示例：

```xml
<jj-button kind="primary" size="lg" full bind:tap="onSubmit">立即下单</jj-button>
<jj-button kind="danger-ghost" loading="{{submitting}}">取消订单</jj-button>
```

### `jj-card`

用途：商品卡片、订单区块、地址区块、后台指标卡。

属性：

| 属性 | 类型 | 默认 |
|---|---|---|
| `padding` | String | `var(--sp-4)` |
| `radius` | String | `var(--r-lg)` |
| `tappable` | Boolean | `false` |
| `custom-class` | ExternalClass | - |

事件：

| 事件 | 说明 |
|---|---|
| `tap` | `tappable=true` 时触发 |

示例：

```xml
<jj-card padding="var(--sp-5)" tappable bind:tap="goDetail">
  <view>订单内容</view>
</jj-card>
```

### `jj-tag`

用途：状态、库存、活动、会员等级、后台告警等级。

属性：

| 属性 | 类型 | 默认 | 可选值 |
|---|---|---|---|
| `tone` | String | `default` | `default` / `brand` / `success` / `warning` / `error` / `info` |
| `subtle` | Boolean | `true` | `true` 浅底，`false` 实底 |
| `text` | String | `""` | slot fallback |
| `custom-class` | ExternalClass | - | - |

示例：

```xml
<jj-tag tone="brand">本仓有货</jj-tag>
<jj-tag tone="warning" subtle="{{false}}">库存紧张</jj-tag>
```

### `jj-notice`

用途：配送不可达、库存切仓、售后提示、后台风险提示。

属性：

| 属性 | 类型 | 默认 | 可选值 |
|---|---|---|---|
| `tone` | String | `info` | `info` / `warning` / `error` / `success` |
| `text` | String | `""` | slot fallback |
| `closable` | Boolean | `false` | - |
| `custom-class` | ExternalClass | - | - |

事件：

| 事件 | 说明 |
|---|---|
| `close` | 点击关闭按钮触发 |

示例：

```xml
<jj-notice tone="error" closable bind:close="dismissError">
  当前地址超出 10km 配送范围
</jj-notice>
```

### `jj-bottle`

用途：商品图还没接 CDN 前的占位图。正式商品图接入后，只在缺省状态使用。

属性：

| 属性 | 类型 | 默认 | 可选值 |
|---|---|---|---|
| `category` | String | `白酒` | 任意短文本 |
| `tone` | String | `brand` | `brand` / `amber` / `crimson` / `golden` / `teal` / `slate` |
| `size` | Number | `144` | rpx |
| `custom-class` | ExternalClass | - | - |

示例：

```xml
<jj-bottle category="啤酒" tone="brand" size="160"/>
<jj-bottle category="红酒" tone="crimson" size="120"/>
```

### `jj-timeline`

用途：订单轨迹、售后工单、配送进度。

属性：

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `items` | Array | `[]` | `[{ title, time, desc, state }]` |
| `variant` | String | `dot` | `dot` / `bar` |
| `custom-class` | ExternalClass | - | - |

`state` 可选值：

| 值 | 含义 |
|---|---|
| `done` | 已完成 |
| `current` | 当前步骤 |
| `pending` | 未开始 |

示例：

```xml
<jj-timeline items="{{timelineItems}}" variant="dot"/>
```

```js
Page({
  data: {
    timelineItems: [
      { title: "已下单", time: "12:05", desc: "订单已创建", state: "done" },
      { title: "已支付", time: "12:06", state: "done" },
      { title: "骑手取货中", time: "12:18", state: "current" },
      { title: "配送中", state: "pending" }
    ]
  }
});
```

## 4. 页面接入顺序

设计稿未定版前，不做大规模页面替换。定版后按以下顺序：

1. 首页：`jj-card`、`jj-tag`、`jj-bottle`、`jj-notice`
2. 商品详情/确认订单：`jj-button`、`jj-card`、`jj-tag`
3. 订单详情：`jj-timeline`、`jj-notice`
4. 售后：`jj-timeline`、`jj-button`、`jj-card`
5. 后台：`jj-card`、`jj-tag`、`jj-notice`

## 5. 同步命令

```bash
cp -R miniprogram/components/jj-bottle \
  miniprogram/components/jj-button \
  miniprogram/components/jj-card \
  miniprogram/components/jj-notice \
  miniprogram/components/jj-tag \
  miniprogram/components/jj-timeline \
  admin-miniprogram/components/
cp miniprogram/components/README.md admin-miniprogram/components/README.md
cp miniprogram/styles/jjjs-tokens.wxss admin-miniprogram/styles/jjjs-tokens.wxss
```
