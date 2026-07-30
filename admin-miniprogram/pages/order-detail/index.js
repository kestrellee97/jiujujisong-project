import { getAdminOrderDetail } from "../../utils/api";

function formatAmount(value) {
  const amount = Number(value || 0);
  return amount.toFixed(2);
}

function statusText(order = {}) {
  const dispatchStatus = String(order.dispatchStatus || "WAITING_ACCEPT").toUpperCase();
  if (dispatchStatus === "WAITING_ACCEPT") {
    return "待接单";
  }
  if (String(order.status || "").toUpperCase() === "COMPLETED" || String(order.deliveryStage || "").toUpperCase() === "DELIVERED") {
    return "已送达";
  }
  return "待配送";
}

function stageText(stageRaw) {
  const stage = String(stageRaw || "").toUpperCase();
  if (stage === "PICKING") return "拣货中";
  if (stage === "DELIVERING") return "配送中";
  if (stage === "DELIVERED") return "已送达";
  return "待履约";
}

function normalizeItem(item = {}) {
  const qty = Number(item.qty ?? item.quantity ?? 0);
  const unitPrice = Number(item.actualUnitPaid ?? item.unitPrice ?? item.price ?? 0);
  const amount = Number(item.actualLinePaid ?? item.lineAmount ?? item.amount ?? unitPrice * qty);
  return {
    ...item,
    name: item.name || item.title || item.skuName || item.skuId || "未命名商品",
    skuId: item.skuId || "",
    qty,
    unitPriceText: formatAmount(unitPrice),
    amountText: formatAmount(amount)
  };
}

function normalizePoint(point = {}) {
  const lat = Number(point.lat ?? point.latitude);
  const lng = Number(point.lng ?? point.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

function buildRoutePoints(from, to, step = 0.0012) {
  if (!from || !to) return [];
  const maxDelta = Math.max(Math.abs(to.latitude - from.latitude), Math.abs(to.longitude - from.longitude));
  const segments = Math.max(1, Math.ceil(maxDelta / step));
  const points = [];
  for (let index = 0; index <= segments; index += 1) {
    points.push({
      latitude: Number((from.latitude + ((to.latitude - from.latitude) * index) / segments).toFixed(6)),
      longitude: Number((from.longitude + ((to.longitude - from.longitude) * index) / segments).toFixed(6))
    });
  }
  return points;
}

Page({
  data: {
    loading: false,
    error: "",
    orderId: "",
    order: null,
    items: [],
    statusText: "",
    stageText: "",
    amountText: "0.00",
    addressText: "",
    mapLatitude: 39.9042,
    mapLongitude: 116.4074,
    mapMarkers: [],
    mapPolyline: [],
    routeTip: "正在获取当前位置"
  },

  async onLoad(query = {}) {
    const orderId = String(query.orderId || "");
    wx.setNavigationBarTitle({ title: "订单详情" });
    this.setData({ orderId });
    await this.loadOrder();
  },

  getCurrentLocation() {
    return new Promise((resolve, reject) => {
      wx.getLocation({
        type: "gcj02",
        success: resolve,
        fail: reject
      });
    });
  },

  async loadOrder() {
    if (!this.data.orderId) {
      this.setData({ error: "缺少订单号" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const res = await getAdminOrderDetail(this.data.orderId);
      const order = res.order || {};
      const items = Array.isArray(order.items) ? order.items.map(normalizeItem) : [];
      this.setData({
        order,
        items,
        statusText: statusText(order),
        stageText: stageText(order.deliveryStage),
        amountText: formatAmount(order.actualPaidAmount ?? order.summary?.totalAmount ?? 0),
        addressText: order.selectedAddressText || order.deliveryAddress || "暂未记录收货地址"
      });
      await this.buildRoute(order);
    } catch (err) {
      this.setData({ error: err?.message || "加载订单详情失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async buildRoute(order) {
    const destination = normalizePoint(order?.position || {});
    if (!destination) {
      this.setData({ routeTip: "订单缺少收货坐标，无法绘制路线" });
      return;
    }
    try {
      const currentRaw = await this.getCurrentLocation();
      const current = normalizePoint(currentRaw);
      if (!current) {
        throw new Error("当前位置无效");
      }
      const routePoints = buildRoutePoints(current, destination);
      this.setData({
        routeTip: "当前位置到订单地址",
        mapLatitude: current.latitude,
        mapLongitude: current.longitude,
        mapMarkers: [
          {
            id: 1,
            latitude: current.latitude,
            longitude: current.longitude,
            title: "当前位置"
          },
          {
            id: 2,
            latitude: destination.latitude,
            longitude: destination.longitude,
            title: "订单地址"
          }
        ],
        mapPolyline: routePoints.length > 1 ? [{ points: routePoints, color: "#D80D18", width: 6 }] : []
      });
    } catch (err) {
      this.setData({
        routeTip: err?.errMsg || err?.message || "获取当前位置失败，仅展示订单地址",
        mapLatitude: destination.latitude,
        mapLongitude: destination.longitude,
        mapMarkers: [
          {
            id: 2,
            latitude: destination.latitude,
            longitude: destination.longitude,
            title: "订单地址"
          }
        ],
        mapPolyline: []
      });
    }
  },

  async onTapRefresh() {
    await this.loadOrder();
  }
});
