import {
  clearAdminSession,
  deleteAdminAccount,
  deleteAdminBanner,
  deleteAdminCatalogItem,
  deleteAdminCategory,
  deleteAdminProductDetail,
  deleteAdminSubCategory,
  deleteAdminWarehouse,
  getAdminMe,
  getAdminSession,
  listAdminAccounts,
  listAdminBanners,
  listAdminCatalog,
  listAdminCategories,
  listAdminOrders,
  listAdminProductDetails,
  listAdminSubCategories,
  listAdminWarehouses,
  listAfterSaleTickets,
  listReverseOrders,
  progressAdminOrder,
  progressAfterSale,
  progressReverseOrder,
  requestAfterSaleRefund,
  reviewAfterSale,
  uploadAdminImage,
  upsertAdminAccount,
  upsertAdminBanner,
  upsertAdminCatalogItem,
  upsertAdminCategory,
  upsertAdminProductDetail,
  upsertAdminSubCategory,
  upsertAdminWarehouse
} from "../../utils/api";
import { cacheImageList, cacheImageUrl } from "../../utils/image-cache";

const STATUS_OPTIONS = [
  { label: "上架", value: "ON" },
  { label: "下架", value: "OFF" }
];

const ROLE_OPTIONS = [
  { label: "商家", value: "merchant" },
  { label: "管理员", value: "admin" }
];

const ACCOUNT_STATUS_OPTIONS = [
  { label: "启用", value: "ACTIVE" },
  { label: "停用", value: "DISABLED" }
];

