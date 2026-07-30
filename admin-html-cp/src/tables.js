import * as api from "./api.js";

const STATUS_OPTIONS = [
  { label: "上架", value: "ON" },
  { label: "下架", value: "OFF" }
];

const ACCOUNT_STATUS_OPTIONS = [
  { label: "启用", value: "ACTIVE" },
  { label: "停用", value: "DISABLED" }
];

const ROLE_OPTIONS = [
  { label: "管理员", value: "admin" },
  { label: "商家", value: "merchant" }
];

const YES_NO_OPTIONS = [
  { label: "否", value: "false" },
  { label: "是", value: "true" }
];

const COUPON_STATUS_OPTIONS = [
  { label: "启用", value: "ACTIVE" },
  { label: "停用", value: "INACTIVE" }
];

const COUPON_TYPE_OPTIONS = [
  { label: "订单券", value: "ORDER" },
  { label: "商品券", value: "SKU" },
  { label: "门店券", value: "STORE" },
  { label: "品类券", value: "CATEGORY" }
];

const DISCOUNT_TYPE_OPTIONS = [
  { label: "固定金额", value: "FIXED" },
  { label: "折扣比例", value: "RATE" }
];

const CLAIM_STATUS_OPTIONS = [
  { label: "已领取", value: "CLAIMED" },
  { label: "已锁定", value: "LOCKED" },
  { label: "已使用", value: "USED" },
  { label: "已过期", value: "EXPIRED" },
  { label: "已释放", value: "RELEASED" }
];

function canManageGlobalProducts(account) {
  return account?.role === "admin";
}

