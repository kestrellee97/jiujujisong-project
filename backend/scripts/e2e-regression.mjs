import { createHmac } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.REGRESSION_PORT || 3110);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const REGRESSION_DB_PATH = join(
  process.cwd(),
  "data",
  `regression-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body, headers = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function must(path, method = "GET", body, headers = {}) {
  const out = await request(path, method, body, headers);
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${method} ${path} -> ${out.status} ${JSON.stringify(out.data)}`);
  }
  return out.data;
}

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) {
        return out.data;
      }
    } catch (_err) {
      // server may still be starting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

function signRefundCallback({ afterSaleId, refundId, success, timestamp, nonce }) {
  const secret = process.env.WECHAT_CALLBACK_SIGN_SECRET || "dev_wechat_callback_secret";
  const payload = `${afterSaleId}|${refundId}|${success ? "1" : "0"}|${timestamp}|${nonce}`;
  return createHmac("sha256", secret).update(payload).digest("hex");
}

async function createPaidOrder() {
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty");
  }
  const reserve = await must("/api/order/reserve", "POST", {
    warehouseId: wh,
    ...pos,
    userAgeConfirmed: true,
    selectedAddressText: "自动化回归地址",
    items: [{ skuId: sku.skuId, qty: 1 }]
  });
  const created = await must("/api/order/create", "POST", {
    reservationToken: reserve.reservation.token
  });
  await must("/api/order/pay", "POST", { orderId: created.order.orderId });
  return created.order.orderId;
}

async function pickRiderWithCapacity() {
  const ridersResp = await must("/api/riders");
  const list = Array.isArray(ridersResp.riders) ? ridersResp.riders : [];
  const available = list.find((item) => Number(item?.workload?.availableSlots || 0) > 0);
  if (available) {
    return available;
  }
  const hasWorkload = list.some((item) => item && typeof item.workload === "object");
  if (!hasWorkload) {
    return list[0] || null;
  }
  return null;
}

async function settleOrderForRegression(orderId) {
  const opsHeaders = {
    "x-role": "ops",
    "x-operator": "regression_ops"
  };
  const detail = await must(`/api/order/${orderId}`);
  const order = detail.order || {};
  const status = String(order.status || "");
  if (status === "COMPLETED" || status === "CANCELLED") {
    return;
  }
  if (status === "PAID") {
    const rider = await pickRiderWithCapacity();
    if (rider?.riderId && rider?.riderName) {
      await must(
        "/api/dispatch/accept",
        "POST",
        {
          orderId,
          riderId: rider.riderId,
          riderName: rider.riderName
        },
        opsHeaders
      );
    }
  }
  const latest = await must(`/api/order/${orderId}`);
  if (String(latest.order?.status || "") === "FULFILLING") {
    await must(
      "/api/dispatch/stage",
      "POST",
      {
        orderId,
        deliveryStage: "DELIVERED"
      },
      opsHeaders
    );
  }
}

async function assertOrderCreateIdempotency() {
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty");
  }
  const reserve = await must("/api/order/reserve", "POST", {
    warehouseId: wh,
    ...pos,
    userAgeConfirmed: true,
    selectedAddressText: "幂等回归地址",
    items: [{ skuId: sku.skuId, qty: 1 }]
  });
  const token = reserve.reservation.token;
  const idemKey = `idem_create_${Date.now()}`;
  const firstCreate = await must(
    "/api/order/create",
    "POST",
    { reservationToken: token },
    { "x-idempotency-key": idemKey }
  );
  const secondCreate = await must(
    "/api/order/create",
    "POST",
    { reservationToken: token },
    { "x-idempotency-key": idemKey }
  );
  if (firstCreate.order?.orderId !== secondCreate.order?.orderId) {
    throw new Error("idempotent create returned different orderId");
  }
  if (secondCreate.idempotent !== true || secondCreate.replayed !== true) {
    throw new Error(`idempotent create replay failed: ${JSON.stringify(secondCreate)}`);
  }

  const payKey = `idem_pay_${Date.now()}`;
  const firstPay = await must(
    "/api/order/pay",
    "POST",
    { orderId: firstCreate.order.orderId },
    { "x-idempotency-key": payKey }
  );
  const secondPay = await must(
    "/api/order/pay",
    "POST",
    { orderId: firstCreate.order.orderId },
    { "x-idempotency-key": payKey }
  );
  if (firstPay.order?.status !== "PAID" || secondPay.order?.status !== "PAID") {
    throw new Error("idempotent pay status invalid");
  }
  if (secondPay.idempotent !== true || secondPay.replayed !== true) {
    throw new Error(`idempotent pay replay failed: ${JSON.stringify(secondPay)}`);
  }
}

