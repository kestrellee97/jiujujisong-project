import { getStateDb } from "../../repositories/state-store.js";
import { listStores } from "../store/store-admin.service.js";
import { listShopBanners, listShopCategories } from "../shop/shop.service.js";
import { getRouteEstimate } from "../../utils/route.js";
import { estimateDeliveryFee } from "../../utils/lbs.js";
import { isWithinServiceArea } from "../../utils/geo.js";
import { MAX_DELIVERY_DISTANCE_KM, STOCK_DEDUCT_POLICY } from "../../config/constants.js";
import { getMemberBenefitsSnapshot, getMemberDispatchPriority } from "../member/member.service.js";
import { orders } from "../order/order-store.js";
import { createReservation } from "../order/reservation.service.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function moneyFromScaled(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Number((num / 100).toFixed(2)) : 0;
}

function toMoney(value) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
}

function normalizeStatus(value = "ON") {
  return String(value || "ON").trim().toUpperCase() === "OFF" ? "OFF" : "ON";
}

function normalizeItems(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => ({
      skuId: String(item?.skuId || "").trim(),
      qty: Math.max(0, Math.trunc(Number(item?.qty || 0)))
    }))
    .filter((item) => item.skuId && item.qty > 0);
}

function buildMediaMap(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const productId = String(row.product_main_info_id || "");
    if (!map.has(productId)) {
      map.set(productId, []);
    }
    map.get(productId).push(row);
  }
  return map;
}

function buildTextMap(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const productId = String(row.product_main_info_id || "");
    if (!map.has(productId)) {
      map.set(productId, []);
    }
    map.get(productId).push(row);
  }
  return map;
}

function buildParameterMap(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const productId = String(row.product_main_info_id || "");
    if (!map.has(productId)) {
      map.set(productId, []);
    }
    map.get(productId).push(row);
  }
  return map;
}

function listProductBaseRows({ onlyFlashSale = false } = {}) {
  const flashClause = onlyFlashSale ? "AND pm.is_flash_sale = 1" : "";
  return db
    .prepare(
      `
      SELECT
        pm.id AS product_main_info_id,
        pm.product_name,
        pm.short_title,
        pm.subtitle,
        pm.merchant_code,
        pm.brand,
        pm.origin,
        pm.abv,
        pm.is_flash_sale,
        pm.status AS product_status,
        pc.id AS category_id,
        pc.category_name,
        ps.id AS product_spec_price_info_id,
        ps.sku_id,
        ps.spec_name,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        ps.per_order_limit,
        ps.status AS spec_status,
        COALESCE(SUM(
          CASE
            WHEN spi.inventory_status = 'ON' AND sm.status = 'ON'
            THEN CASE
              WHEN spi.stock_qty - spi.reserved_qty > 0 THEN spi.stock_qty - spi.reserved_qty
              ELSE 0
            END
            ELSE 0
          END
        ), 0) AS total_available_stock
      FROM product_spec_price_info ps
      INNER JOIN product_main_info pm ON pm.id = ps.product_main_info_id
      INNER JOIN product_category pc ON pc.id = pm.category_id
      LEFT JOIN store_product_inventory spi ON spi.product_spec_price_info_id = ps.id
      LEFT JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      WHERE pm.status = 'ON'
        AND ps.status = 'ON'
        ${flashClause}
      GROUP BY
        pm.id, pm.product_name, pm.short_title, pm.subtitle, pm.merchant_code, pm.brand, pm.origin, pm.abv,
        pm.is_flash_sale, pm.status, pc.id, pc.category_name, ps.id, ps.sku_id, ps.spec_name,
        ps.sale_price_scaled, ps.original_price_scaled, ps.per_order_limit, ps.status
      ORDER BY pm.updated_at DESC, ps.updated_at DESC, ps.sku_id ASC
    `
    )
    .all();
}

