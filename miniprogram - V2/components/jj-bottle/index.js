// V2 重构 M11 Round 0：JJBottle 商品占位渐变色块
// 来源：设计/components/ui.jsx JJBottle (line 143-168)
// props: category (品类文字), tone (brand/amber/crimson/golden/teal/slate), size (rpx)
Component({
  options: { multipleSlots: true, addGlobalClass: true },
  externalClasses: ["custom-class"],
  properties: {
    category: { type: String, value: "白酒" },
    tone: { type: String, value: "brand" },
    size: { type: Number, value: 144 } // 默认 144rpx ≈ 72px in 设计稿
  },
  data: {},
  observers: {
    size(val) {
      this.setData({ _fontSize: Number(val) < 120 ? 28 : 32 });
    }
  },
  attached() {
    this.setData({ _fontSize: Number(this.data.size) < 120 ? 28 : 32 });
  }
});