async function assertCouponFlow() {
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty for coupon test");
  }

  const now = Date.now();
  const couponCode = "REG10";
  await must(
    "/api/ops/coupons/upsert",
    "POST",
    {
      couponCode,
      name: "回归立减10元",
      discountAmount: 10,
      minSpendAmount: 1,
      perUserLimit: 1,
      totalLimit: 0,
      validFrom: now - 3600 * 1000,
      validTo: now + 24 * 3600 * 1000,
      status: "ACTIVE"
    },
    {
      "x-role": "admin",
      "x-operator": "regression_admin"
    }
  );

  const preview = await must("/api/order/preview", "POST", {
    warehouseId: wh,
    ...pos,
    userAgeConfirmed: true,
    couponCode,
    items: [{ skuId: sku.skuId, qty: 1 }]
  });
  if (Number(preview.summary?.discountAmount || 0) <= 0) {
    throw new Error(`coupon discount invalid: ${JSON.stringify(preview)}`);
  }

  const reserve = await must("/api/order/reserve", "POST", {
    warehouseId: wh,
    ...pos,
    userAgeConfirmed: true,
    selectedAddressText: "优惠券回归地址",
    couponCode,
    items: [{ skuId: sku.skuId, qty: 1 }]
  });
  const create = await must("/api/order/create", "POST", {
    reservationToken: reserve.reservation.token
  });
  await must("/api/order/cancel", "POST", {
    orderId: create.order.orderId,
    reason: "REGRESSION_COUPON_RELEASE"
  });

  const previewAgain = await must("/api/order/preview", "POST", {
    warehouseId: wh,
    ...pos,
    userAgeConfirmed: true,
    couponCode,
    items: [{ skuId: sku.skuId, qty: 1 }]
  });
  if (Number(previewAgain.summary?.discountAmount || 0) <= 0) {
    throw new Error(`coupon release invalid: ${JSON.stringify(previewAgain)}`);
  }
}

async function assertProductAndTradeFlow() {
  const pos = { lat: 31.2282, lng: 121.5443 };
  const customerHeaders = {
    "x-role": "customer",
    "x-operator": "regression_trade_user"
  };
  const now = Date.now();

  await must(
    "/api/ops/catalog/sku/upsert",
    "POST",
    {
      skuId: "sku-003",
      perOrderLimit: 2,
      ladderPrices: [{ minQty: 2, unitPrice: 58 }],
      activityPriceRules: [
        {
          ruleId: `reg_act_${now}`,
          warehouseId: "wh-sh-pd-001",
          startAt: now - 3600 * 1000,
          endAt: now + 24 * 3600 * 1000,
          unitPrice: 60,
          status: "ACTIVE"
        }
      ]
    },
    {
      "x-role": "admin",
      "x-operator": "regression_admin"
    }
  );
  const skuList = await must("/api/catalog/skus?warehouseId=wh-sh-pd-001", "GET");
  if (!Array.isArray(skuList.skus) || !skuList.skus.find((item) => item.skuId === "sku-003")) {
    throw new Error(`catalog sku list invalid: ${JSON.stringify(skuList)}`);
  }
  const exceedPreview = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: "wh-sh-pd-001",
      ...pos,
      userAgeConfirmed: true,
      selectedAddressText: "交易中台限购回归地址",
      items: [{ skuId: "sku-003", qty: 3 }]
    },
    customerHeaders
  );
  if (exceedPreview.status !== 400 || exceedPreview.data?.code !== "SKU_LIMIT_EXCEEDED") {
    throw new Error(`sku per-order limit check failed: ${JSON.stringify(exceedPreview)}`);
  }
  const ladderPreview = await must(
    "/api/order/preview",
    "POST",
    {
      warehouseId: "wh-sh-pd-001",
      ...pos,
      userAgeConfirmed: true,
      selectedAddressText: "交易中台阶梯价回归地址",
      items: [{ skuId: "sku-003", qty: 2 }]
    },
    customerHeaders
  );
  const sku003 = (ladderPreview.items || []).find((item) => item.skuId === "sku-003");
  if (!sku003 || Number(sku003.unitPrice || 0) >= 60) {
    throw new Error(`ladder price not applied: ${JSON.stringify(ladderPreview)}`);
  }

  await must("/api/cart/clear", "POST", {}, customerHeaders);
  await must(
    "/api/cart/address",
    "POST",
    {
      selectedAddressText: "交易中台多仓拆单回归地址",
      selectedCoords: pos
    },
    customerHeaders
  );
  await must("/api/cart/item", "POST", { skuId: "sku-003", qty: 1 }, customerHeaders);
  await must("/api/cart/item", "POST", { skuId: "sku-005", qty: 1 }, customerHeaders);
  const cart = await must("/api/cart", "GET", undefined, customerHeaders);
  if (!Array.isArray(cart.cart?.items) || cart.cart.items.length < 2) {
    throw new Error(`cart service invalid: ${JSON.stringify(cart)}`);
  }

  const trade = await must(
    "/api/trade/order/create-from-cart",
    "POST",
    {
      ...pos,
      selectedAddressText: "交易中台多仓拆单回归地址",
      userAgeConfirmed: true
    },
    customerHeaders
  );
  if (!trade.tradeNo || !Array.isArray(trade.orders) || trade.orders.length < 2) {
    throw new Error(`trade split invalid: ${JSON.stringify(trade)}`);
  }
  if (String(trade.splitType || "") !== "MULTI_WAREHOUSE") {
    throw new Error(`trade split type invalid: ${JSON.stringify(trade)}`);
  }
  const tradeDetail = await must(`/api/trade/${trade.tradeNo}`, "GET", undefined, customerHeaders);
  if (!tradeDetail.trade?.tradeNo || !Array.isArray(tradeDetail.orders) || tradeDetail.orders.length < 2) {
    throw new Error(`trade detail invalid: ${JSON.stringify(tradeDetail)}`);
  }
  for (const order of tradeDetail.orders || []) {
    await must(
      "/api/order/cancel",
      "POST",
      { orderId: order.orderId, reason: "REGRESSION_TRADE_CLEANUP" },
      customerHeaders
    );
  }
}

