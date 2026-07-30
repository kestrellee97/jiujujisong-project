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
  upsertAdminCatalogItem,
  upsertAdminProductDetail,
  upsertAdminWarehouse
} from "../../utils/api";
import { cacheImageUrl } from "../../utils/image-cache";

const STATUS_OPTIONS = [
  { label: "上架", value: "ON" },
  { label: "下架", value: "OFF" }
];

const PRODUCT_FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "OFF", label: "已下架" },
  { key: "ON", label: "售卖中" },
  { key: "SOLD_OUT", label: "已售罄" },
  { key: "LOW_STOCK", label: "即将售罄" }
];

const CATALOG_FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "ON", label: "售卖中" },
  { key: "UNLINKED", label: "未关联" },
  { key: "SOLD_OUT", label: "已售罄" },
  { key: "LOW_STOCK", label: "即将售罄" }
];

const ORDER_FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "PENDING_PAYMENT", label: "待支付" },
  { key: "WAITING_ACCEPT", label: "待接单" },
  { key: "WAITING_DELIVERY", label: "待派送" },
  { key: "DELIVERING", label: "配送中" },
  { key: "COMPLETED", label: "已完成" }
];

const AFTERSALE_FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "APPLIED", label: "待审核" },
  { key: "APPROVED", label: "已通过" },
  { key: "PROCESSING", label: "处理中" },
  { key: "COMPLETED", label: "已完成" },
  { key: "REJECTED", label: "已拒绝" }
];

const REVERSE_FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "WAITING_PICKUP", label: "待取件" },
  { key: "PICKED", label: "已取件" },
  { key: "SHIPPING", label: "配送中" },
  { key: "COMPLETED", label: "已完成" }
];

function money(value) {
  return Number(value || 0).toFixed(2);
}