function loadMediaTextParameterMaps(productIds = []) {
  const normalizedProductIds = Array.from(new Set(productIds.map((item) => String(item || "").trim()).filter(Boolean)));
  if (normalizedProductIds.length === 0) {
    return {
      mediaMap: new Map(),
      textMap: new Map(),
      parameterMap: new Map()
    };
  }
  const placeholders = normalizedProductIds.map(() => "?").join(", ");
  const mediaRows = db
    .prepare(
      `
      SELECT product_main_info_id, media_type, media_url, sort_order
      FROM product_media_info
      WHERE product_main_info_id IN (${placeholders}) AND status = 'ON'
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(...normalizedProductIds);
  const textRows = db
    .prepare(
      `
      SELECT product_main_info_id, text_type, content, sort_order
      FROM product_text_info
      WHERE product_main_info_id IN (${placeholders}) AND status = 'ON'
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(...normalizedProductIds);
  const parameterRows = db
    .prepare(
      `
      SELECT product_main_info_id, param_name, param_value, sort_order
      FROM product_parameter_info
      WHERE product_main_info_id IN (${placeholders})
      ORDER BY sort_order ASC, created_at ASC
    `
    )
    .all(...normalizedProductIds);
  return {
    mediaMap: buildMediaMap(mediaRows),
    textMap: buildTextMap(textRows),
    parameterMap: buildParameterMap(parameterRows)
  };
}

function pickSingleMedia(rows = [], mediaType = "") {
  return String(rows.find((item) => String(item.media_type || "") === mediaType)?.media_url || "");
}

function pickMediaList(rows = [], mediaType = "") {
  return rows
    .filter((item) => String(item.media_type || "") === mediaType)
    .map((item) => String(item.media_url || "").trim())
    .filter(Boolean);
}

function pickTextList(rows = [], textType = "") {
  return rows
    .filter((item) => String(item.text_type || "") === textType)
    .map((item) => String(item.content || "").trim())
    .filter(Boolean);
}

function buildProductPayload(row = {}, mediaRows = [], textRows = [], parameterRows = []) {
  return {
    skuId: String(row.sku_id || ""),
    name: String(row.product_name || ""),
    merchantCode: String(row.merchant_code || ""),
    salePrice: moneyFromScaled(row.sale_price_scaled),
    originalPrice: moneyFromScaled(row.original_price_scaled),
    isFlashSale: Number(row.is_flash_sale || 0) === 1,
    abv: String(row.abv || ""),
    brand: String(row.brand || ""),
    origin: String(row.origin || ""),
    shortTitle: String(row.short_title || ""),
    subtitle: String(row.subtitle || ""),
    categoryId: String(row.category_id || ""),
    categoryText: String(row.category_name || ""),
    homeImage: pickSingleMedia(mediaRows, "HOME"),
    mainImage: pickSingleMedia(mediaRows, "MAIN"),
    images: pickMediaList(mediaRows, "GALLERY"),
    detailImages: pickMediaList(mediaRows, "DETAIL"),
    sellingPoints: pickTextList(textRows, "SELLING_POINT"),
    serviceTags: pickTextList(textRows, "SERVICE_TAG"),
    guarantee: String(textRows.find((item) => String(item.text_type || "") === "GUARANTEE")?.content || ""),
    details: pickTextList(textRows, "DETAIL_TEXT"),
    parameters: parameterRows.map((item) => ({
      name: String(item.param_name || ""),
      value: String(item.param_value || "")
    })),
    perOrderLimit: Number(row.per_order_limit || 0)
  };
}

function toCatalogItem(row = {}, payload = {}) {
  return {
    skuId: payload.skuId,
    spuId: String(row.product_main_info_id || ""),
    name: payload.name,
    merchantCode: payload.merchantCode,
    coverText: String(payload.name || payload.shortTitle || payload.skuId || "酒").slice(0, 2),
    categoryId: payload.categoryId,
    categoryText: payload.categoryText,
    price: payload.salePrice,
    salePrice: payload.salePrice,
    effectivePrice: payload.salePrice,
    originalPrice: payload.originalPrice,
    isFlashSale: Boolean(payload.isFlashSale),
    sales: 0,
    availableStock: Number(row.total_available_stock || 0),
    stock: Number(row.total_available_stock || 0),
    abv: payload.abv,
    status: "ON",
    perOrderLimit: Number(payload.perOrderLimit || 0),
    tags: [],
    priceTags: [],
    batchCount: 0,
    nearestExpireAt: null,
    mainImage: payload.mainImage,
    homeImage: payload.homeImage,
    homeDisplayImage: payload.homeImage,
    coverImage: payload.homeImage || payload.mainImage,
    image: payload.homeImage || payload.mainImage
  };
}

export function listCustomerProducts({ onlyFlashSale = false, keyword = "", categoryId = "", limit = 500 } = {}) {
  const rows = listProductBaseRows({ onlyFlashSale });
  const productIds = rows.map((row) => row.product_main_info_id);
  const { mediaMap, textMap, parameterMap } = loadMediaTextParameterMaps(productIds);
  const normalizedKeyword = String(keyword || "").trim().toLowerCase();
  const normalizedCategoryId = String(categoryId || "").trim();
  const items = rows
    .map((row) => {
      const productId = String(row.product_main_info_id || "");
      const payload = buildProductPayload(
        row,
        mediaMap.get(productId) || [],
        textMap.get(productId) || [],
        parameterMap.get(productId) || []
      );
      return toCatalogItem(row, payload);
    })
    .filter((item) => {
      const matchedCategory = !normalizedCategoryId || item.categoryId === normalizedCategoryId;
      const matchedKeyword =
        !normalizedKeyword ||
        `${item.name || ""} ${item.categoryText || ""} ${item.abv || ""} ${item.shortTitle || ""}`
          .toLowerCase()
          .includes(normalizedKeyword);
      return matchedCategory && matchedKeyword;
    })
    .slice(0, Math.max(1, Number(limit || 500)));
  return items;
}

export function getCustomerProductDetail(skuId = "") {
  const normalizedSkuId = String(skuId || "").trim();
  if (!normalizedSkuId) return null;
  const row = listProductBaseRows({ onlyFlashSale: false }).find((item) => String(item.sku_id || "") === normalizedSkuId);
  if (!row) return null;
  const { mediaMap, textMap, parameterMap } = loadMediaTextParameterMaps([row.product_main_info_id]);
  const productId = String(row.product_main_info_id || "");
  const payload = buildProductPayload(
    row,
    mediaMap.get(productId) || [],
    textMap.get(productId) || [],
    parameterMap.get(productId) || []
  );
  const item = toCatalogItem(row, payload);
  return {
    goods: item,
    detail: payload,
    recommendations: listCustomerProducts({ limit: 6 }).filter((current) => current.skuId !== normalizedSkuId).slice(0, 4)
  };
}

export function buildCustomerHome() {
  const hotGoods = listCustomerProducts({ limit: 12 });
  const flashGoods = listCustomerProducts({ onlyFlashSale: true, limit: 4 });
  const activeStore = listStores().find((item) => normalizeStatus(item.status) === "ON") || null;
  return {
    ok: true,
    serviceable: false,
    warehouse: null,
    cityText: activeStore?.city || "附近",
    businessHours: activeStore?.businessHours || "09:00-23:00",
    categories: listShopCategories({}).slice(0, 10),
    banners: listShopBanners({ limit: 5 }),
    hotGoods,
    flashGoods
  };
}

function loadStoreInventoryRowsForSkuIds(skuIds = []) {
  const normalizedSkuIds = Array.from(new Set(skuIds.map((item) => String(item || "").trim()).filter(Boolean)));
  if (normalizedSkuIds.length === 0) return [];
  const placeholders = normalizedSkuIds.map(() => "?").join(", ");
  return db
    .prepare(
      `
      SELECT
        spi.store_main_info_id,
        ps.sku_id,
        pm.product_name,
        pm.merchant_code,
        pm.abv,
        pm.status AS product_status,
        ps.sale_price_scaled,
        ps.original_price_scaled,
        ps.status AS spec_status,
        spi.stock_qty,
        spi.reserved_qty,
        spi.inventory_status
      FROM store_product_inventory spi
      INNER JOIN product_spec_price_info ps ON ps.id = spi.product_spec_price_info_id
      INNER JOIN product_main_info pm ON pm.id = spi.product_main_info_id
      INNER JOIN store_main_info sm ON sm.id = spi.store_main_info_id
      WHERE ps.sku_id IN (${placeholders})
        AND sm.status = 'ON'
      ORDER BY spi.store_main_info_id ASC, ps.sku_id ASC
    `
    )
    .all(...normalizedSkuIds);
}

function availableStockFromRow(row = {}) {
  return Math.max(0, Number(row.stock_qty || 0) - Number(row.reserved_qty || 0));
}

function buildStoreInventoryMap(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const storeId = String(row.store_main_info_id || "");
    const skuId = String(row.sku_id || "");
    if (!map.has(storeId)) {
      map.set(storeId, new Map());
    }
    map.get(storeId).set(skuId, row);
  }
  return map;
}