async function assertMemberGrowthFlow() {
  const customerHeaders = {
    "x-role": "customer",
    "x-operator": "regression_member_user"
  };
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos, customerHeaders);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`, "GET", undefined, customerHeaders);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty for member flow");
  }

  const now = Date.now();
  const couponCode = "MEMBER8";
  const adjust = await must(
    "/api/ops/member/points/adjust",
    "POST",
    {
      userId: "regression_member_user",
      delta: 2000,
      reason: "REGRESSION_LEVEL_UP"
    },
    {
      "x-role": "ops",
      "x-operator": "regression_ops"
    }
  );
  if (!Array.isArray(adjust.grantedCoupons) || adjust.grantedCoupons.length < 1) {
    throw new Error(`member exclusive coupons not granted: ${JSON.stringify(adjust)}`);
  }

  await must(
    "/api/ops/coupons/upsert",
    "POST",
    {
      couponCode,
      name: "会员券8元",
      discountAmount: 8,
      minSpendAmount: 1,
      perUserLimit: 2,
      totalLimit: 0,
      claimRequired: true,
      validFrom: now - 3600 * 1000,
      validTo: now + 24 * 3600 * 1000,
      status: "ACTIVE"
    },
    {
      "x-role": "admin",
      "x-operator": "regression_admin"
    }
  );

  const previewBeforeClaim = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      couponCode,
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  if (previewBeforeClaim.status !== 400 || previewBeforeClaim.data?.code !== "COUPON_NOT_CLAIMED") {
    throw new Error(`claim-required coupon check failed: ${JSON.stringify(previewBeforeClaim)}`);
  }

  await must("/api/member/coupon/claim", "POST", { couponCode }, customerHeaders);
  const myCoupons = await must("/api/member/coupons", "GET", undefined, customerHeaders);
  if (!Array.isArray(myCoupons.coupons) || !myCoupons.coupons.find((item) => item?.coupon?.couponCode === couponCode)) {
    throw new Error(`member coupons missing claimed code: ${JSON.stringify(myCoupons)}`);
  }
  if (!myCoupons.coupons.find((item) => item?.coupon?.couponCode === "GOLD10")) {
    throw new Error(`member level exclusive coupon missing: ${JSON.stringify(myCoupons)}`);
  }

  const previewAfterClaim = await must(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      couponCode,
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  if (Number(previewAfterClaim.summary?.discountAmount || 0) <= 0) {
    throw new Error(`claimed coupon discount invalid: ${JSON.stringify(previewAfterClaim)}`);
  }

  const reserve = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      selectedAddressText: "会员增长回归地址",
      couponCode,
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  const create = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserve.reservation.token },
    customerHeaders
  );
  const orderId = create.order.orderId;
  if (String(create.order?.memberLevel || "") !== "GOLD") {
    throw new Error(`member level snapshot invalid: ${JSON.stringify(create.order)}`);
  }
  if (Number(create.order?.dispatchPriority || 0) < 2) {
    throw new Error(`dispatch priority snapshot invalid: ${JSON.stringify(create.order)}`);
  }
  await must("/api/order/pay", "POST", { orderId }, customerHeaders);

  const rider = await pickRiderWithCapacity();
  if (!rider?.riderId || !rider?.riderName) {
    throw new Error("rider missing for member flow");
  }
  await must(
    "/api/dispatch/accept",
    "POST",
    {
      orderId,
      riderId: rider.riderId,
      riderName: rider.riderName
    },
    {
      "x-role": "ops",
      "x-operator": "regression_ops"
    }
  );
  await must(
    "/api/dispatch/stage",
    "POST",
    {
      orderId,
      deliveryStage: "DELIVERING"
    },
    {
      "x-role": "ops",
      "x-operator": "regression_ops"
    }
  );
  await must(
    "/api/dispatch/stage",
    "POST",
    {
      orderId,
      deliveryStage: "DELIVERED"
    },
    {
      "x-role": "ops",
      "x-operator": "regression_ops"
    }
  );

  const orderDetail = await must(`/api/order/${orderId}`, "GET", undefined, customerHeaders);
  if (!orderDetail.order?.memberRewardIssued || Number(orderDetail.order?.memberRewardPoints || 0) <= 0) {
    throw new Error(`order reward flag invalid: ${JSON.stringify(orderDetail.order)}`);
  }

  const profile = await must("/api/member/profile", "GET", undefined, customerHeaders);
  if (Number(profile.profile?.points || 0) <= 0 || Number(profile.profile?.totalOrderCount || 0) < 1) {
    throw new Error(`member profile not updated: ${JSON.stringify(profile.profile)}`);
  }
  if (!Array.isArray(profile.pointsLedger) || profile.pointsLedger.length < 1) {
    throw new Error(`member points ledger missing: ${JSON.stringify(profile)}`);
  }
  const benefits = await must("/api/member/benefits", "GET", undefined, customerHeaders);
  if (!benefits.snapshot?.benefits?.deliveryPriorityText) {
    throw new Error(`member benefits invalid: ${JSON.stringify(benefits)}`);
  }
}

async function assertRiskAndCapacityFlow() {
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos);
  const wh = match.warehouse.id;
  if (!match.warehouse?.capacity?.status) {
    throw new Error(`match capacity missing: ${JSON.stringify(match)}`);
  }
  const capacity = await must(`/api/dispatch/capacity/status?warehouseId=${wh}`, "GET");
  if (!capacity.capacity?.status) {
    throw new Error(`capacity status invalid: ${JSON.stringify(capacity)}`);
  }
  const catalog = await must(`/api/catalog?warehouseId=${wh}`);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty for risk test");
  }
  const blockedPreview = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      selectedAddressText: "上海市某某中学南门",
      userAgeConfirmed: true,
      items: [{ skuId: sku.skuId, qty: 1 }]
    }
  );
  if (blockedPreview.status !== 400 || blockedPreview.data?.code !== "ADDRESS_RISK_BLOCKED") {
    throw new Error(`address risk block invalid: ${JSON.stringify(blockedPreview)}`);
  }
}

async function assertMarketingAndRiskMilestone34Flow() {
  const opsHeaders = {
    "x-role": "ops",
    "x-operator": "regression_ops"
  };
  const adminHeaders = {
    "x-role": "admin",
    "x-operator": "regression_admin"
  };
  const customerHeaders = {
    "x-role": "customer",
    "x-operator": "regression_marketing_user"
  };
  const pos = { lat: 31.2304, lng: 121.4737 };
  const match = await must("/api/dispatch/match", "POST", pos, customerHeaders);
  const wh = match.warehouse.id;
  const catalog = await must(`/api/catalog?warehouseId=${wh}`, "GET", undefined, customerHeaders);
  const sku = (catalog.items || [])[0];
  if (!sku) {
    throw new Error("catalog empty for marketing/risk flow");
  }

  const now = Date.now();
  const ruleId = `reg_mkt_full_${now}`;
  await must(
    "/api/ops/marketing/full-reduction/upsert",
    "POST",
    {
      ruleId,
      name: "回归满减活动",
      status: "ACTIVE",
      city: "上海",
      minSpendAmount: 1,
      discountAmount: 3,
      stackableWithCoupon: true,
      startAt: now - 3600 * 1000,
      endAt: now + 24 * 3600 * 1000
    },
    opsHeaders
  );

  const preview = await must(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      realNameVerified: true,
      channelCode: "KOL_A",
      selectedAddressText: "营销回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  if (Number(preview.summary?.marketingDiscountAmount || 0) <= 0) {
    throw new Error(`marketing full reduction invalid: ${JSON.stringify(preview.summary)}`);
  }
  if (String(preview.summary?.channelCode || "") !== "KOL_A") {
    throw new Error(`channel code not applied: ${JSON.stringify(preview.summary)}`);
  }

  const reserve = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      realNameVerified: true,
      channelCode: "KOL_A",
      selectedAddressText: "营销回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  const created = await must("/api/order/create", "POST", { reservationToken: reserve.reservation.token }, customerHeaders);
  await must("/api/order/pay", "POST", { orderId: created.order.orderId }, customerHeaders);

  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate()
  ).padStart(2, "0")}`;
  const channelReport = await must(
    `/api/ops/marketing/channel/report?fromDate=${day}&toDate=${day}&channelCode=KOL_A`,
    "GET",
    undefined,
    adminHeaders
  );
  const row = (channelReport.rows || [])[0];
  if (!row || Number(row.orderCreatedCount || 0) < 1) {
    throw new Error(`channel report invalid: ${JSON.stringify(channelReport)}`);
  }

  const experimentId = `exp_reg_${now}`;
  await must(
    "/api/ops/marketing/ab/upsert",
    "POST",
    {
      experimentId,
      name: "回归实验",
      status: "ACTIVE",
      variants: [
        { name: "A", weight: 30 },
        { name: "B", weight: 70 }
      ],
      startAt: now - 3600 * 1000,
      endAt: now + 24 * 3600 * 1000
    },
    opsHeaders
  );
  const assignment1 = await must(
    "/api/marketing/ab/assign",
    "POST",
    {
      experimentId
    },
    customerHeaders
  );
  const assignment2 = await must(
    "/api/marketing/ab/assign",
    "POST",
    {
      experimentId
    },
    customerHeaders
  );
  if (assignment1.assignment?.variant !== assignment2.assignment?.variant) {
    throw new Error(`ab assignment not stable: ${JSON.stringify({ assignment1, assignment2 })}`);
  }
  const reserveAfterAb = await must(
    "/api/order/reserve",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      realNameVerified: true,
      channelCode: "KOL_A",
      selectedAddressText: "营销AB转化回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  const createdAfterAb = await must(
    "/api/order/create",
    "POST",
    { reservationToken: reserveAfterAb.reservation.token },
    customerHeaders
  );
  await must("/api/order/pay", "POST", { orderId: createdAfterAb.order.orderId }, customerHeaders);
  const abReport = await must(
    `/api/ops/marketing/ab/report?experimentId=${experimentId}&fromDate=${day}&toDate=${day}`,
    "GET",
    undefined,
    adminHeaders
  );
  const abRow = (abReport.rows || []).find((item) => item.variant === assignment1.assignment?.variant);
  if (!abRow || Number(abRow.exposureCount || 0) < 1 || Number(abRow.conversionCount || 0) < 1) {
    throw new Error(`ab report invalid: ${JSON.stringify(abReport)}`);
  }

  const newUserHeaders = {
    "x-role": "customer",
    "x-operator": `regression_new_user_${now}`
  };
  const newUserGift = await must("/api/marketing/new-user/gift/claim", "POST", {}, newUserHeaders);
  if (!newUserGift.couponCode) {
    throw new Error(`new user gift failed: ${JSON.stringify(newUserGift)}`);
  }

  await must(
    "/api/ops/risk/policy",
    "POST",
    {
      requireRealName: true
    },
    opsHeaders
  );
  const realNameBlocked = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      realNameVerified: false,
      selectedAddressText: "风控实名回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  if (realNameBlocked.status !== 403 || realNameBlocked.data?.code !== "REALNAME_REQUIRED") {
    throw new Error(`realname risk check failed: ${JSON.stringify(realNameBlocked)}`);
  }
  const realNameRiskLogs = await must(
    "/api/ops/risk/evaluations?code=REALNAME_REQUIRED&userId=regression_marketing_user&limit=20",
    "GET",
    undefined,
    adminHeaders
  );
  if (!Array.isArray(realNameRiskLogs.evaluations) || realNameRiskLogs.evaluations.length < 1) {
    throw new Error(`risk evaluation logs missing REALNAME_REQUIRED: ${JSON.stringify(realNameRiskLogs)}`);
  }
  await must(
    "/api/ops/risk/policy",
    "POST",
    {
      requireRealName: false
    },
    opsHeaders
  );

  await must(
    "/api/ops/risk/device/upsert",
    "POST",
    {
      deviceFingerprint: "regression_risk_device_001",
      score: 999,
      label: "BLACK",
      reason: "REGRESSION_RISK_TEST"
    },
    opsHeaders
  );
  const deviceBlocked = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      realNameVerified: true,
      deviceFingerprint: "regression_risk_device_001",
      selectedAddressText: "风控设备回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    customerHeaders
  );
  if (deviceBlocked.status !== 403 || deviceBlocked.data?.code !== "RISK_SCORE_BLOCKED") {
    throw new Error(`device risk block failed: ${JSON.stringify(deviceBlocked)}`);
  }
  const deviceRiskLogs = await must(
    "/api/ops/risk/evaluations?code=RISK_SCORE_BLOCKED&userId=regression_marketing_user&limit=20",
    "GET",
    undefined,
    adminHeaders
  );
  if (!Array.isArray(deviceRiskLogs.evaluations) || deviceRiskLogs.evaluations.length < 1) {
    throw new Error(`risk evaluation logs missing RISK_SCORE_BLOCKED: ${JSON.stringify(deviceRiskLogs)}`);
  }

  await must(
    "/api/ops/risk/user/upsert",
    "POST",
    {
      userId: "regression_black_user",
      label: "BLACK",
      reason: "REGRESSION_BLACKLIST_TEST"
    },
    opsHeaders
  );
  const blackUserBlocked = await request(
    "/api/order/preview",
    "POST",
    {
      warehouseId: wh,
      ...pos,
      userAgeConfirmed: true,
      selectedAddressText: "风控黑名单回归地址",
      items: [{ skuId: sku.skuId, qty: 1 }]
    },
    {
      "x-role": "customer",
      "x-operator": "regression_black_user"
    }
  );
  if (blackUserBlocked.status !== 403 || blackUserBlocked.data?.code !== "USER_BLACKLISTED") {
    throw new Error(`user blacklist block failed: ${JSON.stringify(blackUserBlocked)}`);
  }
  const blackListRiskLogs = await must(
    "/api/ops/risk/evaluations?code=USER_BLACKLISTED&userId=regression_black_user&limit=20",
    "GET",
    undefined,
    adminHeaders
  );
  if (!Array.isArray(blackListRiskLogs.evaluations) || blackListRiskLogs.evaluations.length < 1) {
    throw new Error(`risk evaluation logs missing USER_BLACKLISTED: ${JSON.stringify(blackListRiskLogs)}`);
  }
}

