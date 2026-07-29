const STORAGE_KEY = "jjjs_mock_state_v1";

const WAREHOUSE = {
  id: "WH-MOCK-001",
  name: "酒局急送·东城店",
  distanceKm: "2.8",
  etaMinutes: 32
};

const PRODUCTS = [
  {
    skuId: "SKU-MT-001",
    name: "茅台镇酱香 53度 500ml",
    category: "白酒",
    spec: "500ml / 酱香型",
    abv: "53%",
    price: 299,
    salePrice: 299,
    originalPrice: 339,
    isFlashSale: false,
    availableStock: 8,
    origin: "贵州仁怀",
    desc: "酱香突出，入口醇厚，适合商务宴请和家庭聚餐。",
    details: ["53度酱香型白酒", "建议醒酒 10 分钟后饮用", "适配川菜、湘菜、烧烤"]
  },
  {
    skuId: "SKU-WL-001",
    name: "五粮浓香精选 52度 500ml",
    category: "白酒",
    spec: "500ml / 浓香型",
    abv: "52%",
    price: 368,
    salePrice: 368,
    originalPrice: 399,
    isFlashSale: false,
    availableStock: 5,
    origin: "四川宜宾",
    desc: "浓香绵甜，酒体饱满，适合宴席和礼赠场景。",
    details: ["52度浓香型白酒", "入口绵柔，回味干净", "适合多人聚餐"]
  },
  {
    skuId: "SKU-BEER-001",
    name: "精酿小麦啤酒 6听装",
    category: "啤酒",
    spec: "330ml x 6",
    abv: "4.5%",
    price: 59,
    salePrice: 59,
    originalPrice: 89,
    isFlashSale: true,
    availableStock: 18,
    origin: "本地精酿",
    desc: "麦香清爽，冰镇后口感更佳，适合夜宵与轻松聚会。",
    details: ["330ml x 6 听", "建议冷藏至 4-8°C", "适配炸物、烧烤、小龙虾"]
  },
  {
    skuId: "SKU-BEER-002",
    name: "冰爽拉格啤酒 12听装",
    category: "啤酒",
    spec: "330ml x 12",
    abv: "3.6%",
    price: 89,
    salePrice: 89,
    originalPrice: 109,
    isFlashSale: false,
    availableStock: 12,
    origin: "本地仓配",
    desc: "清爽易饮，适合多人局和临时补货。",
    details: ["330ml x 12 听", "低苦度，入口清爽", "适合多人分享"]
  },
  {
    skuId: "SKU-WINE-001",
    name: "智利赤霞珠干红葡萄酒",
    category: "红酒",
    spec: "750ml / 干红",
    abv: "13.5%",
    price: 128,
    salePrice: 128,
    originalPrice: 168,
    isFlashSale: false,
    availableStock: 6,
    origin: "智利中央山谷",
    desc: "果香明显，单宁柔和，适合搭配牛排和烤肉。",
    details: ["750ml 干红葡萄酒", "建议 16-18°C 饮用", "可醒酒 15 分钟"]
  },
  {
    skuId: "SKU-WHISKY-001",
    name: "单一麦芽威士忌入门款",
    category: "洋酒",
    spec: "700ml / 威士忌",
    abv: "40%",
    price: 238,
    salePrice: 238,
    originalPrice: 268,
    isFlashSale: false,
    availableStock: 3,
    origin: "苏格兰",
    desc: "带有麦芽、香草与橡木桶气息，适合净饮或加冰。",
    details: ["700ml 单一麦芽威士忌", "建议纯饮、加冰或 Highball", "适合小酌分享"]
  },
  {
    skuId: "SKU-SAKE-001",
    name: "清酒纯米吟酿",
    category: "清酒",
    spec: "720ml / 纯米吟酿",
    abv: "15%",
    price: 168,
    salePrice: 168,
    originalPrice: 198,
    isFlashSale: false,
    availableStock: 4,
    origin: "日本",
    desc: "米香清雅，口感顺滑，适合搭配刺身、海鲜和清淡料理。",
    details: ["720ml 纯米吟酿", "冷饮风味更清爽", "适合两到三人分享"]
  },
  {
    skuId: "SKU-RTD-001",
    name: "蜜桃味预调鸡尾酒 6瓶装",
    category: "预调",
    spec: "275ml x 6",
    abv: "3%",
    price: 69,
    salePrice: 69,
    originalPrice: 89,
    isFlashSale: true,
    availableStock: 10,
    origin: "本地仓配",
    desc: "蜜桃果香，低度微醺，适合轻松派对和女生局。",
    details: ["275ml x 6 瓶", "低酒精度，入口甜润", "建议冷藏饮用"]
  }
];

