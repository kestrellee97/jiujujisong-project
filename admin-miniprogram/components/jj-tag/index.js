// V2 重构 M11 Round 0：JJTag 业务组件
// 来源：设计/components/ui.jsx JJTag (line 80-99)
// props: tone (default/brand/success/warning/error/info), subtle (默认 true), text (slot fallback)
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    tone: { type: String, value: "default" },
    subtle: { type: Boolean, value: true },
    text: { type: String, value: "" }
  },
  data: {},
  methods: {}
});