async function assertDispatchCapacityAndTimeoutFlow() {
  const opsHeaders = {
    "x-role": "ops",
    "x-operator": "regression_ops"
  };
  const firstOrderId = await createPaidOrder();
  const secondOrderId = await createPaidOrder();
  const rider = await pickRiderWithCapacity();
  if (!rider?.riderId || !rider?.riderName) {
    throw new Error("invalid rider payload");
  }

  await must(
    "/api/dispatch/accept",
    "POST",
    {
      orderId: firstOrderId,
      riderId: rider.riderId,
      riderName: rider.riderName
    },
    opsHeaders
  );

  const overCapacityAccept = await request(
    "/api/dispatch/accept",
    "POST",
    {
      orderId: secondOrderId,
      riderId: rider.riderId,
      riderName: rider.riderName
    },
    opsHeaders
  );
  if (overCapacityAccept.status !== 409 || overCapacityAccept.data?.code !== "RIDER_CAPACITY_EXCEEDED") {
    throw new Error(`rider capacity check failed: ${JSON.stringify(overCapacityAccept)}`);
  }

  const workloads = await must("/api/dispatch/riders/workload", "GET", undefined, opsHeaders);
  const riderWorkload = (workloads.riders || []).find((item) => item.riderId === rider.riderId);
  if (!riderWorkload || Number(riderWorkload.activeOrderCount || 0) < 1) {
    throw new Error(`dispatch rider workload invalid: ${JSON.stringify(workloads)}`);
  }

  const thirdOrderId = await createPaidOrder();
  const timeoutSweep = await must(
    "/api/dispatch/timeout/reassign/run",
    "POST",
    {
      timeoutMinutes: 0,
      limit: 20
    },
    opsHeaders
  );
  if (!timeoutSweep.summary || Number(timeoutSweep.summary.reassigned || 0) < 1) {
    throw new Error(`dispatch timeout reassign invalid: ${JSON.stringify(timeoutSweep)}`);
  }

  await settleOrderForRegression(firstOrderId);
  await settleOrderForRegression(secondOrderId);
  await settleOrderForRegression(thirdOrderId);
}

