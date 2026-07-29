import { createProductReview, getOrderDetail, uploadCustomerImage } from "../../utils/api";
import { getStoredUserSession } from "../../utils/user-session";

function formatAmount(value) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function normalizeOrder(order = null) {
  if (!order) {
    return null;
  }
  const items = Array.isArray(order.items) ? order.items : [];
  return {
    ...order,
    items: items.map((item) => ({
      ...item,
      qty: Number(item.qty || item.quantity || 0),
      lineAmountText: formatAmount(item.lineAmount),
      image: item.image || item.mainImage || item.coverImage || ""
    })),
    totalAmountText: formatAmount(order?.summary?.totalAmount || order?.summary?.payableAmount)
  };
}

Page({
  data: {
    loading: false,
    submitting: false,
    orderId: "",
    order: null,
    rating: 5,
    ratingItems: [1, 2, 3, 4, 5],
    labels: {
      title: "评价订单",
      subTitle: "本次评价会同步展示到该订单下所有商品",
      scoreTitle: "商品评分",
      bottle: "酒",
      placeholder: "说说商品口感、包装、配送体验，给其他用户一个参考",
      submit: "提交评价",
      star: "★"
    },
    content: "",
    images: [],
    error: ""
  },

  onLoad(options = {}) {
    const orderId = decodeURIComponent(String(options.orderId || ""));
    this.setData({ orderId });
    this.fetchOrder(orderId);
  },

  async fetchOrder(orderId) {
    if (!orderId) {
      this.setData({ error: "缺少订单号" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getOrderDetail(orderId);
      const order = normalizeOrder(res.order || res);
      if (!order) {
        throw new Error("订单不存在");
      }
      if (String(order.status || "").toUpperCase() !== "COMPLETED") {
        throw new Error("订单完成后才能评价");
      }
      if (order.reviewed || order.reviewCount > 0) {
        throw new Error("该订单已评价");
      }
      this.setData({ order });
    } catch (err) {
      this.setData({ error: err?.message || "加载订单失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapRating(event) {
    const rating = Number(event.currentTarget.dataset.rating || 5);
    this.setData({ rating: Math.max(1, Math.min(rating, 5)) });
  },

  onInputContent(event) {
    this.setData({ content: String(event.detail.value || "") });
  },

  onChooseImages() {
    const remain = Math.max(0, 9 - (this.data.images || []).length);
    if (remain <= 0) {
      wx.showToast({ title: "最多上传9张图片", icon: "none" });
      return;
    }
    wx.chooseMedia({
      count: remain,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      sizeType: ["compressed"],
      success: (res) => {
        const files = (res.tempFiles || []).map((item) => item.tempFilePath).filter(Boolean);
        this.setData({ images: [...(this.data.images || []), ...files].slice(0, 9) });
      }
    });
  },

  onRemoveImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const images = (this.data.images || []).filter((_item, idx) => idx !== index);
    this.setData({ images });
  },

  async uploadReviewImages() {
    const urls = [];
    for (const filePath of this.data.images || []) {
      if (/^https?:\/\//i.test(filePath) || String(filePath).startsWith("/uploads/")) {
        urls.push(filePath);
        continue;
      }
      const res = await uploadCustomerImage(filePath, "review");
      urls.push(res.url || res.relativeUrl || filePath);
    }
    return urls;
  },

  async onSubmitReview() {
    if (this.data.submitting) return;
    const content = String(this.data.content || "").trim();
    if (!content) {
      wx.showToast({ title: "请填写评价内容", icon: "none" });
      return;
    }
    const session = getStoredUserSession() || {};
    this.setData({ submitting: true, error: "" });
    try {
      const images = await this.uploadReviewImages();
      await createProductReview({
        orderId: this.data.orderId,
        rating: this.data.rating,
        content,
        images,
        nickname: session.nickName || "匿名用户",
        avatarUrl: session.avatarUrl || ""
      });
      wx.showToast({ title: "评价成功", icon: "success" });
      setTimeout(() => {
        wx.navigateBack({ delta: 1 });
      }, 600);
    } catch (err) {
      this.setData({ error: err?.message || "提交评价失败" });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