function now() {
  return Date.now();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readState() {
  const fallback = buildInitialState();
  try {
    const stored = wx.getStorageSync(STORAGE_KEY);
    if (stored && typeof stored === "object") {
      return {
        ...fallback,
        ...stored,
        orders: Array.isArray(stored.orders) ? stored.orders : fallback.orders,
        aftersales: Array.isArray(stored.aftersales) ? stored.aftersales : fallback.aftersales,
        reservations: stored.reservations || {}
      };
    }
  } catch (_err) {
    // ignore storage failures in mock mode
  }
  return fallback;
}

function writeState(state) {
  try {
    wx.setStorageSync(STORAGE_KEY, state);
  } catch (_err) {
    // ignore storage failures in mock mode
  }
}

function buildInitialState() {
  const createdAt = now() - 1000 * 60 * 38;
  return {
    reservations: {},
    orders: [
      {
        orderId: "JJ202605270001",
        warehouseId: WAREHOUSE.id,
        warehouseName: WAREHOUSE.name,
        status: "FULFILLING",
        dispatchStatus: "骑手配送中",
        selectedAddressText: "用户当前定位地址",
        memberLevel: "GOLD",
        stockDeducted: true,
        memberRewardIssued: false,
        memberRewardPoints: 0,
        dispatchPriorityReason: "黄金会员订单优先出单",
        dynamicEtaMinutes: 18,
        remainingDistanceKm: "1.6",
        createdAt,
        paidAt: createdAt + 1000 * 60 * 2,
        dispatchAcceptedAt: createdAt + 1000 * 60 * 8,
        fulfillingAt: createdAt + 1000 * 60 * 15,
        completedAt: null,
        cancelledAt: null,
        riderName: "周师傅",
        items: [
          buildOrderItem(PRODUCTS[2], 1),
          buildOrderItem(PRODUCTS[4], 1)
        ],
        summary: {
          goodsAmount: 187,
          deliveryFee: 9,
          discountAmount: 8,
          totalAmount: 188,
          etaMinutes: 32,
          routeDistanceKm: "2.8"
        }
      }
    ],
    aftersales: []
  };
}

function buildOrderItem(product, qty) {
  const price = Number(product.price || 0);
  return {
    skuId: product.skuId,
    name: product.name,
    qty,
    price,
    lineAmount: price * qty
  };
}

function findProduct(skuId) {
  return PRODUCTS.find((item) => item.skuId === skuId);
}

export function getProductDetail(skuId) {
  const product = findProduct(skuId);
  if (!product) {
    return Promise.reject({ message: "商品不存在或已下架" });
  }
  return Promise.resolve({
    item: {
      ...clone(product),
      warehouse: clone(WAREHOUSE),
      serviceTags: ["30-45 分钟送达", "本仓现货", "未成年人禁止购买"],
      guarantee: "由附近店铺发货，订单支付后立即安排备货配送。"
    }
  });
}

function formatAmount(value) {
  return Number(value || 0).toFixed(2);
}

function buildSummary(items, couponCode = "") {
  const goodsAmount = items.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0);
  const deliveryFee = goodsAmount >= 199 ? 0 : 9;
  const discountAmount = String(couponCode || "").toUpperCase() === "MEMBER8" ? Math.min(8, goodsAmount) : 0;
  const totalAmount = Math.max(0, goodsAmount + deliveryFee - discountAmount);
  return {
    goodsAmount,
    deliveryFee,
    discountAmount,
    totalAmount,
    etaMinutes: WAREHOUSE.etaMinutes,
    routeDistanceKm: WAREHOUSE.distanceKm
  };
}