async function listServiceableStoreCandidates(lat, lng) {
  const stores = listStores().filter((store) => normalizeStatus(store.status) === "ON" && isWithinServiceArea(store, lat, lng));
  const scored = await Promise.all(
    stores.map(async (store) => ({
      store,
      route: await getRouteEstimate(
        {
          id: store.id,
          lat: store.lat,
          lng: store.lng
        },
        lat,
        lng
      )
    }))
  );
  return scored
    .filter((item) => Number(item.route.distanceKm || 0) <= MAX_DELIVERY_DISTANCE_KM)
    .sort((a, b) => Number(a.route.etaMinutes || 9999) - Number(b.route.etaMinutes || 9999));
}

function quoteGlobalItems(items = []) {
  const normalizedItems = normalizeItems(items);
  if (normalizedItems.length === 0) {
    return { ok: false, code: "INVALID_ITEM", message: "下单商品无效" };
  }
  const detailMap = new Map(listCustomerProducts({ limit: 2000 }).map((item) => [item.skuId, item]));
  const pricedItems = [];
  for (const line of normalizedItems) {
    const product = detailMap.get(line.skuId);
    if (!product) {
      return { ok: false, code: "INVALID_ITEM", message: `商品无效: ${line.skuId}` };
    }
    const unitPrice = Number(product.salePrice || product.price || 0);
    const lineAmount = toMoney(unitPrice * line.qty);
    pricedItems.push({
      skuId: line.skuId,
      name: product.name,
      merchantCode: product.merchantCode || "",
      price: unitPrice,
      unitPrice,
      qty: line.qty,
      lineAmount,
      actualUnitPaidAmount: unitPrice,
      actualLinePaidAmount: lineAmount,
      originalUnitPrice: Number(product.originalPrice || unitPrice),
      originalLineAmount: toMoney(Number(product.originalPrice || unitPrice) * line.qty),
      category: product.categoryText || "",
      abv: product.abv || "",
      image: product.homeImage || product.mainImage || "",
      homeImage: product.homeImage || "",
      mainImage: product.mainImage || ""
    });
  }
  const goodsAmount = toMoney(pricedItems.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0));
  return {
    ok: true,
    items: pricedItems,
    summary: {
      warehouseId: "",
      goodsAmount,
      deliveryFee: 0,
      originalTotalAmount: goodsAmount,
      discountAmount: 0,
      totalAmount: goodsAmount,
      actualPaidAmount: goodsAmount,
      pendingAddressRequired: true,
      coupon: null,
      etaMinutes: null,
      baseEtaMinutes: null,
      capacityStatus: "",
      capacityTip: "请选择收货地址后确认履约店铺",
      routeProvider: "",
      routeDistanceKm: null,
      linearDistanceKm: null
    }
  };
}

