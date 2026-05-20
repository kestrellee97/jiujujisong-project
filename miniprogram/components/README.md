# JJ WXML 组件库

M11 组件层只沉淀可复用基础件，不直接改页面视觉稿。最终 UI 定版后，页面再逐步替换为这些组件。

## 组件清单

| 组件 | 用途 | 主要属性 | 事件 |
|---|---|---|---|
| `jj-button` | 主操作、次操作、危险操作按钮 | `kind`、`size`、`full`、`disabled`、`loading` | `tap` |
| `jj-card` | 白底内容卡片 | `padding`、`radius`、`tappable` | `tap` |
| `jj-tag` | 状态、标签、库存提示 | `tone`、`subtle`、`text` | - |
| `jj-notice` | 页面顶部/区块内提示 | `tone`、`text`、`closable` | `close` |
| `jj-bottle` | 商品图缺省占位 | `category`、`tone`、`size` | - |
| `jj-timeline` | 订单/售后/配送进度 | `items`、`variant` | - |

## 注册方式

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

## 统一约定

1. 颜色、圆角、间距、阴影优先走 `styles/jjjs-tokens.wxss` 里的 token。
2. 业务页面不要覆盖组件内部 class，确实需要局部调整时使用 `custom-class`。
3. 组件事件统一用动词：`tap`、`close`。页面绑定写法为 `bind:tap`、`bind:close`。
4. 组件内容优先用 slot，短文本可以使用 `text` 作为 fallback。
5. `admin-miniprogram/components/` 是当前组件目录的物理拷贝，修改组件后必须同步。

详细 API 和示例见 [docs/refactor/M11-component-usage.md](../../docs/refactor/M11-component-usage.md)。
