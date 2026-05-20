// V2 重构 M11 Round 0：JJCard 业务组件
// 来源：设计/components/ui.jsx JJCard (line 129-140)
// props: padding (默认 16rpx 对应 jsx 16px→32rpx; 这里改用 token 名), tappable (是否可点)
// slot: 内容
// event: bindtap → 触发 onTap
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    padding: { type: String, value: "var(--sp-4)" }, // 16rpx via token alias; 调用方可传 var(--sp-6) 等
    radius: { type: String, value: "var(--r-lg)" },
    tappable: { type: Boolean, value: false }
  },
  methods: {
    handleTap(e) {
      if (this.data.tappable) {
        this.triggerEvent("tap", e.detail || {});
      }
    }
  }
});