export function splitLines(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  return String(value || "")
    .split(/\r?\n|,|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinLines(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean).join("\n");
  return String(value || "");
}

function joinImageUrls(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean).join(";");
  return splitLines(value).join(";");
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeBoolean(value) {
  return value === true || value === "true" || value === "1" || value === 1;
}

function toTimestamp(value) {
  if (!value) return 0;
  if (typeof value === "number") return value;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const time = new Date(text).getTime();
  return Number.isFinite(time) ? time : 0;
}

function storePayload(form = {}) {
  return {
    id: String(form.id || "").trim(),
    name: String(form.name || "").trim(),
    city: String(form.city || "").trim(),
    storeAddress: String(form.storeAddress || form.store_address || "").trim(),
    lat: toNumber(form.lat),
    lng: toNumber(form.lng),
    serviceRadiusKm: toNumber(form.serviceRadiusKm, 5),
    businessHours: String(form.businessHours || "09:00-23:00").trim(),
    businessLicenseUrl: String(form.businessLicenseUrl || form.business_license_url || "").trim(),
    subMchid: String(form.subMchid || form.sub_mchid || "").trim(),
    settlementStatus: String(form.settlementStatus || form.settlement_status || "PENDING").trim(),
    platformFeeEnabled: normalizeBoolean(form.platformFeeEnabled ?? form.platform_fee_enabled ?? true),
    platformFeeRate: toNumber(form.platformFeeRate || form.platform_fee_rate, 0.06),
    profitSharingEnabled: normalizeBoolean(form.profitSharingEnabled ?? form.profit_sharing_enabled ?? true),
    status: form.status || "ON",
    serviceAreaPolygon: String(form.serviceAreaPolygon || "").trim()
  };
}

function inventoryPayload(form = {}) {
  return {
    skuId: String(form.skuId || "").trim(),
    stock: Math.max(0, Math.floor(toNumber(form.stock, 0))),
    status: form.status || "ON"
  };
}

function productDetailPayload(form = {}) {
  const price = toNumber(form.originalPrice || form.price || form.salePrice);
  return {
    skuId: String(form.skuId || "").trim(),
    name: String(form.name || "").trim(),
    merchantCode: String(form.merchantCode || "").trim(),
    primaryCategoryId: String(form.primaryCategoryId || "").trim(),
    secondaryCategoryId: String(form.secondaryCategoryId || "").trim(),
    salePrice: price,
    originalPrice: price,
    totalStock: Math.max(0, Math.floor(toNumber(form.totalStock, 0))),
    isFlashSale: normalizeBoolean(form.isFlashSale),
    abv: String(form.abv || "").trim(),
    brand: String(form.brand || "").trim(),
    origin: String(form.origin || "").trim(),
    shortTitle: String(form.shortTitle || "").trim(),
    subtitle: String(form.subtitle || "").trim(),
    homeImage: String(form.homeImage || "").trim(),
    mainImage: String(form.mainImage || "").trim(),
    images: splitLines(form.images).slice(0, 5),
    detailImages: splitLines(form.detailImages).slice(0, 30),
    sellingPoints: splitLines(form.sellingPoints),
    serviceTags: splitLines(form.serviceTags),
    guarantee: String(form.guarantee || "").trim(),
    details: splitLines(form.details),
    parameters: splitLines(form.parameters),
    status: form.status || "ON"
  };
}

function categoryPayload(form = {}) {
  const id = String(form.id || form.categoryId || "").trim();
  return {
    id,
    categoryId: id,
    name: String(form.name || "").trim(),
    icon: String(form.icon || "").trim(),
    sortOrder: Math.floor(toNumber(form.sortOrder, 0)),
    status: form.status || "ON"
  };
}

function subCategoryPayload(form = {}) {
  const id = String(form.id || form.subCategoryId || "").trim();
  const primaryCategoryId = String(form.primaryCategoryId || form.categoryId || "").trim();
  return {
    id,
    subCategoryId: id,
    primaryCategoryId,
    categoryId: primaryCategoryId,
    name: String(form.name || "").trim(),
    icon: String(form.icon || "").trim(),
    sortOrder: Math.floor(toNumber(form.sortOrder, 0)),
    status: form.status || "ON"
  };
}

function couponPayload(form = {}) {
  return {
    couponCode: String(form.couponCode || "").trim().toUpperCase(),
    name: String(form.name || "").trim(),
    status: form.status || "ACTIVE",
    couponType: form.couponType || "ORDER",
    discountType: form.discountType || "FIXED",
    discountAmount: toNumber(form.discountAmount),
    discountRate: toNumber(form.discountRate),
    thresholdAmount: toNumber(form.thresholdAmount),
    minSpendAmount: toNumber(form.minSpendAmount),
    applicableStoreIds: splitLines(form.applicableStoreIds),
    applicableSkuIds: splitLines(form.applicableSkuIds),
    applicableCategoryIds: splitLines(form.applicableCategoryIds),
    stackableActivity: normalizeBoolean(form.stackableActivity ?? true),
    perUserLimit: Math.max(1, Math.floor(toNumber(form.perUserLimit, 1))),
    claimRequired: normalizeBoolean(form.claimRequired),
    totalLimit: Math.max(0, Math.floor(toNumber(form.totalLimit, 0))),
    validFrom: toTimestamp(form.validFrom),
    validTo: toTimestamp(form.validTo),
    remark: String(form.remark || "").trim()
  };
}

function bannerPayload(form = {}) {
  return {
    id: String(form.id || form.bannerId || "").trim(),
    title: String(form.title || "").trim(),
    subtitle: String(form.subtitle || "").trim(),
    imageUrl: String(form.imageUrl || form.image || "").trim(),
    linkType: "ACTIVITY_ZONE",
    linkValue: String(form.activityZoneId || form.linkValue || "").trim(),
    sortOrder: Math.floor(toNumber(form.sortOrder, 0)),
    status: form.status || "ON"
  };
}

function zonePayload(type, form = {}) {
  return {
    type,
    id: String(form.id || form.zoneId || "").trim(),
    zoneId: String(form.id || form.zoneId || "").trim(),
    zoneName: String(form.zoneName || form.title || "").trim(),
    title: String(form.zoneName || form.title || "").trim(),
    subtitle: String(form.subtitle || "").trim(),
    bannerImage: String(form.bannerImage || "").trim(),
    backgroundImage: String(form.backgroundImage || "").trim(),
    themeColor: String(form.themeColor || "#E71619").trim(),
    sortOrder: Math.floor(toNumber(form.sortOrder, 0)),
    status: form.status || "ON"
  };
}

function formatTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

function typeText(type) {
  const map = {
    RECEIVED_REFUND: "已收货退款",
    RETURN_REFUND: "已收货退款",
    RETURN: "已收货退款",
    UNRECEIVED_REFUND: "未收货退款",
    EXCHANGE: "换货",
    RESEND: "换货",
    REFUND: "退款"
  };
  return map[type] || type || "-";
}

export const TABLES = {
  stores: {
    key: "stores",
    title: "店铺维护",
    tableName: "store_main_info",
    group: "基础维护",
    desc: "维护对外展示的店铺名称、地址、营业时间和配送范围。",
    idKey: "id",
    adminOnly: false,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listStores().then((res) => res.warehouses || []),
    toPayload: storePayload,
    save: (form) => api.upsertStore(form),
    remove: (form) => api.deleteStore(form.id),
    summary: (item) => ({
      title: item.name || item.id,
      sub: `${item.storeAddress || item.store_address || item.city || "未填写地址"} · ${item.lat || "-"}, ${item.lng || "-"}`,
      meta: `配送半径 ${item.serviceRadiusKm || "-"}km · ${item.businessHours || "-"}`
    }),
    fields: [
      { key: "id", label: "店铺ID", readonlyOnEdit: true, required: true },
      { key: "name", label: "店铺名称", required: true },
      { key: "city", label: "城市" },
      { key: "storeAddress", label: "店铺地址" },
      { key: "lat", label: "纬度", inputType: "number", required: true },
      { key: "lng", label: "经度", inputType: "number", required: true },
      { key: "serviceRadiusKm", label: "配送半径km", inputType: "number", required: true },
      { key: "businessHours", label: "营业时间", required: true },
      { key: "businessLicenseUrl", label: "营业执照图片", type: "image" },
      { key: "subMchid", label: "微信支付二级商户号" },
      { key: "settlementStatus", label: "结算入驻状态" },
      { key: "platformFeeEnabled", label: "启用平台服务费", type: "select", options: YES_NO_OPTIONS },
      { key: "platformFeeRate", label: "平台服务费率", inputType: "number" },
      { key: "profitSharingEnabled", label: "启用分账", type: "select", options: YES_NO_OPTIONS },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS },
      { key: "serviceAreaPolygon", label: "配送围栏", type: "textarea" }
    ],
    empty: {
      id: "",
      name: "",
      city: "",
      storeAddress: "",
      lat: "",
      lng: "",
      serviceRadiusKm: "5",
      businessHours: "09:00-23:00",
      businessLicenseUrl: "",
      subMchid: "",
      settlementStatus: "PENDING",
      platformFeeEnabled: "true",
      platformFeeRate: "0.06",
      profitSharingEnabled: "true",
      status: "ON",
      serviceAreaPolygon: ""
    },
    normalize: (item = {}) => ({
      id: item.id || "",
      name: item.name || "",
      city: item.city || "",
      storeAddress: item.storeAddress || item.store_address || "",
      lat: item.lat === undefined ? "" : String(item.lat),
      lng: item.lng === undefined ? "" : String(item.lng),
      serviceRadiusKm: item.serviceRadiusKm === undefined ? "5" : String(item.serviceRadiusKm),
      businessHours: item.businessHours || "09:00-23:00",
      businessLicenseUrl: item.businessLicenseUrl || item.business_license_url || "",
      subMchid: item.subMchid || item.sub_mchid || "",
      settlementStatus: item.settlementStatus || item.settlement_status || "PENDING",
      platformFeeEnabled: String(item.platformFeeEnabled ?? item.platform_fee_enabled ?? true),
      platformFeeRate: item.platformFeeRate === undefined ? String(item.platform_fee_rate ?? "0.06") : String(item.platformFeeRate),
      profitSharingEnabled: String(item.profitSharingEnabled ?? item.profit_sharing_enabled ?? true),
      status: item.status || "ON",
      serviceAreaPolygon: Array.isArray(item.serviceAreaPolygon)
        ? item.serviceAreaPolygon.map((point) => Array.isArray(point) ? `${point[0]},${point[1]}` : `${point.lat},${point.lng}`).join(";")
        : String(item.serviceAreaPolygon || "")
    })
  },
  catalog: {
    key: "catalog",
    title: "店铺库存",
    tableName: "store_product_inventory",
    group: "商品维护",
    desc: "维护指定店铺下每个 SKU 的库存和上下架状态。",
    idKey: "skuId",
    scoped: true,
    canAdd: ({ storeId }) => Boolean(storeId),
    load: async ({ storeId }) => {
      const [productRes, catalogRes] = await Promise.all([
        api.listProductDetails({}),
        storeId ? api.listCatalog(storeId) : Promise.resolve({ items: [] })
      ]);
      const inventoryBySku = new Map((catalogRes.items || []).map((item) => [String(item.skuId || ""), item]));
      return (productRes.details || []).map((detail) => {
        const payload = detail.payload || detail;
        const skuId = String(detail.skuId || payload.skuId || "");
        const inventory = inventoryBySku.get(skuId);
        return {
          ...payload,
          ...inventory,
          payload,
          skuId,
          status: inventory?.status || "UNLINKED",
          productStatus: detail.status || payload.status || "ON",
          associated: Boolean(inventory),
          stock: inventory?.stock ?? "",
          reservedStock: inventory?.reservedStock ?? 0,
          availableStock: inventory?.availableStock ?? 0,
          salesCount: inventory?.salesCount ?? 0,
          totalStock: detail.totalStock ?? payload.totalStock ?? 0,
          allocatedStock: detail.allocatedStock ?? 0,
          availableToAllocateStock: detail.availableToAllocateStock ?? 0
        };
      });
    },
    toPayload: inventoryPayload,
    save: (form, { storeId }) => api.upsertCatalogItem({ ...form, warehouseId: storeId }),
    remove: (form, { storeId }) => api.deleteCatalogItem({ warehouseId: storeId, skuId: form.skuId }),
    summary: (item) => ({
      title: item.name || item.skuId,
      sub: `${item.skuId} · 库存 ${item.availableStock ?? item.stock ?? 0} · ${item.status || "ON"}`,
      meta: `到手价 ¥${item.salePrice ?? item.price ?? 0} · 原价 ¥${item.originalPrice ?? item.price ?? 0} · ${item.isFlashSale ? "秒杀" : "普通"} · 商家编码 ${item.merchantCode || "未填"}`
    }),
    fields: [
      { key: "skuId", label: "SKU ID", required: true },
      { key: "name", label: "商品名称", readonly: true, hideOnCreate: true },
      { key: "merchantCode", label: "商家编码", readonly: true, hideOnCreate: true },
      { key: "salePrice", label: "到手价", readonly: true, hideOnCreate: true },
      { key: "originalPrice", label: "原价", readonly: true, hideOnCreate: true },
      { key: "isFlashSale", label: "参加秒杀", type: "select", readonly: true, hideOnCreate: true, options: YES_NO_OPTIONS },
      { key: "abv", label: "酒精度/规格", readonly: true, hideOnCreate: true },
      { key: "stock", label: "库存", inputType: "number", required: true },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: { skuId: "", name: "", merchantCode: "", salePrice: "", originalPrice: "", isFlashSale: "false", abv: "", stock: "0", status: "ON" },
    normalize: (item = {}) => ({
      skuId: item.skuId || "",
      name: item.name || "",
      merchantCode: item.merchantCode || "",
      salePrice: item.salePrice === undefined ? "" : String(item.salePrice),
      originalPrice: item.originalPrice === undefined ? "" : String(item.originalPrice),
      isFlashSale: item.isFlashSale ? "true" : "false",
      abv: item.abv || "",
      stock: item.stock === undefined ? "" : String(item.stock),
      status: item.status || "ON"
    })
  },
  productDetails: {
    key: "productDetails",
    title: "商品主信息",
    tableName: "product_main_info + product_media_info + product_text_info + product_parameter_info",
    group: "商品维护",
    desc: "维护 C 端展示的全局商品主信息、价格、图片和详情内容。",
    idKey: "skuId",
    adminOnly: true,
    canAdd: ({ account }) => canManageGlobalProducts(account),
    readonly: false,
    load: () => api.listProductDetails({}).then((res) => res.details || []),
    toPayload: productDetailPayload,
    save: (form) => api.upsertProductDetail(form),
    remove: (form) => api.deleteProductDetail({ skuId: form.skuId }),
    summary: (item) => {
      const payload = item.payload || item;
      return {
        title: payload.name || payload.shortTitle || item.skuId,
        sub: `${item.skuId} · ${payload.primaryCategoryId || payload.categoryId || "未分类"} · ${payload.status || item.status || "ON"}`,
        meta: `原始价 ¥${payload.originalPrice ?? payload.price ?? payload.salePrice ?? 0} · ${payload.isFlashSale ? "秒杀" : "普通"}`
      };
    },
    fields: [
      { key: "skuId", label: "SKU ID", required: true },
      { key: "name", label: "商品名称", required: true },
      { key: "merchantCode", label: "商家编码" },
      { key: "primaryCategoryId", label: "一级分类", type: "select", optionsSource: "categories" },
      { key: "secondaryCategoryId", label: "二级分类", type: "select", optionsSource: "subCategories" },
      { key: "originalPrice", label: "商品原始价", inputType: "number", required: true },
      { key: "totalStock", label: "商品总库存", inputType: "number", required: true },
      { key: "isFlashSale", label: "参加秒杀", type: "select", options: YES_NO_OPTIONS },
      { key: "abv", label: "酒精度/规格" },
      { key: "brand", label: "品牌" },
      { key: "origin", label: "产地" },
      { key: "shortTitle", label: "短标题" },
      { key: "subtitle", label: "副标题" },
      { key: "homeImage", label: "首页展示图", type: "image" },
      { key: "mainImage", label: "主图", type: "image" },
      { key: "images", label: "轮播图", type: "imageList", minItems: 1, maxItems: 5 },
      { key: "detailImages", label: "详情图", type: "imageList", maxItems: 30 },
      { key: "sellingPoints", label: "卖点", type: "textarea" },
      { key: "serviceTags", label: "服务标签", type: "textarea" },
      { key: "guarantee", label: "保障说明", type: "textarea" },
      { key: "details", label: "商品详情", type: "textarea" },
      { key: "parameters", label: "商品参数", type: "textarea" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: {
      skuId: "",
      name: "",
      merchantCode: "",
      primaryCategoryId: "",
      secondaryCategoryId: "",
      originalPrice: "",
      totalStock: "0",
      isFlashSale: "false",
      abv: "",
      brand: "",
      origin: "",
      shortTitle: "",
      subtitle: "",
      homeImage: "",
      mainImage: "",
      images: "",
      detailImages: "",
      sellingPoints: "",
      serviceTags: "",
      guarantee: "",
      details: "",
      parameters: "",
      status: "ON"
    },
    normalize: (item = {}) => {
      const payload = item.payload || item;
      return {
        skuId: item.skuId || payload.skuId || "",
        name: payload.name || payload.shortTitle || "",
        merchantCode: payload.merchantCode || "",
        primaryCategoryId: payload.primaryCategoryId || payload.categoryId || "",
        secondaryCategoryId: payload.secondaryCategoryId || "",
        salePrice: payload.originalPrice ?? payload.price ?? payload.salePrice ?? "",
        originalPrice: payload.originalPrice ?? payload.price ?? payload.salePrice ?? "",
        totalStock: payload.totalStock ?? item.totalStock ?? "0",
        isFlashSale: payload.isFlashSale ? "true" : "false",
        abv: payload.abv || "",
        brand: payload.brand || "",
        origin: payload.origin || "",
        shortTitle: payload.shortTitle || "",
        subtitle: payload.subtitle || "",
        homeImage: payload.homeImage || "",
        mainImage: payload.mainImage || "",
        images: joinImageUrls(payload.images),
        detailImages: joinImageUrls(payload.detailImages),
        sellingPoints: joinLines(payload.sellingPoints),
        serviceTags: joinLines(payload.serviceTags),
        guarantee: payload.guarantee || "",
        details: joinLines(payload.details),
        parameters: joinLines(payload.parameters),
        status: item.status || payload.status || "ON"
      };
    }
  },
  categories: {
    key: "categories",
    title: "商品一级分类",
    tableName: "product_category",
    group: "内容维护",
    desc: "维护商品一级分类。",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listCategories().then((res) => res.categories || []),
    toPayload: categoryPayload,
    save: (form) => api.upsertCategory(form),
    remove: (form) => api.deleteCategory(form.id),
    summary: (item) => ({ title: item.name || item.id, sub: `${item.id} · ${item.status || "ON"}`, meta: `排序 ${item.sortOrder ?? 0}` }),
    fields: [
      { key: "id", label: "分类ID", readonlyOnEdit: true, required: true },
      { key: "name", label: "分类名称", required: true },
      { key: "icon", label: "分类图标", type: "image" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: { id: "", name: "", icon: "", sortOrder: "0", status: "ON" },
    normalize: (item = {}) => ({
      id: item.id || item.categoryId || "",
      name: item.name || "",
      icon: item.icon || "",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON"
    })
  },
  subCategories: {
    key: "subCategories",
    title: "商品二级分类",
    tableName: "product_sub_category",
    group: "内容维护",
    desc: "维护商品二级分类，并关联所属一级分类。",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listSubCategories().then((res) => res.subCategories || []),
    toPayload: subCategoryPayload,
    save: (form) => api.upsertSubCategory(form),
    remove: (form) => api.deleteSubCategory(form.id),
    summary: (item) => ({
      title: item.name || item.id,
      sub: `${item.id} · 一级分类 ${item.primaryCategoryId || item.categoryId || "未填"} · ${item.status || "ON"}`,
      meta: `排序 ${item.sortOrder ?? 0}`
    }),
    fields: [
      { key: "id", label: "二级分类ID", readonlyOnEdit: true, required: true },
      { key: "primaryCategoryId", label: "所属一级分类", type: "select", optionsSource: "categories", required: true },
      { key: "name", label: "二级分类名称", required: true },
      { key: "icon", label: "二级分类图标", type: "image" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: { id: "", primaryCategoryId: "", name: "", icon: "", sortOrder: "0", status: "ON" },
    normalize: (item = {}) => ({
      id: item.id || item.subCategoryId || "",
      primaryCategoryId: item.primaryCategoryId || item.categoryId || "",
      name: item.name || "",
      icon: item.icon || "",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON"
    })
  },
  banners: {
    key: "banners",
    title: "首页 Banner",
    tableName: "home_banner_info",
    group: "内容维护",
    desc: "维护 C 端首页 Banner 图片、文案，并关联一个活动专区。",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listBanners().then((res) => res.banners || []),
    toPayload: bannerPayload,
    save: (form) => api.upsertBanner(bannerPayload(form)),
    remove: (form) => api.deleteBanner(form.id),
    summary: (item) => ({
      title: item.title || item.id,
      sub: `${item.id} · ${item.status || "ON"}`,
      meta: `${item.imageUrl ? "已配置图片" : "未配置图片"} · 活动专区 ${item.activityZoneId || item.linkValue || "未配置"} · 排序 ${item.sortOrder ?? 0}`
    }),
    fields: [
      { key: "id", label: "Banner ID", readonlyOnEdit: true, required: true },
      { key: "title", label: "标题" },
      { key: "subtitle", label: "副标题" },
      { key: "imageUrl", label: "Banner 图片", type: "image" },
      { key: "activityZoneId", label: "活动专区ID", required: true },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: {
      id: "",
      title: "",
      subtitle: "",
      imageUrl: "",
      activityZoneId: "",
      sortOrder: "0",
      status: "ON"
    },
    normalize: (item = {}) => ({
      id: item.id || item.bannerId || "",
      title: item.title || "",
      subtitle: item.subtitle || "",
      imageUrl: item.imageUrl || "",
      activityZoneId: item.activityZoneId || item.linkValue || "",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON"
    })
  },
  activityZones: {
    key: "activityZones",
    title: "活动专区",
    tableName: "activity_zone + activity_zone_skus",
    group: "内容维护",
    desc: "维护 C 端首页活动专区，以及专区内展示的商品。",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    zoneType: "activity",
    load: () => api.listZones("activity").then((res) => res.zones || []),
    toPayload: (form) => zonePayload("activity", form),
    save: (form) => api.upsertZone(zonePayload("activity", form)),
    remove: (form) => api.deleteZone({ type: "activity", zoneId: form.id || form.zoneId }),
    summary: (item) => ({
      title: item.zoneName || item.title || item.id,
      sub: `${item.id} · ${item.status || "ON"} · ${item.skuCount || 0} 个商品`,
      meta: `排序 ${item.sortOrder ?? 0} · ${item.subtitle || "未填写副标题"}`
    }),
    fields: [
      { key: "id", label: "专区ID", readonlyOnEdit: true, required: true },
      { key: "zoneName", label: "专区名称", required: true },
      { key: "subtitle", label: "副标题" },
      { key: "bannerImage", label: "Banner图", type: "image" },
      { key: "backgroundImage", label: "背景图", type: "image" },
      { key: "themeColor", label: "主题色" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: { id: "", zoneName: "", subtitle: "", bannerImage: "", backgroundImage: "", themeColor: "#E71619", sortOrder: "0", status: "ON", skus: [] },
    normalize: (item = {}) => ({
      id: item.id || item.zoneId || "",
      zoneName: item.zoneName || item.title || "",
      subtitle: item.subtitle || "",
      bannerImage: item.bannerImage || "",
      backgroundImage: item.backgroundImage || "",
      themeColor: item.themeColor || "#E71619",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON",
      skus: item.skus || item.products || []
    })
  },
  productZones: {
    key: "productZones",
    title: "商品专区",
    tableName: "product_zone + product_zone_skus",
    group: "内容维护",
    desc: "维护 C 端首页商品专区，以及专区内展示的商品。",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    zoneType: "product",
    load: () => api.listZones("product").then((res) => res.zones || []),
    toPayload: (form) => zonePayload("product", form),
    save: (form) => api.upsertZone(zonePayload("product", form)),
    remove: (form) => api.deleteZone({ type: "product", zoneId: form.id || form.zoneId }),
    summary: (item) => ({
      title: item.zoneName || item.title || item.id,
      sub: `${item.id} · ${item.status || "ON"} · ${item.skuCount || 0} 个商品`,
      meta: `排序 ${item.sortOrder ?? 0} · ${item.subtitle || "未填写副标题"}`
    }),
    fields: [
      { key: "id", label: "专区ID", readonlyOnEdit: true, required: true },
      { key: "zoneName", label: "专区名称", required: true },
      { key: "subtitle", label: "副标题" },
      { key: "bannerImage", label: "Banner图", type: "image" },
      { key: "backgroundImage", label: "背景图", type: "image" },
      { key: "themeColor", label: "主题色" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS }
    ],
    empty: { id: "", zoneName: "", subtitle: "", bannerImage: "", backgroundImage: "", themeColor: "#E71619", sortOrder: "0", status: "ON", skus: [] },
    normalize: (item = {}) => ({
      id: item.id || item.zoneId || "",
      zoneName: item.zoneName || item.title || "",
      subtitle: item.subtitle || "",
      bannerImage: item.bannerImage || "",
      backgroundImage: item.backgroundImage || "",
      themeColor: item.themeColor || "#E71619",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON",
      skus: item.skus || item.products || []
    })
  },
  accounts: {
    key: "accounts",
    title: "后台账号",
    tableName: "admin_account + admin_account_store",
    group: "系统维护",
    desc: "维护管理员和商家账号，以及可管理的店铺范围。",
    idKey: "accountId",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listAccounts().then((res) => res.accounts || []),
    save: (form) =>
      api.upsertAccount({
        ...form,
        warehouseIds: splitLines(String(form.warehouseIds || "").replaceAll(",", "\n"))
      }),
    remove: (form) => api.deleteAccount(form.accountId),
    summary: (item) => ({
      title: item.displayName || item.username,
      sub: `${item.username} · ${item.role} · ${item.status}`,
      meta:
        Array.isArray(item.warehouseIds) && item.warehouseIds.length
          ? item.warehouseIds.join(",")
          : "全部/未绑定店铺"
    }),
    fields: [
      { key: "accountId", label: "账号ID", readonly: true, hideOnCreate: true },
      { key: "username", label: "用户名" },
      { key: "password", label: "密码", password: true },
      { key: "displayName", label: "显示名" },
      { key: "role", label: "角色", type: "select", options: ROLE_OPTIONS },
      { key: "status", label: "状态", type: "select", options: ACCOUNT_STATUS_OPTIONS },
      { key: "warehouseIds", label: "授权店铺", type: "storeMulti" }
    ],
    empty: {
      accountId: "",
      username: "",
      password: "",
      displayName: "",
      role: "merchant",
      status: "ACTIVE",
      warehouseIds: ""
    },
    normalize: (item = {}) => ({
      accountId: item.accountId || "",
      username: item.username || "",
      password: "",
      displayName: item.displayName || "",
      role: item.role || "merchant",
      status: String(item.status || "ACTIVE").toLowerCase() === "enabled" ? "ACTIVE" : String(item.status || "ACTIVE").toLowerCase() === "disabled" ? "DISABLED" : item.status || "ACTIVE",
      warehouseIds: Array.isArray(item.warehouseIds) ? item.warehouseIds.join(",") : ""
    })
  },
  orders: {
    key: "orders",
    title: "订单接单",
    tableName: "order_main_info + order_item_info + order_sub_info",
    group: "履约处理",
    desc: "查看店铺订单，并推进接单、配送和完成状态。",
    idKey: "orderId",
    scoped: false,
    readonly: true,
    canAdd: () => false,
    load: ({ storeId }) => api.listOrders({ warehouseId: storeId || "", limit: 200 }).then((res) => res.orders || []),
    summary: (item) => ({
      title: item.orderId,
      sub: `${item.status} · ${item.selectedAddressText || ""}`,
      meta: `¥${item.summary?.totalAmount ?? 0} · 下单 ${formatTime(item.createdAt)} · 期望送达 ${formatTime(item.expectedDeliveryAt)} · ${(item.items || []).reduce(
        (sum, goods) => sum + Number(goods.qty || goods.quantity || 0),
        0
      )} 件商品`
    }),
    fields: [
      { key: "orderId", label: "订单号", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "receiverName", label: "收件人", readonly: true },
      { key: "receiverPhone", label: "手机号", readonly: true },
      { key: "selectedAddressText", label: "收货地址", readonly: true },
      { key: "totalAmount", label: "应付金额", readonly: true },
      { key: "createdAtText", label: "下单时间", readonly: true },
      { key: "expectedDeliveryText", label: "期望送达时间", readonly: true },
      { key: "feeDetailsText", label: "费用明细", type: "textarea", readonly: true },
      { key: "discountDetailsText", label: "优惠明细", type: "textarea", readonly: true },
      { key: "subOrdersText", label: "子订单分账明细", type: "textarea", readonly: true },
      { key: "itemsText", label: "商品明细", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      orderId: item.orderId || "",
      status: item.status || "",
      receiverName: item.receiverName || "",
      receiverPhone: item.receiverPhone || "",
      selectedAddressText: item.selectedAddressText || "",
      totalAmount: String(item.summary?.totalAmount ?? ""),
      createdAtText: formatTime(item.createdAt),
      expectedDeliveryText: formatTime(item.expectedDeliveryAt),
      feeDetailsText: (item.feeDetails || [])
        .map((row) => `${row.name}: ¥${row.amount}`)
        .join("\n"),
      discountDetailsText: (item.discountDetails || [])
        .map((row) => `${row.name || row.couponCode}: -¥${row.discountAmount || 0}`)
        .join("\n") || "暂无优惠",
      subOrdersText: (item.subOrders || [])
        .map((row) =>
          [
            `子订单 ${row.orderSubId || "-"}`,
            `店铺 ${row.storeId || "-"}`,
            `二级商户 ${row.subMchid || "-"}`,
            `状态 ${row.status || "-"}`,
            `支付 ${row.paymentStatus || "-"}`,
            `配送费 ¥${row.deliveryFee ?? 0}`,
            `应付 ¥${row.payableAmount ?? 0}`,
            `平台费率 ${row.platformFeeRate ?? 0}`,
            `平台服务费 ¥${row.platformFeeAmount ?? 0}`,
            `商户应收 ¥${row.merchantReceivableAmount ?? 0}`,
            `微信子单 ${row.wechatOutTradeNo || "-"}`
          ].join(" · ")
        )
        .join("\n") || "暂无子订单",
      itemsText: (item.items || [])
        .map((goods) =>
          [
            `${goods.name || goods.skuId} x${goods.qty || goods.quantity || 1}`,
            `店铺 ${goods.storeId || "-"}`,
            `子订单 ${goods.orderSubId || "-"}`,
            `原价 ¥${goods.originalPrice ?? 0}`,
            `实付 ¥${goods.linePayableAmount ?? goods.lineAmount ?? 0}`,
            `活动优惠 ¥${goods.activityDiscountAmount ?? 0}`,
            `券优惠 ¥${goods.couponDiscountAmount ?? 0}`,
            `配送分摊 ¥${goods.deliveryFeeShareAmount ?? 0}`
          ].join(" · ")
        )
        .join("\n")
    })
  },
  aftersales: {
    key: "aftersales",
    title: "售后单",
    tableName: "after_sale_main_info + after_sale_item_info + refund_info",
    group: "履约处理",
    desc: "查看和处理退款、退货、换货及售后工单。",
    idKey: "afterSaleId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listAfterSales({ limit: 100 }).then((res) => res.tickets || []),
    summary: (item) => ({
      title: item.afterSaleId,
      sub: `${typeText(item.type)} · ${item.status || "-"} · 订单 ${item.orderId || "-"}`,
      meta: `申请 ¥${item.requestedAmount ?? 0} · 退款 ${item.refundStatus || "NONE"} · ${formatTime(item.createdAt)}`
    }),
    fields: [
      { key: "afterSaleId", label: "售后单号", readonly: true },
      { key: "orderId", label: "订单号", readonly: true },
      { key: "typeText", label: "售后类型", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "reason", label: "申请原因", readonly: true },
      { key: "description", label: "申请说明", type: "textarea", readonly: true },
      { key: "requestedAmount", label: "申请金额", readonly: true },
      { key: "approvedAmount", label: "通过金额", readonly: true },
      { key: "itemsText", label: "售后商品", type: "textarea", readonly: true },
      { key: "refundStatus", label: "退款状态", readonly: true },
      { key: "reverseStatus", label: "退货状态", readonly: true },
      { key: "resendStatus", label: "换货状态", readonly: true },
      { key: "logsText", label: "处理日志", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      afterSaleId: item.afterSaleId || "",
      orderId: item.orderId || "",
      type: item.type || "",
      typeText: typeText(item.type),
      status: item.status || "",
      reason: item.reason || "",
      description: item.description || "",
      requestedAmount: String(item.requestedAmount ?? ""),
      approvedAmount: String(item.approvedAmount ?? ""),
      itemsText: (item.items || [])
        .map((goods) =>
          `${goods.name || goods.skuId} x${goods.qty || goods.quantity || 1} · ¥${goods.lineAmount ?? goods.actualLinePaidAmount ?? 0} · 店铺 ${goods.storeName || goods.storeId || "-"}`
        )
        .join("\n"),
      refundStatus: item.refundStatus || "NONE",
      reverseStatus: item.reverseStatus || "NONE",
      resendStatus: item.resendStatus || "NONE",
      logsText: (item.logs || [])
        .map((log) => `${formatTime(log.at)} ${log.action || "-"} ${log.operator || ""} ${log.remark || ""}`)
        .join("\n")
    })
  },
  reverseOrders: {
    key: "reverseOrders",
    title: "退货/换货订单",
    tableName: "after_sale_reverse_order",
    group: "履约处理",
    desc: "售后审核通过后生成的内部退货/换货履约订单，仅管理端可见。",
    idKey: "reverseOrderId",
    scoped: false,
    readonly: true,
    canAdd: () => false,
    load: ({ storeId }) => api.listReverseOrders({ storeId: storeId || "", limit: 200 }).then((res) => res.reverseOrders || res.orders || []),
    summary: (item) => ({
      title: item.reverseOrderId,
      sub: `${typeText(item.type)} · ${item.status || "-"} · 售后 ${item.afterSaleId || "-"}`,
      meta: `退款金额 ¥${item.refundAmount ?? item.summary?.refundAmount ?? 0} · 下单时间 ${formatTime(item.createdAt)} · 期望送达 ${formatTime(item.expectedDeliveryAt)}`
    }),
    fields: [
      { key: "reverseOrderId", label: "内部单号", readonly: true },
      { key: "afterSaleId", label: "售后单号", readonly: true },
      { key: "orderId", label: "原订单号", readonly: true },
      { key: "typeText", label: "类型", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "refundStatus", label: "退款状态", readonly: true },
      { key: "storeName", label: "对应店铺", readonly: true },
      { key: "receiverName", label: "收件人", readonly: true },
      { key: "receiverPhone", label: "手机号", readonly: true },
      { key: "selectedAddressText", label: "退货/换货地址", readonly: true },
      { key: "refundAmount", label: "退款金额", readonly: true },
      { key: "createdAtText", label: "下单时间", readonly: true },
      { key: "expectedDeliveryText", label: "期望送达时间", readonly: true },
      { key: "itemsText", label: "商品明细", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      reverseOrderId: item.reverseOrderId || "",
      afterSaleId: item.afterSaleId || "",
      orderId: item.orderId || "",
      type: item.type || "",
      typeText: typeText(item.type),
      status: item.status || "",
      refundStatus: item.refundStatus || "NONE",
      storeName: item.storeName || item.storeId || "",
      receiverName: item.receiverName || "",
      receiverPhone: item.receiverPhone || "",
      selectedAddressText: item.selectedAddressText || item.address || "",
      refundAmount: String(item.refundAmount ?? item.summary?.refundAmount ?? ""),
      createdAtText: formatTime(item.createdAt),
      expectedDeliveryText: formatTime(item.expectedDeliveryAt),
      itemsText: (item.items || [])
        .map((goods) => `${goods.name || goods.skuId} x${goods.qty || goods.quantity || 1} · ¥${goods.lineAmount ?? 0} · 店铺 ${goods.storeName || goods.storeId || "-"}`)
        .join("\n")
    })
  },
  coupons: {
    key: "coupons",
    title: "优惠券管理",
    tableName: "coupon_info",
    group: "营销优惠",
    desc: "创建和维护订单券、商品券、门店券和品类券。",
    idKey: "couponCode",
    adminOnly: true,
    canAdd: ({ account }) => account?.role === "admin",
    load: () => api.listCoupons({ limit: 200 }).then((res) => res.coupons || []),
    toPayload: couponPayload,
    save: (form) => api.upsertCoupon(couponPayload(form)),
    remove: (form) => api.deleteCoupon(form.couponCode),
    summary: (item) => ({
      title: `${item.name || item.couponCode} (${item.couponCode})`,
      sub: `${item.status || "-"} · ${item.couponType || "ORDER"} · ${item.discountType || "FIXED"}`,
      meta: `优惠 ¥${item.discountAmount ?? 0} / ${item.discountRate ?? 0} · 门槛 ¥${item.thresholdAmount ?? item.minSpendAmount ?? 0} · 已用 ${item.usedCount ?? 0}`
    }),
    fields: [
      { key: "couponCode", label: "优惠券编码", readonlyOnEdit: true, required: true },
      { key: "name", label: "优惠券名称", required: true },
      { key: "status", label: "状态", type: "select", options: COUPON_STATUS_OPTIONS },
      { key: "couponType", label: "优惠券类型", type: "select", options: COUPON_TYPE_OPTIONS },
      { key: "discountType", label: "优惠方式", type: "select", options: DISCOUNT_TYPE_OPTIONS },
      { key: "discountAmount", label: "优惠金额", inputType: "number" },
      { key: "discountRate", label: "折扣比例", inputType: "number" },
      { key: "thresholdAmount", label: "使用门槛", inputType: "number" },
      { key: "minSpendAmount", label: "最低消费", inputType: "number" },
      { key: "applicableStoreIds", label: "适用店铺ID", type: "textarea" },
      { key: "applicableSkuIds", label: "适用SKU", type: "textarea" },
      { key: "applicableCategoryIds", label: "适用品类ID", type: "textarea" },
      { key: "stackableActivity", label: "可叠加活动", type: "select", options: YES_NO_OPTIONS },
      { key: "claimRequired", label: "需要领取", type: "select", options: YES_NO_OPTIONS },
      { key: "perUserLimit", label: "每人限领", inputType: "number" },
      { key: "totalLimit", label: "总发放上限", inputType: "number" },
      { key: "validFrom", label: "有效期开始" },
      { key: "validTo", label: "有效期结束" },
      { key: "remark", label: "备注", type: "textarea" }
    ],
    empty: {
      couponCode: "",
      name: "",
      status: "ACTIVE",
      couponType: "ORDER",
      discountType: "FIXED",
      discountAmount: "0",
      discountRate: "0",
      thresholdAmount: "0",
      minSpendAmount: "0",
      applicableStoreIds: "",
      applicableSkuIds: "",
      applicableCategoryIds: "",
      stackableActivity: "true",
      claimRequired: "true",
      perUserLimit: "1",
      totalLimit: "0",
      validFrom: "",
      validTo: "",
      remark: ""
    },
    normalize: (item = {}) => ({
      couponCode: item.couponCode || "",
      name: item.name || "",
      status: item.status || "ACTIVE",
      couponType: item.couponType || "ORDER",
      discountType: item.discountType || "FIXED",
      discountAmount: String(item.discountAmount ?? "0"),
      discountRate: String(item.discountRate ?? "0"),
      thresholdAmount: String(item.thresholdAmount ?? item.minSpendAmount ?? "0"),
      minSpendAmount: String(item.minSpendAmount ?? "0"),
      applicableStoreIds: joinLines(item.applicableStoreIds),
      applicableSkuIds: joinLines(item.applicableSkuIds),
      applicableCategoryIds: joinLines(item.applicableCategoryIds),
      stackableActivity: String(item.stackableActivity ?? true),
      claimRequired: String(item.claimRequired ?? true),
      perUserLimit: String(item.perUserLimit ?? 1),
      totalLimit: String(item.totalLimit ?? 0),
      validFrom: formatTime(item.validFrom),
      validTo: formatTime(item.validTo),
      remark: item.remark || ""
    })
  },
  userCoupons: {
    key: "userCoupons",
    title: "用户优惠券",
    tableName: "user_coupon_info",
    group: "营销优惠",
    desc: "查询用户已领取、锁定、核销和释放的优惠券。",
    idKey: "userCouponId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listUserCoupons({ limit: 200 }).then((res) => res.userCoupons || []),
    summary: (item) => ({
      title: item.userCouponId,
      sub: `${item.status || "-"} · 用户 ${item.userId || "-"} · 券 ${item.couponCode || "-"}`,
      meta: `锁定订单 ${item.lockedOrderId || "-"} · 使用订单 ${item.usedOrderId || "-"}`
    }),
    fields: [
      { key: "userCouponId", label: "用户券ID", readonly: true },
      { key: "userId", label: "用户ID", readonly: true },
      { key: "couponCode", label: "优惠券编码", readonly: true },
      { key: "couponName", label: "优惠券名称", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "lockedOrderId", label: "锁定订单", readonly: true },
      { key: "usedOrderId", label: "使用订单", readonly: true },
      { key: "claimedAtText", label: "领取时间", readonly: true },
      { key: "expireAtText", label: "过期时间", readonly: true },
      { key: "usedAtText", label: "使用时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      ...item,
      claimedAtText: formatTime(item.claimedAt),
      expireAtText: formatTime(item.expireAt),
      usedAtText: formatTime(item.usedAt)
    })
  },
  couponClaims: {
    key: "couponClaims",
    title: "优惠券领取记录",
    tableName: "coupon_claim_info",
    group: "营销优惠",
    desc: "查询优惠券领取流水。",
    idKey: "claimId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listCouponClaims({ limit: 200 }).then((res) => res.claims || []),
    summary: (item) => ({
      title: String(item.claimId || ""),
      sub: `${item.status || "-"} · 用户 ${item.userId || "-"} · 券 ${item.couponCode || "-"}`,
      meta: formatTime(item.claimedAt)
    }),
    fields: [
      { key: "claimId", label: "领取ID", readonly: true },
      { key: "userId", label: "用户ID", readonly: true },
      { key: "couponCode", label: "优惠券编码", readonly: true },
      { key: "couponName", label: "优惠券名称", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "claimedAtText", label: "领取时间", readonly: true },
      { key: "updatedAtText", label: "更新时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      ...item,
      claimedAtText: formatTime(item.claimedAt),
      updatedAtText: formatTime(item.updatedAt)
    })
  },
  couponUsages: {
    key: "couponUsages",
    title: "优惠券核销记录",
    tableName: "coupon_usage_info",
    group: "营销优惠",
    desc: "查询订单优惠券核销和释放流水。",
    idKey: "usageId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listCouponUsages({ limit: 200 }).then((res) => res.usages || []),
    summary: (item) => ({
      title: String(item.usageId || ""),
      sub: `${item.status || "-"} · 订单 ${item.orderId || "-"} · 券 ${item.couponCode || "-"}`,
      meta: `优惠 ¥${item.discountAmount ?? 0} · ${formatTime(item.usedAt)}`
    }),
    fields: [
      { key: "usageId", label: "核销ID", readonly: true },
      { key: "orderId", label: "订单ID", readonly: true },
      { key: "userCouponId", label: "用户券ID", readonly: true },
      { key: "couponCode", label: "优惠券编码", readonly: true },
      { key: "couponName", label: "优惠券名称", readonly: true },
      { key: "userId", label: "用户ID", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "discountAmount", label: "优惠金额", readonly: true },
      { key: "usedAtText", label: "核销时间", readonly: true },
      { key: "releasedAtText", label: "释放时间", readonly: true },
      { key: "releaseReason", label: "释放原因", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      ...item,
      discountAmount: String(item.discountAmount ?? ""),
      usedAtText: formatTime(item.usedAt),
      releasedAtText: formatTime(item.releasedAt)
    })
  },
  orderReservations: {
    key: "orderReservations",
    title: "预约下单记录",
    tableName: "order_reservation_info + order_reservation_item",
    group: "履约处理",
    desc: "查询 reserve 下单占用库存的预约单和明细。",
    idKey: "reservationToken",
    scoped: false,
    readonly: true,
    canAdd: () => false,
    load: ({ storeId }) => api.listOrderReservations({ storeId: storeId || "", limit: 200 }).then((res) => res.reservations || []),
    summary: (item) => ({
      title: item.reservationToken,
      sub: `${item.status || "-"} · 店铺 ${item.storeId || "-"} · 订单 ${item.orderId || "-"}`,
      meta: `应付 ¥${item.totalAmount ?? 0} · 过期 ${formatTime(item.expiresAt)}`
    }),
    fields: [
      { key: "reservationToken", label: "预约Token", readonly: true },
      { key: "userId", label: "用户ID", readonly: true },
      { key: "storeId", label: "店铺ID", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "orderId", label: "订单ID", readonly: true },
      { key: "receiverName", label: "收货人", readonly: true },
      { key: "receiverPhone", label: "手机号", readonly: true },
      { key: "selectedAddressText", label: "地址", readonly: true },
      { key: "goodsAmount", label: "商品金额", readonly: true },
      { key: "deliveryFee", label: "配送费", readonly: true },
      { key: "discountAmount", label: "优惠金额", readonly: true },
      { key: "totalAmount", label: "应付金额", readonly: true },
      { key: "couponIdsText", label: "优惠券", readonly: true },
      { key: "expiresAtText", label: "过期时间", readonly: true },
      { key: "itemsText", label: "预约商品", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      ...item,
      couponIdsText: Array.isArray(item.couponIds) ? item.couponIds.join(",") : "",
      expiresAtText: formatTime(item.expiresAt),
      itemsText: (item.items || [])
        .map((goods) => `${goods.name || goods.skuId} x${goods.qty || 1} · 店铺 ${goods.storeId || "-"} · 应付 ¥${goods.lineAmount ?? 0} · 券优惠 ¥${goods.couponDiscountAmount ?? 0}`)
        .join("\n")
    })
  },
  orderDiscounts: {
    key: "orderDiscounts",
    title: "订单优惠分摊",
    tableName: "order_discount_info",
    group: "财务对账",
    desc: "查询订单级、商品级优惠在子订单和商品行上的分摊结果。",
    idKey: "discountId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listOrderDiscounts({ limit: 200 }).then((res) => res.discounts || []),
    summary: (item) => ({
      title: item.discountId,
      sub: `${item.discountScope || "-"} · ${item.discountSource || "-"} · 订单 ${item.orderId || "-"}`,
      meta: `优惠 ¥${item.discountAmount ?? 0} · ${item.couponId || item.activityId || "-"}`
    }),
    fields: [
      { key: "discountId", label: "分摊ID", readonly: true },
      { key: "orderId", label: "主订单", readonly: true },
      { key: "orderSubId", label: "子订单", readonly: true },
      { key: "orderItemId", label: "商品行", readonly: true },
      { key: "discountScope", label: "优惠范围", readonly: true },
      { key: "discountSource", label: "优惠来源", readonly: true },
      { key: "couponId", label: "优惠券ID", readonly: true },
      { key: "userCouponId", label: "用户券ID", readonly: true },
      { key: "activityId", label: "活动ID", readonly: true },
      { key: "discountAmount", label: "优惠金额", readonly: true },
      { key: "allocationMethod", label: "分摊方式", readonly: true },
      { key: "createdAtText", label: "创建时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({ ...item, discountAmount: String(item.discountAmount ?? ""), createdAtText: formatTime(item.createdAt) })
  },
  paymentOrders: {
    key: "paymentOrders",
    title: "支付预订单",
    tableName: "payment_order_info",
    group: "财务对账",
    desc: "查询微信合单支付预下单请求、响应和交易状态。",
    idKey: "paymentOrderId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listPaymentOrders({ limit: 200 }).then((res) => res.paymentOrders || []),
    summary: (item) => ({
      title: item.paymentOrderId,
      sub: `${item.status || "-"} · 订单 ${item.orderId || "-"} · ${item.combineOutTradeNo || "-"}`,
      meta: `金额 ¥${item.amount ?? 0} · ${formatTime(item.createdAt)}`
    }),
    fields: [
      { key: "paymentOrderId", label: "支付单ID", readonly: true },
      { key: "orderId", label: "订单ID", readonly: true },
      { key: "combineOutTradeNo", label: "合单支付单号", readonly: true },
      { key: "prepayId", label: "prepayId", readonly: true },
      { key: "channel", label: "渠道", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "amount", label: "金额", readonly: true },
      { key: "amountCents", label: "金额分", readonly: true },
      { key: "transactionId", label: "微信交易号", readonly: true },
      { key: "requestJson", label: "请求JSON", type: "textarea", readonly: true },
      { key: "responseJson", label: "响应JSON", type: "textarea", readonly: true },
      { key: "callbackJson", label: "回调JSON", type: "textarea", readonly: true },
      { key: "createdAtText", label: "创建时间", readonly: true },
      { key: "updatedAtText", label: "更新时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      ...item,
      amount: String(item.amount ?? ""),
      createdAtText: formatTime(item.createdAt),
      updatedAtText: formatTime(item.updatedAt)
    })
  },
  paymentCallbacks: {
    key: "paymentCallbacks",
    title: "支付回调记录",
    tableName: "payment_callback_info",
    group: "财务对账",
    desc: "查询支付成功回调幂等记录。",
    idKey: "transactionId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listPaymentCallbacks({ limit: 200 }).then((res) => res.callbacks || []),
    summary: (item) => ({
      title: item.transactionId,
      sub: `${item.channel || "-"} · ${item.callbackType || "-"} · 订单 ${item.orderId || "-"}`,
      meta: formatTime(item.createdAt)
    }),
    fields: [
      { key: "transactionId", label: "交易号", readonly: true },
      { key: "orderId", label: "订单ID", readonly: true },
      { key: "channel", label: "渠道", readonly: true },
      { key: "callbackType", label: "回调类型", readonly: true },
      { key: "createdAtText", label: "创建时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({ ...item, createdAtText: formatTime(item.createdAt) })
  },
  refundCallbacks: {
    key: "refundCallbacks",
    title: "退款回调记录",
    tableName: "refund_callback_info",
    group: "财务对账",
    desc: "查询退款回调记录。",
    idKey: "refundId",
    readonly: true,
    canAdd: () => false,
    load: () => api.listRefundCallbacks({ limit: 200 }).then((res) => res.callbacks || []),
    summary: (item) => ({
      title: item.refundId,
      sub: `${item.success ? "SUCCESS" : "FAILED"} · 售后 ${item.afterSaleId || "-"}`,
      meta: `${item.callbackType || "-"} · ${formatTime(item.createdAt)}`
    }),
    fields: [
      { key: "refundId", label: "退款ID", readonly: true },
      { key: "afterSaleId", label: "售后ID", readonly: true },
      { key: "successText", label: "是否成功", readonly: true },
      { key: "channelRefundNo", label: "渠道退款号", readonly: true },
      { key: "failReason", label: "失败原因", type: "textarea", readonly: true },
      { key: "callbackType", label: "回调类型", readonly: true },
      { key: "createdAtText", label: "创建时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({ ...item, successText: item.success ? "成功" : "失败", createdAtText: formatTime(item.createdAt) })
  },
  profitSharing: {
    key: "profitSharing",
    title: "分账记录",
    tableName: "payment_profit_sharing_info",
    group: "财务对账",
    desc: "查看服务商分账记录、平台服务费和商户应收金额。",
    idKey: "profitSharingId",
    scoped: false,
    readonly: true,
    canAdd: () => false,
    load: ({ storeId }) => api.listProfitSharing({ storeId: storeId || "", limit: 200 }).then((res) => res.items || []),
    summary: (item) => ({
      title: item.profitSharingId,
      sub: `${item.status || "-"} · 子订单 ${item.orderSubId || "-"} · 店铺 ${item.storeId || "-"}`,
      meta: `平台服务费 ¥${item.platformFeeAmount ?? 0} · 商户应收 ¥${item.merchantReceivableAmount ?? 0} · ${formatTime(item.createdAt)}`
    }),
    fields: [
      { key: "profitSharingId", label: "分账ID", readonly: true },
      { key: "orderId", label: "主订单号", readonly: true },
      { key: "orderSubId", label: "子订单号", readonly: true },
      { key: "storeId", label: "店铺ID", readonly: true },
      { key: "subMchid", label: "二级商户号", readonly: true },
      { key: "status", label: "分账状态", readonly: true },
      { key: "combineOutTradeNo", label: "合单支付单号", readonly: true },
      { key: "wechatOutTradeNo", label: "微信子单号", readonly: true },
      { key: "transactionId", label: "微信交易号", readonly: true },
      { key: "outOrderNo", label: "分账请求号", readonly: true },
      { key: "payableAmount", label: "子订单应付", readonly: true },
      { key: "platformFeeRate", label: "平台费率", readonly: true },
      { key: "platformFeeAmount", label: "平台服务费", readonly: true },
      { key: "merchantReceivableAmount", label: "商户应收", readonly: true },
      { key: "failReason", label: "失败原因", type: "textarea", readonly: true },
      { key: "createdAtText", label: "创建时间", readonly: true },
      { key: "updatedAtText", label: "更新时间", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      profitSharingId: item.profitSharingId || "",
      orderId: item.orderId || "",
      orderSubId: item.orderSubId || "",
      storeId: item.storeId || "",
      subMchid: item.subMchid || "",
      status: item.status || "",
      combineOutTradeNo: item.combineOutTradeNo || "",
      wechatOutTradeNo: item.wechatOutTradeNo || "",
      transactionId: item.transactionId || "",
      outOrderNo: item.outOrderNo || "",
      payableAmount: String(item.payableAmount ?? ""),
      platformFeeRate: String(item.platformFeeRate ?? ""),
      platformFeeAmount: String(item.platformFeeAmount ?? ""),
      merchantReceivableAmount: String(item.merchantReceivableAmount ?? ""),
      failReason: item.failReason || "",
      createdAtText: formatTime(item.createdAt),
      updatedAtText: formatTime(item.updatedAt)
    })
  }
};

export const TABLE_LIST = Object.values(TABLES);