function buildStockAdjustments(items = [], inventoryMap = new Map()) {
  const adjustments = [];
  const adjustedItems = [];
  for (const line of items) {
    const row = inventoryMap.get(line.skuId);
    const availableQty = row ? availableStockFromRow(row) : 0;
    const requestedQty = Math.max(0, Number(line.qty || 0));
    const nextQty = Math.max(0, Math.min(requestedQty, availableQty));
    if (requestedQty > availableQty) {
      adjustments.push({
        skuId: line.skuId,
        name: String(row?.product_name || line.name || line.skuId),
        requestedQty,
        availableQty,
        nextQty
      });
    }
    if (nextQty > 0) {
      adjustedItems.push({
        skuId: line.skuId,
        qty: nextQty
      });
    }
  }
  return { adjustments, adjustedItems };
}

async function selectStoreForDraftItems(lat, lng, items = []) {
  const normalizedItems = normalizeItems(items);
  if (normalizedItems.length === 0) {
    return { ok: false, code: "INVALID_ITEM", message: "下单商品无效", availabilityStatus: "INVALID" };
  }
  const candidates = await listServiceableStoreCandidates(lat, lng);
  if (candidates.length === 0) {
    return { ok: false, code: "NO_MATCHING_STORE", message: "该地址超出配送范围", availabilityStatus: "OUT_OF_RANGE" };
  }
  const inventoryRows = loadStoreInventoryRowsForSkuIds(normalizedItems.map((item) => item.skuId));
  const storeInventoryMap = buildStoreInventoryMap(inventoryRows);

  const stockMatched = candidates.filter(({ store }) => {
    const inventoryMap = storeInventoryMap.get(store.id) || new Map();
    return normalizedItems.every((line) => {
      const row = inventoryMap.get(line.skuId);
      return row && normalizeStatus(row.inventory_status) === "ON" && normalizeStatus(row.product_status) === "ON" && normalizeStatus(row.spec_status) === "ON" && availableStockFromRow(row) >= line.qty;
    });
  });

  if (stockMatched.length > 0) {
    return {
      ok: true,
      best: stockMatched[0],
      availabilityStatus: "AVAILABLE"
    };
  }

  const bestCandidate = candidates[0];
  const inventoryMap = storeInventoryMap.get(bestCandidate.store.id) || new Map();
  const { adjustments, adjustedItems } = buildStockAdjustments(items, inventoryMap);
  return {
    ok: false,
    code: "OUT_OF_STOCK",
    message: "附近可配送店铺库存不足，暂无法履约配送",
    availabilityStatus: "OUT_OF_STOCK",
    warehouse: {
      id: bestCandidate.store.id,
      name: bestCandidate.store.name,
      city: bestCandidate.store.city
    },
    stockAdjustments: adjustments,
    adjustedItems
  };
}

