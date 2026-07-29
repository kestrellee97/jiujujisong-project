import {
  deleteUserAddress,
  listUserAddresses,
  reverseAddress,
  setDefaultUserAddress,
  upsertUserAddress
} from "../../utils/api";

const MUNICIPALITIES = ["北京市", "天津市", "上海市", "重庆市"];

function emptyForm() {
  return {
    id: "",
    receiverName: "",
    phone: "",
    mapAddress: "",
    detailExtra: "",
    previewAddress: "",
    lat: null,
    lng: null,
    isDefault: true
  };
}

function normalizeMunicipalityText(address = "") {
  let output = String(address || "").trim();
  MUNICIPALITIES.forEach((city) => {
    while (output.startsWith(`${city}${city}`)) {
      output = `${city}${output.slice((city + city).length)}`;
    }
  });
  return output;
}

function normalizeAddress(item = {}) {
  const displayAddress = normalizeMunicipalityText(item.detail || item.addressText || "");
  return {
    ...item,
    detail: displayAddress,
    displayAddress,
    coordText:
      Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng))
        ? `${Number(item.lat).toFixed(5)}, ${Number(item.lng).toFixed(5)}`
        : ""
  };
}

function isWeakLocationText(text = "", lat, lng) {
  const value = String(text || "").trim();
  if (!value) return true;
  return (
    value === "地图地址" ||
    value.startsWith("地图地址 ") ||
    value.startsWith("地图选址") ||
    value.startsWith("坐标(") ||
    value.includes(`${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`)
  );
}

function joinAddress(mapAddress = "", detailExtra = "") {
  const base = normalizeMunicipalityText(mapAddress);
  const extra = String(detailExtra || "").trim();
  if (!base) return extra;
  if (!extra || base.includes(extra)) return base;
  return normalizeMunicipalityText(`${base}${extra}`);
}

