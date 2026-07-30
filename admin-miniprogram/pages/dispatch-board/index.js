import {
  acceptDispatchOrder,
  getDispatchBoard,
  getPermissionPolicy,
  getDispatchTrack,
  getActorContext,
  getAdminSession,
  getRealtimeWsUrl,
  listAdminWarehouses,
  reportRiderLocation,
  updateDispatchStage
} from "../../utils/api";
import { applyPermissionSnapshot, resolveRolePermissions } from "../../utils/permission";

function mapMemberLevelText(levelRaw) {
  const level = String(levelRaw || "").toUpperCase();
  if (level === "PLATINUM") {
    return "铂金会员";
  }
  if (level === "GOLD") {
    return "黄金会员";
  }
  if (level === "SILVER") {
    return "白银会员";
  }
  return "青铜会员";
}

function resolveOrderStatusMeta(statusRaw) {
  const status = String(statusRaw || "").toUpperCase();
  if (status === "PAID") {
    return { orderStatusText: "待履约", orderStatusClass: "jjjs-tag--warning" };
  }
  if (status === "FULFILLING") {
    return { orderStatusText: "履约中", orderStatusClass: "jjjs-tag--brand" };
  }
  if (status === "COMPLETED") {
    return { orderStatusText: "已完成", orderStatusClass: "jjjs-tag--success" };
  }
  if (status === "CANCELLED") {
    return { orderStatusText: "已取消", orderStatusClass: "jjjs-tag--error" };
  }
  return { orderStatusText: status || "未知", orderStatusClass: "jjjs-tag--warning" };
}

function resolveDispatchStatusMeta(statusRaw) {
  const status = String(statusRaw || "").toUpperCase();
  if (status === "WAITING_ACCEPT") {
    return { dispatchStatusText: "待接单", dispatchStatusClass: "jjjs-tag--warning" };
  }
  if (status === "ACCEPTED") {
    return { dispatchStatusText: "待配送", dispatchStatusClass: "jjjs-tag--info" };
  }
  if (status === "REASSIGNED") {
    return { dispatchStatusText: "待配送", dispatchStatusClass: "jjjs-tag--brand" };
  }
  if (status === "DELIVERED") {
    return { dispatchStatusText: "已送达", dispatchStatusClass: "jjjs-tag--success" };
  }
  return {
    dispatchStatusText: status ? status.replace(/_/g, " ") : "未分配",
    dispatchStatusClass: "jjjs-tag--warning"
  };
}

function resolveStageText(stageRaw) {
  const stage = String(stageRaw || "").toUpperCase();
  if (stage === "PENDING") {
    return "待履约";
  }
  if (stage === "PICKING") {
    return "拣货中";
  }
  if (stage === "DELIVERING") {
    return "配送中";
  }
  if (stage === "DELIVERED") {
    return "已送达";
  }
  return stage || "待履约";
}

function normalizeBoardOrder(item = {}) {
  const orderMeta = resolveOrderStatusMeta(item.status);
  const dispatchMeta = resolveDispatchStatusMeta(item.dispatchStatus);
  const etaMinutes = Number(item.summary?.etaMinutes || item.etaMinutes || item.dynamicEtaMinutes || 0);
  const paidAt = Number(item.paidAt || item.createdAt || 0);
  const deadline = paidAt && etaMinutes ? paidAt + etaMinutes * 60000 : 0;
  const remainingMinutes = deadline ? Math.ceil((deadline - Date.now()) / 60000) : null;
  const addressText = String(item.selectedAddressText || item.deliveryAddress || item.address || "");
  const dispatchStatus = String(item.dispatchStatus || "WAITING_ACCEPT").toUpperCase();
  const boardStatusText = dispatchStatus === "WAITING_ACCEPT" ? "待接单" : "待配送";
  const boardStatusClass = dispatchStatus === "WAITING_ACCEPT" ? "jjjs-tag--warning" : "jjjs-tag--brand";
  return {
    ...item,
    boardStatusText,
    boardStatusClass,
    memberLevelText: mapMemberLevelText(item.memberLevel),
    deliveryStageText: resolveStageText(item.deliveryStage),
    deliveryAddressText: addressText || "暂未记录配送地址",
    remainingDeliveryMinutes: remainingMinutes,
    remainingDeliveryText:
      remainingMinutes === null
        ? "未计算"
        : remainingMinutes >= 0
          ? `剩余约 ${remainingMinutes} 分钟`
          : `已超时 ${Math.abs(remainingMinutes)} 分钟`,
    remainingDeliveryClass: remainingMinutes !== null && remainingMinutes < 0 ? "jjjs-tag--error" : "jjjs-tag--warning",
    ...orderMeta,
    ...dispatchMeta
  };
}