export async function quoteCustomerOrderV2({
  items = [],
  selectedAddressText = "",
  lat,
  lng
} = {}) {
  const position = { lat: Number(lat), lng: Number(lng) };
  if (!Array.isArray(items) || items.length === 0 || !Number.isFinite(position.lat) || !Number.isFinite(position.lng)) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: "INVALID_ORDER_REQUEST",
        message: "items、lat、lng 必填"
      }
    };
  }

  const checked = await selectStoreForDraftItems(position.lat, position.lng, items);
  if (!checked.ok) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: checked.code,
        message: checked.message,
        stockAdjustments: checked.stockAdjustments || [],
        adjustedItems: checked.adjustedItems || []
      }
    };
  }

  const inventoryRows = loadStoreInventoryRowsForSkuIds(normalizeItems(items).map((item) => item.skuId));
  const inventoryMap = buildStoreInventoryMap(inventoryRows).get(checked.best.store.id) || new Map();
  const priced = buildPricedItemsForStore(items, inventoryMap);
  if (!priced.ok) {
    return {
      ok: false,
      httpStatus: 400,
      error: {
        code: priced.code,
        message: priced.message
      }
    };
  }

  const deliveryFee = estimateDeliveryFee(checked.best.route.distanceKm);
  const totalAmount = toMoney(priced.goodsAmount + deliveryFee);
  return {
    ok: true,
    payload: {
      warehouse: {
        id: checked.best.store.id,
        name: checked.best.store.name,
        city: checked.best.store.city,
        businessHours: checked.best.store.businessHours
      },
      warehouseSwitched: false,
      requestedWarehouseId: "",
      pricedItems: priced.items,
      summary: {
        warehouseId: checked.best.store.id,
        goodsAmount: priced.goodsAmount,
        deliveryFee,
        originalTotalAmount: totalAmount,
        discountAmount: 0,
        totalAmount,
        actualPaidAmount: totalAmount,
        coupon: null,
        channelCode: "DIRECT",
        etaMinutes: Number(checked.best.route.etaMinutes || 0),
        baseEtaMinutes: Number(checked.best.route.etaMinutes || 0),
        capacityStatus: "NORMAL",
        capacityTip: "当前运力可接单",
        activeOrderCount: 0,
        giftItems: [],
        addOnOptions: [],
        pricingTags: [],
        routeProvider: checked.best.route.provider || "",
        routeDistanceKm: Number(Number(checked.best.route.distanceKm || 0).toFixed(2)),
        linearDistanceKm: Number(Number(checked.best.route.distanceKm || 0).toFixed(2)),
        pendingAddressRequired: false
      },
      position,
      selectedAddressText: String(selectedAddressText || "").trim()
    }
  };
}