function formatTime(value) {
  const ts = Number(value || 0);
  if (!ts) return "-";
  const date = new Date(ts);
  const pad = (num) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function afterSaleTypeText(value) {
  const map = {
    REFUND: "未收货退款",
    RETURN: "已收货退款",
    RESEND: "换货",
    TICKET: "售后工单"
  };
  return map[String(value || "").toUpperCase()] || value || "-";
}

function joinAfterSaleLogs(logs = []) {
  return (Array.isArray(logs) ? logs : [])
    .map((log) => `${formatTime(log.at)} ${log.action || "-"} ${log.operator || ""} ${log.remark || ""}`)
    .join("\n");
}

function joinLines(value) {
  if (!value) return "";
  if (!Array.isArray(value)) return String(value || "");
  return value
    .map((item) => {
      if (item && typeof item === "object") return `${item.name || ""}:${item.value || ""}`;
      return String(item || "");
    })
    .filter(Boolean)
    .join("\n");
}

function money(value) {
  return Number(value || 0).toFixed(2);
}

function orderQuantity(order = {}) {
  return (order.items || []).reduce((sum, item) => sum + Number(item.quantity || item.qty || 0), 0);
}

function orderSkuCount(order = {}) {
  return new Set((order.items || []).map((item) => item.skuId)).size;
}

function normalizeOrderItem(item = {}) {
  const qty = Number(item.quantity || item.qty || 0);
  const unitPrice = Number(item.unitPrice ?? item.price ?? item.salePrice ?? 0);
  return {
    ...item,
    quantityText: qty,
    unitPriceText: money(unitPrice),
    lineAmountText: money(item.lineAmount ?? unitPrice * qty)
  };
}

function splitLines(value = "") {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function inferCityFromAddress(address = "") {
  const text = String(address || "").trim();
  const municipality = ["北京市", "天津市", "上海市", "重庆市"].find((name) => text.includes(name));
  if (municipality) return municipality.replace("市", "");
  const match = text.match(/([\u4e00-\u9fa5]{2,12})市/);
  return match?.[1] || "";
}

function renderFields(config, form, mode) {
  return (config.fields || [])
    .filter((field) => !(mode === "create" && field.hideOnCreate))
    .map((field) => {
      const effectiveField =
        field.readonlyOnEdit && mode !== "create" ? { ...field, readonly: true } : field;
      const value = form[effectiveField.key] === undefined ? "" : String(form[effectiveField.key]);
      if (effectiveField.type === "picker") {
        const options = effectiveField.options || [];
        const index = Math.max(
          0,
          options.findIndex((item) => item.value === value)
        );
        return {
          ...effectiveField,
          value,
          range: options.map((item) => item.label),
          pickerIndex: index,
          displayValue: options[index]?.label || value
        };
      }
      if (effectiveField.type === "warehouseMulti") {
        return { ...effectiveField, value };
      }
      if (effectiveField.type === "image" || effectiveField.type === "imageList") {
        const images = value
          .split(/\r?\n/)
          .map((item) => item.trim())
          .filter(Boolean);
        return { ...effectiveField, value, images, previewValue: value, previewImages: images };
      }
      return { ...effectiveField, value, inputType: effectiveField.inputType || "text" };
    });
}

async function renderFieldsWithPreview(config, form, mode) {
  const fields = renderFields(config, form, mode);
  return Promise.all(
    fields.map(async (field) => {
      if (field.type === "image") {
        return { ...field, previewValue: await cacheImageUrl(field.value) };
      }
      if (field.type === "imageList") {
        return { ...field, previewImages: await cacheImageList(field.images) };
      }
      return field;
    })
  );
}

function buildWarehouseView(options = [], keyword = "") {
  const normalizedKeyword = String(keyword || "").trim().toLowerCase();
  const selected = options.filter((warehouse) => warehouse.checked);
  const matched = normalizedKeyword
    ? options.filter((warehouse) =>
        [warehouse.id, warehouse.name, warehouse.city]
          .map((value) => String(value || "").toLowerCase())
          .some((value) => value.includes(normalizedKeyword))
      )
    : options;
  const selectedIds = new Set(selected.map((warehouse) => warehouse.id));
  const sorted = [
    ...matched.filter((warehouse) => selectedIds.has(warehouse.id)),
    ...matched.filter((warehouse) => !selectedIds.has(warehouse.id))
  ];
  const visibleLimit = normalizedKeyword ? 100 : 30;
  return {
    filtered: sorted.slice(0, visibleLimit),
    selectedText:
      selected.length > 0
        ? `已选 ${selected.length} 个：${selected
            .slice(0, 3)
            .map((warehouse) => warehouse.name)
            .join("、")}${selected.length > 3 ? " 等" : ""}`
        : "暂未选择店铺"
  };
}

function askConfirm(content) {
  return new Promise((resolve) => {
    wx.showModal({
      title: "确认操作",
      content,
      confirmText: "确认",
      confirmColor: "#D80D18",
      success: (res) => resolve(Boolean(res.confirm)),
      fail: () => resolve(false)
    });
  });
}

function buildAfterSaleActionState(form = {}, role = "") {
  const status = String(form.status || "");
  const type = String(form.type || "");
  const refundStatus = String(form.refundStatus || "NONE");
  const reverseStatus = String(form.reverseStatus || "NONE");
  const resendStatus = String(form.resendStatus || "NONE");
  const isAdmin = role === "admin";
  const canReview = status === "APPLIED";
  const canProcess = status === "APPROVED" || status === "PROCESSING";
  return {
    canReview,
    canRequestRefund:
      isAdmin &&
      type === "REFUND" &&
      status === "APPROVED" &&
      refundStatus !== "REQUESTED" &&
      refundStatus !== "REFUNDED",
    canRefundDone: isAdmin && type === "REFUND" && canProcess && refundStatus !== "REFUNDED",
    canReturnPicked: type === "RETURN" && canProcess && reverseStatus === "NONE",
    canReturnReceived: type === "RETURN" && canProcess && reverseStatus === "PICKED",
    canReturnRestocked: type === "RETURN" && canProcess && reverseStatus === "RECEIVED",
    canResendShipped: type === "RESEND" && canProcess && resendStatus === "NONE",
    canResendDelivered: type === "RESEND" && canProcess && resendStatus === "SHIPPED",
    canResolveTicket: type === "TICKET" && canProcess
  };
}

function validateWarehouseForm(form = {}) {
  const id = String(form.id || "").trim();
  const name = String(form.name || "").trim();
  const city = String(form.city || "").trim();
  const storeAddress = String(form.storeAddress || form.store_address || "").trim();
  const lat = Number(form.lat);
  const lng = Number(form.lng);
  const serviceRadiusKm = Number(form.serviceRadiusKm);
  const businessHours = String(form.businessHours || "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(id)) {
    return "店铺ID必填，且只能包含字母、数字、下划线或中划线，长度 2-64 位";
  }
  if (!name || name.length > 80) {
    return "店铺名称必填，且不能超过 80 个字符";
  }
  if (city.length > 40) {
    return "城市不能超过 40 个字符";
  }
  if (storeAddress.length > 200) {
    return "详细地址不能超过 200 个字符";
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return "店铺纬度不合法，范围应为 -90 到 90";
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return "店铺经度不合法，范围应为 -180 到 180";
  }
  if (!Number.isFinite(serviceRadiusKm) || serviceRadiusKm <= 0 || serviceRadiusKm > 100) {
    return "配送半径必须大于 0 且不超过 100km";
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(businessHours)) {
    return "营业时间格式应为 HH:mm-HH:mm，例如 09:00-23:00";
  }
  return "";
}

function validateGlobalProductForm(form = {}) {
  const skuId = String(form.skuId || "").trim();
  const name = String(form.name || "").trim();
  const salePrice = Number(form.salePrice);
  const originalPrice = Number(form.originalPrice);
  if (!skuId) return "SKU ID 不能为空";
  if (!name) return "商品名称不能为空";
  if (!Number.isFinite(salePrice) || salePrice < 0) return "到手价必须是大于等于 0 的数字";
  if (!Number.isFinite(originalPrice) || originalPrice < salePrice) return "原价必须大于等于到手价";
  return "";
}

function validateStoreInventoryForm(form = {}) {
  const skuId = String(form.skuId || "").trim();
  const stock = Number(form.stock);
  if (!skuId) return "SKU ID 不能为空";
  if (!Number.isFinite(stock) || stock < 0) return "库存必须是大于等于 0 的整数";
  return "";
}

function validateForm(tableKey, form = {}) {
  if (tableKey === "warehouses") {
    return validateWarehouseForm(form);
  }
  if (tableKey === "productDetails") {
    return validateGlobalProductForm(form);
  }
  if (tableKey === "catalog") {
    return validateStoreInventoryForm(form);
  }
  return "";
}

const TABLES = {
  warehouses: {
    title: "店铺",
    idKey: "id",
    load: () => listAdminWarehouses().then((res) => res.warehouses || []),
    save: (form) => upsertAdminWarehouse(form),
    remove: (form) => deleteAdminWarehouse(form.id),
    fields: [
      { key: "id", label: "店铺ID", readonlyOnEdit: true },
      { key: "name", label: "店铺名称" },
      { key: "city", label: "城市" },
      { key: "storeAddress", label: "详细地址" },
      { key: "lat", label: "纬度", inputType: "digit" },
      { key: "lng", label: "经度", inputType: "digit" },
      { key: "serviceRadiusKm", label: "半径km", inputType: "digit" },
      { key: "businessHours", label: "营业时间" },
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
      serviceAreaPolygon: Array.isArray(item.serviceAreaPolygon)
        ? item.serviceAreaPolygon.map((point) => `${point[0]},${point[1]}`).join(";")
        : String(item.serviceAreaPolygon || "")
    })
  },
  catalog: {
    title: "店铺库存",
    idKey: "skuId",
    scoped: true,
    load: ({ warehouseId }) => listAdminCatalog(warehouseId).then((res) => res.items || []),
    save: (form, { warehouseId }) => upsertAdminCatalogItem({ ...form, warehouseId }),
    remove: (form, { warehouseId }) => deleteAdminCatalogItem({ warehouseId, skuId: form.skuId }),
    fields: [
      { key: "skuId", label: "SKU ID" },
      { key: "name", label: "商品名称", readonly: true, hideOnCreate: true },
      { key: "merchantCode", label: "商家编码", readonly: true, hideOnCreate: true },
      { key: "salePrice", label: "到手价", readonly: true, hideOnCreate: true },
      { key: "originalPrice", label: "原价", readonly: true, hideOnCreate: true },
      {
        key: "isFlashSale",
        label: "参加秒杀",
        type: "picker",
        readonly: true,
        hideOnCreate: true,
        options: [
          { label: "否", value: "false" },
          { label: "是", value: "true" }
        ]
      },
      { key: "abv", label: "规格/度数", readonly: true, hideOnCreate: true },
      { key: "stock", label: "库存", inputType: "number" },
      { key: "status", label: "状态", type: "picker", options: STATUS_OPTIONS }
    ],
    empty: {
      skuId: "",
      name: "",
      merchantCode: "",
      salePrice: "",
      originalPrice: "",
      isFlashSale: "false",
      abv: "",
      stock: "0",
      status: "ON"
    },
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
    title: "全局商品",
    idKey: "skuId",
    load: () => listAdminProductDetails({}).then((res) => res.details || []),
    save: (form) => upsertAdminProductDetail(form),
    remove: (form) => deleteAdminProductDetail({ skuId: form.skuId }),
    fields: [
      { key: "skuId", label: "SKU ID" },
      { key: "name", label: "商品名称" },
      { key: "merchantCode", label: "商家编码" },
      { key: "primaryCategoryId", label: "一级分类ID" },
      { key: "secondaryCategoryId", label: "二级分类ID" },
      { key: "salePrice", label: "到手价", inputType: "digit" },
      { key: "originalPrice", label: "原价", inputType: "digit" },
      {
        key: "isFlashSale",
        label: "参加秒杀",
        type: "picker",
        options: [
          { label: "否", value: "false" },
          { label: "是", value: "true" }
        ]
      },
      { key: "abv", label: "规格/度数" },
      { key: "brand", label: "品牌" },
      { key: "origin", label: "产地" },
      { key: "shortTitle", label: "短标题" },
      { key: "subtitle", label: "副标题" },
      { key: "homeImage", label: "首页展示图", type: "image" },
      { key: "mainImage", label: "主图", type: "image" },
      { key: "images", label: "轮播图", type: "textarea" },
      { key: "detailImages", label: "详情图", type: "textarea" },
      { key: "sellingPoints", label: "卖点", type: "textarea" },
      { key: "serviceTags", label: "服务标签", type: "textarea" },
      { key: "guarantee", label: "保障说明", type: "textarea" },
      { key: "details", label: "详情文案", type: "textarea" },
      { key: "parameters", label: "商品参数", type: "textarea" },
      { key: "status", label: "状态", type: "picker", options: STATUS_OPTIONS }
    ],
    empty: {
      skuId: "",
      name: "",
      merchantCode: "",
      primaryCategoryId: "",
      secondaryCategoryId: "",
      salePrice: "",
      originalPrice: "",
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
        salePrice: payload.salePrice === undefined ? "" : String(payload.salePrice),
        originalPrice: payload.originalPrice === undefined ? "" : String(payload.originalPrice),
        isFlashSale: payload.isFlashSale ? "true" : "false",
        abv: payload.abv || "",
        brand: payload.brand || "",
        origin: payload.origin || "",
        shortTitle: payload.shortTitle || "",
        subtitle: payload.subtitle || "",
        homeImage: payload.homeImage || payload.homeDisplayImage || "",
        mainImage: payload.mainImage || "",
        images: joinLines(payload.images),
        detailImages: joinLines(payload.detailImages),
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
    title: "商品分类",
    idKey: "id",
    adminOnly: true,
    load: () => listAdminCategories().then((res) => res.categories || []),
    save: (form) => upsertAdminCategory(form),
    remove: (form) => deleteAdminCategory(form.id),
    fields: [
      { key: "id", label: "分类ID", readonly: true, hideOnCreate: true },
      { key: "merchantCode", label: "商家编码" },
      { key: "name", label: "名称" },
      { key: "icon", label: "图标" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "picker", options: STATUS_OPTIONS }
    ],
    empty: { id: "", merchantCode: "", name: "", icon: "", sortOrder: "0", status: "ON" },
    normalize: (item = {}) => ({
      id: item.id || "",
      merchantCode: item.merchantCode || "",
      name: item.name || "",
      icon: item.icon || "",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON"
    })
  },
  subCategories: {
    title: "商品二级分类",
    idKey: "id",
    adminOnly: true,
    load: () => listAdminSubCategories().then((res) => res.subCategories || []),
    save: (form) => upsertAdminSubCategory(form),
    remove: (form) => deleteAdminSubCategory(form.id),
    fields: [
      { key: "id", label: "二级分类ID", readonlyOnEdit: true },
      { key: "primaryCategoryId", label: "一级分类ID" },
      { key: "name", label: "名称" },
      { key: "icon", label: "图标" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "picker", options: STATUS_OPTIONS }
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
    title: "首页 Banner",
    idKey: "id",
    adminOnly: true,
    load: () => listAdminBanners().then((res) => res.banners || []),
    save: (form) => upsertAdminBanner(form),
    remove: (form) => deleteAdminBanner(form.id),
    fields: [
      { key: "id", label: "Banner ID", readonly: true, hideOnCreate: true },
      { key: "merchantCode", label: "商家编码" },
      { key: "title", label: "标题" },
      { key: "subtitle", label: "副标题" },
      { key: "imageUrl", label: "Banner图片", type: "image" },
      { key: "linkType", label: "跳转类型" },
      { key: "linkValue", label: "跳转参数" },
      { key: "sortOrder", label: "排序", inputType: "number" },
      { key: "status", label: "状态", type: "picker", options: STATUS_OPTIONS }
    ],
    empty: {
      id: "",
      merchantCode: "",
      title: "",
      subtitle: "",
      imageUrl: "",
      linkType: "NONE",
      linkValue: "",
      sortOrder: "0",
      status: "ON"
    },
    normalize: (item = {}) => ({
      id: item.id || "",
      merchantCode: item.merchantCode || "",
      title: item.title || "",
      subtitle: item.subtitle || "",
      imageUrl: item.imageUrl || "",
      linkType: item.linkType || "NONE",
      linkValue: item.linkValue || "",
      sortOrder: item.sortOrder === undefined ? "0" : String(item.sortOrder),
      status: item.status || "ON"
    })
  },
  accounts: {
    title: "后台账号",
    idKey: "accountId",
    adminOnly: true,
    load: () => listAdminAccounts().then((res) => res.accounts || []),
    save: (form) =>
      upsertAdminAccount({
        ...form,
        warehouseIds: String(form.warehouseIds || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      }),
    remove: (form) => deleteAdminAccount(form.accountId),
    fields: [
      { key: "accountId", label: "账号ID", readonly: true, hideOnCreate: true },
      { key: "username", label: "用户名" },
      { key: "password", label: "密码", password: true },
      { key: "displayName", label: "显示名" },
      { key: "role", label: "角色", type: "picker", options: ROLE_OPTIONS },
      { key: "status", label: "状态", type: "picker", options: ACCOUNT_STATUS_OPTIONS },
      { key: "warehouseIds", label: "授权店铺", type: "warehouseMulti" }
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
      status: item.status || "ACTIVE",
      warehouseIds: Array.isArray(item.warehouseIds) ? item.warehouseIds.join(",") : ""
    })
  },
  orders: {
    title: "订单",
    idKey: "orderId",
    scoped: true,
    readonly: true,
    load: ({ warehouseId }) => listAdminOrders({ warehouseId, limit: 100 }).then((res) => res.orders || []),
    fields: [
      { key: "orderId", label: "订单号", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "selectedAddressText", label: "收货地址", readonly: true },
      { key: "totalAmount", label: "应付金额", readonly: true },
      { key: "itemsText", label: "商品明细", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => {
      const items = (item.items || []).map(normalizeOrderItem);
      const skuCount = item.summary?.skuCount ?? orderSkuCount(item);
      const totalQuantity = item.summary?.totalQuantity ?? orderQuantity(item);
      const goodsAmount = Number(item.summary?.goodsAmount ?? item.goodsAmount ?? 0);
      const deliveryFee = Number(item.summary?.deliveryFee ?? item.deliveryFee ?? 0);
      const discountAmount = Number(item.summary?.discountAmount ?? item.discountAmount ?? 0);
      const totalAmount = Number(item.summary?.totalAmount ?? item.payableAmount ?? 0);
      const paidAmount = Number(item.summary?.paidAmount ?? item.paidAmount ?? item.payableAmount ?? 0);
      const estimatedIncome = Number(item.estimatedIncome ?? item.summary?.estimatedIncome ?? paidAmount);
      return {
        ...item,
        orderId: item.orderId || "",
        status: item.status || "",
        selectedAddressText: item.selectedAddressText || item.address || "",
        totalAmount: String(totalAmount),
        itemsText: items.map((goods) => `${goods.name || goods.skuId} x${goods.quantityText}`).join("\n"),
        storeNameText: item.storeName || item.warehouseName || item.storeId || item.warehouseId || "-",
        expectedDeliveryText: item.expectedDeliveryText || item.estimatedDeliveryText || formatTime(item.expectedDeliveryAt),
        createdAtText: formatTime(item.createdAt),
        receiverNameText: item.receiverName || "-",
        receiverPhoneText: item.receiverPhone || "",
        addressText: item.address || item.selectedAddressText || "-",
        skuCountText: skuCount,
        totalQuantityText: totalQuantity,
        goodsAmountText: money(goodsAmount),
        deliveryFeeText: money(deliveryFee),
        discountAmountText: money(discountAmount),
        totalAmountText: money(totalAmount),
        paidAmountText: money(paidAmount),
        estimatedIncomeText: money(estimatedIncome),
        paymentMethodText: item.paymentMethod === "WECHAT_PAY" ? "微信支付" : item.paymentMethod || (paidAmount > 0 ? "微信支付" : "未支付"),
        detailItems: items
      };
    }
  },
  aftersales: {
    title: "售后单",
    idKey: "afterSaleId",
    readonly: true,
    load: () => listAfterSaleTickets({ limit: 100 }).then((res) => res.tickets || []),
    fields: [
      { key: "afterSaleId", label: "售后单号", readonly: true },
      { key: "orderId", label: "订单号", readonly: true },
      { key: "typeText", label: "售后类型", readonly: true },
      { key: "status", label: "状态", readonly: true },
      { key: "reason", label: "申请原因", readonly: true },
      { key: "description", label: "申请说明", type: "textarea", readonly: true },
      { key: "requestedAmount", label: "申请金额", readonly: true },
      { key: "approvedAmount", label: "通过金额", readonly: true },
      { key: "refundStatus", label: "退款状态", readonly: true },
      { key: "reverseStatus", label: "退货状态", readonly: true },
      { key: "resendStatus", label: "换货状态", readonly: true },
      { key: "logisticsNo", label: "换货物流", readonly: true },
      { key: "reverseWaybillNo", label: "退货运单", readonly: true },
      { key: "applicant", label: "申请人", readonly: true },
      { key: "reviewer", label: "审核人", readonly: true },
      { key: "createdAtText", label: "申请时间", readonly: true },
      { key: "updatedAtText", label: "更新时间", readonly: true },
      { key: "logsText", label: "处理日志", type: "textarea", readonly: true }
    ],
    empty: {},
    normalize: (item = {}) => ({
      afterSaleId: item.afterSaleId || "",
      orderId: item.orderId || "",
      type: item.type || "",
      typeText: afterSaleTypeText(item.type),
      status: item.status || "",
      reason: item.reason || "",
      description: item.description || "",
      requestedAmount: String(item.requestedAmount ?? ""),
      approvedAmount: String(item.approvedAmount ?? ""),
      refundStatus: item.refundStatus || "NONE",
      reverseStatus: item.reverseStatus || "NONE",
      resendStatus: item.resendStatus || "NONE",
      logisticsNo: item.logisticsNo || "",
      reverseWaybillNo: item.reverseWaybillNo || "",
      applicant: item.applicant || "",
      reviewer: item.reviewer || "",
      createdAtText: formatTime(item.createdAt),
      updatedAtText: formatTime(item.updatedAt),
      logsText: joinAfterSaleLogs(item.logs)
    })
  },
  reverseOrders: {
    title: "退货/换货订单",
    idKey: "reverseOrderId",
    readonly: true,
    load: () => listReverseOrders({ limit: 200 }).then((res) => res.reverseOrders || res.orders || []),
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
      typeText: afterSaleTypeText(item.type),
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
  }
};

Page({
  data: {
    loading: false,
    error: "",
    tableKey: "",
    title: "",
    mode: "create",
    id: "",
    warehouseId: "",
    form: {},
    fields: [],
    readonly: false,
    showMapButton: false,
    showOrderActions: false,
    showAfterSaleActions: false,
    showReverseOrderActions: false,
    orderStatus: "",
    accountRole: "",
    afterSaleActions: {},
    warehouseOptions: [],
    warehouseKeyword: "",
    filteredWarehouseOptions: [],
    selectedWarehouseText: ""
  },

  async onLoad(query = {}) {
    const tableKey = String(query.table || "");
    const config = TABLES[tableKey];
    if (!config) {
      this.setData({ error: "未知数据表" });
      return;
    }
    const mode = String(query.mode || "") === "create" ? "create" : "edit";
    const id = String(query.id || "");
    const warehouseId = String(query.warehouseId || "");
    wx.setNavigationBarTitle({ title: `${mode === "create" ? "新增" : "编辑"}${config.title}` });
    this.setData({
      tableKey,
      title: config.title,
      mode,
      id,
      warehouseId,
      readonly: Boolean(config.readonly),
      showMapButton: tableKey === "warehouses",
      showOrderActions: tableKey === "orders",
      showAfterSaleActions: tableKey === "aftersales",
      showReverseOrderActions: tableKey === "reverseOrders"
    });
    await this.loadForm();
  },

  async loadForm() {
    const session = getAdminSession();
    if (!session?.token) {
      wx.redirectTo({ url: "/pages/login/index" });
      return;
    }
    const config = TABLES[this.data.tableKey];
    this.setData({ loading: true, error: "" });
    try {
      const me = await getAdminMe();
      const role = me.account?.role || "";
      const isAdmin = role === "admin";
      if (config.adminOnly && !isAdmin) {
        this.setData({ error: "当前账号无权维护该表" });
        return;
      }

      let warehouseOptions = this.data.warehouseOptions;
      if (this.data.tableKey === "accounts") {
        const whRes = await listAdminWarehouses();
        const selectedIds = String(this.data.form.warehouseIds || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        warehouseOptions = (whRes.warehouses || []).map((warehouse) => ({
          id: warehouse.id,
          name: warehouse.name || warehouse.id,
          city: warehouse.city || "",
          checked: selectedIds.includes(warehouse.id)
        }));
      }

      let form = { ...config.empty };
      if (this.data.mode !== "create") {
        const rows = await config.load({ warehouseId: this.data.warehouseId });
        const item = rows.find((row) => String(row[config.idKey] || "") === this.data.id);
        if (!item) {
          this.setData({ error: "记录不存在或无权查看" });
          return;
        }
        form = config.normalize ? config.normalize(item) : item;
      }

      if (this.data.tableKey === "accounts") {
        const selectedIds = String(form.warehouseIds || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        warehouseOptions = warehouseOptions.map((warehouse) => ({
          ...warehouse,
          checked: selectedIds.includes(warehouse.id)
        }));
      }

      const warehouseView = buildWarehouseView(warehouseOptions, this.data.warehouseKeyword);
      const fields = await renderFieldsWithPreview(config, form, this.data.mode);
      const readonly =
        Boolean(config.readonly) || (this.data.tableKey === "productDetails" && !isAdmin);
      this.setData({
        form,
        fields,
        readonly,
        orderStatus: form.status || "",
        accountRole: role,
        afterSaleActions:
          this.data.tableKey === "aftersales" ? buildAfterSaleActionState(form, role) : {},
        warehouseOptions,
        filteredWarehouseOptions: warehouseView.filtered,
        selectedWarehouseText: warehouseView.selectedText
      });
    } catch (err) {
      this.setData({ error: err?.message || "加载记录失败" });
      if (String(err?.code || "") === "ADMIN_UNAUTHENTICATED") {
        clearAdminSession();
        wx.redirectTo({ url: "/pages/login/index" });
      }
    } finally {
      this.setData({ loading: false });
    }
  },

  async onInputField(event) {
    const key = event.currentTarget.dataset.key;
    const config = TABLES[this.data.tableKey];
    const form = { ...this.data.form, [key]: event.detail.value };
    const fields = await renderFieldsWithPreview(config, form, this.data.mode);
    this.setData({ form, fields });
  },

  async onChangePicker(event) {
    const key = event.currentTarget.dataset.key;
    const field = this.data.fields.find((item) => item.key === key);
    const option = (field?.options || [])[Number(event.detail.value || 0)];
    if (!option) return;
    const config = TABLES[this.data.tableKey];
    const form = { ...this.data.form, [key]: option.value };
    const fields = await renderFieldsWithPreview(config, form, this.data.mode);
    this.setData({ form, fields });
  },

  chooseOneImage() {
    return new Promise((resolve, reject) => {
      wx.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: ["album", "camera"],
        success: (res) => {
          const file = res.tempFiles?.[0];
          if (!file?.tempFilePath) {
            reject(new Error("请选择图片"));
            return;
          }
          resolve(file.tempFilePath);
        },
        fail: reject
      });
    });
  },

  async onTapUploadImage(event) {
    const key = String(event.currentTarget.dataset.key || "");
    const mode = String(event.currentTarget.dataset.mode || "single");
    if (!key || this.data.readonly) return;
    this.setData({ loading: true, error: "" });
    try {
      const filePath = await this.chooseOneImage();
      const uploaded = await uploadAdminImage(filePath);
      const uploadedUrl = uploaded?.relativeUrl || uploaded?.url;
      if (!uploadedUrl) {
        throw new Error("上传接口未返回图片URL");
      }
      const config = TABLES[this.data.tableKey];
      const current = String(this.data.form[key] || "");
      const nextValue =
        mode === "append" && current.trim() ? `${current.trim()}\n${uploadedUrl}` : uploadedUrl;
      const form = { ...this.data.form, [key]: nextValue };
      const fields = await renderFieldsWithPreview(config, form, this.data.mode);
      this.setData({ form, fields });
      wx.showToast({ title: "图片已上传", icon: "success" });
    } catch (err) {
      this.setData({ error: err?.message || err?.errMsg || "上传图片失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapRemoveImage(event) {
    const key = String(event.currentTarget.dataset.key || "");
    const index = Number(event.currentTarget.dataset.index || 0);
    if (!key || this.data.readonly) return;
    const config = TABLES[this.data.tableKey];
    const values = String(this.data.form[key] || "")
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    values.splice(index, 1);
    const form = { ...this.data.form, [key]: values.join("\n") };
    const fields = await renderFieldsWithPreview(config, form, this.data.mode);
    this.setData({ form, fields });
  },

  onChangeWarehouseMulti(event) {
    const visibleIds = new Set(this.data.filteredWarehouseOptions.map((warehouse) => warehouse.id));
    const visibleSelectedIds = new Set(event.detail.value || []);
    const config = TABLES[this.data.tableKey];
    const warehouseOptions = this.data.warehouseOptions.map((warehouse) => ({
      ...warehouse,
      checked: visibleIds.has(warehouse.id) ? visibleSelectedIds.has(warehouse.id) : warehouse.checked
    }));
    const values = warehouseOptions.filter((warehouse) => warehouse.checked).map((warehouse) => warehouse.id);
    const form = { ...this.data.form, warehouseIds: values.join(",") };
    const warehouseView = buildWarehouseView(warehouseOptions, this.data.warehouseKeyword);
    this.setData({
      form,
      warehouseOptions,
      filteredWarehouseOptions: warehouseView.filtered,
      selectedWarehouseText: warehouseView.selectedText,
      fields: renderFields(config, form, this.data.mode)
    });
  },

  onInputWarehouseKeyword(event) {
    const keyword = event.detail.value || "";
    const warehouseView = buildWarehouseView(this.data.warehouseOptions, keyword);
    this.setData({
      warehouseKeyword: keyword,
      filteredWarehouseOptions: warehouseView.filtered,
      selectedWarehouseText: warehouseView.selectedText
    });
  },

  onTapClearWarehouseKeyword() {
    const warehouseView = buildWarehouseView(this.data.warehouseOptions, "");
    this.setData({
      warehouseKeyword: "",
      filteredWarehouseOptions: warehouseView.filtered,
      selectedWarehouseText: warehouseView.selectedText
    });
  },

  onTapChooseLocation() {
    wx.chooseLocation({
      success: async (res) => {
        const lat = Number(res.latitude);
        const lng = Number(res.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          wx.showToast({ title: "地图坐标无效", icon: "none" });
          return;
        }
        const config = TABLES[this.data.tableKey];
        const current = this.data.form || {};
        const form = {
          ...current,
          name: current.name || String(res.name || "").trim(),
          city: current.city || inferCityFromAddress(res.address || ""),
          lat: lat.toFixed(6),
          lng: lng.toFixed(6)
        };
        const fields = await renderFieldsWithPreview(config, form, this.data.mode);
        this.setData({ form, fields });
      },
      fail: (err) => wx.showToast({ title: err?.errMsg || "地图选址失败", icon: "none" })
    });
  },

  async onTapSave() {
    const config = TABLES[this.data.tableKey];
    if (this.data.readonly || config.readonly) return;
    const validationError = validateForm(this.data.tableKey, this.data.form);
    if (validationError) {
      this.setData({ error: validationError });
      wx.showToast({ title: validationError, icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      await config.save(this.data.form, { warehouseId: this.data.warehouseId });
      wx.showToast({ title: "保存成功", icon: "success" });
      wx.navigateBack();
    } catch (err) {
      this.setData({ error: err?.message || "保存失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapDelete() {
    const config = TABLES[this.data.tableKey];
    if (this.data.readonly || config.readonly || this.data.mode === "create") return;
    const ok = await askConfirm(`删除当前${config.title}记录？`);
    if (!ok) return;
    this.setData({ loading: true, error: "" });
    try {
      await config.remove(this.data.form, { warehouseId: this.data.warehouseId });
      wx.showToast({ title: "删除成功", icon: "success" });
      wx.navigateBack();
    } catch (err) {
      this.setData({ error: err?.message || "删除失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapOrderAction(event) {
    const action = String(event.currentTarget.dataset.action || "");
    if (!this.data.form.orderId || !action) return;
    this.setData({ loading: true, error: "" });
    try {
      await progressAdminOrder({ orderId: this.data.form.orderId, action });
      wx.showToast({ title: "订单已处理", icon: "success" });
      await this.loadForm();
    } catch (err) {
      this.setData({ error: err?.message || "处理订单失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapAfterSaleReview(event) {
    const decision = String(event.currentTarget.dataset.decision || "");
    const form = this.data.form || {};
    if (!form.afterSaleId || !decision) return;
    const ok = await askConfirm(decision === "APPROVE" ? "确认通过该售后申请？" : "确认拒绝该售后申请？");
    if (!ok) return;
    this.setData({ loading: true, error: "" });
    try {
      await reviewAfterSale({
        afterSaleId: form.afterSaleId,
        decision,
        reviewer: getAdminSession()?.account?.username || "admin",
        remark: decision === "APPROVE" ? "后台审核通过" : "后台审核拒绝",
        approvedAmount: Number(form.requestedAmount || 0)
      });
      wx.showToast({ title: "售后已审核", icon: "success" });
      await this.loadForm();
    } catch (err) {
      this.setData({ error: err?.message || "审核售后失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapAfterSaleProgress(event) {
    const action = String(event.currentTarget.dataset.action || "");
    const form = this.data.form || {};
    if (!form.afterSaleId || !action) return;
    const ok = await askConfirm(`确认执行 ${action}？`);
    if (!ok) return;
    this.setData({ loading: true, error: "" });
    try {
      await progressAfterSale({
        afterSaleId: form.afterSaleId,
        action,
        operator: getAdminSession()?.account?.username || "admin",
        remark: `后台执行 ${action}`
      });
      wx.showToast({ title: "售后进度已更新", icon: "success" });
      await this.loadForm();
    } catch (err) {
      this.setData({ error: err?.message || "推进售后失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapAfterSaleRefundRequest() {
    const form = this.data.form || {};
    if (!form.afterSaleId) return;
    const ok = await askConfirm("确认向支付通道发起退款？");
    if (!ok) return;
    this.setData({ loading: true, error: "" });
    try {
      await requestAfterSaleRefund({
        afterSaleId: form.afterSaleId,
        operator: getAdminSession()?.account?.username || "admin",
        reason: "ADMIN_AFTERSALE_REFUND"
      });
      wx.showToast({ title: "退款已发起", icon: "success" });
      await this.loadForm();
    } catch (err) {
      this.setData({ error: err?.message || "发起退款失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapReverseOrderAction(event) {
    const action = String(event.currentTarget.dataset.action || "");
    const form = this.data.form || {};
    if (!form.reverseOrderId || !action) return;
    const ok = await askConfirm(`确认执行 ${action}？`);
    if (!ok) return;
    this.setData({ loading: true, error: "" });
    try {
      await progressReverseOrder({
        reverseOrderId: form.reverseOrderId,
        action
      });
      wx.showToast({ title: "退货/换货订单已更新", icon: "success" });
      await this.loadForm();
    } catch (err) {
      this.setData({ error: err?.message || "推进退货/换货订单失败" });
    } finally {
      this.setData({ loading: false });
    }
  }
});