function uniq(values = []) {
  return Array.from(new Set(values.map((item) => String(item || "").trim()).filter(Boolean)));
}

function buildWarehouseOptions(warehouses = [], selectedIds = []) {
  const selected = new Set(selectedIds);
  return warehouses.map((warehouse) => ({
    ...warehouse,
    checked: selected.has(warehouse.id)
  }));
}

Page({
  data: {
    loading: false,
    orders: [],
    warehouses: [],
    warehouseIndex: 0,
    warehouseId: "",
    selectedWarehouseIds: [],
    warehouseFilterInitialized: false,
    viewMode: "delivery",
    viewTitle: "我的待配送订单",
    trackByOrder: {},
    selectedTrackOrderId: "",
    mapLatitude: 31.2304,
    mapLongitude: 121.4737,
    mapMarkers: [],
    mapPolyline: [],
    selectedMapTitle: "配送路线",
    actorRole: "customer",
    canManageDispatch: false,
    canViewBoard: false,
    actionLoadingMap: {},
    error: ""
  },

  async onLoad() {
    await this.syncPermissionPolicy();
    this.refreshActorPermissions();
    this.refreshBoard();
  },

  async onShow() {
    await this.syncPermissionPolicy();
    this.refreshActorPermissions();
    if (!this.data.canViewBoard) {
      this.stopAutoRefresh();
      this.stopRealtime();
      return;
    }
    this.startAutoRefresh();
    this.startRealtime();
    this.refreshBoard();
  },

  async syncPermissionPolicy() {
    try {
      const res = await getPermissionPolicy();
      applyPermissionSnapshot(res || {});
    } catch (_err) {
      // ignore policy fetch failures and fallback to local defaults
    }
  },

  onHide() {
    this.stopAutoRefresh();
    this.stopRealtime();
  },

  onUnload() {
    this.stopAutoRefresh();
    this.stopRealtime();
    this.stopMapMarkerAnimation();
  },

  refreshActorPermissions() {
    const actor = getActorContext();
    const role = String(actor.role || "customer").toLowerCase();
    const perm = resolveRolePermissions(role);
    this.setData({
      actorRole: role,
      canManageDispatch: Boolean(perm.dispatchManage),
      canViewBoard: Boolean(perm.dispatchBoardAccess)
    });
  },

  async ensureWarehousesLoaded() {
    const res = await listAdminWarehouses();
    const warehouses = Array.isArray(res.warehouses) ? res.warehouses : [];
    const allWarehouseIds = warehouses.map((warehouse) => warehouse.id).filter(Boolean);
    const previousSelectedIds = uniq(this.data.selectedWarehouseIds).filter((id) => allWarehouseIds.includes(id));
    const selectedWarehouseIds = this.data.warehouseFilterInitialized ? previousSelectedIds : allWarehouseIds;
    const warehouseId = selectedWarehouseIds.length === 1 ? selectedWarehouseIds[0] : "";
    const warehouseIndex = Math.max(
      0,
      warehouses.findIndex((warehouse) => warehouse.id === warehouseId)
    );
    this.setData({
      warehouses: buildWarehouseOptions(warehouses, selectedWarehouseIds),
      warehouseIndex,
      warehouseId,
      selectedWarehouseIds,
      warehouseFilterInitialized: true
    });
  },

  isActionLoading(actionKey) {
    return Boolean(this.data.actionLoadingMap[actionKey]);
  },

  async withActionLock(actionKey, task) {
    if (!actionKey || typeof task !== "function") {
      return;
    }
    if (this.isActionLoading(actionKey)) {
      wx.showToast({ title: "操作处理中，请勿重复点击", icon: "none" });
      return;
    }
    this.setData({
      actionLoadingMap: {
        ...this.data.actionLoadingMap,
        [actionKey]: true
      }
    });
    try {
      await task();
    } finally {
      this.setData({
        actionLoadingMap: {
          ...this.data.actionLoadingMap,
          [actionKey]: false
        }
      });
    }
  },

  async refreshBoard() {
    if (!this.data.canViewBoard) {
      this.setData({
        orders: [],
        error: "当前角色无履约看板权限（需 merchant/warehouse/ops/admin）"
      });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      await this.ensureWarehousesLoaded();
      const warehouseIds = uniq(this.data.selectedWarehouseIds);
      const allWarehouseIds = this.data.warehouses.map((warehouse) => warehouse.id).filter(Boolean);
      const isAcceptMode = this.data.viewMode === "accept";
      const loadBoard = async () => {
        if (warehouseIds.length === 0) {
          return { orders: [] };
        }
        const params = isAcceptMode
          ? { pendingOnly: true }
          : { pendingOnly: false, mine: true };
        if (warehouseIds.length === allWarehouseIds.length) {
          return getDispatchBoard(params);
        }
        const results = await Promise.all(
          warehouseIds.map((warehouseId) => getDispatchBoard({ warehouseId, ...params }))
        );
        return {
          orders: results.flatMap((item) => item.orders || [])
        };
      };
      const boardRes = await loadBoard();
      const orders = Array.isArray(boardRes.orders)
        ? boardRes.orders.map((item) => normalizeBoardOrder(item))
        : [];
      this.setData({
        orders,
        viewTitle: isAcceptMode ? "待接单订单" : "我的待配送订单"
      });
      const selected = this.data.selectedTrackOrderId;
      if (selected) {
        await this.fetchTrack(selected, { updateMap: true });
      }
    } catch (err) {
      this.setData({ error: err.message || "加载履约看板失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  shouldDisplayBoardOrder(order) {
    if (!order) return false;
    if (this.data.viewMode === "accept") {
      return String(order.status || "").toUpperCase() === "PAID" &&
        String(order.dispatchStatus || "WAITING_ACCEPT").toUpperCase() === "WAITING_ACCEPT";
    }
    const session = getAdminSession();
    const account = session?.account || {};
    const riderId = String(order.riderId || "");
    const isMine = riderId === String(account.accountId || "") || riderId === String(account.username || "");
    return isMine && (order.status === "PAID" || order.status === "FULFILLING") &&
      String(order.deliveryStage || "").toUpperCase() !== "DELIVERED";
  },

  shouldIncludeWarehouse(order) {
    const warehouseIds = uniq(this.data.selectedWarehouseIds);
    const allWarehouseIds = this.data.warehouses.map((warehouse) => warehouse.id).filter(Boolean);
    if (warehouseIds.length === 0) {
      return false;
    }
    if (warehouseIds.length === allWarehouseIds.length) {
      return true;
    }
    return warehouseIds.includes(String(order?.warehouseId || ""));
  },

  applyRealtimeOrderUpdate(order) {
    if (!order?.orderId) {
      return;
    }
    const orderId = String(order.orderId);
    const existingOrders = Array.isArray(this.data.orders) ? this.data.orders : [];
    const idx = existingOrders.findIndex((item) => item.orderId === orderId);
    const shouldDisplay = this.shouldDisplayBoardOrder(order) && this.shouldIncludeWarehouse(order);
    const nextOrders = existingOrders.slice();

    if (idx >= 0 && shouldDisplay) {
      nextOrders[idx] = normalizeBoardOrder({ ...nextOrders[idx], ...order });
    } else if (idx >= 0 && !shouldDisplay) {
      nextOrders.splice(idx, 1);
    } else if (idx < 0 && shouldDisplay) {
      nextOrders.unshift(normalizeBoardOrder(order));
    }
    nextOrders.sort((a, b) => {
      const priorityDiff = Number(b.dispatchPriority || 0) - Number(a.dispatchPriority || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return Number(b.createdAt || 0) - Number(a.createdAt || 0);
    });

    this.setData({
      orders: nextOrders
    });

    if (this.data.selectedTrackOrderId === orderId) {
      const currentTrack = this.data.trackByOrder[orderId];
      if (currentTrack && order.riderLastLocation) {
        const mergedTrack = {
          ...currentTrack,
          riderLastLocation: order.riderLastLocation
        };
        this.setData({
          trackByOrder: {
            ...this.data.trackByOrder,
            [orderId]: mergedTrack
          }
        });
        this.updateMapData(orderId, mergedTrack, order);
      } else {
        this.fetchTrack(orderId, { updateMap: true });
      }
    }
  },

  async onTapAccept(event) {
    if (!this.data.canManageDispatch) {
      wx.showToast({ title: "当前角色无履约操作权限", icon: "none" });
      return;
    }
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }

    await this.withActionLock(`accept_${orderId}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await acceptDispatchOrder({ orderId });
        wx.showToast({ title: "接单成功", icon: "success" });
        this.setData({ viewMode: "delivery", viewTitle: "我的待配送订单" });
        await this.refreshBoard();
      } catch (err) {
        this.setData({ error: err.message || "接单失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapSetStage(event) {
    if (!this.data.canManageDispatch) {
      wx.showToast({ title: "当前角色无履约操作权限", icon: "none" });
      return;
    }
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const deliveryStage = String(event.currentTarget.dataset.stage || "");
    if (!orderId || !deliveryStage) {
      return;
    }
    await this.withActionLock(`stage_${orderId}_${deliveryStage}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await updateDispatchStage({ orderId, deliveryStage });
        wx.showToast({ title: "阶段已更新", icon: "success" });
        await this.refreshBoard();
        await this.fetchTrack(orderId);
      } catch (err) {
        this.setData({ error: err.message || "更新阶段失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async onTapReportLocation(event) {
    if (!this.data.canManageDispatch) {
      wx.showToast({ title: "当前角色无履约操作权限", icon: "none" });
      return;
    }
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }
    const order = this.data.orders.find((item) => item.orderId === orderId);
    if (!order) {
      return;
    }
    const last = this.data.trackByOrder[orderId]?.riderLastLocation || order.riderLastLocation || {
      lat: 31.2304,
      lng: 121.4737
    };
    const lat = Number(last.lat || 31.2304) + (Math.random() - 0.5) * 0.002;
    const lng = Number(last.lng || 121.4737) + (Math.random() - 0.5) * 0.002;
    const speedKmh = 18 + Math.round(Math.random() * 6);

    await this.withActionLock(`location_${orderId}`, async () => {
      this.setData({ loading: true, error: "" });
      try {
        await reportRiderLocation({
          orderId,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          speedKmh
        });
        wx.showToast({ title: "轨迹上报成功", icon: "success" });
        await this.fetchTrack(orderId);
        await this.refreshBoard();
      } catch (err) {
        this.setData({ error: err.message || "上报轨迹失败" });
      } finally {
        this.setData({ loading: false });
      }
    });
  },

  async fetchTrack(orderId, options = {}) {
    if (!orderId) {
      return;
    }
    try {
      const res = await getDispatchTrack(orderId);
      const nextTrackByOrder = {
        ...this.data.trackByOrder,
        [orderId]: res
      };
      this.setData({
        trackByOrder: nextTrackByOrder
      });
      if (options.updateMap) {
        const order = this.data.orders.find((item) => item.orderId === orderId);
        this.updateMapData(orderId, res, order);
      }
    } catch (_err) {
      // 轨迹拉取失败不阻断主流程
    }
  },

  normalizeTrackPoint(point) {
    const lat = Number(point?.lat);
    const lng = Number(point?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return null;
    }
    return { latitude: lat, longitude: lng };
  },

  buildSmoothPolyline(rawPoints, step = 0.0008) {
    const points = rawPoints.map((p) => this.normalizeTrackPoint(p)).filter(Boolean);
    if (points.length <= 1) {
      return points;
    }
    const output = [points[0]];
    for (let i = 1; i < points.length; i += 1) {
      const prev = output[output.length - 1];
      const next = points[i];
      const maxDelta = Math.max(
        Math.abs(next.latitude - prev.latitude),
        Math.abs(next.longitude - prev.longitude)
      );
      const segments = Math.max(1, Math.ceil(maxDelta / step));
      for (let j = 1; j < segments; j += 1) {
        output.push({
          latitude: Number(
            (prev.latitude + ((next.latitude - prev.latitude) * j) / segments).toFixed(6)
          ),
          longitude: Number(
            (prev.longitude + ((next.longitude - prev.longitude) * j) / segments).toFixed(6)
          )
        });
      }
      output.push(next);
    }
    return output;
  },

  stopMapMarkerAnimation() {
    if (this._mapAnimTimer) {
      clearInterval(this._mapAnimTimer);
      this._mapAnimTimer = null;
    }
  },

  animateRiderMarker(orderId, from, to, userMarker) {
    if (!from || !to) {
      return;
    }
    this.stopMapMarkerAnimation();
    const fromLat = Number(from.latitude);
    const fromLng = Number(from.longitude);
    const toLat = Number(to.latitude);
    const toLng = Number(to.longitude);
    if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng) || !Number.isFinite(toLat) || !Number.isFinite(toLng)) {
      return;
    }

    const maxDelta = Math.max(Math.abs(toLat - fromLat), Math.abs(toLng - fromLng));
    if (maxDelta < 0.00002) {
      return;
    }
    const steps = Math.min(20, Math.max(6, Math.ceil(maxDelta / 0.00012)));
    let i = 0;
    this._mapAnimTimer = setInterval(() => {
      i += 1;
      const progress = i / steps;
      const lat = Number((fromLat + (toLat - fromLat) * progress).toFixed(6));
      const lng = Number((fromLng + (toLng - fromLng) * progress).toFixed(6));
      const markers = [
        {
          ...to,
          latitude: lat,
          longitude: lng
        }
      ];
      if (userMarker) {
        markers.push(userMarker);
      }
      if (this.data.selectedTrackOrderId === orderId) {
        this.setData({
          mapMarkers: markers,
          mapLatitude: lat,
          mapLongitude: lng
        });
      }
      if (i >= steps) {
        this.stopMapMarkerAnimation();
      }
    }, 40);
  },

  onTapOpenOrder(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${orderId}`
    });
  },

  onTapOpenOrderList() {
    wx.navigateTo({
      url: "/pages/table-list/index?table=orders"
    });
  },

  onTapOpenConsole() {
    wx.navigateTo({
      url: "/pages/merchant-console/index"
    });
  },

  async onTapGoAccept() {
    this.setData({
      viewMode: "accept",
      viewTitle: "待接单订单",
      selectedTrackOrderId: "",
      mapMarkers: [],
      mapPolyline: []
    });
    await this.refreshBoard();
  },

  async onTapViewDelivery() {
    this.setData({
      viewMode: "delivery",
      viewTitle: "我的待配送订单",
      selectedTrackOrderId: "",
      mapMarkers: [],
      mapPolyline: []
    });
    await this.refreshBoard();
  },

  async onChangeWarehouse(event) {
    const selectedWarehouseIds = uniq(event.detail.value || []);
    const warehouseId = selectedWarehouseIds.length === 1 ? selectedWarehouseIds[0] : "";
    const warehouseIndex = Math.max(
      0,
      this.data.warehouses.findIndex((warehouse) => warehouse.id === warehouseId)
    );
    this.setData({
      warehouseIndex,
      warehouseId,
      selectedWarehouseIds,
      warehouses: buildWarehouseOptions(this.data.warehouses, selectedWarehouseIds),
      selectedTrackOrderId: "",
      mapMarkers: [],
      mapPolyline: []
    });
    await this.refreshBoard();
  },

  async onTapSelectAllWarehouses() {
    const selectedWarehouseIds = this.data.warehouses.map((warehouse) => warehouse.id).filter(Boolean);
    this.setData({
      selectedWarehouseIds,
      warehouseId: "",
      warehouseIndex: 0,
      warehouses: buildWarehouseOptions(this.data.warehouses, selectedWarehouseIds),
      selectedTrackOrderId: "",
      mapMarkers: [],
      mapPolyline: []
    });
    await this.refreshBoard();
  },

  async onTapClearWarehouses() {
    this.setData({
      selectedWarehouseIds: [],
      warehouseId: "",
      warehouseIndex: 0,
      warehouses: buildWarehouseOptions(this.data.warehouses, []),
      selectedTrackOrderId: "",
      mapMarkers: [],
      mapPolyline: []
    });
    await this.refreshBoard();
  },

  async onTapShowTrackMap(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }
    this.setData({ selectedTrackOrderId: orderId, selectedMapTitle: "轨迹地图" });
    const order = this.data.orders.find((item) => item.orderId === orderId);
    const existingTrack = this.data.trackByOrder[orderId];
    if (existingTrack) {
      this.updateMapData(orderId, existingTrack, order);
    }
    await this.fetchTrack(orderId, { updateMap: true });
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

  async onTapShowDeliveryRoute(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    const order = this.data.orders.find((item) => item.orderId === orderId);
    const destination = order?.position || {};
    const destLat = Number(destination.lat);
    const destLng = Number(destination.lng);
    if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) {
      wx.showToast({ title: "订单缺少配送坐标", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const current = await this.getCurrentLocation();
      const currentLat = Number(current.latitude);
      const currentLng = Number(current.longitude);
      if (!Number.isFinite(currentLat) || !Number.isFinite(currentLng)) {
        throw new Error("当前位置无效");
      }
      const points = this.buildSmoothPolyline([
        { lat: currentLat, lng: currentLng },
        { lat: destLat, lng: destLng }
      ], 0.0012);
      this.setData({
        selectedTrackOrderId: orderId,
        selectedMapTitle: "配送路线",
        mapLatitude: currentLat,
        mapLongitude: currentLng,
        mapMarkers: [
          {
            id: 11,
            latitude: currentLat,
            longitude: currentLng,
            title: "当前位置"
          },
          {
            id: 12,
            latitude: destLat,
            longitude: destLng,
            title: order.deliveryAddressText || "配送地址"
          }
        ],
        mapPolyline: points.length > 1 ? [{ points, color: "#d80d18", width: 5 }] : []
      });
    } catch (err) {
      this.setData({ error: err.message || err.errMsg || "获取当前位置失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  updateMapData(orderId, trackRes, order) {
    const points = Array.isArray(trackRes?.riderTrack) ? trackRes.riderTrack : [];
    const last = trackRes?.riderLastLocation;
    const user = order?.position;
    const markers = [];
    let riderMarker = null;
    let userMarker = null;

    if (last && Number.isFinite(Number(last.lat)) && Number.isFinite(Number(last.lng))) {
      riderMarker = {
        id: 1,
        latitude: Number(last.lat),
        longitude: Number(last.lng),
        title: `${trackRes?.riderName || "骑手"}`
      };
      markers.push(riderMarker);
    }

    if (user && Number.isFinite(Number(user.lat)) && Number.isFinite(Number(user.lng))) {
      userMarker = {
        id: 2,
        latitude: Number(user.lat),
        longitude: Number(user.lng),
        title: "收货点"
      };
      markers.push(userMarker);
    }

    const pointsForLine = points.slice();
    if (
      last &&
      Number.isFinite(Number(last.lat)) &&
      Number.isFinite(Number(last.lng)) &&
      (pointsForLine.length === 0 ||
        Number(pointsForLine[pointsForLine.length - 1].lat) !== Number(last.lat) ||
        Number(pointsForLine[pointsForLine.length - 1].lng) !== Number(last.lng))
    ) {
      pointsForLine.push({ lat: Number(last.lat), lng: Number(last.lng) });
    }
    const polylinePoints = this.buildSmoothPolyline(pointsForLine);
    const polyline =
      polylinePoints.length > 1
        ? [{ points: polylinePoints, color: "#0B6BCB", width: 4 }]
        : [];

    const center = markers[0] || markers[1] || { latitude: 31.2304, longitude: 121.4737 };
    const previousRiderMarker =
      this.data.selectedTrackOrderId === orderId
        ? (this.data.mapMarkers || []).find((marker) => marker.id === 1)
        : null;
    this.setData({
      selectedTrackOrderId: orderId,
      mapLatitude: center.latitude,
      mapLongitude: center.longitude,
      mapMarkers: markers,
      mapPolyline: polyline
    });
    if (previousRiderMarker && riderMarker) {
      this.animateRiderMarker(orderId, previousRiderMarker, riderMarker, userMarker);
    } else {
      this.stopMapMarkerAnimation();
    }
  },

  startRealtime() {
    if (this._wsShouldRun) {
      return;
    }
    this._wsShouldRun = true;
    this.connectRealtimeSocket(0);
  },

  stopRealtime() {
    this._wsShouldRun = false;
    this.stopMapMarkerAnimation();
    if (this._wsReconnectTimer) {
      clearTimeout(this._wsReconnectTimer);
      this._wsReconnectTimer = null;
    }
    if (this._socketTask) {
      this._socketTask.close({ code: 1000, reason: "page_hidden" });
      this._socketTask = null;
    }
  },

  connectRealtimeSocket(retryCount) {
    const wsUrl = getRealtimeWsUrl();
    try {
      const socketTask = wx.connectSocket({ url: wsUrl });
      this._socketTask = socketTask;

      socketTask.onOpen(() => {
        if (!this._socketTask || this._socketTask !== socketTask) {
          return;
        }
        this.sendRealtimeMessage({ action: "subscribe_all" });
      });

      socketTask.onMessage((event) => {
        this.handleRealtimeMessage(event);
      });

      socketTask.onClose(() => {
        if (this._socketTask === socketTask) {
          this._socketTask = null;
        }
        if (this._wsShouldRun) {
          this.scheduleRealtimeReconnect(retryCount + 1);
        }
      });

      socketTask.onError(() => {
        if (this._wsShouldRun) {
          this.scheduleRealtimeReconnect(retryCount + 1);
        }
      });
    } catch (_err) {
      if (this._wsShouldRun) {
        this.scheduleRealtimeReconnect(retryCount + 1);
      }
    }
  },

  scheduleRealtimeReconnect(retryCount) {
    if (!this._wsShouldRun) {
      return;
    }
    if (this._wsReconnectTimer) {
      return;
    }
    const delay = Math.min(10000, 1000 * Math.max(1, retryCount));
    this._wsReconnectTimer = setTimeout(() => {
      this._wsReconnectTimer = null;
      this.connectRealtimeSocket(retryCount);
    }, delay);
  },

  sendRealtimeMessage(payload) {
    if (!this._socketTask) {
      return;
    }
    this._socketTask.send({
      data: JSON.stringify(payload)
    });
  },

  handleRealtimeMessage(event) {
    try {
      const message = JSON.parse(String(event?.data || ""));
      if (message?.type === "connected") {
        this.sendRealtimeMessage({ action: "subscribe_all" });
        return;
      }
      if (message?.type === "order_update" && message.order) {
        this.applyRealtimeOrderUpdate(message.order);
      }
    } catch (_err) {
      // ignore parse failures
    }
  },

  startAutoRefresh() {
    this.stopAutoRefresh();
    this._refreshTimer = setInterval(() => {
      if (!this.data.loading) {
        this.refreshBoard();
      }
    }, 10000);
  },

  stopAutoRefresh() {
    if (this._refreshTimer) {
      clearInterval(this._refreshTimer);
      this._refreshTimer = null;
    }
  }
});
