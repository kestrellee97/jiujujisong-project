// V2 重构 M11 Round 0：JJTimeline 垂直时间轴
// 来源：设计/components/ui.jsx JJTimeline (line 171-227)
// props: items: [{ title, time, desc, state: 'done'|'current'|'pending' }], variant: 'dot'|'bar'
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    items: { type: Array, value: [] },
    variant: { type: String, value: "dot" }
  },
  data: {},
  methods: {}
});