Page({
  data: {
    loading: false,
    saving: false,
    locating: false,
    addresses: [],
    formVisible: false,
    formMode: "create",
    form: emptyForm(),
    returnAfterSave: false,
    error: ""
  },

  onLoad(query) {
    const shouldCreate = String(query?.mode || "").toLowerCase() === "create";
    const returnAfterSave = String(query?.returnTo || "") === "payment";
    this.setData({ returnAfterSave });
    if (shouldCreate) {
      this.setData({
        formVisible: true,
        formMode: "create",
        form: emptyForm(),
        error: ""
      });
    }
    this.fetchAddresses();
  },

  onPullDownRefresh() {
    this.fetchAddresses(true);
  },

  async fetchAddresses(stopPullDown = false) {
    this.setData({ loading: true, error: "" });
    try {
      const res = await listUserAddresses();
      const addresses = Array.isArray(res?.addresses) ? res.addresses.map(normalizeAddress) : [];
      this.setData({ addresses });
    } catch (err) {
      this.setData({ error: err?.message || "收货信息加载失败" });
    } finally {
      this.setData({ loading: false });
      if (stopPullDown) {
        wx.stopPullDownRefresh();
      }
    }
  },

  onTapCreate() {
    this.setData({
      formVisible: true,
      formMode: "create",
      form: emptyForm(),
      error: ""
    });
  },

  onTapEdit(event) {
    const id = String(event.currentTarget.dataset.id || "");
    const address = (this.data.addresses || []).find((item) => item.id === id);
    if (!address) return;
    this.setData({
      formVisible: true,
      formMode: "edit",
      form: {
        id: address.id,
        receiverName: address.receiverName || "",
        phone: address.phone || "",
        mapAddress: normalizeMunicipalityText(address.detail || ""),
        detailExtra: "",
        previewAddress: normalizeMunicipalityText(address.detail || ""),
        lat: Number(address.lat || 0),
        lng: Number(address.lng || 0),
        isDefault: Boolean(address.isDefault)
      },
      error: ""
    });
  },

  onTapCancelForm() {
    this.setData({
      formVisible: false,
      formMode: "create",
      form: emptyForm(),
      error: ""
    });
  },

  onInputForm(event) {
    const field = String(event.currentTarget.dataset.field || "");
    if (!field) return;
    this.setData({
      [`form.${field}`]: String(event.detail.value || "")
    });
    if (field === "mapAddress" || field === "detailExtra") {
      this.refreshPreviewAddress();
    }
  },

  onChangeDefault(event) {
    this.setData({
      "form.isDefault": Boolean(event.detail.value)
    });
  },

  async onTapChooseLocation() {
    this.setData({ locating: true, error: "" });
    try {
      const location = await this.chooseLocation();
      const lat = Number(location.latitude);
      const lng = Number(location.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error("请选择有效地图位置");
      }
      const mapAddress = normalizeMunicipalityText(await this.resolveLocationAddress(location, lat, lng));
      this.setData({
        "form.mapAddress": mapAddress,
        "form.lat": lat,
        "form.lng": lng
      });
      this.refreshPreviewAddress();
    } catch (err) {
      wx.showToast({ title: err?.message || "定位失败", icon: "none" });
    } finally {
      this.setData({ locating: false });
    }
  },

  async onTapSave() {
    const form = this.data.form || {};
    const receiverName = String(form.receiverName || "").trim();
    const phone = String(form.phone || "").trim();
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    const detail = joinAddress(form.mapAddress, form.detailExtra);
    if (!receiverName) {
      wx.showToast({ title: "请填写收件人", icon: "none" });
      return;
    }
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: "请填写正确手机号", icon: "none" });
      return;
    }
    if (!detail || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      wx.showToast({ title: "请先地图定位并完善地址", icon: "none" });
      return;
    }
    this.setData({ saving: true, error: "" });
    try {
      await upsertUserAddress({
        id: form.id,
        receiverName,
        phone,
        city: "",
        detail,
        lat,
        lng,
        isDefault: Boolean(form.isDefault)
      });
      wx.showToast({ title: "已保存", icon: "success" });
      if (this.data.returnAfterSave) {
        setTimeout(() => {
          wx.navigateBack();
        }, 300);
        return;
      }
      this.setData({
        formVisible: false,
        formMode: "create",
        form: emptyForm()
      });
      await this.fetchAddresses();
    } catch (err) {
      this.setData({ error: err?.message || "保存失败" });
    } finally {
      this.setData({ saving: false });
    }
  },

  refreshPreviewAddress() {
    const form = this.data.form || {};
    this.setData({
      "form.previewAddress": joinAddress(form.mapAddress, form.detailExtra)
    });
  },

  async onTapSetDefault(event) {
    const id = String(event.currentTarget.dataset.id || "");
    if (!id) return;
    try {
      await setDefaultUserAddress(id);
      await this.fetchAddresses();
      wx.showToast({ title: "已设为默认", icon: "success" });
    } catch (err) {
      wx.showToast({ title: err?.message || "设置失败", icon: "none" });
    }
  },

  async onTapDelete(event) {
    const id = String(event.currentTarget.dataset.id || "");
    if (!id) return;
    const confirmed = await this.confirm("删除后不可恢复，确定删除这条收货信息吗？");
    if (!confirmed) return;
    try {
      await deleteUserAddress(id);
      await this.fetchAddresses();
      wx.showToast({ title: "已删除", icon: "success" });
    } catch (err) {
      wx.showToast({ title: err?.message || "删除失败", icon: "none" });
    }
  },

  chooseLocation() {
    return new Promise((resolve, reject) => {
      wx.chooseLocation({
        success: resolve,
        fail: (err) => reject(new Error(err?.errMsg || "请选择地图位置"))
      });
    });
  },

  async resolveLocationAddress(location, lat, lng) {
    const fromMap = location.address || location.name || "";
    if (!isWeakLocationText(fromMap, lat, lng)) {
      return fromMap;
    }
    try {
      const reversed = await reverseAddress(lat, lng);
      const text = String(reversed?.formattedAddress || "").trim();
      if (!isWeakLocationText(text, lat, lng)) {
        return text;
      }
    } catch (err) {
      console.log("[JJJS ADDRESS] reverse selected address fail", err);
    }
    return fromMap || `坐标(${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  },

  confirm(content) {
    return new Promise((resolve) => {
      wx.showModal({
        title: "请确认",
        content,
        confirmColor: "#E71619",
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
  }
});