async function assertOpsConsoleV2Flow() {
  const opsHeaders = {
    "x-role": "ops",
    "x-operator": "regression_ops"
  };
  const adminHeaders = {
    "x-role": "admin",
    "x-operator": "regression_admin"
  };
  const permissionSnapshot = await must("/api/meta/permissions", "GET", undefined, opsHeaders);
  if (
    !permissionSnapshot.current ||
    !permissionSnapshot.currentMenu ||
    !permissionSnapshot.currentButtons ||
    !permissionSnapshot.currentDataScope
  ) {
    throw new Error(`permission v3 snapshot invalid: ${JSON.stringify(permissionSnapshot)}`);
  }
  const dashboard = await must("/api/ops/dashboard/overview?windowDays=7", "GET", undefined, opsHeaders);
  if (!dashboard.business?.summary || !dashboard.platform?.httpMetrics) {
    throw new Error(`ops dashboard overview invalid: ${JSON.stringify(dashboard)}`);
  }
  const configCenter = await must("/api/ops/config-center", "GET", undefined, opsHeaders);
  if (!configCenter.permission?.currentMenu || !configCenter.risk?.policy || !configCenter.marketing?.newUserGift) {
    throw new Error(`ops config center invalid: ${JSON.stringify(configCenter)}`);
  }
  const updatedRisk = await must(
    "/api/ops/config-center/risk-policy",
    "POST",
    {
      requireRealName: false
    },
    opsHeaders
  );
  if (!updatedRisk.config || updatedRisk.config.requireRealName !== false) {
    throw new Error(`config center risk update invalid: ${JSON.stringify(updatedRisk)}`);
  }
  const updatedGift = await must(
    "/api/ops/config-center/new-user-gift",
    "POST",
    {
      enabled: true
    },
    opsHeaders
  );
  if (!updatedGift.config || updatedGift.config.enabled !== true) {
    throw new Error(`config center new user gift update invalid: ${JSON.stringify(updatedGift)}`);
  }
  const updatedPermission = await must(
    "/api/ops/config-center/permission-policy",
    "POST",
    {
      rolloutPercent: 88
    },
    adminHeaders
  );
  if (Number(updatedPermission.config?.rolloutPercent || 0) !== 88) {
    throw new Error(`config center permission update invalid: ${JSON.stringify(updatedPermission)}`);
  }
  const permissionAfter = await must("/api/meta/permissions", "GET", undefined, opsHeaders);
  if (Number(permissionAfter.cohort?.rolloutPercent || 0) !== 88) {
    throw new Error(`permission rollout percent not applied: ${JSON.stringify(permissionAfter)}`);
  }
}

