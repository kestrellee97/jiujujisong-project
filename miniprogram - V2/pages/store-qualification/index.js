import { getStoreQualification } from "../../utils/api";
import { cacheImageUrl } from "../../utils/image-cache";

Page({
  data: {
    loading: false,
    storeId: "",
    store: null,
    licenseImage: "",
    error: ""
  },

  onLoad(options = {}) {
    const storeId = String(options.storeId || options.id || "");
    this.setData({ storeId });
    this.fetchQualification(storeId);
  },

  async fetchQualification(storeId = this.data.storeId) {
    if (!storeId) {
      this.setData({ error: "缺少店铺信息" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getStoreQualification(storeId);
      const store = res.store || {};
      const image = await cacheImageUrl(store.businessLicenseUrl || store.business_license_url || "");
      this.setData({
        store,
        licenseImage: image,
        error: ""
      });
    } catch (err) {
      this.setData({ error: err?.message || "资质信息加载失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onPreviewLicense() {
    const url = String(this.data.licenseImage || "");
    if (!url) return;
    wx.previewImage({
      urls: [url],
      current: url
    });
  }
});