function resolveOrderStatusText(status) {
  const value = String(status || "").toUpperCase();
  if (value === "PENDING_PAYMENT") return "待支付";
  if (value === "PAID") return "待接单";
  if (value === "FULFILLING") return "配送中";
  if (value === "COMPLETED") return "已完成";
  if (value === "CANCELLED") return "已取消";
  return value || "未知";
}

function resolveAfterSaleStatusText(status) {
  const value = String(status || "").toUpperCase();
  if (value === "APPLIED") return "待受理";
  if (value === "PROCESSING") return "处理中";
  if (value === "COMPLETED") return "已完成";
  if (value === "REJECTED") return "已拒绝";
  return value || "待受理";
}

export function matchWarehouse() {
  return Promise.resolve({
    serviceable: true,
    warehouse: clone(WAREHOUSE),
    message: "已匹配附近店铺"
  });
}

export function checkAddress() {
  return Promise.resolve({
    serviceable: true,
    warehouse: clone(WAREHOUSE),
    message: "当前地址可配送"
  });
}

export function reverseAddress() {
  return Promise.resolve({
    formattedAddress: "北京市朝阳区酒局急送示范地址"
  });
}

export function listUserAddresses() {
  const state = readState();
  const addresses = Array.isArray(state.addresses) ? state.addresses : [];
  return Promise.resolve({
    ok: true,
    count: addresses.length,
    addresses: clone(addresses)
  });
}

export function upsertUserAddress(payload = {}) {
  const state = readState();
  const addresses = Array.isArray(state.addresses) ? state.addresses : [];
  const id = payload.id || payload.addressId || `addr_${now()}`;
  const nextAddress = {
    id,
    receiverName: payload.receiverName || payload.name || "",
    phone: payload.phone || "",
    city: payload.city || "北京市",
    detail: payload.detail || "",
    lat: Number(payload.lat || 0),
    lng: Number(payload.lng || 0),
    isDefault: payload.isDefault !== false,
    createdAt: now(),
    updatedAt: now()
  };
  const nextAddresses = addresses.filter((item) => item.id !== id);
  if (nextAddress.isDefault) {
    nextAddresses.forEach((item) => {
      item.isDefault = false;
    });
  }
  nextAddresses.unshift(nextAddress);
  state.addresses = nextAddresses;
  writeState(state);
  return Promise.resolve({ ok: true, address: clone(nextAddress) });
}

export function getCatalog() {
  return Promise.resolve({
    warehouse: clone(WAREHOUSE),
    items: clone(PRODUCTS)
  });
}

export function getShopHome() {
  return Promise.resolve({
    ok: true,
    serviceable: true,
    warehouse: clone(WAREHOUSE),
    banners: [
      {
        id: "mock-banner-1",
        title: "购酒赠券",
        subtitle: "第二单立减 20 元",
        imageUrl: "",
        linkType: "ACTIVITY_ZONE",
        linkValue: "zone_flash",
        activityZoneId: "zone_flash",
        sortOrder: 10,
        status: "ON"
      }
    ],
    categories: [
      { id: "beer", name: "啤酒", icon: "啤", sortOrder: 10, status: "ON" },
      { id: "baijiu", name: "白酒", icon: "白", sortOrder: 20, status: "ON" },
      { id: "wine", name: "红酒", icon: "红", sortOrder: 30, status: "ON" },
      { id: "whisky", name: "洋酒", icon: "洋", sortOrder: 40, status: "ON" }
    ],
    flashGoods: clone(PRODUCTS)
      .filter((item) => item.isFlashSale && Number(item.availableStock || 0) > 0)
      .slice(0, 4),
    hotGoods: clone(PRODUCTS).slice(0, 6)
  });
}

