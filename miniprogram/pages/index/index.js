import {
  checkAddress,
  createOrder,
  getCatalog,
  matchWarehouse,
  previewOrder,
  reserveOrder,
  reverseAddress
} from "../../utils/api";

function buildSelectedItems(products, cartQtyBySku) {
  return products
    .map((product) => ({
      skuId: product.skuId,
      qty: Number(cartQtyBySku[product.skuId] || 0)
    }))
    .filter((item) => item.qty > 0);
}

function calcCartSummary(products, cartQtyBySku) {
  let selectedCount = 0;
  let goodsAmount = 0;
  for (const product of products) {
    const qty = Number(cartQtyBySku[product.skuId] || 0);
    if (qty <= 0) {
      continue;
    }
    selectedCount += qty;
    goodsAmount += product.price * qty;
  }
  return { selectedCount, goodsAmount };
}

function formatOrderError(err, fallback = "请求失败") {
  const code = String(err?.code || "");
  if (code === "OUT_OF_MAX_DISTANCE") {
    return "当前地址超出 10km 可配送范围，暂不支持履约配送";
  }
  if (code === "OUT_OF_STOCK") {
    return "附近可配送仓库存不足，暂无法履约配送";
  }
  if (code === "ADDRESS_RISK_BLOCKED") {
    return err?.message || "该地址触发风控禁配，暂不支持配送";
  }
  if (
    code === "COUPON_NOT_FOUND" ||
    code === "COUPON_INACTIVE" ||
    code === "COUPON_EXPIRED" ||
    code === "COUPON_NOT_CLAIMED" ||
    code === "COUPON_MIN_SPEND_NOT_MET" ||
    code === "COUPON_USER_LIMIT_REACHED" ||
    code === "COUPON_OUT_OF_STOCK"
  ) {
    return err?.message || "优惠券不可用";
  }
  return err?.message || fallback;
}

