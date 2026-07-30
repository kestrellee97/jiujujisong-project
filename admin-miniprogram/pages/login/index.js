import { getAdminMe, getAdminSession, loginAdminAccount } from "../../utils/api";

Page({
  data: {
    username: "admin",
    password: "admin123456",
    loading: false,
    error: ""
  },

  async onLoad() {
    const session = getAdminSession();
    if (!session?.token) return;
    try {
      await getAdminMe();
      wx.redirectTo({ url: "/pages/dispatch-board/index" });
    } catch (_err) {
      // Stay on login when the stored session is invalid.
    }
  },

  onInputUsername(event) {
    this.setData({ username: String(event.detail.value || "").trim() });
  },

  onInputPassword(event) {
    this.setData({ password: String(event.detail.value || "") });
  },

  async onTapLogin() {
    this.setData({ loading: true, error: "" });
    try {
      await loginAdminAccount({
        username: this.data.username,
        password: this.data.password
      });
      wx.redirectTo({ url: "/pages/dispatch-board/index" });
    } catch (err) {
      this.setData({
        error: err?.message || err?.errMsg || "登录失败，请检查账号密码或后端地址"
      });
    } finally {
      this.setData({ loading: false });
    }
  }
});