export function getActivityZone(zoneId) {
  if (String(zoneId || "") !== "zone_flash") {
    return Promise.reject({ message: "活动专区不存在或已下架" });
  }
  const products = clone(PRODUCTS)
    .filter((item) => item.isFlashSale || Number(item.availableStock || 0) > 0)
    .slice(0, 8)
    .map((item) => ({
      ...item,
      displayTitle: item.name,
      displayName: item.name,
      displaySubtitle: item.subtitle || item.spec || "",
      promoLabel: item.isFlashSale ? "限时活动" : "活动专区",
      badgeText: item.isFlashSale ? "秒杀" : "精选"
    }));
  return Promise.resolve({
    ok: true,
    zone: {
      id: "zone_flash",
      zoneId: "zone_flash",
      zoneName: "酒局活动专区",
      title: "酒局活动专区",
      subtitle: "精选好酒，限时开局",
      bannerImage: "",
      backgroundImage: "",
      themeColor: "#E71619",
      products
    }
  });
}

export function reserveOrder(payload = {}) {
  const state = readState();
  const items = Array.isArray(payload.items)
    ? payload.items
        .map((item) => {
          const product = findProduct(item.skuId);
          const qty = Number(item.qty || 0);
          return product && qty > 0 ? buildOrderItem(product, qty) : null;
        })
        .filter(Boolean)
    : [];
  if (items.length === 0) {
    return Promise.reject({ message: "请先选择商品数量" });
  }
  const token = `RSV${now()}`;
  const summary = buildSummary(items, payload.couponCode);
  state.reservations[token] = {
    token,
    createdAt: now(),
    warehouseId: payload.warehouseId || WAREHOUSE.id,
    selectedAddressText: payload.selectedAddressText || "用户当前定位地址",
    items,
    summary
  };
  writeState(state);
  return Promise.resolve({
    warehouseSwitched: false,
    warehouse: clone(WAREHOUSE),
    reservation: { token, ttlSeconds: 600 },
    summary
  });
}

export function createOrder(payload = {}) {
  const state = readState();
  const reservation = state.reservations[payload.reservationToken];
  if (!reservation) {
    return Promise.reject({ message: "订单已过期，请重新提交" });
  }
  const orderId = `JJ${new Date().getFullYear()}${String(now()).slice(-8)}`;
  const createdAt = now();
  const order = {
    orderId,
    warehouseId: WAREHOUSE.id,
    warehouseName: WAREHOUSE.name,
    status: "PENDING_PAYMENT",
    dispatchStatus: "待支付",
    selectedAddressText: reservation.selectedAddressText,
    memberLevel: "BRONZE",
    stockDeducted: true,
    memberRewardIssued: false,
    memberRewardPoints: Math.floor(Number(reservation.summary.totalAmount || 0)),
    dispatchPriorityReason: "订单提交成功，支付后将安排附近店铺备货",
    dynamicEtaMinutes: reservation.summary.etaMinutes,
    remainingDistanceKm: reservation.summary.routeDistanceKm,
    createdAt,
    paidAt: null,
    dispatchAcceptedAt: null,
    fulfillingAt: null,
    completedAt: null,
    cancelledAt: null,
    riderName: "",
    items: reservation.items,
    summary: reservation.summary
  };
  delete state.reservations[payload.reservationToken];
  state.orders = [order, ...state.orders];
  writeState(state);
  return Promise.resolve({ order: clone(order) });
}

export function listOrderItems(params = {}) {
  const state = readState();
  const status = String(params.status || "").toUpperCase();
  const orders = status ? state.orders.filter((order) => String(order.status).toUpperCase() === status) : state.orders;
  return Promise.resolve({
    orders: clone(orders).map((order) => ({
      ...order,
      statusText: resolveOrderStatusText(order.status)
    }))
  });
}