export async function reserveCustomerOrderV2({
  items = [],
  selectedAddressText = "",
  lat,
  lng
} = {}) {
  const quoted = await quoteCustomerOrderV2({ items, selectedAddressText, lat, lng });
  if (!quoted.ok) {
    return quoted;
  }
  const reservation = createReservation({
    warehouseId: quoted.payload.warehouse.id,
    items: quoted.payload.pricedItems,
    summary: quoted.payload.summary,
    position: quoted.payload.position,
    selectedAddressText: quoted.payload.selectedAddressText
  });
  return {
    ok: true,
    payload: {
      ...quoted.payload,
      reservation: {
        token: reservation.token,
        expiresAt: reservation.expiresAt,
        ttlSeconds: Math.floor((reservation.expiresAt - Date.now()) / 1000)
      }
    }
  };
}

function buildPricedItemsForStore(items = [], inventoryMap = new Map()) {
  const pricedItems = [];
  let goodsAmount = 0;
  for (const line of normalizeItems(items)) {
    const row = inventoryMap.get(line.skuId);
    if (!row) {
      return { ok: false, code: "INVALID_ITEM", message: `商品无效: ${line.skuId}` };
    }
    const unitPrice = moneyFromScaled(row.sale_price_scaled);
    const originalUnitPrice = moneyFromScaled(row.original_price_scaled);
    const lineAmount = toMoney(unitPrice * line.qty);
    goodsAmount += lineAmount;
    pricedItems.push({
      skuId: line.skuId,
      name: String(row.product_name || line.skuId),
      merchantCode: String(row.merchant_code || ""),
      price: unitPrice,
      unitPrice,
      qty: line.qty,
      lineAmount,
      actualUnitPaidAmount: unitPrice,
      actualLinePaidAmount: lineAmount,
      originalUnitPrice,
      originalLineAmount: toMoney(originalUnitPrice * line.qty),
      abv: String(row.abv || "")
    });
  }
  return {
    ok: true,
    items: pricedItems,
    goodsAmount: toMoney(goodsAmount)
  };
}