Page({
  data: {
    loading: false,
    locationText: "未获取定位",
    selectedAddressText: "未选择地址",
    selectedCoords: null,
    warehouse: null,
    products: [],
    cartQtyBySku: {},
    cartSummary: { selectedCount: 0, goodsAmount: 0 },
    couponCode: "",
    preview: null,
    reservation: null,
    createdOrder: null,
    switchTip: "",
    error: ""
  },

  onInputCouponCode(event) {
    this.setData({
      couponCode: String(event.detail.value || "")
        .trim()
        .toUpperCase()
    });
    this.resetOrderStates();
  },

  resetOrderStates() {
    this.setData({
      preview: null,
      reservation: null,
      createdOrder: null,
      switchTip: ""
    });
  },

  syncCartSummary(products = this.data.products, cartQtyBySku = this.data.cartQtyBySku) {
    this.setData({
      cartSummary: calcCartSummary(products, cartQtyBySku)
    });
  },

  async loadWarehouseCatalog(warehouse, options = {}) {
    const preserveOrderStates = Boolean(options.preserveOrderStates);
    const keepCartQty = Boolean(options.keepCartQty);
    const currentQtyMap = this.data.cartQtyBySku || {};
    const catalogRes = await getCatalog(warehouse.id);
    const products = catalogRes.items || [];
    const cartQtyBySku = {};
    for (const product of products) {
      const qty = keepCartQty ? Number(currentQtyMap[product.skuId] || 0) : 0;
      cartQtyBySku[product.skuId] = Math.max(0, Math.min(qty, Number(product.availableStock || 0)));
    }
    this.setData({ warehouse, products, cartQtyBySku });
    this.syncCartSummary(products, cartQtyBySku);
    if (!preserveOrderStates) {
      this.resetOrderStates();
    }
  },

  async onTapLocateAndMatch() {
    this.setData({ loading: true, error: "" });
    this.resetOrderStates();
    try {
      const location = await this.getLocation();
      const lat = location.latitude;
      const lng = location.longitude;
      const locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      this.setData({
        locationText,
        selectedCoords: { lat, lng },
        selectedAddressText: `定位坐标 ${locationText}`
      });

      const matchRes = await matchWarehouse(lat, lng);
      if (!matchRes.serviceable) {
        this.setData({
          warehouse: null,
          products: [],
          cartQtyBySku: {},
          cartSummary: { selectedCount: 0, goodsAmount: 0 },
          error: matchRes.message || "当前位置暂不可配送"
        });
        return;
      }

      await this.loadWarehouseCatalog(matchRes.warehouse);
    } catch (err) {
      this.setData({ error: err.message || "定位或网络请求失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapChooseAddress() {
    this.setData({ loading: true, error: "" });
    this.resetOrderStates();
    try {
      await this.getLocation();
      const location = await this.chooseLocation();
      const lat = location.latitude;
      const lng = location.longitude;
      const locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      let selectedAddressText = location.address || location.name || `坐标 ${locationText}`;
      try {
        const reverse = await reverseAddress(lat, lng);
        if (reverse?.formattedAddress) {
          selectedAddressText = reverse.formattedAddress;
        }
      } catch (_err) {
        // reverse 失败时使用 chooseLocation 返回值
      }

      const checkRes = await checkAddress(lat, lng);
      if (!checkRes.serviceable) {
        this.setData({
          locationText,
          selectedCoords: { lat, lng },
          selectedAddressText,
          warehouse: null,
          products: [],
          cartQtyBySku: {},
          cartSummary: { selectedCount: 0, goodsAmount: 0 },
          error: checkRes.message || "所选地址暂不可配送"
        });
        return;
      }

      this.setData({
        locationText,
        selectedCoords: { lat, lng },
        selectedAddressText,
        error: ""
      });
      await this.loadWarehouseCatalog(checkRes.warehouse);
    } catch (err) {
      this.setData({ error: err.message || "地址选择失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapMinusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    if (!skuId) {
      return;
    }
    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    const next = Math.max(0, current - 1);
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: next };
    this.setData({ cartQtyBySku: nextMap });
    this.syncCartSummary(this.data.products, nextMap);
    this.resetOrderStates();
  },

  onTapPlusQty(event) {
    const skuId = String(event.currentTarget.dataset.skuId || "");
    const stock = Number(event.currentTarget.dataset.stock || 0);
    if (!skuId) {
      return;
    }

    const current = Number(this.data.cartQtyBySku[skuId] || 0);
    if (current >= stock) {
      wx.showToast({ title: "已到可用库存上限", icon: "none" });
      return;
    }

    const next = current + 1;
    const nextMap = { ...this.data.cartQtyBySku, [skuId]: next };
    this.setData({ cartQtyBySku: nextMap });
    this.syncCartSummary(this.data.products, nextMap);
    this.resetOrderStates();
  },

  async onTapPreviewOrder() {
    const { warehouse, products, selectedCoords, selectedAddressText, cartQtyBySku, couponCode } = this.data;
    if (!warehouse || products.length === 0) {
      wx.showToast({ title: "请先匹配仓并加载商品", icon: "none" });
      return;
    }
    const lat = Number(selectedCoords?.lat);
    const lng = Number(selectedCoords?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      wx.showToast({ title: "请选择有效地址", icon: "none" });
      return;
    }

    const items = buildSelectedItems(products, cartQtyBySku);
    if (items.length === 0) {
      wx.showToast({ title: "请先选择商品数量", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "", reservation: null, createdOrder: null, switchTip: "" });
    try {
      const previewRes = await previewOrder({
        warehouseId: warehouse.id,
        lat,
        lng,
        userAgeConfirmed: true,
        selectedAddressText,
        items,
        couponCode
      });
      if (previewRes?.warehouseSwitched && previewRes?.warehouse?.id) {
        await this.loadWarehouseCatalog(previewRes.warehouse, {
          preserveOrderStates: true,
          keepCartQty: true
        });
        const switchTip = `已为你切换到有货仓：${previewRes.warehouse.name}`;
        this.setData({ switchTip });
        wx.showToast({ title: `已切换到${previewRes.warehouse.name}`, icon: "none" });
      }
      this.setData({ preview: previewRes.summary });
    } catch (err) {
      this.setData({ error: formatOrderError(err, "下单预检失败") });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapReserveOrder() {
    const { warehouse, products, selectedCoords, cartQtyBySku, selectedAddressText, couponCode } =
      this.data;
    if (!warehouse || products.length === 0) {
      wx.showToast({ title: "请先匹配仓并加载商品", icon: "none" });
      return;
    }
    const lat = Number(selectedCoords?.lat);
    const lng = Number(selectedCoords?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      wx.showToast({ title: "请选择有效地址", icon: "none" });
      return;
    }

    const items = buildSelectedItems(products, cartQtyBySku);
    if (items.length === 0) {
      wx.showToast({ title: "请先选择商品数量", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "", createdOrder: null, switchTip: "" });
    try {
      const reserveRes = await reserveOrder({
        warehouseId: warehouse.id,
        lat,
        lng,
        userAgeConfirmed: true,
        selectedAddressText,
        items,
        couponCode
      });
      if (reserveRes?.warehouseSwitched && reserveRes?.warehouse?.id) {
        await this.loadWarehouseCatalog(reserveRes.warehouse, {
          preserveOrderStates: true,
          keepCartQty: true
        });
        const switchTip = `已为你切换到有货仓：${reserveRes.warehouse.name}`;
        this.setData({ switchTip });
        wx.showToast({ title: `已切换到${reserveRes.warehouse.name}`, icon: "none" });
      }
      this.setData({
        preview: reserveRes.summary,
        reservation: reserveRes.reservation
      });
      wx.showToast({ title: "库存预占成功", icon: "success" });
    } catch (err) {
      this.setData({ error: formatOrderError(err, "库存预占失败") });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapCreateOrder() {
    const token = this.data.reservation?.token;
    if (!token) {
      wx.showToast({ title: "请先预占库存", icon: "none" });
      return;
    }

    this.setData({ loading: true, error: "" });
    try {
      const createRes = await createOrder({ reservationToken: token });
      if (this.data.warehouse?.id) {
        await this.loadWarehouseCatalog(this.data.warehouse, { preserveOrderStates: true });
      }
      this.setData({
        reservation: null,
        createdOrder: createRes.order
      });
      wx.showToast({ title: "订单创建成功", icon: "success" });
    } catch (err) {
      this.setData({ error: err.message || "创建订单失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapOpenOrderDetail() {
    const orderId = this.data.createdOrder?.orderId;
    if (!orderId) {
      wx.showToast({ title: "暂无可查看订单", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${orderId}`
    });
  },

  onTapOpenOrderList() {
    wx.navigateTo({
      url: "/pages/order-list/index"
    });
  },

  onTapOpenMemberCenter() {
    wx.navigateTo({
      url: "/pages/member-center/index"
    });
  },

  onTapOpenDispatchBoard() {
    wx.navigateTo({
      url: "/pages/dispatch-board/index"
    });
  },

  onTapOpenOpsConsole() {
    wx.navigateTo({
      url: "/pages/ops-console/index"
    });
  },

  onTapOpenQaCenter() {
    wx.navigateTo({
      url: "/pages/qa-center/index"
    });
  },

  getLocation() {
    return new Promise((resolve, reject) => {
      wx.getLocation({
        type: "gcj02",
        success: resolve,
        fail: () => reject(new Error("请允许定位权限后重试"))
      });
    });
  },

  chooseLocation() {
    return new Promise((resolve, reject) => {
      wx.chooseLocation({
        success: resolve,
        fail: () => reject(new Error("请先授权定位，并在地图中选择地址"))
      });
    });
  }
});
