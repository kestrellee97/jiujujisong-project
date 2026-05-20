// V2 重构 M11 Round 0：JJNotice 业务组件（顶部通知条）
// 来源：设计/components/ui.jsx JJNotice (line 102-126)
// props: tone (info/warning/error/success), text (slot fallback), closable
// event: bindclose → 用户点 X 关闭
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    tone: { type: String, value: "info" },
    text: { type: String, value: "" },
    closable: { type: Boolean, value: false }
  },
  methods: {
    handleClose(e) {
      this.triggerEvent("close", e.detail || {});
    }
  }
});