export function createDraftOrderV2({ actor = {}, items = [], couponCode = "" } = {}) {
  const quoted = quoteGlobalItems(items);
  if (!quoted.ok) {
    return {
      ok: false,
      httpStatus: quoted.code === "INVALID_ITEM" ? 400 : 409,
      body: { code: quoted.code, message: quoted.message }
    };
  }
  const orderId = `ord_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdAt = now();
  const memberBenefits = getMemberBenefitsSnapshot(actor.operator);
  const dispatchPriority = getMemberDispatchPriority(actor.operator);
  const order = {
    orderId,
    status: "PENDING_PAYMENT",
    createdAt,
    payExpireAt: createdAt + 15 * 60 * 1000,
    paidAt: null,
    fulfillingAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: "",
    stockRestored: false,
    parentTradeNo: "",
    splitIndex: 0,
    customerId: String(actor.operator || ""),
    memberLevel: String(memberBenefits?.currentLevel || "BRONZE"),
    dispatchPriority,
    dispatchPriorityReason: String(memberBenefits?.benefits?.deliveryPriorityText || "标准出单"),
    dispatchStatus: "NONE",
    dispatchQueuedAt: null,
    dispatchAcceptedAt: null,
    dispatchReassignedAt: null,
    dispatchReassignReason: "",
    riderId: "",
    riderName: "",
    deliveryStage: "NONE",
    pickingAt: null,
    deliveringAt: null,
    deliveredAt: null,
    riderLastLocation: null,
    riderTrack: [],
    memberRewardIssued: false,
    memberRewardIssuedAt: null,
    memberRewardPoints: 0,
    memberRewardUserId: "",
    reservationToken: "",
    warehouseId: "",
    items: quoted.items,
    summary: {
      ...quoted.summary,
      coupon: String(couponCode || "").trim()
        ? {
            couponCode: String(couponCode || "").trim().toUpperCase(),
            discountAmount: 0,
            userId: String(actor.operator || ""),
            pending: true
          }
        : null
    },
    actualPaidAmount: Number(quoted.summary.actualPaidAmount || quoted.summary.totalAmount || 0),
    position: null,
    selectedAddressText: "",
    stockDeductPolicy: STOCK_DEDUCT_POLICY,
    stockDeducted: false,
    stockDeductedAt: null
  };
  orders.set(orderId, order);
  return { ok: true, httpStatus: 200, order };
}

export async function listDraftOrderAddressOptionsV2({ orderId = "", addresses = [] } = {}) {
  const order = orders.get(String(orderId || ""));
  if (!order) {
    return { ok: false, code: "ORDER_NOT_FOUND", message: "订单不存在" };
  }
  const options = [];
  for (const address of Array.isArray(addresses) ? addresses : []) {
    const checked = await selectStoreForDraftItems(address.lat, address.lng, order.items || []);
    options.push({
      ...address,
      displayAddress: String(address.detail || ""),
      availabilityStatus: checked.availabilityStatus || (checked.ok ? "AVAILABLE" : "INVALID"),
      available: Boolean(checked.ok),
      code: checked.ok ? "" : checked.code,
      message: checked.ok ? "" : checked.message,
      warehouse: checked.ok
        ? {
            id: checked.best.store.id,
            name: checked.best.store.name,
            city: checked.best.store.city
          }
        : checked.warehouse || null,
      stockAdjustments: checked.stockAdjustments || [],
      adjustedItems: checked.adjustedItems || []
    });
  }
  return { ok: true, orderId: order.orderId, options, count: options.length };
}

export async function updateDraftOrderAddressV2({ orderId = "", selectedAddressText = "", lat, lng } = {}) {
  const order = orders.get(String(orderId || ""));
  if (!order) {
    return { ok: false, code: "ORDER_NOT_FOUND", message: "订单不存在" };
  }
  const position = { lat: Number(lat), lng: Number(lng) };
  if (!String(selectedAddressText || "").trim() || !Number.isFinite(position.lat) || !Number.isFinite(position.lng)) {
    return { ok: false, code: "INVALID_ORDER_ADDRESS", message: "收货地址和坐标不能为空" };
  }
  const checked = await selectStoreForDraftItems(position.lat, position.lng, order.items || []);
  if (!checked.ok) {
    return {
      ok: false,
      code: checked.code,
      message: checked.message,
      stockAdjustments: checked.stockAdjustments || [],
      adjustedItems: checked.adjustedItems || []
    };
  }

  const inventoryRows = loadStoreInventoryRowsForSkuIds((order.items || []).map((item) => item.skuId));
  const inventoryMap = buildStoreInventoryMap(inventoryRows).get(checked.best.store.id) || new Map();
  const priced = buildPricedItemsForStore(order.items || [], inventoryMap);
  if (!priced.ok) {
    return { ok: false, code: priced.code, message: priced.message };
  }

  const deliveryFee = estimateDeliveryFee(checked.best.route.distanceKm);
  const totalAmount = toMoney(priced.goodsAmount + deliveryFee);
  const previousWarehouseId = String(order.warehouseId || "");

  order.warehouseId = checked.best.store.id;
  order.items = priced.items;
  order.summary = {
    ...(order.summary || {}),
    warehouseId: checked.best.store.id,
    goodsAmount: priced.goodsAmount,
    deliveryFee,
    originalTotalAmount: totalAmount,
    discountAmount: 0,
    totalAmount,
    actualPaidAmount: totalAmount,
    pendingAddressRequired: false,
    etaMinutes: Number(checked.best.route.etaMinutes || 0),
    baseEtaMinutes: Number(checked.best.route.etaMinutes || 0),
    routeProvider: checked.best.route.provider || "",
    routeDistanceKm: Number(Number(checked.best.route.distanceKm || 0).toFixed(2)),
    linearDistanceKm: Number(Number(checked.best.route.distanceKm || 0).toFixed(2))
  };
  order.actualPaidAmount = totalAmount;
  order.position = position;
  order.selectedAddressText = String(selectedAddressText || "").trim();
  orders.set(order.orderId, order);

  return {
    ok: true,
    order,
    warehouseSwitched: Boolean(previousWarehouseId && previousWarehouseId !== checked.best.store.id),
    stockAdjusted: false,
    stockAdjustments: []
  };
}