export function getOrderDetail(orderId) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  return Promise.resolve({ order: clone(order) });
}

export function getOrderAddressOptions(orderId) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  const addresses = Array.isArray(state.addresses) ? state.addresses : [];
  return Promise.resolve({
    ok: true,
    orderId,
    count: addresses.length,
    options: clone(addresses).map((address) => ({
      ...address,
      displayAddress: address.detail || address.addressText || "",
      availabilityStatus: "AVAILABLE",
      available: true,
      code: "",
      message: "",
      warehouse: { id: order.warehouseId || WAREHOUSE.id, name: WAREHOUSE.name },
      stockAdjustments: [],
      adjustedItems: []
    }))
  });
}

export function updateOrderAddress(payload = {}) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(payload.orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  if (String(order.status || "") !== "PENDING_PAYMENT") {
    return Promise.reject({ message: "当前订单不可修改地址" });
  }
  order.selectedAddressText = String(payload.selectedAddressText || "").trim();
  order.position = {
    lat: Number(payload.lat || 0),
    lng: Number(payload.lng || 0)
  };
  order.updatedAt = now();
  writeState(state);
  return Promise.resolve({ ok: true, order: clone(order) });
}

export function payOrder(orderId) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  order.status = "PAID";
  order.dispatchStatus = "等待骑手接单";
  order.paidAt = now();
  order.dispatchPriorityReason = "已支付，附近店铺正在备货";
  writeState(state);
  return Promise.resolve({ order: clone(order) });
}

export function getWechatPaymentParams(orderId) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  if (order.status !== "PENDING_PAYMENT") {
    return Promise.reject({ message: "该订单无需支付" });
  }
  return Promise.resolve({
    timeStamp: String(Math.floor(now() / 1000)),
    nonceStr: `mock_nonce_${String(now()).slice(-6)}`,
    package: `prepay_id=mock_${order.orderId}`,
    signType: "RSA",
    paySign: "mock_pay_sign",
    orderId: order.orderId,
    amount: order.summary?.totalAmount || 0
  });
}

export function cancelOrder(orderId, reason = "USER_CANCELLED") {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(orderId));
  if (!order) {
    return Promise.reject({ message: "未找到该订单" });
  }
  order.status = "CANCELLED";
  order.dispatchStatus = "已取消";
  order.cancelReason = reason === "USER_CANCELLED" ? "用户取消订单" : reason;
  order.cancelledAt = now();
  writeState(state);
  return Promise.resolve({ order: clone(order) });
}

export function getMemberProfile(params = {}) {
  const state = readState();
  const totalSpentAmount = state.orders
    .filter((order) => order.status !== "CANCELLED")
    .reduce((sum, order) => sum + Number(order.summary?.totalAmount || 0), 0);
  const points = Math.floor(totalSpentAmount);
  const limit = Number(params.limit || 30);
  return Promise.resolve({
    profile: {
      memberId: "mock_member_001",
      level: totalSpentAmount >= 300 ? "GOLD" : "BRONZE",
      points,
      totalEarnedPoints: points + 128,
      totalSpentAmount,
      totalOrderCount: state.orders.length
    },
    pointsLedger: state.orders.slice(0, limit).map((order) => ({
      ledgerId: `LEDGER_${order.orderId}`,
      delta: Math.floor(Number(order.summary?.totalAmount || 0)),
      reason: `订单 ${order.orderId} 消费积分`,
      sourceType: "ORDER",
      sourceId: order.orderId
    }))
  });
}

export function getMemberBenefits() {
  return Promise.resolve({
    snapshot: {
      currentLevel: "GOLD",
      benefits: {
        deliveryPriorityText: "黄金会员订单优先出单",
        exclusiveCouponCodes: ["MEMBER8", "PARTY20"]
      },
      nextLevel: {
        level: "PLATINUM",
        pointsToNextLevel: 520
      }
    }
  });
}