function formatTime(value) {
  if (!value) return "-";
  const date = new Date(Number(value) || value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (num) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function typeText(value) {
  const map = {
    REFUND: "未收货退款",
    RETURN: "已收货退款",
    RESEND: "换货",
    EXCHANGE: "换货",
    TICKET: "售后工单"
  };
  return map[String(value || "").toUpperCase()] || value || "-";
}

function productPayload(item = {}) {
  return item.payload || item;
}

function categoryIdOf(item = {}) {
  const payload = productPayload(item);
  return String(payload.primaryCategoryId || payload.categoryId || item.primaryCategoryId || "");
}

function subCategoryIdOf(item = {}) {
  const payload = productPayload(item);
  return String(payload.secondaryCategoryId || item.secondaryCategoryId || "");
}

function productStatusKey(item = {}) {
  const payload = productPayload(item);
  const status = String(item.status || payload.status || "ON").toUpperCase();
  const totalStock = Number(payload.totalStock ?? item.totalStock ?? 0);
  if (status === "OFF") return "OFF";
  if (totalStock <= 0) return "SOLD_OUT";
  if (totalStock < 10) return "LOW_STOCK";
  return "ON";
}

function productStatusLabel(item = {}) {
  const key = productStatusKey(item);
  if (key === "OFF") return "已下架";
  if (key === "SOLD_OUT") return "已售罄";
  if (key === "LOW_STOCK") return "即将售罄";
  return "售卖中";
}

function catalogStatusKey(item = {}) {
  if (!item.associated) return "UNLINKED";
  const status = String(item.status || "ON").toUpperCase();
  const stock = Number(item.stock ?? item.availableStock ?? 0);
  if (stock <= 0) return "SOLD_OUT";
  if (status === "ON" && stock < 10) return "LOW_STOCK";
  if (status === "ON") return "ON";
  return "OFF";
}

function catalogStatusLabel(item = {}) {
  const key = catalogStatusKey(item);
  if (key === "UNLINKED") return "未关联";
  if (key === "SOLD_OUT") return "已售罄";
  if (key === "LOW_STOCK") return "即将售罄";
  if (key === "ON") return "售卖中";
  return "已下架";
}

function orderStageKey(order = {}) {
  const status = String(order.status || "").toUpperCase();
  const dispatchStatus = String(order.dispatchStatus || "").toUpperCase();
  const deliveryStatus = String(order.deliveryStatus || "").toUpperCase();
  if (status === "PENDING_PAYMENT" || status === "CREATED") return "PENDING_PAYMENT";
  if (status === "COMPLETED" || deliveryStatus === "DELIVERED") return "COMPLETED";
  if (status === "FULFILLING" || deliveryStatus === "DELIVERING") return "DELIVERING";
  if (
    dispatchStatus === "ACCEPTED" ||
    dispatchStatus === "WAITING_DELIVERY" ||
    deliveryStatus === "WAITING_DELIVERY"
  ) {
    return "WAITING_DELIVERY";
  }
  return "WAITING_ACCEPT";
}

function orderStageLabel(order = {}) {
  const found = ORDER_FILTERS.find((item) => item.key === orderStageKey(order));
  return found?.label || order.status || "-";
}

function orderQuantity(order = {}) {
  return (order.items || []).reduce((sum, item) => sum + Number(item.quantity || item.qty || 0), 0);
}

function orderSkuCount(order = {}) {
  return new Set((order.items || []).map((item) => item.skuId)).size;
}

function orderEstimatedIncome(order = {}) {
  return Number(order.estimatedIncome ?? order.summary?.estimatedIncome ?? order.paidAmount ?? order.payableAmount ?? 0);
}

function rowText(values = []) {
  return values.map((item) => String(item || "").toLowerCase()).join(" ");
}

function normalizeStore(item = {}) {
  return {
    ...item,
    id: item.id || item.storeId || item.warehouseId || "",
    name: item.name || item.storeName || item.warehouseName || item.id || "",
    storeAddress: item.storeAddress || item.store_address || item.address || "",
    serviceRadiusKm: item.serviceRadiusKm ?? item.service_radius_km ?? "",
    status: item.status || "ON"
  };
}

function buildCounts(rows = [], filters = [], getKey) {
  const counts = {};
  filters.forEach((item) => {
    counts[item.key] = item.key === "ALL" ? rows.length : 0;
  });
  rows.forEach((row) => {
    const key = getKey(row);
    counts[key] = (counts[key] || 0) + 1;
  });
  return filters.map((item) => ({ ...item, count: counts[item.key] || 0 }));
}

function uniq(values = []) {
  return Array.from(new Set(values.map((item) => String(item || "").trim()).filter(Boolean)));
}

function validateInteger(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    return `${label}必须是大于等于 0 的整数`;
  }
  return "";
}

const TABLES = {
  warehouses: {
    title: "店铺维护",
    tableName: "store_main_info",
    idKey: "id",
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminWarehouses(),
    pickRows: (res) => res.warehouses || res.stores || [],
    save: (payload) => upsertAdminWarehouse(payload),
    remove: (id) => deleteAdminWarehouse(id)
  },
  catalog: {
    title: "店铺库存",
    tableName: "store_product_inventory",
    idKey: "skuId",
    scoped: true,
    canAdd: () => false,
    load: ({ warehouseId }) => listAdminCatalog(warehouseId),
    pickRows: (res) => res.items || [],
    save: (payload) => upsertAdminCatalogItem(payload),
    remove: (payload) => deleteAdminCatalogItem(payload)
  },
  productDetails: {
    title: "商品主信息",
    tableName: "product_main_info + product_*",
    idKey: "skuId",
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminProductDetails({}),
    pickRows: (res) => res.details || res.products || [],
    save: (payload) => upsertAdminProductDetail(payload),
    remove: (payload) => deleteAdminProductDetail(payload)
  },
  categories: {
    title: "商品一级分类",
    tableName: "product_category",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminCategories(),
    pickRows: (res) => res.categories || [],
    remove: (id) => deleteAdminCategory(id)
  },
  subCategories: {
    title: "商品二级分类",
    tableName: "product_sub_category",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminSubCategories(),
    pickRows: (res) => res.subCategories || [],
    remove: (id) => deleteAdminSubCategory(id)
  },
  banners: {
    title: "首页 Banner",
    tableName: "shop_banners",
    idKey: "id",
    adminOnly: true,
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminBanners(),
    pickRows: (res) => res.banners || [],
    remove: (id) => deleteAdminBanner(id)
  },
  orders: {
    title: "订单接单",
    tableName: "order_main_info",
    idKey: "orderId",
    scoped: true,
    readonly: true,
    canAdd: () => false,
    loadAll: () => listAdminOrders({ limit: 200 }),
    load: ({ warehouseId }) => listAdminOrders({ warehouseId, limit: 200 }),
    pickRows: (res) => res.orders || []
  },
  aftersales: {
    title: "售后单",
    tableName: "after_sale_main_info",
    idKey: "afterSaleId",
    readonly: true,
    canAdd: () => false,
    load: () => listAfterSaleTickets({ limit: 200 }),
    pickRows: (res) => res.tickets || res.afterSales || []
  },
  reverseOrders: {
    title: "退货/换货订单",
    tableName: "after_sale_reverse_order",
    idKey: "reverseOrderId",
    readonly: true,
    canAdd: () => false,
    load: () => listReverseOrders({ limit: 200 }),
    pickRows: (res) => res.reverseOrders || res.orders || []
  },
  accounts: {
    title: "后台账号",
    tableName: "admin_accounts",
    idKey: "accountId",
    adminOnly: true,
    canAdd: ({ isAdmin }) => isAdmin,
    load: () => listAdminAccounts(),
    pickRows: (res) => res.accounts || [],
    remove: (id) => deleteAdminAccount(id)
  }
};

async function loadRowsForSelectedStores(config, selectedStoreIds = [], allStoreIds = []) {
  if (!config.scoped) {
    const res = await config.load({});
    return config.pickRows(res);
  }
  if (selectedStoreIds.length === 0) return [];
  if (config.loadAll && selectedStoreIds.length === allStoreIds.length) {
    const res = await config.loadAll();
    return config.pickRows(res);
  }
  const chunks = await Promise.all(
    selectedStoreIds.map(async (warehouseId) => {
      const res = await config.load({ warehouseId });
      return config.pickRows(res).map((item) => ({
        ...item,
        warehouseId: item.warehouseId || item.storeId || warehouseId,
        storeId: item.storeId || item.warehouseId || warehouseId
      }));
    })
  );
  return chunks.flat();
}

Page({
  data: {
    loading: false,
    error: "",
    tableKey: "",
    title: "",
    tableName: "",
    readonly: false,
    canAdd: false,
    scoped: false,
    accountRole: "",
    stores: [],
    warehouses: [],
    selectedWarehouseIds: [],
    warehouseFilterInitialized: false,
    rows: [],
    displayRows: [],
    searchKeyword: "",
    productTabs: [],
    catalogTabs: [],
    orderTabs: [],
    aftersaleTabs: [],
    reverseTabs: [],
    productFilter: "ALL",
    catalogFilter: "ALL",
    orderFilter: "ALL",
    aftersaleFilter: "ALL",
    reverseFilter: "ALL",
    categories: [],
    subCategories: [],
    categoryOptions: [],
    subCategoryOptions: [{ label: "请选择二级分类", value: "" }],
    bulkPrimaryIndex: 0,
    bulkSecondaryIndex: 0,
    bulkPriceInput: "",
    bulkStockInput: "",
    modalBulkStockInput: "",
    statusOptions: STATUS_OPTIONS,
    selectedProductIds: [],
    selectedProductCount: 0,
    allVisibleProductsChecked: false,
    productStoreModal: {
      visible: false,
      mode: "linked",
      rowId: "",
      title: "",
      subtitle: "",
      rows: [],
      selectedIds: [],
      selectedCount: 0
    }
  },

  async onLoad(query = {}) {
    const tableKey = String(query.table || "");
    if (!TABLES[tableKey]) {
      this.setData({ error: "未知数据表" });
      return;
    }
    const config = TABLES[tableKey];
    wx.setNavigationBarTitle({ title: config.title });
    this.setData({
      tableKey,
      title: config.title,
      tableName: config.tableName,
      readonly: Boolean(config.readonly),
      scoped: Boolean(config.scoped),
      searchKeyword: "",
      selectedWarehouseIds: [],
      warehouseFilterInitialized: false,
      productStoreModal: {
        visible: false,
        mode: "linked",
        rowId: "",
        title: "",
        subtitle: "",
        rows: [],
        selectedIds: [],
        selectedCount: 0
      }
    });
    await this.refreshRows();
  },

  async onShow() {
    if (this.data.tableKey) {
      await this.refreshRows();
    }
  },

  async refreshRows() {
    const session = getAdminSession();
    if (!session?.token) {
      wx.redirectTo({ url: "/pages/login/index" });
      return;
    }
    const config = TABLES[this.data.tableKey];
    if (!config) return;
    this.setData({ loading: true, error: "" });
    try {
      const [me, storeRes, categoryRes, subCategoryRes] = await Promise.all([
        getAdminMe(),
        listAdminWarehouses(),
        this.shouldLoadCategories() ? listAdminCategories() : Promise.resolve({ categories: [] }),
        this.shouldLoadCategories() ? listAdminSubCategories() : Promise.resolve({ subCategories: [] })
      ]);
      const isAdmin = me.account?.role === "admin";
      if (config.adminOnly && !isAdmin) {
        this.setData({ error: "当前账号无权查看该表", rows: [], displayRows: [], canAdd: false });
        return;
      }

      const stores = (storeRes.warehouses || storeRes.stores || []).map(normalizeStore);
      const allStoreIds = stores.map((store) => store.id).filter(Boolean);
      const previousSelected = uniq(this.data.selectedWarehouseIds).filter((id) => allStoreIds.includes(id));
      const selectedWarehouseIds = config.scoped
        ? this.data.warehouseFilterInitialized
          ? previousSelected
          : allStoreIds
        : [];
      const rawRows = await loadRowsForSelectedStores(config, selectedWarehouseIds, allStoreIds);
      const categories = categoryRes.categories || [];
      const subCategories = subCategoryRes.subCategories || [];
      const rows = await Promise.all(
        rawRows.map((row, index) => this.decorateRow(row, index, stores, categories, subCategories))
      );

      this.setData(
        {
          accountRole: me.account?.role || "",
          stores,
          warehouses: stores.map((store) => ({
            ...store,
            checked: selectedWarehouseIds.includes(store.id)
          })),
          selectedWarehouseIds,
          warehouseFilterInitialized: config.scoped ? true : this.data.warehouseFilterInitialized,
          categories,
          subCategories,
          categoryOptions: [
            { label: "请选择一级分类", value: "" },
            ...categories.map((item) => ({ label: item.name || item.id, value: item.id || item.categoryId || "" }))
          ],
          subCategoryOptions: [
            { label: "请选择二级分类", value: "" },
            ...subCategories.map((item) => ({ label: item.name || item.id, value: item.id || item.subCategoryId || "" }))
          ],
          rows,
          canAdd: Boolean(config.canAdd({ isAdmin, selectedWarehouseIds }))
        },
        () => this.refreshDisplayRows()
      );
    } catch (err) {
      this.setData({ error: err?.message || "加载数据失败" });
      if (String(err?.code || "") === "ADMIN_UNAUTHENTICATED") {
        clearAdminSession();
        wx.redirectTo({ url: "/pages/login/index" });
      }
    } finally {
      this.setData({ loading: false });
    }
  },

  shouldLoadCategories() {
    return ["catalog", "productDetails"].includes(this.data.tableKey);
  },

  async decorateRow(row, index, stores, categories, subCategories) {
    const storeId = String(row.storeId || row.warehouseId || "");
    const store = stores.find((item) => item.id === storeId);
    const rowId = String(row[TABLES[this.data.tableKey]?.idKey] || row.skuId || row.id || row.reverseOrderId || "");
    const rowKey = storeId ? `${storeId}::${rowId}` : rowId;
    const base = {
      ...row,
      rowId,
      rowKey,
      originalIndex: index,
      storeId,
      warehouseId: storeId,
      storeName: row.storeName || store?.name || storeId
    };

    if (this.data.tableKey === "warehouses") {
      const storeRow = normalizeStore(base);
      return {
        ...storeRow,
        rowKey: storeRow.id,
        originalIndex: index,
        statusText: storeRow.status === "OFF" ? "关店" : "开店",
        searchText: rowText([storeRow.id, storeRow.name, storeRow.storeAddress, storeRow.status, storeRow.serviceRadiusKm])
      };
    }

    if (this.data.tableKey === "catalog") {
      const payload = productPayload(base);
      const primaryCategoryId = categoryIdOf(base);
      const secondaryCategoryId = subCategoryIdOf(base);
      const homeImage = payload.homeImage || payload.mainImage || (Array.isArray(payload.images) ? payload.images[0] : "");
      return {
        ...base,
        name: payload.name || base.name || payload.shortTitle || base.skuId,
        merchantCode: payload.merchantCode || base.merchantCode || "",
        homeImage,
        cachedHomeImage: homeImage ? await cacheImageUrl(homeImage) : "",
        salePrice: payload.salePrice ?? base.salePrice ?? base.price ?? 0,
        originalPrice: payload.originalPrice ?? base.originalPrice ?? payload.salePrice ?? base.salePrice ?? 0,
        stock: base.stock ?? base.availableStock ?? 0,
        status: base.status || "ON",
        associated: Boolean(base.associated),
        primaryCategoryId,
        secondaryCategoryId,
        primaryCategoryIndex: this.categoryIndex(primaryCategoryId, categories),
        secondaryCategoryIndex: this.subCategoryIndex(secondaryCategoryId, subCategories),
        primaryCategoryName: this.categoryName(primaryCategoryId, categories),
        secondaryCategoryName: this.subCategoryName(secondaryCategoryId, subCategories),
        statusKey: catalogStatusKey(base),
        statusText: catalogStatusLabel(base),
        availableHint: this.catalogAvailableHint(base),
        searchText: rowText([
          base.skuId,
          payload.name,
          payload.shortTitle,
          payload.merchantCode,
          catalogStatusLabel(base),
          this.categoryName(primaryCategoryId, categories),
          this.subCategoryName(secondaryCategoryId, subCategories),
          base.storeName
        ])
      };
    }

    if (this.data.tableKey === "productDetails") {
      const payload = productPayload(base);
      const primaryCategoryId = categoryIdOf(base);
      const secondaryCategoryId = subCategoryIdOf(base);
      const homeImage = payload.homeImage || payload.mainImage || (Array.isArray(payload.images) ? payload.images[0] : "");
      const totalStock = Number(payload.totalStock ?? base.totalStock ?? 0);
      const allocatedStock = Number(base.allocatedStock ?? base.inventorySummary?.allocatedStock ?? 0);
      const linkedStoreCount = Number(base.inventorySummary?.storeCount ?? base.inventorySummary?.stores?.length ?? 0);
      return {
        ...base,
        skuId: base.skuId || payload.skuId || base.rowId,
        name: payload.name || payload.shortTitle || base.skuId,
        merchantCode: payload.merchantCode || "",
        homeImage,
        cachedHomeImage: homeImage ? await cacheImageUrl(homeImage) : "",
        salePrice: payload.salePrice ?? payload.price ?? 0,
        originalPrice: payload.originalPrice ?? payload.salePrice ?? 0,
        status: base.status || payload.status || "ON",
        totalStock,
        allocatedStock,
        availableToAllocateStock:
          base.availableToAllocateStock ??
          base.inventorySummary?.availableToAllocateStock ??
          Math.max(0, totalStock - allocatedStock),
        linkedStoreCount,
        unlinkedStoreCount: Math.max(0, stores.length - linkedStoreCount),
        salesCount: base.salesCount ?? 0,
        primaryCategoryId,
        secondaryCategoryId,
        primaryCategoryIndex: this.categoryIndex(primaryCategoryId, categories),
        secondaryCategoryIndex: this.subCategoryIndex(secondaryCategoryId, subCategories),
        primaryCategoryName: this.categoryName(primaryCategoryId, categories),
        secondaryCategoryName: this.subCategoryName(secondaryCategoryId, subCategories),
        statusKey: productStatusKey(base),
        statusText: productStatusLabel(base),
        selected: this.data.selectedProductIds.includes(String(rowId)),
        searchText: rowText([
          base.skuId,
          payload.name,
          payload.shortTitle,
          payload.merchantCode,
          productStatusLabel(base),
          this.categoryName(primaryCategoryId, categories),
          this.subCategoryName(secondaryCategoryId, subCategories)
        ])
      };
    }

    if (this.data.tableKey === "orders") {
      const items = base.items || [];
      return {
        ...base,
        statusText: orderStageLabel(base),
        quantityText: orderQuantity(base),
        skuCount: orderSkuCount(base),
        paidAmountText: money(base.paidAmount ?? base.payableAmount ?? base.summary?.paidAmount ?? 0),
        estimatedIncomeText: money(orderEstimatedIncome(base)),
        createdAtText: formatTime(base.createdAt),
        expectedDeliveryText: base.expectedDeliveryText || base.estimatedDeliveryText || formatTime(base.expectedDeliveryAt),
        itemSummary: items
          .slice(0, 3)
          .map((item) => `${item.name || item.skuId} x${item.quantity || item.qty || 1}`)
          .join("；"),
        searchText: rowText([
          base.orderId,
          base.status,
          base.dispatchStatus,
          base.deliveryStatus,
          base.storeName,
          base.address,
          base.receiverName,
          base.receiverPhone,
          ...items.flatMap((item) => [item.name, item.skuId, item.merchantCode])
        ])
      };
    }

    if (this.data.tableKey === "aftersales") {
      return {
        ...base,
        typeText: typeText(base.type),
        createdAtText: formatTime(base.createdAt),
        updatedAtText: formatTime(base.updatedAt),
        itemsText: (base.items || []).map((item) => `${item.name || item.skuId} x${item.quantity || item.qty || 1}`).join("；"),
        searchText: rowText([base.afterSaleId, base.orderId, typeText(base.type), base.status, base.reason])
      };
    }

    if (this.data.tableKey === "reverseOrders") {
      return {
        ...base,
        typeText: typeText(base.type),
        createdAtText: formatTime(base.createdAt),
        expectedDeliveryText: formatTime(base.expectedDeliveryAt),
        refundAmountText: money(base.refundAmount ?? base.summary?.refundAmount ?? 0),
        itemsText: (base.items || []).map((item) => `${item.name || item.skuId} x${item.quantity || item.qty || 1}`).join("；"),
        searchText: rowText([base.reverseOrderId, base.afterSaleId, base.orderId, typeText(base.type), base.status, base.storeName])
      };
    }

    const title = base.name || base.title || base.displayName || base.username || base.rowId;
    return {
      ...base,
      title,
      sub: base.id || base.accountId || base.skuId || "",
      meta: base.status || "",
      searchText: rowText(Object.values(base).slice(0, 10))
    };
  },

  categoryName(id, categories = this.data.categories) {
    const found = categories.find((item) => String(item.id || item.categoryId || "") === String(id || ""));
    return found?.name || id || "-";
  },

  categoryIndex(id, categories = this.data.categories) {
    const index = categories.findIndex((item) => String(item.id || item.categoryId || "") === String(id || ""));
    return index >= 0 ? index + 1 : 0;
  },

  subCategoryName(id, subCategories = this.data.subCategories) {
    const found = subCategories.find((item) => String(item.id || item.subCategoryId || "") === String(id || ""));
    return found?.name || id || "-";
  },

  subCategoryIndex(id, subCategories = this.data.subCategories) {
    const index = subCategories.findIndex((item) => String(item.id || item.subCategoryId || "") === String(id || ""));
    return index >= 0 ? index + 1 : 0;
  },

  catalogAvailableHint(item = {}) {
    if (item.availableToAllocateStock !== undefined && item.availableToAllocateStock !== null) {
      return Math.max(0, Number(item.availableToAllocateStock || 0));
    }
    const total = Number(item.totalStock || 0);
    const allocated = Number(item.allocatedStock || 0);
    return Math.max(0, total - allocated);
  },

  refreshDisplayRows() {
    const keyword = String(this.data.searchKeyword || "").trim().toLowerCase();
    let displayRows = [...this.data.rows];
    if (keyword) {
      displayRows = displayRows.filter((row) => String(row.searchText || "").includes(keyword));
    }
    if (this.data.tableKey === "productDetails" && this.data.productFilter !== "ALL") {
      displayRows = displayRows.filter((row) => productStatusKey(row) === this.data.productFilter);
    }
    if (this.data.tableKey === "catalog" && this.data.catalogFilter !== "ALL") {
      displayRows = displayRows.filter((row) => catalogStatusKey(row) === this.data.catalogFilter);
    }
    if (this.data.tableKey === "orders" && this.data.orderFilter !== "ALL") {
      displayRows = displayRows.filter((row) => orderStageKey(row) === this.data.orderFilter);
    }
    if (this.data.tableKey === "aftersales" && this.data.aftersaleFilter !== "ALL") {
      displayRows = displayRows.filter((row) => String(row.status || "").toUpperCase() === this.data.aftersaleFilter);
    }
    if (this.data.tableKey === "reverseOrders" && this.data.reverseFilter !== "ALL") {
      displayRows = displayRows.filter((row) => String(row.status || "").toUpperCase() === this.data.reverseFilter);
    }
    const selected = new Set(this.data.selectedProductIds);
    const rows = this.data.rows.map((row) => ({
      ...row,
      selected: selected.has(String(row.rowId))
    }));
    const visibleProductIds = displayRows
      .filter((row) => this.data.tableKey === "productDetails")
      .map((row) => String(row.rowId));
    this.setData({
      rows,
      displayRows: displayRows.map((row) => ({ ...row, selected: selected.has(String(row.rowId)) })),
      productTabs: buildCounts(rows, PRODUCT_FILTERS, productStatusKey),
      catalogTabs: buildCounts(rows, CATALOG_FILTERS, catalogStatusKey),
      orderTabs: buildCounts(rows, ORDER_FILTERS, orderStageKey),
      aftersaleTabs: buildCounts(rows, AFTERSALE_FILTERS, (row) => String(row.status || "").toUpperCase()),
      reverseTabs: buildCounts(rows, REVERSE_FILTERS, (row) => String(row.status || "").toUpperCase()),
      selectedProductCount: selected.size,
      allVisibleProductsChecked:
        visibleProductIds.length > 0 && visibleProductIds.every((id) => selected.has(id))
    });
  },

  onInputSearch(event) {
    this.setData({ searchKeyword: event.detail.value || "" }, () => this.refreshDisplayRows());
  },

  onTapAdd() {
    wx.navigateTo({ url: `/pages/table-detail/index?table=${this.data.tableKey}&mode=create` });
  },

  onTapRow(event) {
    const id = String(event.currentTarget.dataset.id || "");
    const warehouseId = String(event.currentTarget.dataset.warehouseId || "");
    wx.navigateTo({
      url: `/pages/table-detail/index?table=${this.data.tableKey}&id=${encodeURIComponent(
        id
      )}&warehouseId=${encodeURIComponent(warehouseId)}`
    });
  },

  onChangeWarehouse(event) {
    this.setData({ selectedWarehouseIds: uniq(event.detail.value || []) }, () => this.refreshRows());
  },

  onTapSelectAllWarehouses() {
    this.setData(
      { selectedWarehouseIds: this.data.warehouses.map((store) => store.id).filter(Boolean) },
      () => this.refreshRows()
    );
  },

  onTapClearWarehouses() {
    this.setData({ selectedWarehouseIds: [] }, () => this.refreshRows());
  },

  onTapFilter(event) {
    const type = String(event.currentTarget.dataset.type || "");
    const key = String(event.currentTarget.dataset.key || "ALL");
    const field = `${type}Filter`;
    this.setData({ [field]: key }, () => this.refreshDisplayRows());
  },

  updateRow(rowKey, patch) {
    const rows = this.data.rows.map((row) => (String(row.rowKey) === String(rowKey) ? { ...row, ...patch } : row));
    this.setData({ rows }, () => this.refreshDisplayRows());
  },

  onInlineInput(event) {
    const rowKey = String(event.currentTarget.dataset.rowKey || "");
    const field = String(event.currentTarget.dataset.field || "");
    this.updateRow(rowKey, { [field]: event.detail.value });
  },

  onInlineStatusChange(event) {
    const rowKey = String(event.currentTarget.dataset.rowKey || "");
    const field = String(event.currentTarget.dataset.field || "status");
    const value = STATUS_OPTIONS[Number(event.detail.value || 0)]?.value || "ON";
    this.updateRow(rowKey, { [field]: value, statusText: value === "OFF" ? "已下架" : "售卖中" });
  },

  onInlinePrimaryCategoryChange(event) {
    const rowKey = String(event.currentTarget.dataset.rowKey || "");
    const option = this.data.categoryOptions[Number(event.detail.value || 0)] || this.data.categoryOptions[0];
    this.updateRow(rowKey, {
      primaryCategoryId: option.value,
      secondaryCategoryId: "",
      primaryCategoryIndex: Number(event.detail.value || 0),
      secondaryCategoryIndex: 0,
      primaryCategoryName: option.label,
      secondaryCategoryName: "-"
    });
  },

  onInlineSecondaryCategoryChange(event) {
    const rowKey = String(event.currentTarget.dataset.rowKey || "");
    const option = this.data.subCategoryOptions[Number(event.detail.value || 0)] || this.data.subCategoryOptions[0];
    this.updateRow(rowKey, {
      secondaryCategoryId: option.value,
      secondaryCategoryIndex: Number(event.detail.value || 0),
      secondaryCategoryName: option.label
    });
  },

  async onTapStoreSave(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    const radius = Number(row.serviceRadiusKm);
    if (!row.name) return this.toast("店铺名称不能为空");
    if (!Number.isFinite(radius) || radius <= 0) return this.toast("配送半径必须大于 0");
    await this.withLoading(async () => {
      await upsertAdminWarehouse({
        ...row,
        id: row.id,
        warehouseId: row.id,
        storeId: row.id,
        name: row.name,
        storeName: row.name,
        storeAddress: row.storeAddress,
        status: row.status || "ON",
        serviceRadiusKm: row.serviceRadiusKm
      });
      await this.refreshRows();
      this.toast("保存成功", "success");
    });
  },

  onTapStoreEdit(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    wx.navigateTo({ url: `/pages/table-detail/index?table=warehouses&id=${encodeURIComponent(row.id)}` });
  },

  async onTapCatalogSave(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    const err = validateInteger(row.stock, "店铺库存");
    if (err) return this.toast(err);
    await this.withLoading(async () => {
      await upsertAdminCatalogItem({
        skuId: row.skuId || row.rowId,
        storeId: row.storeId,
        warehouseId: row.storeId,
        stock: Number(row.stock),
        status: row.status || "ON"
      });
      await this.refreshRows();
      this.toast("保存成功", "success");
    });
  },

  async onTapCatalogUnlink(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    const ok = await this.confirm(`取消关联 ${row.name || row.skuId}？`);
    if (!ok) return;
    await this.withLoading(async () => {
      await deleteAdminCatalogItem({ skuId: row.skuId || row.rowId, storeId: row.storeId, warehouseId: row.storeId });
      await this.refreshRows();
      this.toast("已取消关联", "success");
    });
  },

  async onTapProductSave(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    const err = this.validateProductRow(row);
    if (err) return this.toast(err);
    await this.saveProductRows([row]);
  },

  async onTapProductToggle(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    await this.saveProductRows([{ ...row, status: String(row.status || "ON") === "ON" ? "OFF" : "ON" }]);
  },

  async onTapProductDelete(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    const ok = await this.confirm(`确认删除商品 ${row.skuId || ""}？`);
    if (!ok) return;
    await this.withLoading(async () => {
      await deleteAdminProductDetail({ skuId: row.skuId || row.rowId });
      await this.refreshRows();
      this.toast("删除成功", "success");
    });
  },

  onTapProductEdit(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    if (!row) return;
    wx.navigateTo({ url: `/pages/table-detail/index?table=productDetails&id=${encodeURIComponent(row.skuId || row.rowId)}` });
  },

  validateProductRow(row = {}) {
    const price = Number(row.salePrice);
    const stock = Number(row.totalStock);
    if (!String(row.skuId || "").trim()) return "商品ID不能为空";
    if (!Number.isFinite(price) || price < 0) return "到手价必须是大于等于 0 的数字";
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return "商品总库存必须是大于等于 0 的整数";
    return "";
  },

  async saveProductRows(rows = []) {
    await this.withLoading(async () => {
      for (const row of rows) {
        const payload = productPayload(row);
        await upsertAdminProductDetail({
          ...payload,
          skuId: row.skuId || payload.skuId || row.rowId,
          name: row.name || payload.name,
          merchantCode: row.merchantCode || payload.merchantCode,
          primaryCategoryId: row.primaryCategoryId || "",
          secondaryCategoryId: row.secondaryCategoryId || "",
          salePrice: row.salePrice,
          originalPrice: row.originalPrice ?? payload.originalPrice ?? row.salePrice,
          totalStock: row.totalStock,
          status: row.status || payload.status || "ON"
        });
      }
      this.setData({ selectedProductIds: [] });
      await this.refreshRows();
      this.toast("保存成功", "success");
    });
  },

  onChangeProductCheck(event) {
    this.setData({ selectedProductIds: uniq(event.detail.value || []) }, () => this.refreshDisplayRows());
  },

  onChangeProductSelectAll(event) {
    const visibleIds = this.data.displayRows.map((row) => String(row.rowId));
    const current = new Set(this.data.selectedProductIds);
    if (event.detail.value.length > 0) {
      visibleIds.forEach((id) => current.add(id));
    } else {
      visibleIds.forEach((id) => current.delete(id));
    }
    this.setData({ selectedProductIds: Array.from(current) }, () => this.refreshDisplayRows());
  },

  onInputBulk(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value });
  },

  onChangeBulkPrimary(event) {
    this.setData({ bulkPrimaryIndex: Number(event.detail.value || 0), bulkSecondaryIndex: 0 });
  },

  onChangeBulkSecondary(event) {
    this.setData({ bulkSecondaryIndex: Number(event.detail.value || 0) });
  },

  async onTapProductBulk(event) {
    const action = String(event.currentTarget.dataset.action || "");
    const selected = new Set(this.data.selectedProductIds);
    let rows = this.data.rows.filter((row) => selected.has(String(row.rowId)));
    if (!rows.length) return this.toast("请先勾选商品");
    if (action === "price") {
      const price = Number(this.data.bulkPriceInput);
      if (!Number.isFinite(price) || price < 0) return this.toast("请输入合法到手价");
      rows = rows.map((row) => ({ ...row, salePrice: price }));
    }
    if (action === "stock") {
      const stock = Number(this.data.bulkStockInput);
      if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return this.toast("请输入合法库存");
      rows = rows.map((row) => ({ ...row, totalStock: stock }));
    }
    if (action === "on") rows = rows.map((row) => ({ ...row, status: "ON" }));
    if (action === "off") rows = rows.map((row) => ({ ...row, status: "OFF" }));
    if (action === "category") {
      const primary = this.data.categoryOptions[this.data.bulkPrimaryIndex]?.value || "";
      const secondary = this.data.subCategoryOptions[this.data.bulkSecondaryIndex]?.value || "";
      if (!primary) return this.toast("请选择一级分类");
      rows = rows.map((row) => ({ ...row, primaryCategoryId: primary, secondaryCategoryId: secondary }));
    }
    await this.saveProductRows(rows);
  },

  openProductStoreModal(row, mode) {
    const payload = productPayload(row);
    const linkedStores = row.inventorySummary?.stores || [];
    const linkedIds = new Set(linkedStores.map((store) => String(store.storeId)));
    const rows =
      mode === "linked"
        ? linkedStores.map((store) => ({
            ...store,
            storeId: store.storeId,
            storeName: store.storeName || store.storeId,
            stock: store.stock ?? 0,
            selected: false
          }))
        : this.data.stores
            .filter((store) => !linkedIds.has(String(store.id)))
            .map((store) => ({ storeId: store.id, storeName: store.name || store.id, stock: "", selected: false }));
    this.setData({
      productStoreModal: {
        visible: true,
        mode,
        rowId: row.rowId,
        title: mode === "linked" ? "已关联店铺" : "未关联店铺",
        subtitle: `${payload.name || row.name || row.skuId} · ${row.skuId}`,
        rows,
        selectedIds: [],
        selectedCount: 0
      },
      modalBulkStockInput: ""
    });
  },

  onTapProductStoreModal(event) {
    const row = this.findRow(event.currentTarget.dataset.rowKey);
    const mode = String(event.currentTarget.dataset.mode || "linked");
    if (row) this.openProductStoreModal(row, mode);
  },

  onTapCloseProductStoreModal() {
    this.setData({
      productStoreModal: {
        visible: false,
        mode: "linked",
        rowId: "",
        title: "",
        subtitle: "",
        rows: [],
        selectedIds: [],
        selectedCount: 0
      }
    });
  },

  onInputModalStock(event) {
    const storeId = String(event.currentTarget.dataset.storeId || "");
    const rows = this.data.productStoreModal.rows.map((row) =>
      String(row.storeId) === storeId ? { ...row, stock: event.detail.value } : row
    );
    this.setData({ "productStoreModal.rows": rows });
  },

  onChangeModalCheck(event) {
    const selectedIds = uniq(event.detail.value || []);
    const selected = new Set(selectedIds);
    const rows = this.data.productStoreModal.rows.map((row) => ({
      ...row,
      selected: selected.has(String(row.storeId))
    }));
    this.setData({
      "productStoreModal.rows": rows,
      "productStoreModal.selectedIds": selectedIds,
      "productStoreModal.selectedCount": selectedIds.length
    });
  },

  async onTapModalSave(event) {
    const storeId = String(event.currentTarget.dataset.storeId || "");
    const modalRow = this.data.productStoreModal.rows.find((row) => String(row.storeId) === storeId);
    if (!modalRow) return;
    await this.saveProductStoreInventory(storeId, modalRow.stock);
  },

  async onTapModalUnlink(event) {
    const storeId = String(event.currentTarget.dataset.storeId || "");
    const ok = await this.confirm("确认取消该店铺关联？");
    if (!ok) return;
    await this.unlinkProductStoreInventory(storeId);
  },

  async onTapModalClearStock() {
    const rows = this.data.productStoreModal.rows;
    if (!rows.length) return;
    const ok = await this.confirm("确认将该商品所有已关联店铺库存清零？");
    if (!ok) return;
    await this.withLoading(async () => {
      for (const row of rows) await this.saveProductStoreInventory(row.storeId, 0, false);
      await this.refreshRows();
      this.onTapCloseProductStoreModal();
      this.toast("已清空库存", "success");
    });
  },

  async onTapModalBulkUnlink() {
    const ids = this.data.productStoreModal.selectedIds;
    if (!ids.length) return this.toast("请先勾选店铺");
    const ok = await this.confirm(`确认取消关联 ${ids.length} 个店铺？`);
    if (!ok) return;
    await this.withLoading(async () => {
      for (const id of ids) await this.unlinkProductStoreInventory(id, false);
      await this.refreshRows();
      this.onTapCloseProductStoreModal();
      this.toast("批量取消成功", "success");
    });
  },

  async onTapModalBulkLink() {
    const ids = this.data.productStoreModal.selectedIds;
    if (!ids.length) return this.toast("请先勾选店铺");
    const stock = Number(this.data.modalBulkStockInput);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return this.toast("请输入批量关联库存");
    await this.withLoading(async () => {
      for (const id of ids) await this.saveProductStoreInventory(id, stock, false);
      await this.refreshRows();
      this.onTapCloseProductStoreModal();
      this.toast("批量关联成功", "success");
    });
  },

  async saveProductStoreInventory(storeId, stock, refresh = true) {
    const product = this.findRow(this.data.productStoreModal.rowId);
    const skuId = product?.skuId || product?.rowId;
    const err = validateInteger(stock, "店铺库存");
    if (err) throw new Error(err);
    if (!skuId || !storeId) throw new Error("商品或店铺缺失");
    await upsertAdminCatalogItem({ skuId, storeId, warehouseId: storeId, stock: Number(stock), status: "ON" });
    if (refresh) {
      await this.refreshRows();
      this.onTapCloseProductStoreModal();
      this.toast("保存成功", "success");
    }
  },

  async unlinkProductStoreInventory(storeId, refresh = true) {
    const product = this.findRow(this.data.productStoreModal.rowId);
    const skuId = product?.skuId || product?.rowId;
    if (!skuId || !storeId) throw new Error("商品或店铺缺失");
    await deleteAdminCatalogItem({ skuId, storeId, warehouseId: storeId });
    if (refresh) {
      await this.refreshRows();
      this.onTapCloseProductStoreModal();
      this.toast("取消关联成功", "success");
    }
  },

  findRow(rowKey) {
    return this.data.rows.find((row) => String(row.rowKey) === String(rowKey) || String(row.rowId) === String(rowKey));
  },

  toast(title, icon = "none") {
    wx.showToast({ title, icon });
  },

  confirm(content) {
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
  },

  async withLoading(task) {
    this.setData({ loading: true, error: "" });
    try {
      await task();
    } catch (err) {
      this.setData({ error: err?.message || "操作失败" });
      this.toast(err?.message || "操作失败");
    } finally {
      this.setData({ loading: false });
    }
  }
});