async function runRegression() {
  const permissionSnapshot = await must("/api/meta/permissions");
  if (
    !permissionSnapshot.version ||
    !permissionSnapshot.role ||
    !permissionSnapshot.current ||
    !permissionSnapshot.currentMenu ||
    !permissionSnapshot.currentButtons ||
    !permissionSnapshot.currentDataScope
  ) {
    throw new Error(`permission snapshot invalid: ${JSON.stringify(permissionSnapshot)}`);
  }

  await assertCouponFlow();
  await assertProductAndTradeFlow();
  await assertMemberGrowthFlow();
  await assertRiskAndCapacityFlow();
  await assertMarketingAndRiskMilestone34Flow();
  await assertOrderCreateIdempotency();
  await assertDispatchCapacityAndTimeoutFlow();
  await assertOpsConsoleV2Flow();
  const orderId = await createPaidOrder();

  const rider = await pickRiderWithCapacity();
  if (!rider?.riderId || !rider?.riderName) {
    throw new Error("rider missing for regression order flow");
  }
  await must("/api/dispatch/accept", "POST", {
    orderId,
    riderId: rider.riderId,
    riderName: rider.riderName
  }, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  await must("/api/dispatch/stage", "POST", {
    orderId,
    deliveryStage: "DELIVERING"
  }, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  await must("/api/dispatch/stage", "POST", {
    orderId,
    deliveryStage: "DELIVERED"
  }, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  const orderDetail = await must(`/api/order/${orderId}`);
  if (orderDetail.order?.status !== "COMPLETED") {
    throw new Error(`order not completed: ${JSON.stringify(orderDetail.order)}`);
  }

  const refundOrderId = await createPaidOrder();
  const apply = await must("/api/aftersale/apply", "POST", {
    orderId: refundOrderId,
    type: "REFUND",
    reason: "自动化回归退款",
    requestedAmount: 20
  });
  const afterSaleId = apply.ticket.afterSaleId;
  await must("/api/aftersale/review", "POST", {
    afterSaleId,
    decision: "APPROVE",
    reviewer: "regression_bot",
    approvedAmount: 16
  }, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  const refundIdemKey = `idem_refund_${Date.now()}`;
  const refundReq = await must(
    "/api/aftersale/refund/request",
    "POST",
    {
      afterSaleId,
      operator: "regression_bot"
    },
    {
      "x-role": "finance",
      "x-operator": "regression_finance",
      "x-idempotency-key": refundIdemKey
    }
  );
  const refundReqReplay = await must(
    "/api/aftersale/refund/request",
    "POST",
    {
      afterSaleId,
      operator: "regression_bot"
    },
    {
      "x-role": "finance",
      "x-operator": "regression_finance",
      "x-idempotency-key": refundIdemKey
    }
  );
  const refundId = refundReq.refund.refundId;
  if (refundReqReplay.refund?.refundId !== refundId) {
    throw new Error("idempotent refund request returned different refundId");
  }
  if (refundReqReplay.idempotent !== true || refundReqReplay.replayed !== true) {
    throw new Error(`idempotent refund replay failed: ${JSON.stringify(refundReqReplay)}`);
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = `reg_${Date.now()}`;
  const signature = signRefundCallback({
    afterSaleId,
    refundId,
    success: true,
    timestamp,
    nonce
  });

  await must(
    "/api/payment/wechat/refund/callback",
    "POST",
    {
      afterSaleId,
      refundId,
      success: true,
      channelRefundNo: `wxrf_reg_${Date.now()}`
    },
    {
      "x-wechat-signature": signature,
      "x-wechat-timestamp": String(timestamp),
      "x-wechat-nonce": nonce
    }
  );

  const afterSale = await must(`/api/aftersale/${afterSaleId}`);
  if (afterSale.ticket?.refundStatus !== "REFUNDED") {
    throw new Error(`refund not completed: ${JSON.stringify(afterSale.ticket)}`);
  }

  const paymentLedgers = await must(`/api/finance/ledger?orderId=${encodeURIComponent(orderId)}&limit=20`, "GET", undefined, {
    "x-role": "finance",
    "x-operator": "regression_finance"
  });
  if (!Array.isArray(paymentLedgers.entries) || !paymentLedgers.entries.find((item) => item.type === "PAYMENT_IN")) {
    throw new Error(`payment ledger missing: ${JSON.stringify(paymentLedgers)}`);
  }
  const refundLedgers = await must(`/api/finance/ledger?afterSaleId=${encodeURIComponent(afterSaleId)}&limit=20`, "GET", undefined, {
    "x-role": "finance",
    "x-operator": "regression_finance"
  });
  if (!Array.isArray(refundLedgers.entries) || !refundLedgers.entries.find((item) => item.type === "REFUND_OUT")) {
    throw new Error(`refund ledger missing: ${JSON.stringify(refundLedgers)}`);
  }

  const reconcile = await must("/api/ops/refund/reconcile/run", "POST", {
    limit: 50,
    minAgeMs: 0
  }, {
    "x-role": "finance",
    "x-operator": "regression_finance"
  });
  if (!reconcile.summary) {
    throw new Error("reconcile summary missing");
  }

  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const daily = await must(`/api/ops/refund/reconcile/report/daily?date=${day}`, "GET", undefined, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  if (!daily.report || daily.report.runCount < 1) {
    throw new Error(`daily report invalid: ${JSON.stringify(daily)}`);
  }

  const financeDaily = await must(`/api/finance/report/daily?date=${day}`, "GET", undefined, {
    "x-role": "finance",
    "x-operator": "regression_finance"
  });
  if (!financeDaily.report || Number(financeDaily.report.paymentCount || 0) < 1) {
    throw new Error(`finance daily report invalid: ${JSON.stringify(financeDaily)}`);
  }

  const slaRun = await must(
    "/api/ops/aftersale/sla/run",
    "POST",
    { limit: 200 },
    {
      "x-role": "ops",
      "x-operator": "regression_ops"
    }
  );
  if (!slaRun.runId || !slaRun.summary) {
    throw new Error(`sla run invalid: ${JSON.stringify(slaRun)}`);
  }

  const slaDaily = await must(`/api/ops/aftersale/sla/report/daily?date=${day}`, "GET", undefined, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  if (!slaDaily.report || slaDaily.report.runCount < 1) {
    throw new Error(`sla daily report invalid: ${JSON.stringify(slaDaily)}`);
  }

  const metrics = await must("/api/ops/metrics/summary?windowMinutes=5", "GET", undefined, {
    "x-role": "ops",
    "x-operator": "regression_ops"
  });
  if (!metrics.summary || Number(metrics.summary.total || 0) < 1) {
    throw new Error(`metrics summary invalid: ${JSON.stringify(metrics)}`);
  }

  return {
    orderId,
    refundOrderId,
    afterSaleId,
    refundId,
    reconcileRunId: reconcile.runId,
    dailyRunCount: daily.report.runCount,
    slaRunId: slaRun.runId
  };
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });

  const serverProc = spawn("node", ["src/bootstrap.js"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(PORT),
      MALL_DB_PATH: REGRESSION_DB_PATH,
      RIDER_MAX_ACTIVE_ORDERS: String(process.env.RIDER_MAX_ACTIVE_ORDERS || 1),
      WECHAT_REFUND_MODE: process.env.WECHAT_REFUND_MODE || "MOCK"
    }
  });

  try {
    await waitForHealth();
    const result = await runRegression();
    // eslint-disable-next-line no-console
    console.log("REGRESSION_OK", JSON.stringify(result, null, 2));
  } finally {
    if (!serverProc.killed) {
      serverProc.kill("SIGTERM");
    }
    await sleep(300);
    rmSync(REGRESSION_DB_PATH, { force: true });
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("REGRESSION_FAILED", err.message);
  process.exitCode = 1;
});