export function listMemberCoupons() {
  return Promise.resolve({
    coupons: [
      {
        currentlyUsable: true,
        claim: { couponCode: "MEMBER8", claimedAt: now() - 1000 * 60 * 60 * 24 },
        coupon: {
          name: "会员立减券",
          discountAmount: 8,
          minSpendAmount: 99
        }
      },
      {
        currentlyUsable: false,
        claim: { couponCode: "PARTY20", claimedAt: now() - 1000 * 60 * 60 * 48 },
        coupon: {
          name: "酒局满减券",
          discountAmount: 20,
          minSpendAmount: 299
        }
      }
    ]
  });
}

export function claimMemberCoupon(couponCode) {
  const code = String(couponCode || "").trim().toUpperCase();
  if (!code) {
    return Promise.reject({ message: "请输入优惠券码" });
  }
  return Promise.resolve({ success: true, couponCode: code });
}

export function applyAfterSale(payload = {}) {
  const state = readState();
  const order = state.orders.find((item) => String(item.orderId) === String(payload.orderId));
  if (!order) {
    return Promise.reject({ message: "请先输入有效订单号" });
  }
  const ticket = {
    afterSaleId: `AS${String(now()).slice(-8)}`,
    orderId: order.orderId,
    type: payload.type || "TICKET",
    status: "APPLIED",
    statusText: resolveAfterSaleStatusText("APPLIED"),
    reason: payload.reason || "售后申请",
    description: payload.description || "",
    requestedAmount: Number(payload.requestedAmount || 0),
    approvedAmount: 0,
    items: Array.isArray(payload.items) ? payload.items : [],
    evidenceCount: Number(payload.evidenceCount || 0),
    remindCount: 0,
    lastRemindedAt: null,
    createdAt: now(),
    updatedAt: now(),
    logs: [
      {
        action: "APPLY",
        message: "用户提交售后申请",
        operator: "customer",
        createdAt: now()
      }
    ]
  };
  state.aftersales = [ticket, ...state.aftersales];
  writeState(state);
  return Promise.resolve({ ticket: clone(ticket) });
}

export function listAfterSaleTickets(params = {}) {
  const state = readState();
  const orderId = String(params.orderId || "");
  const tickets = orderId
    ? state.aftersales.filter((item) => String(item.orderId) === orderId)
    : state.aftersales;
  return Promise.resolve({
    tickets: clone(tickets).map((ticket) => ({
      ...ticket,
      requestedAmountText: formatAmount(ticket.requestedAmount),
      approvedAmountText: formatAmount(ticket.approvedAmount)
    }))
  });
}

export function getAfterSaleTicket(afterSaleId) {
  const state = readState();
  const ticket = state.aftersales.find((item) => String(item.afterSaleId) === String(afterSaleId));
  if (!ticket) {
    return Promise.reject({ message: "售后单不存在" });
  }
  return Promise.resolve({ ticket: clone(ticket) });
}

export function remindAfterSale(payload = {}) {
  const state = readState();
  const afterSaleId = String(payload.afterSaleId || "");
  const index = state.aftersales.findIndex((item) => String(item.afterSaleId) === afterSaleId);
  if (index < 0) {
    return Promise.reject({ message: "售后单不存在" });
  }
  const ticket = {
    ...state.aftersales[index],
    remindCount: Number(state.aftersales[index].remindCount || 0) + 1,
    lastRemindedAt: now(),
    updatedAt: now(),
    logs: [
      ...(Array.isArray(state.aftersales[index].logs) ? state.aftersales[index].logs : []),
      {
        action: "CUSTOMER_REMIND",
        message: payload.remark || "用户催促售后处理",
        operator: "customer",
        createdAt: now()
      }
    ]
  };
  state.aftersales[index] = ticket;
  writeState(state);
  return Promise.resolve({ ok: true, ticket: clone(ticket) });
}

export function getPermissionPolicy() {
  return Promise.resolve({ version: "mock-customer-only", policy: {} });
}

export function noopSuccess(payload = {}) {
  return Promise.resolve({ success: true, ...payload });
}
