// V2 重构 M11 Round 0：JJButton 业务组件
// 来源：设计/components/ui.jsx JJButton (line 45-77)
// props: kind (primary/secondary/ghost/danger/danger-ghost/success), size (sm/md/lg), full, disabled, loading
// event: bindtap → triggerEvent("tap")
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    kind: { type: String, value: "primary" },
    size: { type: String, value: "md" },
    full: { type: Boolean, value: false },
    disabled: { type: Boolean, value: false },
    loading: { type: Boolean, value: false }
  },
  methods: {
    handleTap(e) {
      if (this.data.disabled || this.data.loading) return;
      this.triggerEvent("tap", e.detail || {});
    }
  }
});
