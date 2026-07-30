import {
  clearSession,
  getAdminMe,
  getBaseUrl,
  getSession,
  loginAdmin,
  setBaseUrl,
  uploadImage
} from "./api.js";
import {
  TABLES,
  TABLE_LIST,
  splitLines
} from "./tables.js";
import * as api from "./api.js";

const state = {
  route: { page: "home" },
  account: null,
  stores: [],
  categories: [],
  subCategories: [],
  categoryProductTree: [],
  allProducts: [],
  storeId: "",
  rows: [],
  form: {},
  productFilter: "ALL",
  catalogFilter: "ALL",
  categoryManagerSelection: { level: "primary", id: "" },
  categoryManagerExpandedIds: new Set(),
  orderFilter: "ALL",
  orderStoreId: "",
  selectedProductIds: new Set(),
  productStoreModalSku: "",
  productStoreModalMode: "linked",
  selectedProductStoreIds: new Set(),
  selectedZoneAddSkuIds: new Set(),
  selectedZoneSkuIds: new Set(),
  supportConversations: [],
  supportMessages: [],
  supportActiveId: "",
  supportStatus: "ALL",
  supportKeyword: "",
  supportReply: "",
  error: "",
  loading: false
};

const app = document.querySelector("#app");
const storeMapState = {
  map: null,
  marker: null,
  markerLayer: null,
  circleLayer: null,
  sdkPromise: null,
  searchTimer: null
};
let supportPollTimer = null;
let countdownTimer = null;

function h(strings, ...values) {
  return strings.reduce((acc, item, index) => `${acc}${item}${values[index] ?? ""}`, "");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getTable() {
  return TABLES[state.route.table] || TABLES.stores;
}

function isTableReadonly(table = getTable()) {
  if (table.readonly) return true;
  if (table.key === "productDetails" && state.account?.role !== "admin") {
    return true;
  }
  return false;
}

function isZoneTable(table = getTable()) {
  return table.key === "activityZones" || table.key === "productZones";
}

function canSee(table) {
  return !(table.adminOnly && state.account?.role !== "admin");
}

function getVisibleTables() {
  return TABLE_LIST.filter(canSee);
}

const ALL_STORE_SIDEBAR_SECTIONS = [
  {
    label: "商品管理",
    icon: "bag",
    items: [
      { label: "总部商品库", table: "productDetails" },
      { label: "管理门店商品", table: "catalog" },
      { label: "门店自建商品" },
      { label: "商品管家", table: "productZones" },
      { label: "管理门店分类", table: "categories", wide: true }
    ]
  },
  {
    label: "顾客管理",
    icon: "user",
    items: [
      { label: "顾客评价", route: "/reviews" },
      { label: "粉丝群管理" },
      { label: "消息权益中心", wide: true }
    ]
  },
  {
    label: "订单管理",
    icon: "order",
    items: [
      { label: "今日待办", table: "orders" },
      { label: "预订单", route: "/orders/reservations" },
      { label: "全部订单", route: "/orders/all" }
    ]
  },
  {
    label: "财务管理",
    icon: "wallet",
    items: [
      { label: "账单对账", table: "profitSharing" },
      { label: "财务统计" },
      { label: "账户管理", table: "accounts", adminOnly: true },
      { label: "订单查询", table: "paymentOrders" },
      { label: "下载专区" },
      { label: "订单开票", badge: "new" },
      { label: "涉税信息" }
    ]
  },
  {
    label: "经营指导",
    icon: "chart",
    items: [
      { label: "商家等级" },
      { label: "营业分析" },
      { label: "商品分析", table: "productDetails" },
      { label: "顾客分析" },
      { label: "评价分析" }
    ]
  },
  { label: "安心闪购", icon: "shield", route: "" },
  {
    label: "门店管理",
    icon: "store",
    items: [
      { label: "门店信息", table: "stores" },
      { label: "系统设置", table: "accounts", adminOnly: true }
    ]
  },
  {
    label: "商家保险",
    icon: "safe",
    items: [
      { label: "准时宝" },
      { label: "放心买" }
    ]
  }
];

const SINGLE_STORE_SIDEBAR_SECTIONS = [
  {
    label: "商品管理",
    icon: "bag",
    items: [
      { label: "商品列表", table: "catalog" },
      { label: "商品管家", table: "productZones" }
    ]
  },
  {
    label: "顾客管理",
    icon: "user",
    items: [
      { label: "顾客评价", route: "/reviews" },
      { label: "粉丝群管理" },
      { label: "消息权益中心", wide: true }
    ]
  },
  {
    label: "订单管理",
    icon: "order",
    items: [
      { label: "今日待办", table: "orders" },
      { label: "预订单", route: "/orders/reservations" },
      { label: "全部订单", route: "/orders/all" }
    ]
  },
  {
    label: "财务管理",
    icon: "wallet",
    items: [
      { label: "账单对账", table: "profitSharing" },
      { label: "财务统计" },
      { label: "账户管理", table: "accounts", adminOnly: true },
      { label: "订单查询", table: "paymentOrders" },
      { label: "下载专区" },
      { label: "订单开票", badge: "new" },
      { label: "涉税信息" }
    ]
  },
  {
    label: "经营指导",
    icon: "chart",
    items: [
      { label: "商家等级" },
      { label: "营业分析" },
      { label: "商品分析", table: "catalog" },
      { label: "顾客分析" },
      { label: "评价分析" }
    ]
  },
  { label: "安心闪购", icon: "shield", route: "" },
  {
    label: "门店管理",
    icon: "store",
    items: [
      { label: "门店信息", table: "stores" },
      { label: "系统设置", table: "accounts", adminOnly: true }
    ]
  },
  {
    label: "商家保险",
    icon: "safe",
    items: [
      { label: "准时宝" },
      { label: "放心买" }
    ]
  }
];

function isSingleStoreView() {
  return Boolean(state.storeId);
}

function sidebarSections() {
  return isSingleStoreView() ? SINGLE_STORE_SIDEBAR_SECTIONS : ALL_STORE_SIDEBAR_SECTIONS;
}

function sidebarIcon(name) {
  const paths = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
    bag: '<path d="M6 8h12l-1 13H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    user: '<circle cx="12" cy="8" r="3"/><path d="M5 21a7 7 0 0 1 14 0"/>',
    order: '<path d="M6 3h12v18H6z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>',
    wallet: '<path d="M4 7h16v12H4z"/><path d="M16 11h4v4h-4z"/><path d="M4 7l3-3h10l3 3"/>',
    chart: '<path d="M4 19V5h16v14z"/><path d="M8 16v-5"/><path d="M12 16V8"/><path d="M16 16v-3"/>',
    shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-5"/>',
    store: '<path d="M4 10h16l-1-5H5l-1 5Z"/><path d="M6 10v10h12V10"/><path d="M9 20v-6h6v6"/>',
    safe: '<path d="M6 4h12v16H6z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M12 16h.01"/>'
  };
  return `<svg class="side-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.home}</svg>`;
}

function isSidebarItemActive(item) {
  if (item.route === "/" && state.route.page === "home") return true;
  if (item.route === "/support" && state.route.page === "support") return true;
  if (item.route === "/reviews" && state.route.page === "reviews") return true;
  if (item.route === "/orders/all" && state.route.page === "ordersAll") return true;
  if (item.route === "/orders/reservations" && state.route.page === "ordersReservations") return true;
  return Boolean(item.table && state.route.table === item.table && ["table", "edit", "create"].includes(state.route.page));
}

function renderSidebarItem(item, className = "side-subitem") {
  const table = item.table ? TABLES[item.table] : null;
  const hiddenByRole = item.adminOnly && state.account?.role !== "admin";
  if (hiddenByRole) return "";
  const route = item.route || (table ? `/table/${item.table}` : "");
  const disabled = !route;
  return h`
    <button
      class="${className} ${item.wide ? "wide" : ""} ${isSidebarItemActive(item) ? "active" : ""} ${disabled ? "disabled" : ""}"
      ${disabled ? 'data-disabled-nav="true"' : `data-nav="#${route}"`}
      title="${disabled ? "功能待接入" : escapeHtml(item.label)}"
    >
      ${className.includes("side-main-link") ? sidebarIcon(item.icon || "home") : ""}
      <span>${escapeHtml(item.label)}</span>
      ${item.badge ? `<span class="side-badge">${escapeHtml(item.badge)}</span>` : ""}
    </button>
  `;
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean);
  if (!parts.length) return { page: "home" };
  if (parts[0] === "support") return { page: "support", id: decodeURIComponent(parts[1] || "") };
  if (parts[0] === "reviews") return { page: "reviews" };
  if (parts[0] === "orders" && parts[1] === "all") return { page: "ordersAll" };
  if (parts[0] === "orders" && parts[1] === "reservations") return { page: "ordersReservations" };
  if (parts[0] === "table") return { page: "table", table: parts[1] || "stores" };
  if (parts[0] === "edit") return { page: "edit", table: parts[1] || "stores", id: decodeURIComponent(parts[2] || "") };
  if (parts[0] === "create") return { page: "create", table: parts[1] || "stores" };
  return { page: "home" };
}

function navigate(path) {
  location.hash = path;
}

function setError(error) {
  state.error = "功能待接入";
  render();
}

async function withLoading(task) {
  state.loading = true;
  state.error = "";
  render();
  try {
    return await task();
  } catch (err) {
    setError(err);
    throw err;
  } finally {
    state.loading = false;
    render();
  }
}

async function bootstrap() {
  state.route = parseHash();
  if (!getSession()) {
    renderLogin();
    return;
  }
  try {
    const me = await getAdminMe();
    state.account = me.account;
  } catch (err) {
    clearSession();
    renderLogin();
    return;
  }
  try {
    await loadStores();
    await loadRouteData();
  } catch (err) {
    state.error = err.message || "\u9875\u9762\u6570\u636e\u52a0\u8f7d\u5931\u8d25";
    state.route = { page: "home" };
    history.replaceState(null, "", "#/");
  }
  render();
}

async function loadStores() {
  const res = await api.listStores();
  state.stores = res.warehouses || [];
  if (!state.storeId || !state.stores.some((item) => item.id === state.storeId)) {
    state.storeId = state.stores[0]?.id || "";
  }
}

async function loadRouteData() {
  stopSupportPolling();
  if (state.route.page === "support") {
    await loadSupportData();
    startSupportPolling();
    return;
  }
  if (state.route.page === "table") {
    await loadRows();
  }
  if (state.route.page === "ordersAll" || state.route.page === "ordersReservations") {
    state.route.table = "orders";
    await loadRows();
  }
  if (state.route.page === "edit" || state.route.page === "create") {
    await loadForm();
  }
}

function applyCategoryProductsPayload(payload = {}) {
  const roots = payload.categories || [];
  const subCategories = roots.flatMap((category) => {
    const parentId = category.id || category.categoryId || "";
    return (category.children || category.subCategories || []).map((child) => ({
      ...child,
      primaryCategoryId: child.parentId || parentId,
      categoryId: child.parentId || parentId,
      subCategoryId: child.id || child.categoryId || child.subCategoryId || ""
    }));
  });
  state.categoryProductTree = roots;
  state.categories = roots.map((category) => ({
    ...category,
    parentId: "",
    categoryId: category.id || category.categoryId || "",
    id: category.id || category.categoryId || ""
  }));
  state.subCategories = subCategories;
  state.allProducts = payload.products || [];
}

async function refreshCategoryProductsCache() {
  const cached = api.getCachedCategoryProducts?.();
  if (cached?.payload) applyCategoryProductsPayload(cached.payload);
  const payload = await api.listCategoryProducts({ force: true });
  applyCategoryProductsPayload(payload);
}

async function loadRows() {
  const table = getTable();
  if (!canSee(table)) {
    state.rows = [];
    state.error = "当前账号无权查看该模块";
    return;
  }
  if (table.scoped && !state.storeId) {
    state.rows = [];
    return;
  }
  if (table.key === "categories" || table.key === "subCategories" || table.key === "productDetails" || table.key === "catalog") {
    await refreshCategoryProductsCache();
    if (table.key === "categories") {
      state.rows = state.categories.map((item) => {
        const summary = table.summary(item);
        return { ...item, rowId: String(item[table.idKey] || item.id || ""), ...summary };
      });
      return;
    }
    if (table.key === "subCategories") {
      state.rows = state.subCategories.map((item) => {
        const summary = table.summary(item);
        return { ...item, rowId: String(item[table.idKey] || item.id || ""), ...summary };
      });
      return;
    }
    if (table.key === "productDetails") {
      state.rows = state.allProducts.map((item) => {
        const summary = table.summary(item);
        return { ...item, rowId: String(item[table.idKey] || item.skuId || ""), ...summary };
      });
      return;
    }
  }
  const loadStoreId = table.key === "orders" ? state.orderStoreId : state.storeId;
  const rows = await table.load({ storeId: loadStoreId, account: state.account });
  state.rows = rows.map((item) => {
    const summary = table.summary(item);
    return { ...item, rowId: String(item[table.idKey] || ""), ...summary };
  });
}

async function loadSupportData(options = {}) {
  const res = await api.listSupportConversations({
    status: state.supportStatus,
    keyword: state.supportKeyword,
    limit: 200
  });
  state.supportConversations = res.conversations || [];
  const routeId = state.route.page === "support" ? state.route.id : "";
  if (routeId && routeId !== state.supportActiveId) {
    state.supportActiveId = routeId;
  }
  if (!state.supportActiveId || !state.supportConversations.some((item) => item.conversationId === state.supportActiveId)) {
    state.supportActiveId = state.supportConversations[0]?.conversationId || "";
  }
  if (state.supportActiveId) {
    const detail = await api.getSupportConversation(state.supportActiveId, 200);
    state.supportMessages = detail.messages || [];
    const fresh = detail.conversation;
    state.supportConversations = state.supportConversations.map((item) =>
      item.conversationId === state.supportActiveId ? { ...item, ...fresh } : item
    );
  } else {
    state.supportMessages = [];
  }
  if (!options.silent) {
    state.supportReply = "";
  }
}

function startSupportPolling() {
  stopSupportPolling();
  if (state.route.page !== "support") return;
  supportPollTimer = setInterval(async () => {
    try {
      await loadSupportData({ silent: true });
      render();
    } catch (_err) {
      stopSupportPolling();
    }
  }, 5000);
}

function stopSupportPolling() {
  if (supportPollTimer) {
    clearInterval(supportPollTimer);
    supportPollTimer = null;
  }
}

async function loadForm() {
  const table = getTable();
  if (table.key === "categories" || table.key === "subCategories" || table.key === "productDetails" || table.key === "catalog") {
    await refreshCategoryProductsCache();
  }
  if (state.route.page === "create") {
    state.form = { ...(table.empty || {}) };
    return;
  }
  if (table.key === "orders") {
    const res = await api.getOrder(state.route.id);
    state.form = res.order || {};
    return;
  }
  if (isZoneTable(table)) {
    const [productRes, zoneRows] = await Promise.all([
      api.listProductDetails({}),
      table.load({ storeId: state.storeId, account: state.account })
    ]);
    state.allProducts = productRes.details || [];
    const item = zoneRows.find((row) => String(row[table.idKey] || "") === state.route.id);
    state.form = item ? table.normalize(item) : { ...(table.empty || {}) };
    state.selectedZoneAddSkuIds.clear();
    state.selectedZoneSkuIds.clear();
    return;
  }
  const loadStoreId = table.key === "orders" ? state.orderStoreId : state.storeId;
  const rows = await table.load({ storeId: loadStoreId, account: state.account });
  const item = rows.find((row) => String(row[table.idKey] || "") === state.route.id);
  state.form = item ? table.normalize(item) : { ...(table.empty || {}) };
}

function renderLogin() {
  app.innerHTML = h`
    <main class="login-page">
      <section class="login-card">
        <h1>酒局后台管理</h1>
        <p>请输入后台服务地址和管理员账号，登录后维护门店、商品、订单、活动和售后数据。</p>
        <div class="form-row"><div class="form-label">后端服务地址</div><input id="login-base-url" class="input" value="${escapeHtml(getBaseUrl())}" /></div>
        <div class="form-row"><div class="form-label">账号</div><input id="login-username" class="input" value="admin" /></div>
        <div class="form-row"><div class="form-label">密码</div><input id="login-password" class="input" type="password" value="admin123456" /></div>
        <button id="login-submit" class="btn primary" style="width:100%;margin-top:8px;">登录</button>
        <div id="login-error" class="notice error hidden" style="margin-top:14px;"></div>
      </section>
    </main>`;
  document.querySelector("#login-submit").addEventListener("click", async () => {
    const errorEl = document.querySelector("#login-error");
    errorEl.classList.add("hidden");
    try {
      setBaseUrl(document.querySelector("#login-base-url").value);
      await loginAdmin({ username: document.querySelector("#login-username").value, password: document.querySelector("#login-password").value });
      state.error = "";
      state.route = { page: "home" };
      history.replaceState(null, "", "#/");
      await bootstrap();
    } catch (err) {
      errorEl.textContent = err.message || "登录失败";
      errorEl.classList.remove("hidden");
    }
  });
}

function render() {
  if (!getSession()) {
    renderLogin();
    return;
  }
  app.innerHTML = h`
    <div class="app-shell">
      ${renderSidebar()}
      <main class="main">
        ${renderTopbar()}
        ${state.error ? `<div class="notice error">${escapeHtml(state.error)}</div>` : ""}
        ${state.route.page === "home" ? renderHome() : ""}
        ${state.route.page === "support" ? renderSupportPage() : ""}
        ${state.route.page === "reviews" ? renderCustomerReviewsPage() : ""}
        ${state.route.page === "ordersAll" ? renderAllOrdersPage() : ""}
        ${state.route.page === "ordersReservations" ? renderReservationOrdersPage() : ""}
        ${state.route.page === "table" ? renderTablePage() : ""}
        ${state.route.page === "edit" || state.route.page === "create" ? renderEditPage() : ""}
        ${renderProductStoreModal()}
      </main>
    </div>
  `;
  bindCommonEvents();
  if (state.route.page === "support") bindSupportEvents();
  if (state.route.page === "ordersAll" || state.route.page === "ordersReservations") bindTableEvents();
  if (state.route.page === "table") bindTableEvents();
  if (state.route.page === "edit" || state.route.page === "create") bindEditEvents();
  initStoreMapPicker();
  updateDeliveryCountdowns();
}

function renderSidebar() {
  const sections = sidebarSections();
  return h`
    <aside class="sidebar ${isSingleStoreView() ? "single-store-sidebar" : "all-store-sidebar"}">
      <div class="side-scroll">
        <button class="side-main-link ${state.route.page === "home" ? "active" : ""}" data-nav="#/">${sidebarIcon("home")}<span>商家首页</span></button>
        ${sections.map((section) => h`<section class="side-group">${section.route !== undefined && !section.items?.length ? renderSidebarItem({ label: section.label, route: section.route, icon: section.icon }, "side-main-link") : h`<div class="side-group-head">${sidebarIcon(section.icon)}<span>${escapeHtml(section.label)}</span><span class="side-chevron">^</span></div><div class="side-subgrid">${(section.items || []).map((item) => renderSidebarItem(item)).join("")}</div>`}</section>`).join("")}
      </div>
      <div class="side-collapse">${sidebarIcon("store")}<span>向左收起</span></div>
    </aside>`;
}

function currentTopStoreName() {
  if (!state.storeId) return "全部门店";
  const store = state.stores.find((item) => String(item.id) === String(state.storeId));
  return store?.name || state.storeId;
}

function currentAccountName() {
  return state.account?.displayName || state.account?.username || "未命名账号";
}

function renderTopbar() {
  return h`
    <section class="topbar">
      <div class="brand-mark"><span class="brand-flash">*</span><strong>酒局闪购商家中心</strong></div>
      <div class="top-search"><span>Q</span><input placeholder="订单序号/订单号/手机号后4位/地址" /></div>
      <button class="voice-insight"><span class="insight-avatar">AI</span>用评价分析，读懂顾客心声<span>></span></button>
      <div class="top-actions">
        <select class="top-store-select" id="top-store-selector" title="切换门店视角"><option value="" ${state.storeId ? "" : "selected"}>全部门店</option>${state.stores.map((item) => `<option value="${escapeHtml(item.id)}" ${String(item.id) === String(state.storeId) ? "selected" : ""}>${escapeHtml(item.name || item.id)}</option>`).join("")}</select>
        <select class="top-account-select" title="当前登录账号"><option>${escapeHtml(currentAccountName())}</option></select>
        <button class="top-icon-btn" id="refresh-btn" title="刷新">R</button><button class="top-link-btn">平台消息</button><button class="top-link-btn">在线联系</button><button class="top-link-btn" id="logout-btn">退出</button>
      </div>
      ${state.loading ? `<span class="top-loading">加载中...</span>` : ""}
    </section>`;
}

function renderHome() {
  const tables = getVisibleTables();
  return h`
    <div class="grid stats-grid"><section class="card stat-card"><div class="stat-title">门店数量</div><div class="stat-value">${state.stores.length}</div></section><section class="card stat-card"><div class="stat-title">账号角色</div><div class="stat-value">${escapeHtml(state.account?.role || "-")}</div></section><section class="card stat-card"><div class="stat-title">可维护模块</div><div class="stat-value">${tables.length}</div></section><section class="card stat-card"><div class="stat-title">当前门店</div><div class="stat-value" style="font-size:20px;">${escapeHtml(currentTopStoreName() || "-")}</div></section></div>
    <div class="grid module-grid">${tables.map((table) => h`<section class="card module-card" data-nav="#/table/${table.key}"><div class="module-title">${escapeHtml(table.title)}</div><div class="module-desc">${escapeHtml(table.desc)}</div><div class="module-foot">进入维护 ></div></section>`).join("")}</div>`;
}

function renderCustomerReviewsPage() {
  return h`
    <div class="reviews-page"><section class="reviews-overview"><div class="reviews-metrics"><div class="reviews-section-head"><strong>昨日数据概览</strong><button>历史趋势 ></button></div><div class="review-metric-grid">${renderReviewMetric("差评数（1-2星）", "0")}${renderReviewMetric("中评数（3星）", "0")}${renderReviewMetric("好评数（4-5星）", "0")}${renderReviewMetric("中差评率", "-%")}</div></div><aside class="reviews-todo"><strong>待办事项</strong><div class="todo-row"><span>昨日有 0 条中差评待回复</span><button>去回复</button></div><div class="todo-row"><span>昨日有 0 条中差评待申诉</span><button>去申诉</button></div></aside></section>
      <section class="reviews-filter-card"><div class="review-tabs"><button class="active">评价明细</button><button>评价分析</button><button>评价申诉</button><button>规则帮助</button></div><div class="review-filter-grid">${renderReviewSegment("评价等级", ["1星", "2星", "3星", "4星", "5星"])}${renderReviewSegment("是否回复", ["全部", "未回复", "已回复"])}${renderReviewSegment("是否发起申诉", ["全部", "已发起", "未发起"])}${renderReviewSegment("是否有效", ["全部", "有效", "无责", "屏蔽"])}${renderReviewSegment("选择时间", ["昨日", "近7天", "近30天", "自定义"])}</div><div class="review-filter-actions"><button>展开</button><button class="console-reset">重置</button></div></section>
      <section class="reviews-list-card"><div class="review-list-toolbar"><label><input type="checkbox" /> 全选本页（0/0条）</label><button disabled>批量回复</button><button class="export-review-btn">导出全部评价（共0条）</button></div><div class="review-empty-state"><div class="review-empty-mascot"></div><span>暂无评价</span></div></section></div>`;
}

function renderReviewMetric(label, value) { return h`<div class="review-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)} <em>></em></strong></div>`; }
function renderReviewSegment(label, options = []) { return h`<div class="review-segment-row"><span>${escapeHtml(label)}</span><div class="review-segment">${options.map((item, index) => `<button class="${index === 0 ? "active" : ""}">${escapeHtml(item)}</button>`).join("")}</div></div>`; }

function supportUnreadCount() {
  return state.supportConversations.reduce((sum, item) => sum + (Number(item.unreadAdminCount) || 0), 0);
}

function supportStatusLabel(value = "") {
  const key = String(value || "").toUpperCase();
  if (key === "OPEN") return "进行中";
  if (key === "WAITING_AGENT") return "待客服";
  if (key === "WAITING_CUSTOMER") return "待用户";
  if (key === "CLOSED") return "已关闭";
  return value || "-";
}

function supportSourceLabel(value = "") {
  const key = String(value || "").toLowerCase();
  if (key === "member") return "我的页面";
  if (key === "cart") return "购物车";
  if (key === "product") return "商品详情";
  if (key === "order") return "订单详情";
  return value || "在线咨询";
}

function activeSupportConversation() {
  return state.supportConversations.find((item) => item.conversationId === state.supportActiveId) || null;
}

function renderSupportPage() {
  const active = activeSupportConversation();
  return h`
    <section class="card support-toolbar">
      <div class="support-filter-group">
        ${["ALL", "WAITING_AGENT", "WAITING_CUSTOMER", "OPEN", "CLOSED"].map((status) => h`
          <button class="support-filter ${state.supportStatus === status ? "active" : ""}" data-support-status="${status}">
            ${status === "ALL" ? "全部" : supportStatusLabel(status)}
          </button>
        `).join("")}
      </div>
      <div class="support-search">
        <input id="support-keyword" class="input" value="${escapeHtml(state.supportKeyword)}" placeholder="请输入搜索内容" />
        <button class="btn primary" id="support-search-btn">新增</button>
      </div>
    </section>
    <section class="support-console">
      <aside class="card support-list">
        <div class="support-list-head">
          <strong>标题</strong>
          <span>${state.supportConversations.length} ?</span>
        </div>
        <div class="support-list-body">
          ${state.supportConversations.length ? state.supportConversations.map((item) => renderSupportConversationItem(item)).join("") : `<div class="empty">暂无数据</div>`}
        </div>
      </aside>
      <section class="card support-chat">
        ${active ? renderSupportChat(active) : `<div class="support-empty">暂无数据</div>`}
      </section>
    </section>
  `;
}

function renderSupportConversationItem(item = {}) {
  const unread = Number(item.unreadAdminCount || 0);
  const isActive = item.conversationId === state.supportActiveId;
  const title = item.customerName || item.customerId || "匿名用户";
  const meta = [supportSourceLabel(item.source), item.orderId ? `订单 ${item.orderId}` : "", item.skuId ? `商品 ${item.skuId}` : ""].filter(Boolean).join(" ? ");
  return h`
    <button class="support-session ${isActive ? "active" : ""}" data-support-open="${escapeHtml(item.conversationId)}">
      <div class="support-avatar">${escapeHtml(String(title).slice(0, 1).toUpperCase())}</div>
      <div class="support-session-main">
        <div class="support-session-row">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(formatDateTime(item.lastMessageAt || item.updatedAt))}</span>
        </div>
        <div class="support-session-meta">${escapeHtml(meta || item.conversationId)}</div>
        <div class="support-session-last">${escapeHtml(item.lastMessage || "暂无消息")}</div>
      </div>
      <div class="support-session-side">
        <span class="tag ${item.status === "CLOSED" ? "off" : item.status === "WAITING_AGENT" ? "brand" : "on"}">${escapeHtml(supportStatusLabel(item.status))}</span>
        ${unread ? `<span class="support-unread">${unread}</span>` : ""}
      </div>
    </button>
  `;
}

function renderSupportChat(active = {}) {
  const contextItems = [
    active.orderId ? `订单：${active.orderId}` : "",
    active.skuId ? `商品：${active.skuId}` : "",
    active.storeId ? `来源店铺：${active.storeId}` : "",
    `入口：${supportSourceLabel(active.source)}`
  ].filter(Boolean);
  return h`
    <div class="support-chat-head">
      <div class="support-user">
        <div class="support-avatar large">${escapeHtml(String(active.customerName || active.customerId || "客").slice(0, 1).toUpperCase())}</div>
        <div>
          <div class="support-chat-title">${escapeHtml(active.customerName || active.customerId || "用户咨询")}</div>
          <div class="support-chat-meta">${escapeHtml(contextItems.join(" ? "))}</div>
        </div>
      </div>
      <div class="support-chat-actions">
        <span class="tag ${active.status === "CLOSED" ? "off" : "brand"}">${escapeHtml(supportStatusLabel(active.status))}</span>
        <button class="btn" id="support-refresh-btn">刷新</button>
        <button class="btn danger" id="support-close-btn" ${active.status === "CLOSED" ? "disabled" : ""}>关闭会话</button>
      </div>
    </div>
    <div class="support-context">
      ${contextItems.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
    </div>
    <div class="support-message-list" id="support-message-list">
      ${state.supportMessages.length ? state.supportMessages.map((item) => renderSupportMessage(item)).join("") : `<div class="empty">暂无消息</div>`}
    </div>
    <div class="support-reply">
      <textarea id="support-reply-input" class="textarea" placeholder="输入回复内容，Enter 换行，点击发送回复用户">${escapeHtml(state.supportReply)}</textarea>
      <button class="btn primary" id="support-send-btn" ${active.status === "CLOSED" ? "disabled" : ""}>发送</button>
    </div>
  `;
}

function renderSupportMessage(item = {}) {
  const role = String(item.senderRole || "").toLowerCase();
  const mine = role === "admin";
  const system = role === "system";
  return h`
    <div class="support-message ${mine ? "mine" : ""} ${system ? "system" : ""}">
      <div class="support-message-meta">
        <span>${escapeHtml(system ? "系统" : mine ? item.senderName || "客服" : item.senderName || "用户")}</span>
        <span>${escapeHtml(formatDateTime(item.createdAt))}</span>
      </div>
      <div class="support-bubble">${escapeHtml(item.content || "")}</div>
    </div>
  `;
}

function renderStoreSelector() {
  if (!getTable().scoped) return "";
  return h`
    <select class="select" id="store-selector" style="width:260px;">
      ${state.stores.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === state.storeId ? "selected" : ""}>${escapeHtml(item.name || item.id)}</option>`).join("")}
    </select>
  `;
}

function renderTablePage() {
  const table = getTable();
  const canAdd = Boolean(table.canAdd?.({ account: state.account, storeId: state.storeId }));
  if (table.key === "stores") return renderStoreTablePage(canAdd);
  if (table.key === "categories" || table.key === "subCategories") return renderCategoryTablePage(table, canAdd);
  if (isZoneTable(table)) return renderZoneTablePage(table, canAdd);
  if (table.key === "catalog") return renderCatalogOpsTablePage(canAdd);
  if (table.key === "productDetails") return renderProductOpsTablePage(canAdd);
  if (table.key === "orders") return renderOrderTablePage();
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        ${renderStoreSelector()}
        <input id="row-search" class="input" style="width:260px;" placeholder="请输入搜索内容" />
        <span class="tag">${state.rows.length} ?</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card">
      <table class="table">
        <thead>
          <tr>
            <th>ID</th>
            <th>字段</th>
            <th>字段/字段</th>
            <th style="width:160px;">字段</th>
          </tr>
        </thead>
        <tbody id="rows-body">${renderRows(state.rows)}</tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
  `;
}

function renderStoreTablePage(canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="请输入搜索内容" />
        <span class="tag">${state.rows.length} ?</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card store-maintenance-card">
      <table class="table store-maintenance-table">
        <thead>
          <tr>
            <th>字段ID</th>
            <th>字段</th>
            <th>字段</th>
            <th>字段</th>
            <th>字段</th>
            <th style="width:160px;">字段</th>
          </tr>
        </thead>
        <tbody id="rows-body">${renderStoreRows(state.rows)}</tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
  `;
}

function renderStoreRows(rows) {
  return rows.map((item) => {
    const keyword = [item.id, item.name, item.storeAddress, item.store_address, item.status, item.serviceRadiusKm].join(" ").toLowerCase();
    return h`
      <tr data-store-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
        <td><input class="input inline-input" data-store-field="id" value="${escapeHtml(item.id || "")}" readonly /></td>
        <td><input class="input inline-input" data-store-field="name" value="${escapeHtml(item.name || "")}" /></td>
        <td><input class="input inline-input" data-store-field="storeAddress" value="${escapeHtml(item.storeAddress || item.store_address || "")}" /></td>
        <td>
          <select class="select inline-input" data-store-field="status">
            <option value="ON" ${item.status === "ON" ? "selected" : ""}>选项</option>
            <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>选项</option>
          </select>
        </td>
        <td><div class="inline-radius"><input class="input inline-input" data-store-field="serviceRadiusKm" type="number" min="0" step="0.1" value="${escapeHtml(item.serviceRadiusKm ?? "")}" /><span class="muted">km</span></div></td>
        <td><div class="inline-actions"><button class="btn primary" data-store-inline-save="${escapeHtml(item.rowId)}">新增</button><button class="btn" data-store-inline-edit="${escapeHtml(item.rowId)}">新增</button></div></td>
      </tr>
    `;
  }).join("");
}

function categoryOptions(selectedId = "") {
  const selected = String(selectedId || "");
  const options = state.categories
    .map((item) => {
      const id = String(item.id || item.categoryId || "");
      return `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(item.name || id)}</option>`;
    })
    .join("");
  if (selected && !state.categories.some((item) => String(item.id || item.categoryId || "") === selected)) {
    return `<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)}</option>${options}`;
  }
  return options;
}

function categoryName(categoryId = "") {
  const found = state.categories.find((item) => String(item.id || item.categoryId) === String(categoryId));
  return found?.name || categoryId || "-";
}

function subCategoryOptions(primaryId = "", selectedId = "") {
  const selected = String(selectedId || "");
  const primary = String(primaryId || "");
  const candidates = state.subCategories.filter((item) => {
    const parentId = String(item.primaryCategoryId || item.categoryId || "");
    return !primary || parentId === primary;
  });
  const options = candidates
    .map((item) => {
      const id = String(item.id || item.subCategoryId || "");
      return `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(item.name || id)}</option>`;
    })
    .join("");
  const placeholder = `<option value="">璇烽€夋嫨浜岀骇鍒嗙被</option>`;
  if (selected && !candidates.some((item) => String(item.id || item.subCategoryId || "") === selected)) {
    return `${placeholder}<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)}</option>${options}`;
  }
  return `${placeholder}${options}`;
}

function subCategoryName(subCategoryId = "") {
  const found = state.subCategories.find((item) => String(item.id || item.subCategoryId) === String(subCategoryId));
  return found?.name || subCategoryId || "-";
}

function renderCategoryTablePage(table, canAdd) {
  const isSub = table.key === "subCategories";
  if (!isSub) return renderStoreCategoryManagerPage(canAdd);
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="${isSub ? "搜索二级分类" : "搜索一级分类"}" />
        <span class="tag">${state.rows.length} 条</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card category-maintenance-card">
      <table class="table category-maintenance-table ${isSub ? "sub-category-maintenance-table" : ""}">
        <thead>
          <tr>
            ${isSub ? "<th>所属一级分类</th>" : "<th>ID</th>"}
            <th>${isSub ? "二级分类名称" : "分类名称"}</th>
            <th>${isSub ? "二级分类图标" : "分类图标"}</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${isSub ? renderSubCategoryRows(state.rows) : renderCategoryRows(state.rows)}
        </tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无分类数据</div>`}
    </section>
  `;
}

function renderInlineImageCell(rowId, field, value = "") {
  return h`
    <div class="inline-image-cell" data-inline-image-cell="${escapeHtml(rowId)}">
      ${value ? `<img src="${escapeHtml(value)}" alt="" />` : `<div class="inline-image-empty">暂无数据</div>`}
      <div class="inline-image-actions">
        <button class="icon-action" title="操作" data-inline-image-upload="${escapeHtml(rowId)}" data-inline-image-field="${escapeHtml(field)}">新增</button>
        <button class="icon-action" title="操作" data-inline-image-preview="${escapeHtml(value)}" ${value ? "" : "disabled"}>新增</button>
      </div>
      <input type="file" accept="image/*" class="hidden" data-inline-image-upload-input="${escapeHtml(rowId)}" data-inline-image-field="${escapeHtml(field)}" />
      <input type="hidden" data-zone-field="${escapeHtml(field)}" value="${escapeHtml(value)}" />
    </div>
  `;
}

function categoryProductCount(categoryId = "") {
  const id = String(categoryId || "");
  return state.allProducts.filter((item) => productCategoryId(item) === id || productSubCategoryId(item) === id).length;
}

function selectedManagerCategory() {
  const selection = state.categoryManagerSelection || {};
  const all = [...state.categories, ...state.subCategories];
  const found = all.find((item) => String(item.id || item.categoryId || item.subCategoryId || "") === String(selection.id || ""));
  return found || state.rows[0] || state.categories[0] || {};
}

function managerCategoryProducts() {
  const selection = state.categoryManagerSelection || {};
  const selected = selectedManagerCategory();
  const selectedId = String(selection.id || selected.id || selected.categoryId || selected.subCategoryId || "");
  const level = selection.level || (selected.parentId || selected.primaryCategoryId ? "secondary" : "primary");
  const matched = state.allProducts.filter((item) => {
    if (!selectedId) return true;
    return level === "secondary" ? productSubCategoryId(item) === selectedId : productCategoryId(item) === selectedId;
  });
  return matched;
}

function renderStoreCategoryManagerPage() {
  const selected = selectedManagerCategory();
  const selectedId = String(state.categoryManagerSelection?.id || selected.id || selected.categoryId || "");
  const selectedName = selected.name || "全部分类";
  const products = managerCategoryProducts();
  const primaryCount = state.rows.length;
  const secondaryCount = state.subCategories.length;
  return h`
    <div class="store-category-page">
      <aside class="store-category-left">
        <div class="store-category-head">
          <strong>标题</strong>
          <span>信息</span>
          <button class="toggle-switch" aria-label="操作"></button>
          <button class="orange-link">操作</button>
        </div>
        <div class="store-category-tools">
          <button disabled>+ 操作</button>
          <input id="category-manager-search" class="input" placeholder="请输入搜索内容" />
        </div>
        <p class="category-help">${escapeHtml(primaryCount)}说明信息${escapeHtml(secondaryCount)}说明信息</p>
        <div class="store-category-tree">
          ${state.rows.map((category, index) => {
            const id = String(category.id || category.categoryId || "");
            const children = state.subCategories.filter((item) => String(item.primaryCategoryId || item.categoryId || "") === id);
            const primaryProducts = productRowsForCategory(id);
            const primaryActive = selectedId ? selectedId === id : index === 0;
            const expanded = state.categoryManagerExpandedIds.has(id) || primaryActive;
            return h`
              <button class="store-category-item ${primaryActive ? "active" : ""}" data-category-manager-level="primary" data-category-manager-id="${escapeHtml(id)}" data-keyword="${escapeHtml([category.name, id].join(" ").toLowerCase())}">
                <div>
                  <strong><span class="category-expand-mark">${expanded ? "?" : "?"}</span>${escapeHtml(category.name || id)}</strong>
                  <span>信息 ${escapeHtml(children.length)}信息 ${escapeHtml(primaryProducts.length)}</span>
                </div>
                <em>?</em>
              </button>
              ${expanded ? children.map((child) => {
                const childId = String(child.id || child.subCategoryId || child.categoryId || "");
                const childProducts = productRowsForCategory(id, childId);
                return h`
                  <button class="store-category-item child ${selectedId === childId ? "active" : ""}" data-category-manager-level="secondary" data-category-manager-id="${escapeHtml(childId)}" data-keyword="${escapeHtml([child.name, category.name].join(" ").toLowerCase())}">
                    <div>
                      <strong>${escapeHtml(child.name || child.id || "")}</strong>
                      <span>信息 1信息 ${escapeHtml(childProducts.length)}</span>
                    </div>
                    <em>?</em>
                  </button>
                `;
              }).join("") : ""}
            `;
          }).join("")}
        </div>
        <div class="category-bottom-warn">文本<small>?? ${escapeHtml(unclassifiedProductCount())}</small></div>
      </aside>
      <section class="store-category-products">
        <div class="store-category-products-head">
          <strong>${escapeHtml(selectedName)}</strong>
          <span>信息</span>
          <button class="toggle-switch on" aria-label="操作"></button>
          <span>${escapeHtml(state.rows.length)}信息0信息 ?</span>
        </div>
        <div class="store-category-product-actions">
          <label><input type="checkbox" /> 文本</label>
          <span>新增 0 ?</span>
          <button disabled>操作</button>
          <button>操作</button>
        </div>
        <div class="store-category-product-list" id="rows-body">
          ${products.slice(0, 20).map((item) => renderStoreCategoryProductRow(item)).join("")}
          ${products.length ? "" : `<div class="category-product-empty">暂无数据</div>`}
        </div>
        <div class="store-category-footer">
          <div class="category-sync-tip">操作 <button>操作</button></div>
          <button class="sync-store-btn">操作</button>
        </div>
      </section>
    </div>
  `;
}

function renderStoreCategoryProductRow(item = {}) {
  const payload = productPayload(item);
  const skuId = item.skuId || payload.skuId || item.rowId || "";
  const image = productImageOf(item);
  const price = payload.salePrice ?? payload.price ?? payload.originalPrice ?? 0;
  const linkedStoreCount = item.inventorySummary?.storeCount ?? item.inventorySummary?.stores?.length ?? 2;
  const stockStoreCount = item.inventorySummary?.stockStoreCount ?? Math.max(0, Math.min(linkedStoreCount, Number(payload.totalStock ?? item.totalStock ?? 0) > 0 ? linkedStoreCount : 0));
  return h`
    <div class="category-product-row" data-keyword="${escapeHtml([payload.name, skuId, payload.merchantCode].join(" ").toLowerCase())}">
      <label><input type="checkbox" /></label>
      <div class="category-product-thumb">${image ? `<img src="${escapeHtml(image)}" alt="" />` : "<span>?</span>"}</div>
      <div class="category-product-main">
        <strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong>
        <span>信息 ${escapeHtml(linkedStoreCount)}/${escapeHtml(linkedStoreCount)}信息 ${escapeHtml(stockStoreCount)}/${escapeHtml(linkedStoreCount)}</span>
      </div>
      <strong class="category-product-price">?${escapeHtml(Number(price || 0).toFixed(Number.isInteger(Number(price)) ? 0 : 1))}</strong>
      <button class="category-add-btn">?</button>
    </div>
  `;
}

function renderCategoryRows(rows) {
  return rows
    .map((item) => {
      const keyword = [item.id, item.name, item.icon, item.status].join(" ").toLowerCase();
      return h`
        <tr data-category-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td><input class="input inline-input" data-category-field="id" value="${escapeHtml(item.id || "")}" readonly /></td>
          <td><input class="input inline-input" data-category-field="name" value="${escapeHtml(item.name || "")}" /></td>
          <td>${renderCategoryIconCell(item.rowId, item.icon || "")}</td>
          <td>
            <select class="select inline-input" data-category-field="status">
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>娑撳﹥鐏?/option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>娑撳鐏?/option>
            </select>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-category-inline-save="${escapeHtml(item.rowId)}">娣囨繂鐡?/button>
              <button class="btn" data-category-inline-edit="${escapeHtml(item.rowId)}">缂傛牞绶?/button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderSubCategoryRows(rows) {
  return rows
    .map((item) => {
      const parentId = String(item.primaryCategoryId || item.categoryId || "");
      const keyword = [categoryName(parentId), parentId, item.name, item.icon, item.status].join(" ").toLowerCase();
      return h`
        <tr data-category-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td>
            <select class="select inline-input" data-category-field="primaryCategoryId">
              ${categoryOptions(parentId)}
            </select>
          </td>
          <td><input class="input inline-input" data-category-field="name" value="${escapeHtml(item.name || "")}" /></td>
          <td>${renderCategoryIconCell(item.rowId, item.icon || "")}</td>
          <td>
            <select class="select inline-input" data-category-field="status">
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>娑撳﹥鐏?/option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>娑撳鐏?/option>
            </select>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-category-inline-save="${escapeHtml(item.rowId)}">娣囨繂鐡?/button>
              <button class="btn" data-category-inline-edit="${escapeHtml(item.rowId)}">缂傛牞绶?/button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderRows(rows) {
  return rows
    .map((item) => h`
      <tr data-keyword="${escapeHtml([item.title, item.sub, item.meta, item.rowId].join(" ").toLowerCase())}">
        <td><strong>${escapeHtml(item.title)}</strong><div class="muted">${escapeHtml(item.rowId)}</div></td>
        <td>${escapeHtml(item.sub)}</td>
        <td>${escapeHtml(item.meta)}</td>
        <td>
          <button class="btn" data-edit="${escapeHtml(item.rowId)}">新增/新增</button>
        </td>
      </tr>
    `)
    .join("");
}

function renderZoneTablePage(table, canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:300px;" placeholder="请输入搜索内容ID/搜索/请输入搜索内容" />
        <span class="tag">${state.rows.length} ?</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card zone-maintenance-card">
      <table class="table zone-maintenance-table">
        <thead>
          <tr>
            <th>字段ID</th>
            <th>字段</th>
            <th>字段</th>
            <th>Banner?</th>
            <th>字段</th>
            <th>字段</th>
            <th>字段</th>
            <th>字段</th>
            <th style="width:170px;">字段</th>
          </tr>
        </thead>
        <tbody id="rows-body">${renderZoneRows(state.rows)}</tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
  `;
}

function renderZoneRows(rows) {
  return rows.map((item) => {
    const keyword = [item.id, item.zoneName, item.subtitle, item.status].join(" ").toLowerCase();
    return h`
      <tr data-zone-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
        <td><input class="input inline-input" data-zone-field="id" value="${escapeHtml(item.id || "")}" readonly /></td>
        <td><input class="input inline-input" data-zone-field="zoneName" value="${escapeHtml(item.zoneName || "")}" /></td>
        <td><input class="input inline-input" data-zone-field="subtitle" value="${escapeHtml(item.subtitle || "")}" /></td>
        <td>${renderInlineImageCell(item.rowId, "bannerImage", item.bannerImage || "")}</td>
        <td>${renderInlineImageCell(item.rowId, "backgroundImage", item.backgroundImage || "")}</td>
        <td><input class="input inline-input" data-zone-field="themeColor" value="${escapeHtml(item.themeColor || "#E71619")}" /></td>
        <td><input class="input inline-number" data-zone-field="sortOrder" type="number" value="${escapeHtml(item.sortOrder ?? 0)}" /></td>
        <td>
          <select class="select inline-input" data-zone-field="status">
            <option value="ON" ${item.status === "ON" ? "selected" : ""}>新增</option>
            <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>新增</option>
          </select>
        </td>
          <button class="btn" data-edit="${escapeHtml(item.rowId)}">新增/新增</button>
      </tr>
    `;
  }).join("");
}

function renderOrderStoreSelector() {
  return h`
    <select class="select" id="order-store-selector" style="width:260px;">
      <option value="" ${state.orderStoreId ? "" : "selected"}>全部店铺</option>
      ${state.stores
        .map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === state.orderStoreId ? "selected" : ""}>${escapeHtml(item.name || item.id)}</option>`)
        .join("")}
    </select>
  `;
}

function orderStageKey(order = {}) {
  const status = String(order.status || "").toUpperCase();
  const dispatchStatus = String(order.dispatchStatus || "").toUpperCase();
  const deliveryStatus = String(order.deliveryStatus || "").toUpperCase();
  if (status === "PENDING_PAYMENT" || status === "CREATED") return "PENDING_PAYMENT";
  if (status === "COMPLETED" || deliveryStatus === "DELIVERED") return "COMPLETED";
  if (status === "FULFILLING" || deliveryStatus === "DELIVERING") return "DELIVERING";
  if (dispatchStatus === "ACCEPTED" || dispatchStatus === "WAITING_DELIVERY" || deliveryStatus === "WAITING_DELIVERY") {
    return "WAITING_DELIVERY";
  }
  return "WAITING_ACCEPT";
}

function orderStageOptions() {
  const counts = {
    ALL: state.rows.length,
    NEW: 0,
    PENDING_PAYMENT: 0,
    WAITING_ACCEPT: 0,
    WAITING_DELIVERY: 0,
    DELIVERING: 0,
    COMPLETED: 0
  };
  state.rows.forEach((order) => {
    const key = orderStageKey(order);
    counts[key] = (counts[key] || 0) + 1;
  });
  return [
    { key: "ALL", label: "鍏ㄩ儴", count: counts.ALL },
    { key: "NEW", label: "新订单", count: counts.WAITING_ACCEPT },
    { key: "DELIVERING", label: "进行中", count: counts.DELIVERING },
    { key: "PENDING_PAYMENT", label: "待支付", count: counts.PENDING_PAYMENT },
    { key: "WAITING_DELIVERY", label: "待配送", count: counts.WAITING_DELIVERY },
    { key: "WAITING_ACCEPT", label: "待骑手接单", count: counts.WAITING_ACCEPT },
    { key: "COMPLETED", label: "已完成", count: counts.COMPLETED }
  ];
}

function filteredOrderRows() {
  const filter = state.orderFilter || "ALL";
  if (filter === "ALL") return state.rows;
  if (filter === "NEW") return state.rows.filter((order) => orderStageKey(order) === "WAITING_ACCEPT");
  return state.rows.filter((order) => orderStageKey(order) === filter);
}

function orderQuantity(order = {}) {
  return (order.items || []).reduce((sum, item) => sum + Number(item.quantity || item.qty || 0), 0);
}

function orderEstimatedIncome(order = {}) {
  if (order.estimatedIncomeAmount !== undefined && order.estimatedIncomeAmount !== null) {
    return Number(order.estimatedIncomeAmount || 0);
  }
  return (order.items || []).reduce((sum, item) => {
    return sum + Number(item.paidUnitPrice ?? item.price ?? item.salePrice ?? 0) * Number(item.quantity || item.qty || 0);
  }, 0);
}

function orderStoreName(order = {}) {
  if (order.storeName) return order.storeName;
  const store = state.stores.find((item) => String(item.id) === String(order.storeId || order.warehouseId));
  return store?.name || order.storeId || order.warehouseId || "-";
}

function shouldShowDeliveryCountdown(order = {}) {
  return ["WAITING_ACCEPT", "WAITING_DELIVERY", "DELIVERING"].includes(orderStageKey(order));
}

function formatRemainingTime(targetTs) {
  const target = Number(targetTs || 0);
  if (!target) return "-";
  const seconds = Math.max(0, Math.floor((target - Date.now()) / 1000));
  if (seconds <= 0) return "已超时";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const restSeconds = seconds % 60;
  if (hours > 0) {
    return `${hours}小时${String(minutes).padStart(2, "0")}分${String(restSeconds).padStart(2, "0")}秒`;
  }
  return `${String(minutes).padStart(2, "0")}分${String(restSeconds).padStart(2, "0")}秒`;
}

function updateDeliveryCountdowns() {
  document.querySelectorAll("[data-delivery-countdown-at]").forEach((el) => {
    el.textContent = formatRemainingTime(el.dataset.deliveryCountdownAt);
  });
}

function ensureCountdownTimer() {
  if (countdownTimer) return;
  countdownTimer = setInterval(updateDeliveryCountdowns, 1000);
}

function renderOrderItems(items = []) {
  if (!items.length) return `<div class="muted">暂无商品明细</div>`;
  return items
    .map((item) => h`
      <div class="order-item-line">
        <strong>${escapeHtml(item.name || item.skuId || "-")}</strong>
        <div class="muted">SKU: ${escapeHtml(item.skuId || "-")}</div>
        <div class="muted">商家编码: ${escapeHtml(item.merchantCode || "-")}</div>
      </div>
    `)
    .join("");
}

function renderOrderTablePage() {
  const rows = filteredOrderRows();
  return h`
    <div class="todo-order-page">
      <section class="todo-order-main">
        <div class="todo-order-alert">文本</div>
        <div class="todo-order-tabs">
          ${orderStageOptions().map((item) => h`
            <button class="${state.orderFilter === item.key ? "active" : ""}" data-order-filter="${item.key}">${escapeHtml(item.label)} <span>${escapeHtml(item.count)}</span></button>
          `).join("")}
          <div class="todo-order-tools">${renderOrderStoreSelector()}<button>新增</button><button>新增</button></div>
        </div>
        <div class="todo-order-summary-line">
          <span>? ${escapeHtml(rows.length)} 信息 ${escapeHtml(orderStageOptions().find((item) => item.key === "COMPLETED")?.count || 0)} 信息 0 ?</span>
          <input id="row-search" class="input" placeholder="请输入搜索内容/请输入搜索内容/搜索" />
        </div>
        <div id="rows-body" class="todo-order-list">
          ${renderOrderRows(rows)}
          ${rows.length ? "" : `<div class="empty">暂无数据</div>`}
        </div>
      </section>
      ${renderOrderTodoSidePanel(rows)}
    </div>
  `;
}

function renderAllOrdersPage() {
  const rows = state.rows;
  return h`
    <div class="archive-order-page">
      <section class="archive-order-main">
        <div class="archive-order-head">
          <h2>标题</h2>
          <div class="archive-head-tools"><select class="select"><option>新增</option></select>${renderOrderStoreSelector()}<button>新增</button><button>新增</button></div>
        </div>
        <section class="archive-filter-card">
          ${renderArchiveFilterRow("文本", ["新增", "新增"], "2026-07-23", "2026-07-23")}
          ${renderArchiveFilterRow("文本", ["新增", "文本", "文本", "文本", "文本", "文本"], "", "", true)}
          ${renderArchiveFilterRow("文本", ["新增", "文本", "文本", "新增", "文本"], "", "")}
        </section>
        <div class="archive-order-summary-line"><span>? ${escapeHtml(rows.length)} ?</span><div><button>操作</button><button>操作</button></div></div>
        <div id="rows-body" class="todo-order-list archive-list">${renderOrderRows(rows)}${rows.length ? "" : `<div class="empty">暂无数据</div>`}</div>
      </section>
      ${renderOrderTodoSidePanel(rows)}
    </div>
  `;
}

function renderReservationOrdersPage() {
  const rows = state.rows.filter((order) => true);
  return h`
    <div class="archive-order-page">
      <section class="archive-order-main">
        <div class="archive-order-head">
          <h2>标题</h2>
          <div class="archive-head-tools"><select class="select"><option>新增</option></select>${renderOrderStoreSelector()}<button>新增</button><button>新增</button></div>
        </div>
        <section class="reservation-date-tabs">
          <span>信息</span>
          ${["标题", "新增", "新增", "25?", "26?", "27?", "28?", "29?", "30?", "31标题"].map((label, index) => h`<button class="${index === 1 ? "active" : ""}"><strong>${escapeHtml(label)}</strong><small>${index === 1 ? 2 : 0}?</small></button>`).join("")}
        </section>
        <div class="archive-order-summary-line"><span>? ${escapeHtml(rows.length)} ?</span><div><button>操作</button><button>操作</button></div></div>
        <div id="rows-body" class="todo-order-list archive-list">${renderReservationOrderRows(rows)}${rows.length ? "" : `<div class="empty">暂无数据</div>`}</div>
        <div class="single-store-pagination archive-pagination"><button disabled>&lt;</button><button class="active">1</button><button>&gt;</button></div>
      </section>
      ${renderOrderTodoSidePanel(rows)}
    </div>
  `;
}

function renderArchiveFilterRow(label, options = [], start = "", end = "", radio = false) {
  return h`
    <div class="archive-filter-row">
      <span>${escapeHtml(label)}</span>
      <div class="archive-filter-options">
        ${options.map((item, index) => `<button class="${index === 0 ? "active" : ""}">${radio ? "?" : ""}${escapeHtml(item)}</button>`).join("")}
        ${start ? `<div class="archive-date-range"><span>${escapeHtml(start)}</span><em>-</em><span>${escapeHtml(end)}</span></div>` : ""}
      </div>
    </div>
  `;
}

function renderReservationOrderRows(rows) {
  return rows.map((order) => renderOrderRows([{ ...order, status: order.status || "RESERVED" }]).replace("todo-order-card", "todo-order-card reservation-card")).join("");
}

function renderOrderRows(rows) {
  return rows.map((order) => {
    const items = order.items || [];
    const totalAmount = Number(order.paidAmount ?? order.payableAmount ?? 0) || 0;
    const income = orderEstimatedIncome(order);
    const keyword = [order.orderId, order.status, order.dispatchStatus, order.deliveryStatus, orderStoreName(order), order.address, order.receiverName, order.receiverPhone, ...(order.items || []).flatMap((item) => [item.name, item.skuId, item.merchantCode])].join(" ").toLowerCase();
    return h`
      <article class="todo-order-card" data-keyword="${escapeHtml(keyword)}">
        <header class="todo-card-head"><div><strong>#${escapeHtml(String(order.orderId || "-").slice(-2) || "-")}</strong><span>${escapeHtml(formatDateTime(order.expectedDeliveryAt || order.createdAt))}??</span></div><em>${escapeHtml(orderStageLabel(order))}</em></header>
        <section class="todo-customer"><div><strong>${escapeHtml(order.receiverName || "新增")}</strong><span>标题</span></div><button>标题</button></section>
        <section class="todo-address"><p>说明信息 ${escapeHtml(order.receiverPhone || "-")}</p><p>说明信息 ${escapeHtml(order.backupPhone || order.receiverPhone || "-")}</p><p>说明信息 ${escapeHtml(order.address || order.selectedAddressText || "-")}</p></section>
        <section class="todo-delivery"><strong>标题</strong>${shouldShowDeliveryCountdown(order) ? `<span>新增 <span data-delivery-countdown-at="${escapeHtml(order.expectedDeliveryAt || "")}">${escapeHtml(formatRemainingTime(order.expectedDeliveryAt))}</span></span>` : `<span>新增 00:00:33</span>`}</section>
        <section class="todo-dispatch"><div><strong>${escapeHtml(order.deliveryStatus === "DELIVERED" ? "标题" : "标题")}</strong><button>标题</button></div><span>${escapeHtml(formatDateTime(order.updatedAt || order.createdAt))}</span><div class="todo-dispatch-actions"><button>标题</button><button>标题</button></div></section>
        <section class="todo-items"><strong>${escapeHtml(items.length || 1)}标题</strong>${items.length ? items.map((item) => renderTodoOrderItem(item)).join("") : renderTodoOrderItem({})}</section>
        <section class="todo-money"><div><span>标题</span><strong>?${escapeHtml(money(totalAmount))}</strong></div><div><span>标题</span><span>?${escapeHtml(money(totalAmount))}</span></div><div><span>标题</span><span>?1.00</span></div><div><span>标题</span><span>-?${escapeHtml(money(Math.max(0, totalAmount - income)))}</span></div><div><span>新增</span><span>-?${escapeHtml(money(totalAmount * 0.06))}</span></div><div class="income"><span>标题</span><strong>?${escapeHtml(money(income || totalAmount * 0.94))}</strong></div></section>
        <footer class="todo-card-foot"><span>操作${escapeHtml(order.orderId || "-")}</span><button data-edit="${escapeHtml(order.orderId || "")}">操作</button><button data-edit="${escapeHtml(order.orderId || "")}">操作</button></footer>
      </article>
    `;
  }).join("");
}

function renderTodoOrderItem(item = {}) {
  const name = item.name || item.skuName || item.skuId || "新增";
  const image = item.image || item.mainImage || item.homeImage || "";
  const qty = Number(item.quantity || item.qty || 1) || 1;
  const price = Number(item.paidUnitPrice ?? item.price ?? item.salePrice ?? 0) || 0;
  return h`<div class="todo-order-item"><div class="todo-item-thumb">${image ? `<img src="${escapeHtml(image)}" alt="" />` : "<span>?</span>"}</div><div><strong>${escapeHtml(name)}</strong><span>新增 ${escapeHtml(item.merchantCode || item.skuId || "-")}</span></div><span>?${escapeHtml(money(price))}</span><span>x${escapeHtml(qty)}</span><strong>?${escapeHtml(money(price * qty))}</strong></div>`;
}

function renderOrderTodoSidePanel(rows = []) {
  const total = rows.reduce((sum, order) => sum + Number(order.paidAmount ?? order.payableAmount ?? 0), 0);
  return h`
    <aside class="todo-side-panel">
      <section class="todo-side-card"><h3>标题</h3><p>标题</p><strong>${escapeHtml(rows.length)}标题 ?${escapeHtml(money(total))}</strong><ul><li>标题</li><li>标题</li><li>标题/??</li></ul></section>
      <section class="todo-side-card"><h3>标题</h3><div class="side-tabs"><button>?30?</button><button>?7?</button></div><div class="pressure-grid"><div><strong>0.00%</strong><span>标题</span></div><div><strong>1?13?</strong><span>标题</span></div><div><strong>1?12?</strong><span>标题</span></div></div></section>
      <section class="todo-side-card"><h3>标题</h3><p>标题 11 ?</p><p>标题 0 ?</p><p class="danger-text">标题 0 ? <button>标题</button></p></section>
      <section class="todo-side-card"><h3>标题</h3><p>标题 <em>标题 ?</em></p><p>标题 ?</p><p>标题 ?</p><p>标题 ?</p></section>
      <section class="todo-side-card"><h3>标题</h3><p>标题 ?</p></section>
    </aside>
  `;
}

function paymentMethodText(value = "") {
  const key = String(value || "").toUpperCase();
  if (key === "WECHAT_PAY") return "微信支付";
  if (key === "UNPAID") return "未支付";
  return value || "-";
}

function orderSummaryValue(order = {}, key, fallback = 0) {
  return Number(order.summary?.[key] ?? order[key] ?? fallback) || 0;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(Number(value) || value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

function renderMetric(label, value, tone = "") {
  return h`
    <div class="order-detail-metric ${tone}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function orderStageLabel(order = {}) {
  const labels = {
    PENDING_PAYMENT: "待支付",
    WAITING_ACCEPT: "待接单",
    WAITING_DELIVERY: "待派送",
    DELIVERING: "配送中",
    COMPLETED: "已完成"
  };
  return labels[orderStageKey(order)] || order.status || "-";
}

function renderOrderDetailPage() {
  const order = state.form || {};
  const items = order.items || [];
  const skuCount = order.summary?.skuCount ?? new Set(items.map((item) => item.skuId)).size;
  const totalQuantity = order.summary?.totalQuantity ?? orderQuantity(order);
  const goodsAmount = orderSummaryValue(order, "goodsAmount");
  const deliveryFee = orderSummaryValue(order, "deliveryFee");
  const discountAmount = orderSummaryValue(order, "discountAmount");
  const totalAmount = orderSummaryValue(order, "totalAmount", order.payableAmount);
  const paidAmount = orderSummaryValue(order, "paidAmount", order.paidAmount);
  const estimatedIncome = orderEstimatedIncome(order);
  return h`
    <div class="order-detail-page order-ticket-page">
      <section class="card order-ticket-header">
        <div class="ticket-status-card">
          <span>订单状态</span>
          <strong>${escapeHtml(orderStageLabel(order))}</strong>
          <em>${escapeHtml(order.status || "-")}</em>
        </div>
        <div class="ticket-main-info">
          <div class="ticket-row">
            <div class="ticket-field wide">
              <span>门店</span>
              <strong>${escapeHtml(orderStoreName(order))}</strong>
            </div>
            <div class="ticket-field">
              <span>预计送达</span>
              <strong>${escapeHtml(order.expectedDeliveryText || order.estimatedDeliveryText || formatDateTime(order.expectedDeliveryAt) || "30-45分钟内送达")}</strong>
            </div>
            <div class="ticket-field">
              <span>下单时间</span>
              <strong>${escapeHtml(formatDateTime(order.createdAt))}</strong>
            </div>
          </div>
          <div class="ticket-order-line">
            <span>订单号</span>
            <strong>${escapeHtml(order.orderId || "-")}</strong>
            <span class="mini-pill">${escapeHtml(order.dispatchStatus || "-")}</span>
            <span class="mini-pill">${escapeHtml(order.deliveryStatus || "-")}</span>
          </div>
        </div>
        <button class="btn" data-nav="#/table/orders">返回列表</button>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">顾客与配送信息</div>
        <div class="ticket-customer-grid">
          <div class="ticket-field">
            <span>顾客姓名</span>
            <strong>${escapeHtml(order.receiverName || "-")}</strong>
          </div>
          <div class="ticket-field">
            <span>顾客手机</span>
            <strong>${escapeHtml(order.receiverPhone || "-")}</strong>
          </div>
          <div class="ticket-field address">
            <span>详细地址</span>
            <strong>${escapeHtml(order.address || "-")}</strong>
          </div>
        </div>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">商品概览</div>
        <div class="ticket-summary-strip">
          <div><span>商品种类</span><strong>${escapeHtml(skuCount)} SKU</strong></div>
          <div><span>商品总件数</span><strong>${escapeHtml(totalQuantity)} 件</strong></div>
          <div class="income"><span>预计收入</span><strong>¥${escapeHtml(money(estimatedIncome))}</strong></div>
          <div class="paid"><span>用户支付金额</span><strong>¥${escapeHtml(money(paidAmount))}</strong></div>
        </div>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">金额明细</div>
        <div class="ticket-amount-line">
          <div><span>订单总金额</span><strong>¥${escapeHtml(money(totalAmount))}</strong></div>
          <div><span>商品总金额</span><strong>¥${escapeHtml(money(goodsAmount))}</strong></div>
          <div><span>配送费</span><strong>¥${escapeHtml(money(deliveryFee))}</strong></div>
          <div><span>商品优惠</span><strong>¥${escapeHtml(money(discountAmount))}</strong></div>
          <div><span>支付方式</span><strong>${escapeHtml(paymentMethodText(order.paymentMethod))}</strong></div>
        </div>
        <div class="ticket-detail-list">
          <div class="ticket-detail-title">璐圭敤鏄庣粏</div>
          ${(order.feeDetails || []).map((row) => h`
            <div class="ticket-detail-row">
              <span>${escapeHtml(row.name || row.label || "-")}</span>
              <strong>?${escapeHtml(money(row.amount || 0))}</strong>
            </div>
          `).join("") || `<div class="muted">鏆傛棤璐圭敤鏄庣粏</div>`}
        </div>
        <div class="ticket-detail-list">
          <div class="ticket-detail-title">浼樻儬鏄庣粏</div>
          ${(order.discountDetails || []).map((row) => h`
            <div class="ticket-detail-row">
              <span>${escapeHtml(row.name || row.couponCode || row.couponId || "优惠券")}</span>
              <strong>-?${escapeHtml(money(row.discountAmount || row.amount || 0))}</strong>
            </div>
          `).join("") || `<div class="muted">鏆傛棤浼樻儬</div>`}
        </div>
      </section>

      <section class="card order-ticket-section order-detail-items-card">
        <div class="ticket-section-title">商品详细</div>
        <table class="table order-detail-items-table">
          <thead>
            <tr>
              <th>商品名称</th>
              <th>SKU ID</th>
              <th>商家编码</th>
              <th>数量</th>
              <th>商品单位售价</th>
              <th>商品总金额</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item) => {
              const qty = Number(item.quantity || item.qty || 0);
              const unitPrice = Number(item.unitPrice ?? item.price ?? item.salePrice ?? 0);
              const lineAmount = Number(item.lineAmount ?? unitPrice * qty);
              return h`
                <tr>
                  <td><strong>${escapeHtml(item.name || "-")}</strong></td>
                  <td>${escapeHtml(item.skuId || "-")}</td>
                  <td>${escapeHtml(item.merchantCode || "-")}</td>
                  <td>${escapeHtml(qty)}</td>
                  <td>¥${escapeHtml(money(unitPrice))}</td>
                  <td>¥${escapeHtml(money(lineAmount))}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        ${items.length ? "" : `<div class="empty">暂无商品明细</div>`}
      </section>

      <section class="card order-ticket-section order-actions-section">
        ${renderOrderActions()}
      </section>
    </div>
  `;
}

function renderZoneEditPage() {
  const table = getTable();
  const readonly = isTableReadonly(table);
  const fields = (table.fields || []).filter((field) => !(state.route.page === "create" && field.hideOnCreate));
  return h`
    <div class="zone-edit-layout">
      <section class="card form-card">
        <div class="section-head" style="margin-bottom:18px;">
          <div>
            <div class="module-title">${escapeHtml(table.title)}</div>
            <div class="muted">${state.route.page === "create" ? "先保存专区基础信息，再进入编辑页维护专区商品" : "维护专区基础信息和专区商品"}</div>
          </div>
          <button class="btn" data-nav="#/table/${table.key}">杩斿洖鍒楄〃</button>
        </div>
        <div class="form-grid">
          ${fields.map((field) => renderField(field, readonly)).join("")}
        </div>
        ${renderActionArea(table)}
      </section>
      ${state.route.page === "edit" ? renderZoneProductManager(table) : ""}
    </div>
  `;
}

function zoneTypeOf(table = getTable()) {
  return table.zoneType || (table.key === "activityZones" ? "activity" : "product");
}

function zoneLinkedSkus() {
  return Array.isArray(state.form.skus) ? state.form.skus : [];
}

function zoneLinkedSkuSet() {
  return new Set(zoneLinkedSkus().map((item) => String(item.skuId || item.productSkuId || "")));
}

function renderZoneProductManager(table) {
  const linkedRows = zoneLinkedRows();
  const availableRows = zoneAvailableRows();
  const linkedSkuSet = new Set(linkedRows.map((item) => String(item.skuId || item.rowId || "")));
  const selectedAddCount = state.selectedZoneAddSkuIds.size;
  return h`
    <section class="card zone-product-manager">
      <div class="module-title">标题</div>
      <div class="muted">说明信息 ${linkedRows.length} 说明信息</div>
      <table class="table zone-product-table">
        <thead><tr><th style="width:52px;">字段</th><th>字段</th><th>字段</th><th>字段</th><th>字段</th></tr></thead>
        <tbody>${linkedRows.map((item) => renderZoneProductRow(item)).join("")}</tbody>
      </table>
      ${linkedRows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
    <section class="card zone-product-manager">
      <div class="module-title">标题</div>
      <div class="muted">说明信息</div>
      <div class="toolbar-left" style="margin:12px 0;"><button class="btn primary" id="zone-add-selected" ${selectedAddCount ? "" : "disabled"}>请输入搜索内容 ${selectedAddCount} 请输入搜索内容</button><input id="zone-add-search" class="input" style="width:320px;" placeholder="请输入搜索内容/SKU/搜索" /></div>
      <table class="table zone-product-table">
        <thead><tr><th style="width:52px;">字段</th><th>字段</th><th>字段</th><th>字段</th></tr></thead>
        <tbody>${availableRows.map((item) => renderZoneAddProductRow(item, linkedSkuSet)).join("")}</tbody>
      </table>
      ${availableRows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
  `;
}

function renderZoneProductThumb(image = "") {
  return h`<div class="zone-product-thumb">${image ? `<img src="${escapeHtml(image)}" alt="" />` : `<span>?</span>`}</div>`;
}

function renderZoneProductRow(item = {}) {
  const payload = productPayload(item);
  const id = String(item.skuId || item.rowId || "");
  const image = productImageOf(item);
  return h`
    <tr data-zone-sku-row="${escapeHtml(id)}" data-keyword="${escapeHtml([payload.name, id, payload.merchantCode].join(" ").toLowerCase())}">
      <td><input type="checkbox" data-zone-sku-check="${escapeHtml(id)}" /></td>
      <td><div class="product-info-cell">${renderZoneProductThumb(image)}<div><strong>${escapeHtml(payload.name || id)}</strong><div class="muted">请输入搜索内容${escapeHtml(payload.merchantCode || "-")}</div><input class="input inline-input" data-zone-sku-field="displayTitle" value="${escapeHtml(item.displayTitle || "")}" placeholder="请输入搜索内容" /></div></div></td>
      <td><input class="input inline-number" data-zone-sku-field="sortOrder" type="number" value="${escapeHtml(item.sortOrder ?? 0)}" /></td>
      <td><select class="select inline-input" data-zone-sku-field="status"><option value="ON" ${item.status === "ON" ? "selected" : ""}>新增</option><option value="OFF" ${item.status === "OFF" ? "selected" : ""}>新增</option></select></td>
      <td><button class="btn primary" data-zone-sku-save="${escapeHtml(id)}">新增</button><button class="btn danger" data-zone-sku-delete="${escapeHtml(id)}">新增</button></td>
    </tr>
  `;
}

function renderZoneAddProductRow(item = {}, linkedSkuSet = new Set()) {
  const payload = productPayload(item);
  const id = String(item.skuId || item.rowId || "");
  const image = productImageOf(item);
  const linked = linkedSkuSet.has(id);
  return h`
    <tr data-zone-add-row="${escapeHtml(id)}" data-keyword="${escapeHtml([payload.name, id, payload.merchantCode].join(" ").toLowerCase())}">
      <td><input type="checkbox" data-zone-add-check="${escapeHtml(id)}" ${linked ? "disabled" : ""} /></td>
      <td><div class="product-info-cell">${renderZoneProductThumb(image)}<div><strong>${escapeHtml(payload.name || id)}</strong><div class="muted">标题${escapeHtml(payload.merchantCode || "-")}</div></div></div></td>
      <td><strong>?${escapeHtml(money(payload.salePrice ?? payload.price ?? 0))}</strong><div class="muted">?? ?${escapeHtml(money(payload.originalPrice ?? payload.salePrice ?? payload.price ?? 0))}</div></td>
      <td>${linked ? `<span class="mini-pill">信息</span>` : `<span class="mini-pill danger">信息</span>`}</td>
    </tr>
  `;
}

function renderProductTablePage(canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="请输入商品名称/编码/货号" />
        <span class="tag">${state.rows.length} 条</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card product-maintenance-card">
      <table class="table product-maintenance-table">
        <thead>
          <tr>
            <th>商品信息</th>
            <th>价格</th>
            <th>库存</th>
            <th>销量</th>
            <th style="width:210px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderProductRows(state.rows)}
        </tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无商品数据</div>`}
    </section>
  `;
}

function renderProductRows(rows) {
  return rows
    .map((item) => {
      const payload = productPayload(item);
      const skuId = item.skuId || payload.skuId || item.rowId || "";
      const homeImage = payload.homeImage || payload.mainImage || (Array.isArray(payload.images) ? payload.images[0] : "") || "";
      const salePrice = payload.salePrice ?? payload.price ?? 0;
      const originalPrice = payload.originalPrice ?? salePrice;
      const totalStock = payload.totalStock ?? item.totalStock ?? 0;
      const allocatedStock = item.allocatedStock ?? item.inventorySummary?.allocatedStock ?? 0;
      const availableStock = item.availableToAllocateStock ?? item.inventorySummary?.availableToAllocateStock ?? Math.max(0, Number(totalStock) - Number(allocatedStock));
      const linkedStoreCount = item.inventorySummary?.storeCount ?? item.inventorySummary?.stores?.length ?? 0;
      const status = item.status || payload.status || "ON";
      const keyword = [skuId, payload.name, payload.shortTitle, payload.merchantCode, status].join(" ").toLowerCase();
      return h`
        <tr data-product-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td>
            <div class="product-info-cell">
              <div class="product-thumb">${homeImage ? `<img src="${escapeHtml(homeImage)}" alt="" />` : `<span>图</span>`}</div>
              <div class="product-meta">
                <strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong>
                <div class="muted">SKU?${escapeHtml(skuId)}</div>
                <div class="muted">说明信息${escapeHtml(payload.merchantCode || "-")}</div>
                <div class="product-tags"><span class="mini-pill">${escapeHtml(productStatusLabel(item))}</span>${payload.isFlashSale ? `<span class="mini-pill danger">限时</span>` : ""}</div>
              </div>
            </div>
          </td>
          <td>
            <div class="inline-money"><span>?</span><input class="input inline-number" data-product-field="salePrice" type="number" min="0" step="0.01" value="${escapeHtml(money(salePrice))}" /></div>
            <div class="muted">?? ?${escapeHtml(money(originalPrice))}</div>
          </td>
          <td>
            <input class="input inline-number" data-product-field="totalStock" type="number" min="0" step="1" value="${escapeHtml(totalStock)}" />
            <div class="stock-stack"><span>信息 ${escapeHtml(allocatedStock)}</span><span>信息 ${escapeHtml(availableStock)}</span></div>
            <button class="link-button" data-product-store-modal="${escapeHtml(item.rowId)}">操作 ${escapeHtml(linkedStoreCount)}</button>
          </td>
          <td><strong>${escapeHtml(item.salesCount ?? 0)}</strong></td>
          <td>
            <div class="inline-actions product-actions">
              <button class="btn primary" data-product-inline-save="${escapeHtml(item.rowId)}">新增</button>
              <button class="btn" data-product-inline-edit="${escapeHtml(item.rowId)}">新增</button>
              <button class="btn" data-product-inline-toggle="${escapeHtml(item.rowId)}">${status === "ON" ? "新增" : "新增"}</button>
              <button class="btn danger" data-product-inline-delete="${escapeHtml(item.rowId)}">新增</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderCatalogOpsTablePage(canAdd) {
  if (isSingleStoreView()) return renderSingleStoreCatalogPage(canAdd);
  const rows = filteredCatalogRows();
  const options = catalogFilterOptions();
  const byKey = Object.fromEntries(options.map((item) => [item.key, item]));
  return h`
    <div class="store-product-page">
      <div class="store-product-title">管理门店商品</div>
      <section class="store-product-filter">
        <select class="select store-product-store-select" id="store-selector">
          <option value="" ${state.storeId ? "" : "selected"}>全部门店</option>
          ${state.stores.map((item) => `<option value="${escapeHtml(item.id)}" ${String(item.id) === String(state.storeId) ? "selected" : ""}>${escapeHtml(item.name || item.id)}</option>`).join("")}
        </select>
        <input id="row-search" class="input store-product-search" placeholder="请输入门店商品名/编码/货号" />
        <button class="console-link">批量选择</button>
        <select class="select store-product-linked-select"><option>请选择关联的总部商品</option></select>
        <button class="console-link download">下载全部商品</button>
        <button class="console-reset">重置</button>
        <button class="console-search">查询</button>
      </section>
      <section class="store-product-layout">
        ${renderCatalogStoreList()}
        <main class="store-product-main">
          <div class="product-tabs">
            ${[
              byKey.ALL || { key: "ALL", label: "全部", count: state.rows.length },
              byKey.ON || { key: "ON", label: "售卖中", count: 0 },
              byKey.SOLD_OUT || { key: "SOLD_OUT", label: "已售罄", count: 0 },
              byKey.OFF || { key: "OFF", label: "已下架", count: 0 }
            ].map((item) => h`
              <button class="product-status-tab ${state.catalogFilter === item.key ? "active" : ""}" data-catalog-filter="${item.key}">${escapeHtml(item.label)} <strong>${escapeHtml(item.count)}</strong></button>
            `).join("")}
          </div>
          <table class="table store-product-table"><tbody id="rows-body">${renderCatalogRows(rows)}</tbody></table>
          ${rows.length ? "" : `<div class="empty">暂无门店商品数据</div>`}
        </main>
      </section>
    </div>
  `;
}

function renderSingleStoreCatalogPage(canAdd) {
  const rows = filteredCatalogRows();
  const options = catalogFilterOptions();
  const byKey = Object.fromEntries(options.map((item) => [item.key, item]));
  return h`
    <div class="single-store-catalog-page">
      <section class="single-store-toolbar">
        <h2>商品列表</h2>
        <div class="single-store-actions">
          <button class="console-action strong" id="create-btn" ${canAdd ? "" : "disabled"}>新建单个商品</button>
          <button class="console-action">Excel批量新建</button>
          <button class="console-action">批量修改商品</button>
          <button class="console-more">更多功能</button>
        </div>
      </section>
      <section class="single-store-filter">
        <input id="row-search" class="input" placeholder="请输入商品名称/品牌/条码/货号" />
        <select class="select"><option>库存状态</option></select>
        <button class="console-link download">下载全部商品</button>
        <button class="console-reset">重置</button>
        <button class="console-search">查询</button>
      </section>
      <section class="store-product-layout">
        <aside class="single-store-category-panel">
          <input class="input category-search" placeholder="请输入分类名称搜索" />
          <div class="category-node active">全部 ${escapeHtml(rows.length)}</div>
          ${productCategoryTree().map((category) => `<div class="category-node">${escapeHtml(category.name)}<small>商品 ${escapeHtml(category.count || 0)}</small></div>`).join("")}
        </aside>
        <main class="store-product-main">
          <div class="product-tabs">
            ${[
              byKey.ALL || { key: "ALL", label: "全部", count: state.rows.length },
              byKey.ON || { key: "ON", label: "售卖中", count: 0 },
              byKey.SOLD_OUT || { key: "SOLD_OUT", label: "已售罄", count: 0 },
              byKey.OFF || { key: "OFF", label: "已下架", count: 0 }
            ].map((item) => h`<button class="product-status-tab ${state.catalogFilter === item.key ? "active" : ""}" data-catalog-filter="${item.key}">${escapeHtml(item.label)} <strong>${escapeHtml(item.count)}</strong></button>`).join("")}
          </div>
          <table class="table store-product-table"><tbody id="rows-body">${renderCatalogRows(rows)}</tbody></table>
          ${rows.length ? "" : `<div class="empty">暂无商品数据</div>`}
        </main>
      </section>
    </div>
  `;
}

function renderProductOpsTablePage(canAdd) {
  const rows = filteredProductRows();
  const visibleIds = rows.map((item) => String(item.rowId));
  const selectedCount = selectedProductRows().length;
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selectedProductIds.has(id));
  const offCount = productFilterOptions().find((item) => item.key === "OFF")?.count || 0;
  return h`
    <div class="product-console hq-product-console">
      <section class="product-console-search hq-search">
        <input id="row-search" class="input console-search-input" placeholder="请输入搜索内容/搜索/搜索/搜索" />
        <div class="range-box price-range"><strong>?</strong><span>标题</span><em>-</em><span>标题</span></div>
        <button class="console-link">新增</button>
        <button class="console-link download">操作</button>
        <button class="console-reset">新增</button>
        <button class="console-query">新增</button>
      </section>
      <section class="product-console-main">
        <aside class="product-category-panel">
          <div class="category-toolbar">
            <button disabled>操作</button>
            <button disabled>新增/操作</button>
          </div>
          <input class="input category-search" placeholder="请输入搜索内容" />
          <div class="category-list">
            <div class="category-node active"><span>?? ${escapeHtml(state.rows.length)}</span></div>
            <div class="category-node"><span>新增/新增/新增</span><i>?</i></div>
            ${productCategoryTree().map((category) => h`
              <div class="category-node parent">
                <span>? ${escapeHtml(category.name)}</span>
                <small>文本 ${escapeHtml(category.subCategories.length)}文本 ${escapeHtml(category.count)}</small>
              </div>
              ${category.subCategories.slice(0, 2).map((sub) => h`
                <div class="category-node child">
                  <span>${escapeHtml(sub.name)}</span>
                  <small>?? ${escapeHtml(sub.count)}</small>
                </div>
              `).join("")}
            `).join("")}
          </div>
          <div class="category-bottom-warn">文本<small>?? ${escapeHtml(unclassifiedProductCount())}</small></div>
        </aside>
        <div class="product-list-panel">
          <div class="product-status-line">
            <div class="product-status-tabs console-tabs">
              ${productConsoleTabs().map((item) => h`
                <button class="product-status-tab ${state.productFilter === item.key ? "active" : ""}" data-product-filter="${item.key}">
                  ${escapeHtml(item.label)}<span>${escapeHtml(item.count)}</span>
                </button>
              `).join("")}
            </div>
            <div class="status-extra"><span>标题 <strong>0</strong></span><span>标题 ${escapeHtml(offCount)}</span></div>
          </div>
          <div class="product-batch-line">
            <button disabled>操作</button>
            <button disabled>新增/操作</button>
            <label class="check-inline">
              <input type="checkbox" id="product-select-all" ${allVisibleSelected ? "checked" : ""} />
              <span>标题 <strong id="product-selected-count">${selectedCount}</strong> ?</span>
            </label>
            <button data-product-bulk="on" ${selectedCount ? "" : "disabled"}>新增</button>
            <button data-product-bulk="off" ${selectedCount ? "" : "disabled"}>新增</button>
            <button data-product-bulk="stock" ${selectedCount ? "" : "disabled"}>操作</button>
            <select class="select hidden-bulk-select" id="bulk-primary-category" ${selectedCount ? "" : "disabled"}><option value="">选项</option>${categoryOptions("")}</select>
            <select class="select hidden-bulk-select" id="bulk-secondary-category" ${selectedCount ? "" : "disabled"}>${subCategoryOptions("", "")}</select>
            <button data-product-bulk="category" ${selectedCount ? "" : "disabled"}>操作</button>
            <button disabled>操作</button>
            <button data-product-bulk="off" ${selectedCount ? "" : "disabled"}>新增</button>
            <span class="status-extra compact">信息 ${escapeHtml(offCount)}</span>
          </div>
          <div class="product-console-table-wrap">
            <table class="product-console-table hq-product-table">
              <thead>
                <tr>
                  <th style="width:38px;"></th>
                  <th>字段</th>
                  <th>字段/字段/??</th>
                  <th>字段</th>
                  <th>字段</th>
                  <th>字段</th>
                  <th>字段</th>
                  <th>字段</th>
                  <th>字段</th>
                  <th style="width:150px;">字段</th>
                </tr>
              </thead>
              <tbody id="rows-body">${renderProductOpsRows(rows)}</tbody>
            </table>
            ${rows.length ? "" : `<div class="empty">暂无数据</div>`}
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderProductOpsRows(rows) {
  return rows
    .map((item) => {
      const payload = productPayload(item);
      const skuId = item.skuId || payload.skuId || item.rowId || "";
      const homeImage = productImageOf(item);
      const salePrice = payload.salePrice ?? payload.price ?? 0;
      const totalStock = payload.totalStock ?? item.totalStock ?? 0;
      const linkedStoreCount = item.inventorySummary?.storeCount ?? item.inventorySummary?.stores?.length ?? 0;
      const totalStoreCount = Math.max(state.stores.length || linkedStoreCount || 1, linkedStoreCount || 1);
      const ratioText = (count) => `${count}/${totalStoreCount}`;
      const percentText = (count) => `${Math.round((Number(count || 0) / Math.max(totalStoreCount, 1)) * 100)}%`;
      const onStoreCount = item.inventorySummary?.onStoreCount ?? linkedStoreCount;
      const stockStoreCount = item.inventorySummary?.stockStoreCount ?? (Number(totalStock) > 0 ? linkedStoreCount : 0);
      const samePriceStoreCount = item.inventorySummary?.samePriceStoreCount ?? linkedStoreCount;
      const primaryCategoryId = payload.primaryCategoryId || payload.categoryId || "";
      const secondaryCategoryId = payload.secondaryCategoryId || "";
      const keyword = [skuId, payload.name, payload.shortTitle, payload.merchantCode, productStatusLabel(item), categoryName(primaryCategoryId), subCategoryName(secondaryCategoryId)].join(" ").toLowerCase();
      const checked = state.selectedProductIds.has(String(item.rowId));
      const merchantCode = payload.merchantCode || item.merchantCode || skuId;
      const shortCode = String(merchantCode || "").length > 12 ? `${String(merchantCode).slice(0, 10)}...` : merchantCode;
      const createdText = formatDateTime(item.createdAt || payload.createdAt || item.created_at || payload.created_at);
      return h`
        <tr class="product-console-row" data-product-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td><input type="checkbox" data-product-check="${escapeHtml(item.rowId)}" ${checked ? "checked" : ""} /></td>
          <td><div class="console-product-info"><div class="console-product-thumb">${homeImage ? `<img src="${escapeHtml(homeImage)}" alt="" />` : `<span>图</span>`}</div><div class="console-product-meta"><strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong></div></div></td>
          <td><div class="code-stack"><span>信息${escapeHtml(skuId)}</span><span>信息/信息${escapeHtml(shortCode || "-")}</span></div></td>
          <td><div class="store-ratio"><strong>${escapeHtml(ratioText(linkedStoreCount))}</strong><span>${escapeHtml(percentText(linkedStoreCount))}</span></div></td>
          <td><strong class="console-price">?${escapeHtml(Number(salePrice).toFixed(Number.isInteger(Number(salePrice)) ? 0 : 2))}</strong></td>
          <td><div class="store-ratio"><strong>${escapeHtml(ratioText(samePriceStoreCount))}</strong><span>${escapeHtml(percentText(samePriceStoreCount))}</span></div></td>
          <td><div class="store-ratio"><strong>${escapeHtml(ratioText(onStoreCount))}</strong><span>${escapeHtml(percentText(onStoreCount))}</span></div></td>
          <td><div class="store-ratio"><strong>${escapeHtml(ratioText(stockStoreCount))}</strong><span>${escapeHtml(percentText(stockStoreCount))}</span></div></td>
          <td><span class="created-time">${escapeHtml(createdText)}</span></td>
          <td><div class="console-row-actions"><button data-product-inline-edit="${escapeHtml(item.rowId)}">新增</button><button data-product-store-modal="${escapeHtml(item.rowId)}" data-product-store-mode="linked">操作</button><button data-product-inline-toggle="${escapeHtml(item.rowId)}">${(item.status || payload.status || "ON") === "ON" ? "新增" : "新增"}</button><button class="muted" data-product-inline-delete="${escapeHtml(item.rowId)}">新增</button></div></td>
        </tr>
      `;
    })
    .join("");
}

function activeProductStoreModalItem() {
  if (!state.productStoreModalSku) return null;
  return state.rows.find((item) => String(item.rowId) === String(state.productStoreModalSku)) || null;
}

function productLinkedStores(item) {
  return item?.inventorySummary?.stores || [];
}

function productUnlinkedStores(item) {
  const linked = new Set(productLinkedStores(item).map((store) => String(store.storeId)));
  return state.stores
    .filter((store) => !linked.has(String(store.id)))
    .map((store) => ({ storeId: store.id, storeName: store.name || store.storeName || store.id, stock: "" }));
}

function renderProductStoreModal() {
  const item = activeProductStoreModalItem();
  if (!item) return "";
  const payload = productPayload(item);
  const mode = state.productStoreModalMode === "unlinked" ? "unlinked" : "linked";
  const rows = mode === "linked" ? productLinkedStores(item) : productUnlinkedStores(item);
  const title = mode === "linked" ? "已关联店铺" : "未关联店铺";
  const selectedCount = [...state.selectedProductStoreIds].filter((id) => rows.some((row) => String(row.storeId) === String(id))).length;
  return h`
    <div class="modal-backdrop">
      <section class="modal-card product-store-modal">
        <div class="section-head">
          <div>
            <div class="module-title">${title}</div>
            <div class="muted">${escapeHtml(payload.name || item.skuId)} ? ${escapeHtml(item.skuId || payload.skuId || "")}</div>
          </div>
          <button class="btn ghost" id="product-store-modal-close">关闭</button>
        </div>
        <div class="modal-actions product-store-modal-actions">
          ${mode === "linked"
            ? `<button class="btn danger" id="product-store-clear">清空所有库存</button>
               <button class="btn danger" id="product-store-bulk-unlink" ${selectedCount ? "" : "disabled"}>批量取消关联（${selectedCount}）</button>`
            : `<button class="btn primary" id="product-store-bulk-link" ${selectedCount ? "" : "disabled"}>批量关联勾选店铺（${selectedCount}）</button>`}
        </div>
        <table class="table product-store-modal-table">
          <thead>
            <tr>
              <th style="width:56px;">选择</th>
              <th>店铺名称</th>
              <th>店铺库存</th>
              <th style="width:210px;">操作</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((store) => {
              const checked = state.selectedProductStoreIds.has(String(store.storeId));
              return h`
                <tr data-product-store-row="${escapeHtml(store.storeId)}">
                  <td>
                    <input type="checkbox" data-product-store-check="${escapeHtml(store.storeId)}" ${checked ? "checked" : ""} />
                  </td>
                  <td>
                    <strong>${escapeHtml(store.storeName || store.storeId)}</strong>
                    <div class="muted">${escapeHtml(store.storeId)}</div>
                  </td>
                  <td>
                    <input class="input inline-number" data-product-store-stock="${escapeHtml(store.storeId)}" type="number" min="0" step="1" value="${escapeHtml(store.stock ?? 0)}" />
                    ${mode === "linked" ? `<div class="muted">预占 ${escapeHtml(store.reservedStock ?? 0)} ? 可售 ${escapeHtml(store.availableStock ?? 0)}</div>` : ""}
                  </td>
                  <td>
                    <div class="inline-actions">
                      <button class="btn primary" data-product-store-save="${escapeHtml(store.storeId)}">保存</button>
                      ${mode === "linked"
                        ? `<button class="btn danger" data-product-store-unlink="${escapeHtml(store.storeId)}">取消关联</button>`
                        : `<button class="btn" data-product-store-link="${escapeHtml(store.storeId)}">关联店铺</button>`}
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        ${rows.length ? "" : `<div class="empty">暂无${title}</div>`}
      </section>
    </div>
  `;
}

function renderEditPage() {
  const table = getTable();
  if (table.key === "orders") {
    return renderOrderDetailPage();
  }
  if (isZoneTable(table)) {
    return renderZoneEditPage();
  }
  const readonly = isTableReadonly(table);
  const fields = (table.fields || []).filter((field) => !(state.route.page === "create" && field.hideOnCreate));
  return h`
    <div class="form-layout">
      <section class="card form-card">
        <div class="section-head" style="margin-bottom:18px;">
          <div>
            <div class="module-title">${escapeHtml(table.title)}</div>
            <div class="muted">${readonly ? "说明信息" : "说明信息"}</div>
          </div>
        <button class="btn" data-nav="#/table/${table.key}">操作</button>
        </div>
        <div class="form-grid">
          ${fields.map((field) => renderField(field, readonly)).join("")}
        </div>
        ${renderActionArea(table)}
      </section>
      <aside class="card side-panel">
        ${renderEditSidePanel(table, readonly)}
      </aside>
    </div>
  `;
}

function fieldValue(key) {
  return state.form[key] ?? "";
}

function renderField(field, readonly) {
  const value = String(state.form[field.key] ?? field.defaultValue ?? "");
  const full = field.full ? " full" : "";
  const disabled = readonly || field.readonly ? "disabled" : "";
  const label = escapeHtml(field.label || field.key);
  let options = field.options || [];
  if (field.optionsSource === "stores") {
    options = [{ label: "请选择门店", value: "" }, ...state.stores.map((item) => ({ label: item.name || item.id, value: item.id }))];
  }
  if (field.optionsSource === "categories") {
    options = [{ label: "请选择一级分类", value: "" }, ...state.categories.map((item) => ({ label: item.name || item.id || item.categoryId, value: item.id || item.categoryId }))];
  }
  if (field.optionsSource === "subCategories") {
    const primaryId = String(state.form.primaryCategoryId || state.form.categoryId || "");
    options = [{ label: "请选择二级分类", value: "" }, ...state.subCategories.filter((item) => !primaryId || String(item.primaryCategoryId || item.categoryId || "") === primaryId).map((item) => ({ label: item.name || item.id || item.subCategoryId, value: item.id || item.subCategoryId }))];
  }
  if (field.type === "select") {
    return h`<label class="form-row${full}"><div class="form-label">${label}</div><select class="select" data-field="${field.key}" ${disabled}>${options.map((option) => `<option value="${escapeHtml(option.value)}" ${String(option.value) === value ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}</select></label>`;
  }
  if (field.type === "textarea") {
    return h`<label class="form-row full"><div class="form-label">${label}</div><textarea class="textarea" data-field="${field.key}" ${disabled}>${escapeHtml(value)}</textarea></label>`;
  }
  if (field.type === "image") {
    return h`<div class="form-row"><div class="form-label">${label}</div><div class="form-image-uploader ${disabled ? "readonly" : ""}" data-form-image-cell="${field.key}">${value ? `<img class="form-image-preview" src="${escapeHtml(value)}" alt="" />` : `<div class="form-image-empty">点击上传图片</div>`}${disabled ? "" : `<div class="form-image-actions"><span class="form-image-action">上传</span></div>`}</div><input type="hidden" data-field="${field.key}" value="${escapeHtml(value)}" />${disabled ? "" : `<input class="hidden" type="file" accept="image/*" data-upload="${field.key}" />`}</div>`;
  }
  if (field.type === "imageList") {
    const images = splitLines(value);
    const ruleText = field.maxItems ? `文本 ${field.maxItems} 文本` : "文本 URL文本";
    return h`<div class="form-row full"><div class="form-label">${label}</div><div class="image-list">${images.map((url, index) => `<div class="image-tile"><img src="${escapeHtml(url)}" /><button data-remove-image="${field.key}" data-index="${index}">新增</button></div>`).join("")}</div><div class="help-text">${escapeHtml(ruleText)}</div><textarea class="textarea" style="margin-top:8px;" data-field="${field.key}" ${disabled}>${escapeHtml(images.join(";"))}</textarea>${disabled ? "" : `<input type="file" accept="image/*" data-upload-list="${field.key}" style="margin-top:8px;" />`}</div>`;
  }
  if (field.type === "storeMulti") {
    const selected = new Set(String(value).split(",").map((item) => item.trim()).filter(Boolean));
    return h`<div class="form-row full"><div class="form-label">${label}</div><div class="store-picker-list">${state.stores.map((store) => h`<label class="check-row"><input type="checkbox" data-store-check value="${escapeHtml(store.id)}" ${selected.has(store.id) ? "checked" : ""} ${disabled} /><span><strong>${escapeHtml(store.name || store.id)}</strong><br /><span class="muted">${escapeHtml(store.city || "")} ? ${escapeHtml(store.id)}</span></span></label>`).join("")}</div><input type="hidden" data-field="${field.key}" value="${escapeHtml(value)}" /></div>`;
  }
  const type = field.type === "number" ? "number" : "text";
  return h`<label class="form-row${full}"><div class="form-label">${label}</div><input class="input" type="${type}" data-field="${field.key}" value="${escapeHtml(value)}" ${disabled} /></label>`;
}

function renderActionArea(table) {
  if (table.key === "orders") return renderOrderActions();
  if (table.key === "reverseOrders") return renderReverseOrderActions();
  if (table.key === "aftersales") return renderAfterSaleActions();
  if (isTableReadonly(table)) return "";
  return h`
    <div class="split" style="margin-top:22px;">
      <button class="btn danger" id="delete-btn" ${state.route.page === "create" ? "disabled" : ""}>新增</button>
      <button class="btn primary" id="save-btn">娣囨繂鐡?/button>
    </div>
  `;
}

function renderOrderActions() {
  const status = String(state.form.status || "");
  const dispatchStatus = String(state.form.dispatchStatus || "");
  const deliveryStatus = String(state.form.deliveryStatus || "");
  const canAccept = status === "PAID" && dispatchStatus !== "ACCEPTED";
  const canStartDelivery = status === "PAID" && dispatchStatus === "ACCEPTED" && deliveryStatus !== "DELIVERING";
  const canDelivered = status === "FULFILLING" || deliveryStatus === "DELIVERING";
  return h`
    <div class="section-head" style="margin-top:22px;">
      <div class="module-title">鐠併垹宕熼幙宥勭稊</div>
      <div class="top-actions">
        <button class="btn" data-order-action="ACCEPT" ${canAccept ? "" : "disabled"}>閹恒儱宕?/button>
        <button class="btn" data-order-action="START_DELIVERY" ${canStartDelivery ? "" : "disabled"}>操作</button>
        <button class="btn" data-order-action="DELIVERED" ${canDelivered ? "" : "disabled"}>操作</button>
      </div>
    </div>
  `;
}

function renderAfterSaleActions() {
  const status = String(state.form.status || "");
  const type = String(state.form.type || "");
  const refundStatus = String(state.form.refundStatus || "NONE");
  const canReview = status === "PENDING_REVIEW" || status === "APPLIED";
  const canRequestRefund = ["REFUND", "UNRECEIVED_REFUND", "RETURN", "RETURN_REFUND", "RECEIVED_REFUND"].includes(type)
    && status === "APPROVED"
    && ["NONE", "PENDING", "FAILED"].includes(refundStatus);
  return h`
    <div class="section-head" style="margin-top:22px;align-items:flex-start;">
      <div>
        <div class="module-title">鍞悗鎿嶄綔</div>
        <div class="muted">褰撳墠鐘舵€侊細${escapeHtml(status || "-")} 路 閫€娆剧姸鎬侊細${escapeHtml(refundStatus || "NONE")}</div>
      </div>
      <div class="top-actions" style="flex-wrap:wrap;justify-content:flex-end;">
        <button class="btn" data-review="APPROVE" ${canReview ? "" : "disabled"}>瀹℃牳閫氳繃</button>
        <button class="btn danger" data-review="REJECT" ${canReview ? "" : "disabled"}>鎷掔粷</button>
        <button class="btn primary" data-refund-request ${canRequestRefund ? "" : "disabled"}>鍙戣捣閫€娆?/button>
        <button class="btn" data-after-action="RETURN_RECEIVED" ${["RETURN", "RETURN_REFUND", "RECEIVED_REFUND"].includes(type) && (status === "APPROVED" || status === "PROCESSING") ? "" : "disabled"}>宸插彇閫€璐?/button>
        <button class="btn" data-after-action="EXCHANGE_SENT" ${type === "EXCHANGE" && (status === "APPROVED" || status === "PROCESSING") ? "" : "disabled"}>鎹㈣揣鍙戝嚭</button>
      </div>
    </div>
  `;
}

function renderReverseOrderActions() {
  const status = String(state.form.status || "");
  const type = String(state.form.type || "");
  const refundStatus = String(state.form.refundStatus || "");
  const isExchange = ["EXCHANGE", "RESEND"].includes(type);
  return h`
    <div class="section-head" style="margin-top:22px;">
      <div>
        <div class="module-title">退货/换货订单操作</div>
        <div class="muted">当前状态：${escapeHtml(status || "-")}</div>
      </div>
      <div class="top-actions" style="flex-wrap:wrap;justify-content:flex-end;">
        <button class="btn" data-reverse-action="ACCEPT" ${status === "WAITING_ACCEPT" ? "" : "disabled"}>接单</button>
        <button class="btn" data-reverse-action="START_DELIVERY" ${status === "ACCEPTED" ? "" : "disabled"}>开始配送</button>
        <button class="btn" data-reverse-action="${isExchange ? "EXCHANGED" : "PICKED"}" ${status === "DELIVERING" ? "" : "disabled"}>${isExchange ? "已换货" : "已取退货"}</button>
        <button class="btn primary" data-reverse-action="REFUND" ${!isExchange && status === "DELIVERED" && refundStatus !== "SUCCESS" ? "" : "disabled"}>退款</button>
      </div>
    </div>
  `;
}

function isStoreMapPage() {
  return (state.route.page === "edit" || state.route.page === "create") && getTable().key === "stores";
}

function readCoordinate(key) {
  const input = document.querySelector(`[data-field="${key}"]`);
  const value = input?.value ?? state.form[key];
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatCoordinate(value) {
  return Number(value).toFixed(6);
}

function setStoreMapStatus(message, isError = false) {
  const status = document.querySelector("#store-map-status");
  if (!status) return;
  status.textContent = message;
  status.classList.toggle("error", Boolean(isError));
}

function setStoreField(key, value) {
  const text = String(value ?? "");
  state.form[key] = text;
  const input = document.querySelector(`[data-field="${key}"]`);
  if (input) input.value = text;
}

function updateMapCoordCard(latText, lngText) {
  const spans = document.querySelectorAll(".map-coord-card span");
  if (spans[0]) spans[0].textContent = `文本${state.form.city || "-"}`;
  if (spans[1]) spans[1].textContent = `缁绢剙瀹抽敍?{latText || "-"}`;
  if (spans[2]) spans[2].textContent = `缂佸繐瀹抽敍?{lngText || "-"}`;
}

function tencentLatLng(lat, lng) {
  return new window.TMap.LatLng(Number(lat), Number(lng));
}

function readServiceRadiusKm() {
  const input = document.querySelector('[data-field="serviceRadiusKm"]');
  const value = input?.value ?? state.form.serviceRadiusKm;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function renderStoreDeliveryCircle(lat = readCoordinate("lat"), lng = readCoordinate("lng")) {
  if (!storeMapState.map || !window.TMap) return;
  const radiusKm = readServiceRadiusKm();
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || radiusKm <= 0) {
    storeMapState.circleLayer?.setMap?.(null);
    storeMapState.circleLayer = null;
    return;
  }
  const geometry = {
    id: "store-service-radius",
    center: tencentLatLng(lat, lng),
    radius: radiusKm * 1000,
    styleId: "serviceRadius"
  };
  if (!storeMapState.circleLayer) {
    storeMapState.circleLayer = new window.TMap.MultiCircle({
      map: storeMapState.map,
      styles: {
        serviceRadius: new window.TMap.CircleStyle({
          color: "rgba(231, 22, 25, 0.14)",
          showBorder: true,
          borderColor: "rgba(231, 22, 25, 0.78)",
          borderWidth: 2
        })
      },
      geometries: [geometry]
    });
  } else {
    storeMapState.circleLayer.updateGeometries([geometry]);
  }
}

function updateStoreMapRangeStatus() {
  const radiusKm = readServiceRadiusKm();
  if (!radiusKm) return;
  setStoreMapStatus("地图操作完成");
}

function setTencentMarker(lat, lng, options = {}) {
  if (!storeMapState.map || !window.TMap) return;
  const position = tencentLatLng(lat, lng);
  if (!storeMapState.markerLayer) {
    storeMapState.markerLayer = new window.TMap.MultiMarker({
      map: storeMapState.map,
      geometries: [{ id: "store", position }]
    });
  } else {
    storeMapState.markerLayer.updateGeometries([{ id: "store", position }]);
  }
  if (options.center !== false) {
    storeMapState.map.setCenter(position);
    storeMapState.map.setZoom(options.zoom || Math.max(storeMapState.map.getZoom(), 15));
  }
  renderStoreDeliveryCircle(lat, lng);
}

async function reverseStoreCoordinates(lat, lng, options = {}) {
  if (options.reverse === false) return;
  try {
    const res = await api.reverseMapLocation({ lat, lng });
    applyMapAddress({
      lat: res.lat ?? lat,
      lng: res.lng ?? lng,
      address: res.formattedAddress || res.address || "",
      title: res.title || res.formattedAddress || res.address || "",
      city: res.addressComponent?.city || "",
      district: res.addressComponent?.district || ""
    }, { center: false, source: "reverse" });
  } catch (err) {
    setStoreMapStatus(err.message || "地图操作失败", true);
  }
}

function setStoreCoordinates(lat, lng, options = {}) {
  const nextLat = Number(lat);
  const nextLng = Number(lng);
  if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) {
    setStoreMapStatus("地图操作完成", true);
    return;
  }
  const latText = formatCoordinate(nextLat);
  const lngText = formatCoordinate(nextLng);
  setStoreField("lat", latText);
  setStoreField("lng", lngText);
  updateMapCoordCard(latText, lngText);
  setTencentMarker(nextLat, nextLng, options);
  const sourceText = options.source === "geolocation" ? "文本" : "文本";
  const radiusKm = readServiceRadiusKm();
  setStoreMapStatus("地图操作完成");
  reverseStoreCoordinates(nextLat, nextLng, options);
}

function applyMapAddress(item = {}, options = {}) {
  const lat = Number(item.lat);
  const lng = Number(item.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  const address = item.address || item.formattedAddress || item.title || "";
  setStoreField("lat", formatCoordinate(lat));
  setStoreField("lng", formatCoordinate(lng));
  if (item.city) setStoreField("city", item.city);
  if (item.district) setStoreField("district", item.district);
  if (address) setStoreField("storeAddress", address);
  updateMapCoordCard(formatCoordinate(lat), formatCoordinate(lng));
  const searchInput = document.querySelector("#store-map-search-input");
  if (searchInput && address) searchInput.value = address;
  setTencentMarker(lat, lng, options);
  const radiusKm = readServiceRadiusKm();
  const suffix = radiusKm ? `文本 ${radiusKm}km` : "";
  setStoreMapStatus("地图操作完成");
}

function renderMapSearchResults(items = []) {
  const box = document.querySelector("#store-map-results");
  if (!box) return;
  if (!items.length) {
    box.innerHTML = `<div class="map-result-empty">暂无数据</div>`;
    box.classList.remove("hidden");
    return;
  }
  box.innerHTML = items.map((item, index) => h`
    <button class="map-result-item" type="button" data-map-result-index="${index}">
      <strong>${escapeHtml(item.title || item.address || "标题")}</strong>
      <span>${escapeHtml([item.city, item.district, item.address].filter(Boolean).join(" 璺?"))}</span>
    </button>
  `).join("");
  box.classList.remove("hidden");
  box.querySelectorAll("[data-map-result-index]").forEach((el) => {
    el.addEventListener("click", () => {
      const item = items[Number(el.dataset.mapResultIndex)] || {};
      applyMapAddress(item, { zoom: 16, source: "search" });
      box.classList.add("hidden");
    });
  });
}

async function runMapSearch() {
  const input = document.querySelector("#store-map-search-input");
  const keyword = String(input?.value || "").trim();
  if (!keyword) {
    setStoreMapStatus("地图操作完成", true);
    return;
  }
  setStoreMapStatus("正在搜索地图 POI POI...");
  try {
    const res = await api.searchMapPoi({
      keyword,
      region: state.form.city || "新增",
      pageSize: 10
    });
    renderMapSearchResults(res.items || []);
    setStoreMapStatus("地图操作完成");
  } catch (err) {
    setStoreMapStatus(err.message || "地图操作失败", true);
  }
}

async function runMapGeocode() {
  const address = String(document.querySelector("#store-map-search-input")?.value || state.form.storeAddress || "").trim();
  if (!address) {
    setStoreMapStatus("地图操作完成", true);
    return;
  }
  setStoreMapStatus("地图操作完成");
  try {
    const res = await api.geocodeMapAddress({ address });
    applyMapAddress({
      ...res,
      title: res.address || address,
      address: res.formattedAddress || address,
      city: res.addressComponent?.city || state.form.city || "",
      district: res.addressComponent?.district || state.form.district || ""
    }, { zoom: 16, source: "geocode" });
  } catch (err) {
    setStoreMapStatus(err.message || "地图操作失败", true);
  }
}

async function loadTencentMapSdk() {
  if (window.TMap) return window.TMap;
  if (storeMapState.sdkPromise) return storeMapState.sdkPromise;
  storeMapState.sdkPromise = api.getMapConfig().then((config) => new Promise((resolve, reject) => {
    if (!config.key) {
      reject(new Error("地图 SDK 加载失败 Key 地图 SDK 加载失败"));
      return;
    }
    const old = document.querySelector("#tencent-map-sdk");
    if (old) old.remove();
    const script = document.createElement("script");
    script.id = "tencent-map-sdk";
    script.src = `https://map.qq.com/api/gljs?v=1.exp&key=${encodeURIComponent(config.key)}`;
    script.onload = () => window.TMap ? resolve(window.TMap) : reject(new Error("地图 SDK 加载失败 SDK 地图 SDK 加载失败"));
    script.onerror = () => reject(new Error("地图 SDK 加载失败 SDK 地图 SDK 加载失败 Key 新增"));
    document.head.appendChild(script);
  }));
  return storeMapState.sdkPromise;
}

async function initStoreMapPicker() {
  if (!isStoreMapPage()) {
    storeMapState.map?.destroy?.();
    storeMapState.map = null;
    storeMapState.marker = null;
    storeMapState.markerLayer = null;
    storeMapState.circleLayer = null;
    return;
  }
  const mapEl = document.querySelector("#store-map");
  if (!mapEl) return;
  try {
    await loadTencentMapSdk();
  } catch (err) {
    setStoreMapStatus(err.message || "地图操作失败", true);
    return;
  }
  if (!isStoreMapPage() || !document.body.contains(mapEl)) return;
  const lat = readCoordinate("lat") ?? 39.9042;
  const lng = readCoordinate("lng") ?? 116.4074;
  storeMapState.map?.destroy?.();
  storeMapState.markerLayer = null;
  storeMapState.circleLayer = null;
  storeMapState.map = new window.TMap.Map(mapEl, {
    center: tencentLatLng(lat, lng),
    zoom: readCoordinate("lat") !== null && readCoordinate("lng") !== null ? 15 : 11,
    pitch: 0,
    rotation: 0,
  });
  if (readCoordinate("lat") !== null && readCoordinate("lng") !== null) {
    setTencentMarker(lat, lng, { center: false });
  }
  storeMapState.map.on("click", (event) => {
    const point = event.latLng;
    const nextLat = typeof point.getLat === "function" ? point.getLat() : point.lat;
    const nextLng = typeof point.getLng === "function" ? point.getLng() : point.lng;
    setStoreCoordinates(nextLat, nextLng, { source: "map", zoom: 16 });
  });

  document.querySelector("#center-map-from-input-btn")?.addEventListener("click", () => {
    const nextLat = readCoordinate("lat");
    const nextLng = readCoordinate("lng");
    if (nextLat === null || nextLng === null) {
      setStoreMapStatus("地图操作完成", true);
      return;
    }
    setStoreCoordinates(nextLat, nextLng, { source: "input" });
  });
  document.querySelector("#store-map-search-btn")?.addEventListener("click", () => runMapSearch());
  document.querySelector("#geocode-address-btn")?.addEventListener("click", () => runMapGeocode());
  document.querySelector('[data-field="serviceRadiusKm"]')?.addEventListener("input", () => {
    renderStoreDeliveryCircle();
    updateStoreMapRangeStatus();
  });
  document.querySelector('[data-field="serviceRadiusKm"]')?.addEventListener("change", () => {
    renderStoreDeliveryCircle();
    updateStoreMapRangeStatus();
  });
  document.querySelector("#store-map-search-input")?.addEventListener("input", () => {
    clearTimeout(storeMapState.searchTimer);
    storeMapState.searchTimer = setTimeout(runMapSearch, 450);
  });

  document.querySelector("#use-current-location-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setStoreMapStatus("地图操作完成", true);
      return;
    }
    setStoreMapStatus("濮濓絽婀懢宄板絿瑜版挸澧犳担宥囩枂...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStoreCoordinates(position.coords.latitude, position.coords.longitude, {
          source: "geolocation",
          reverse: true,
          zoom: 16
        });
      },
      (err) => {
        setStoreMapStatus(err.message || "地图操作失败", true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  });

  renderStoreDeliveryCircle(lat, lng);
  updateStoreMapRangeStatus();
  if (!readServiceRadiusKm()) {
    setStoreMapStatus("地图操作完成");
  }
}

function collectForm() {
  document.querySelectorAll("[data-field]").forEach((el) => {
    state.form[el.dataset.field] = el.value;
  });
  const storeChecks = [...document.querySelectorAll("[data-store-check]")];
  if (storeChecks.length) {
    state.form.warehouseIds = storeChecks.filter((item) => item.checked).map((item) => item.value).join(",");
  }
}

function syncFieldValue(el) {
  if (!el?.dataset?.field) return;
  state.form[el.dataset.field] = el.value;
  if (getTable().key === "productDetails" && el.dataset.field === "primaryCategoryId") {
    state.form.secondaryCategoryId = "";
    render();
  }
}

function syncStoreChecks() {
  const storeChecks = [...document.querySelectorAll("[data-store-check]")];
  if (!storeChecks.length) return;
  state.form.warehouseIds = storeChecks.filter((item) => item.checked).map((item) => item.value).join(",");
}

function validateStoreForm(form = {}) {
  const id = String(form.storeId || form.id || "").trim();
  const name = String(form.storeName || form.name || "").trim();
  const city = String(form.city || "").trim();
  if (!id) return "门店ID不能为空";
  if (id.length < 2 || id.length > 64) return "门店ID长度需要在 2-64 个字符之间";
  if (!name) return "门店名称不能为空";
  if (name.length > 80) return "门店名称不能超过 80 个字符";
  if (city.length > 40) return "城市名称不能超过 40 个字符";
  const stock = Number(form.stock ?? form.totalStock ?? 0);
  if (!Number.isFinite(stock) || stock < 0) return "库存必须是大于等于 0 的数字";
  return "";
}

function validateForm(table) {
  if (table.key === "stores") return validateStoreForm(state.form);
  if (table.key === "catalog") {
    const skuId = String(state.form.skuId || "").trim();
    const stock = Number(state.form.stock);
    if (!skuId) return "SKU ID 不能为空";
    if (!Number.isFinite(stock) || stock < 0) return "库存必须是大于等于 0 的数字";
    return "";
  }
  if (table.key === "productDetails") {
    const skuId = String(state.form.skuId || "").trim();
    const name = String(state.form.name || "").trim();
    const salePrice = Number(state.form.salePrice);
    const originalPrice = Number(state.form.originalPrice);
    const totalStock = Number(state.form.totalStock);
    const galleryImages = splitLines(state.form.images || "");
    const detailImages = splitLines(state.form.detailImages || "");
    if (!skuId) return "SKU ID 不能为空";
    if (!name) return "商品名称不能为空";
    if (!Number.isFinite(salePrice) || salePrice < 0) return "售价必须是大于等于 0 的数字";
    if (!Number.isFinite(originalPrice) || originalPrice < salePrice) return "原价不能小于售价";
    if (!Number.isFinite(totalStock) || totalStock < 0 || !Number.isInteger(totalStock)) return "商品库存必须是大于等于 0 的整数";
    if (galleryImages.length < 1) return "至少上传 1 张商品图";
    if (galleryImages.length > 5) return "商品图最多上传 5 张";
    if (detailImages.length > 30) return "详情图最多上传 30 张";
    return "";
  }
  if (table.key === "categories" || table.key === "subCategories") return validateCategoryInlineForm(state.form, table);
  return "";
}

function collectProductInlinePayload(rowId) {
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  const payload = productPayload(source);
  const row = [...document.querySelectorAll("[data-product-row]")].find((item) => item.dataset.productRow === String(rowId));
  const valueOf = (key, fallback = "") => row?.querySelector(`[data-product-field="${key}"]`)?.value ?? fallback;
  return {
    ...payload,
    skuId: source.skuId || payload.skuId || source.rowId,
    status: source.status || payload.status || "ON",
    primaryCategoryId: valueOf("primaryCategoryId", payload.primaryCategoryId || payload.categoryId || ""),
    secondaryCategoryId: valueOf("secondaryCategoryId", payload.secondaryCategoryId || ""),
    salePrice: valueOf("salePrice", payload.salePrice ?? payload.price ?? 0),
    totalStock: valueOf("totalStock", payload.totalStock ?? source.totalStock ?? 0)
  };
}

function validateProductInlineForm(form = {}) {
  const salePrice = Number(form.salePrice ?? form.price ?? 0);
  const totalStock = Number(form.totalStock ?? form.stock ?? 0);
  if (!Number.isFinite(salePrice) || salePrice < 0) return "售价必须是大于等于 0 的数字";
  if (!Number.isFinite(totalStock) || totalStock < 0 || !Number.isInteger(totalStock)) return "商品库存必须是大于等于 0 的整数";
  return "";
}

function collectStoreInlinePayload(rowId) {
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  const row = [...document.querySelectorAll("[data-store-row]")].find((item) => item.dataset.storeRow === String(rowId));
  const valueOf = (key) => row?.querySelector(`[data-store-field="${key}"]`)?.value ?? "";
  return {
    ...source,
    id: source.id || source.rowId,
    warehouseId: source.id || source.rowId,
    storeId: source.id || source.rowId,
    name: valueOf("name"),
    storeName: valueOf("name"),
    storeAddress: valueOf("storeAddress"),
    status: valueOf("status") || "ON",
    serviceRadiusKm: valueOf("serviceRadiusKm"),
    city: source.city || "",
    district: source.district || "",
    lat: source.lat,
    lng: source.lng,
    businessHours: source.businessHours || "09:00-23:00",
    serviceAreaPolygon: Array.isArray(source.serviceAreaPolygon)
      ? source.serviceAreaPolygon
          .map((point) => {
            if (Array.isArray(point)) return `${point[0]},${point[1]}`;
            return `${point.lat},${point.lng}`;
          })
          .join(";")
      : String(source.serviceAreaPolygon || "")
  };
}

function collectCategoryInlinePayload(rowId) {
  const table = getTable();
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  const row = [...document.querySelectorAll("[data-category-row]")].find((item) => item.dataset.categoryRow === String(rowId));
  const valueOf = (key) => row?.querySelector(`[data-category-field="${key}"]`)?.value ?? "";
  if (table.key === "subCategories") {
    return {
      ...source,
      id: source.id || source.subCategoryId || source.rowId,
      subCategoryId: source.id || source.subCategoryId || source.rowId,
      primaryCategoryId: valueOf("primaryCategoryId"),
      categoryId: valueOf("primaryCategoryId"),
      name: valueOf("name"),
      icon: valueOf("icon"),
      sortOrder: source.sortOrder ?? source.sort ?? 0,
      status: valueOf("status") || "ON"
    };
  }
  return {
    ...source,
    id: source.id || source.categoryId || source.rowId,
    categoryId: source.id || source.categoryId || source.rowId,
    name: valueOf("name"),
    icon: valueOf("icon"),
    sortOrder: source.sortOrder ?? source.sort ?? 0,
    status: valueOf("status") || "ON"
  };
}

function collectZoneInlinePayload(rowId) {
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  const row = [...document.querySelectorAll("[data-zone-row]")].find((item) => item.dataset.zoneRow === String(rowId));
  const valueOf = (key) => row?.querySelector(`[data-zone-field="${key}"]`)?.value ?? "";
  return {
    ...source,
    type: zoneTypeOf(),
    id: source.id || source.zoneId || source.rowId,
    zoneId: source.id || source.zoneId || source.rowId,
    zoneName: valueOf("zoneName"),
    subtitle: valueOf("subtitle"),
    bannerImage: valueOf("bannerImage"),
    backgroundImage: valueOf("backgroundImage"),
    themeColor: valueOf("themeColor") || "#E71619",
    sortOrder: valueOf("sortOrder"),
    status: valueOf("status") || "ON"
  };
}

function validateCategoryInlineForm(form = {}, table = getTable()) {
  const name = String(form.name || form.categoryName || "").trim();
  if (!name) return "分类名称不能为空";
  if (name.length > 80) return "分类名称不能超过 80 个字符";
  if (table.key === "subCategories" && !String(form.primaryCategoryId || form.parentId || "").trim()) return "请选择一级分类";
  const sortOrder = Number(form.sortOrder ?? 0);
  if (!Number.isFinite(sortOrder) || !Number.isInteger(sortOrder)) return "排序必须是整数";
  return "";
}

function validateZoneInlineForm(form = {}) {
  const zoneName = String(form.name || form.zoneName || "").trim();
  const sortOrder = Number(form.sortOrder ?? 0);
  if (!zoneName) return "专区名称不能为空";
  if (zoneName.length > 80) return "专区名称不能超过 80 个字符";
  if (!Number.isFinite(sortOrder) || !Number.isInteger(sortOrder)) return "排序必须是整数";
  return "";
}

function refreshProductSelectionUi() {
  const selectedCount = selectedProductRows().length;
  const countEl = document.querySelector("#product-selected-count");
  if (countEl) countEl.textContent = String(selectedCount);
  document.querySelectorAll("[data-product-bulk], #bulk-primary-category, #bulk-secondary-category").forEach((el) => {
    el.disabled = selectedCount === 0;
  });
}

function updateSecondarySelect(primarySelect) {
  const row = primarySelect.closest("[data-product-row]");
  const secondary = row?.querySelector('[data-product-field="secondaryCategoryId"]');
  if (!secondary) return;
  secondary.innerHTML = subCategoryOptions(primarySelect.value, "");
}

async function saveProductForms(forms) {
  const table = getTable();
  for (const form of forms) {
    const validationError = validateProductInlineForm(form);
    if (validationError) throw new Error(validationError);
    await table.save(form, { storeId: state.storeId, account: state.account });
  }
  state.selectedProductIds.clear();
  await loadRows();
}

async function runProductBulkAction(action) {
  const rows = selectedProductRows();
  if (!rows.length) {
      setError("请检查输入内容");
    return;
  }
  const forms = rows.map((item) => collectProductInlinePayload(item.rowId));
  if (action === "price") {
    const value = prompt("请输入数值");
    if (value === null) return;
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0) {
      setError("请检查输入内容");
      return;
    }
    forms.forEach((form) => { form.salePrice = price; });
  }
  if (action === "stock") {
    const value = prompt("请输入数值");
    if (value === null) return;
    const stock = Number(value);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      setError("请检查输入内容");
      return;
    }
    forms.forEach((form) => { form.totalStock = stock; });
  }
  if (action === "on") {
    forms.forEach((form) => { form.status = "ON"; });
  }
  if (action === "off") {
    forms.forEach((form) => { form.status = "OFF"; });
  }
  if (action === "category") {
    const primaryCategoryId = document.querySelector("#bulk-primary-category")?.value || "";
    const secondaryCategoryId = document.querySelector("#bulk-secondary-category")?.value || "";
    if (!primaryCategoryId) {
      setError("请检查输入内容");
      return;
    }
    forms.forEach((form) => {
      form.primaryCategoryId = primaryCategoryId;
      form.secondaryCategoryId = secondaryCategoryId;
    });
  }
  await saveProductForms(forms);
}

function collectCatalogInlinePayload(rowId, overrides = {}) {
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  const row = [...document.querySelectorAll("[data-catalog-row]")].find((item) => item.dataset.catalogRow === String(rowId));
  const valueOf = (key, fallback = "") => {
    if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
    return row?.querySelector(`[data-catalog-field="${key}"]`)?.value ?? fallback;
  };
  return {
    skuId: source.skuId || source.rowId,
    stock: valueOf("stock", source.stock ?? 0),
    status: source.status === "UNLINKED" ? "ON" : (source.status || "ON"),
    ...overrides
  };
}

function validateCatalogInlineForm(form = {}) {
  const stock = Number(form.stock ?? form.totalStock ?? 0);
  if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return "门店库存必须是大于等于 0 的整数";
  return "";
}

function bindCommonEvents() {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.nav.replace(/^#/, "")));
  });
  document.querySelectorAll("[data-disabled-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      state.error = "功能待接入";
      render();
    });
  });
  document.querySelector("#logout-btn")?.addEventListener("click", () => {
    clearSession();
    renderLogin();
  });
  document.querySelector("#refresh-btn")?.addEventListener("click", () => withLoading(async () => {
    await loadStores();
    await loadRouteData();
  }));
  document.querySelector("#top-store-selector")?.addEventListener("change", (event) => withLoading(async () => {
    state.storeId = event.target.value;
    await loadRouteData();
  }));
}

function bindSupportEvents() {
  document.querySelectorAll("[data-support-status]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      state.supportStatus = el.dataset.supportStatus || "ALL";
      state.supportActiveId = "";
      await loadSupportData();
    }));
  });
  document.querySelectorAll("[data-support-open]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      state.supportActiveId = el.dataset.supportOpen || "";
      state.route.id = state.supportActiveId;
      await loadSupportData({ silent: true });
      history.replaceState(null, "", `#/support/${encodeURIComponent(state.supportActiveId)}`);
    }));
  });
  document.querySelector("#support-keyword")?.addEventListener("input", (event) => {
    state.supportKeyword = event.target.value;
  });
  document.querySelector("#support-search-btn")?.addEventListener("click", () => withLoading(async () => {
    state.supportActiveId = "";
    await loadSupportData();
  }));
  document.querySelector("#support-keyword")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      document.querySelector("#support-search-btn")?.click();
    }
  });
  document.querySelector("#support-reply-input")?.addEventListener("input", (event) => {
    state.supportReply = event.target.value;
  });
  document.querySelector("#support-send-btn")?.addEventListener("click", () => withLoading(async () => {
    const content = String(document.querySelector("#support-reply-input")?.value || "").trim();
    if (!state.supportActiveId || !content) return;
    await api.sendSupportMessage({ conversationId: state.supportActiveId, content });
    state.supportReply = "";
    await loadSupportData();
  }));
  document.querySelector("#support-refresh-btn")?.addEventListener("click", () => withLoading(async () => {
    await loadSupportData({ silent: true });
  }));
  document.querySelector("#support-close-btn")?.addEventListener("click", () => withLoading(async () => {
    if (!state.supportActiveId) return;
      if (!confirm("确认执行该操作吗？")) return;
    await api.closeSupportConversation(state.supportActiveId);
    await loadSupportData({ silent: true });
  }));
  const list = document.querySelector("#support-message-list");
  if (list) list.scrollTop = list.scrollHeight;
}

function bindTableEvents() {
  document.querySelector("#store-selector")?.addEventListener("change", async (event) => {
    state.storeId = event.target.value;
    await withLoading(loadRows);
  });
  document.querySelector("#order-store-selector")?.addEventListener("change", async (event) => {
    state.orderStoreId = event.target.value;
    await withLoading(loadRows);
  });
  document.querySelector("#create-btn")?.addEventListener("click", () => navigate(`/create/${getTable().key}`));
  document.querySelector("#row-search")?.addEventListener("input", (event) => {
    const keyword = String(event.target.value || "").trim().toLowerCase();
    document.querySelectorAll("#rows-body tr, #rows-body [data-keyword]").forEach((row) => {
      row.classList.toggle("hidden", keyword && !String(row.dataset.keyword || "").includes(keyword));
    });
  });
  document.querySelector("#category-manager-search")?.addEventListener("input", (event) => {
    const keyword = String(event.target.value || "").trim().toLowerCase();
    document.querySelectorAll(".store-category-tree [data-keyword]").forEach((row) => {
      row.classList.toggle("hidden", keyword && !String(row.dataset.keyword || "").includes(keyword));
    });
  });
  document.querySelectorAll("[data-category-manager-id]").forEach((el) => {
    el.addEventListener("click", () => {
      const level = el.dataset.categoryManagerLevel || "primary";
      const id = el.dataset.categoryManagerId || "";
      if (level === "primary") {
        if (state.categoryManagerExpandedIds.has(id)) {
          state.categoryManagerExpandedIds.delete(id);
        } else {
          state.categoryManagerExpandedIds.add(id);
        }
      }
      state.categoryManagerSelection = {
        level,
        id
      };
      render();
    });
  });
  document.querySelectorAll("[data-product-filter]").forEach((el) => {
    el.addEventListener("click", () => {
      state.productFilter = el.dataset.productFilter || "ALL";
      render();
    });
  });
  document.querySelector("#product-select-all")?.addEventListener("change", (event) => {
    const visibleIds = [...document.querySelectorAll("#rows-body tr:not(.hidden)")].map((row) => String(row.dataset.productRow || "")).filter(Boolean);
    visibleIds.forEach((id) => {
      if (event.target.checked) state.selectedProductIds.add(id);
      else state.selectedProductIds.delete(id);
    });
    render();
  });
  document.querySelectorAll("[data-product-check]").forEach((el) => {
    el.addEventListener("change", () => {
      const id = String(el.dataset.productCheck || "");
      if (el.checked) state.selectedProductIds.add(id);
      else state.selectedProductIds.delete(id);
      refreshProductSelectionUi();
    });
  });
  document.querySelectorAll('[data-product-field="primaryCategoryId"]').forEach((el) => {
    el.addEventListener("change", () => updateSecondarySelect(el));
  });
  document.querySelector("#bulk-primary-category")?.addEventListener("change", (event) => {
    const secondary = document.querySelector("#bulk-secondary-category");
    if (secondary) secondary.innerHTML = subCategoryOptions(event.target.value, "");
  });
  document.querySelectorAll("[data-product-bulk]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      await runProductBulkAction(el.dataset.productBulk);
    }));
  });
  document.querySelectorAll("[data-catalog-filter]").forEach((el) => {
    el.addEventListener("click", () => {
      state.catalogFilter = el.dataset.catalogFilter || "ALL";
      render();
    });
  });
  document.querySelectorAll("[data-store-product-store]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      state.storeId = el.dataset.storeProductStore || "";
      await loadRows();
    }));
  });
  document.querySelectorAll("[data-order-filter]").forEach((el) => {
    el.addEventListener("click", () => {
      state.orderFilter = el.dataset.orderFilter || "ALL";
      render();
    });
  });
  document.querySelectorAll("[data-catalog-inline-save]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      const row = el.closest("[data-catalog-row]");
      const stockInput = row?.querySelector('[data-catalog-field="stock"]');
      await saveCatalogRow(el.dataset.catalogInlineSave, { stock: stockInput?.value ?? "" });
    }));
  });
  document.querySelectorAll("[data-catalog-link]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      const source = state.rows.find((item) => String(item.rowId) === String(el.dataset.catalogLink)) || {};
      const maxAssignable = catalogAvailableHint(source);
    const value = prompt("请输入数值");
      if (value === null) return;
      await saveCatalogRow(el.dataset.catalogLink, { stock: Number(value), status: "ON" });
    }));
  });
  document.querySelectorAll("[data-catalog-unlink]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      if (!confirm("确认执行该操作吗？")) return;
      await unlinkCatalogRow(el.dataset.catalogUnlink);
    }));
  });
  document.querySelectorAll("[data-product-store-modal]").forEach((el) => {
    el.addEventListener("click", () => {
      state.productStoreModalSku = el.dataset.productStoreModal || "";
      state.productStoreModalMode = el.dataset.productStoreMode || "linked";
      state.selectedProductStoreIds.clear();
      render();
    });
  });
  document.querySelector("#product-store-modal-close")?.addEventListener("click", () => {
    state.productStoreModalSku = "";
    state.selectedProductStoreIds.clear();
    render();
  });
  document.querySelectorAll("[data-product-store-check]").forEach((el) => {
    el.addEventListener("change", () => {
      const id = String(el.dataset.productStoreCheck || "");
      if (el.checked) state.selectedProductStoreIds.add(id);
      else state.selectedProductStoreIds.delete(id);
      render();
    });
  });
  document.querySelector("#product-store-clear")?.addEventListener("click", () => withLoading(async () => {
    const item = activeProductStoreModalItem();
    const stores = item?.inventorySummary?.stores || [];
    if (!stores.length) return;
      if (!confirm("确认执行该操作吗？")) return;
    for (const store of stores) {
      await saveProductStoreInventory(store.storeId, 0, false);
    }
    await loadRows();
  }));
  document.querySelector("#product-store-bulk-unlink")?.addEventListener("click", () => withLoading(async () => {
    const ids = [...state.selectedProductStoreIds];
    if (!ids.length) return;
      if (!confirm("确认执行该操作吗？")) return;
    for (const storeId of ids) {
      await unlinkProductStoreInventory(storeId, false);
    }
    state.selectedProductStoreIds.clear();
    await loadRows();
  }));
  document.querySelector("#product-store-bulk-link")?.addEventListener("click", () => withLoading(async () => {
    const ids = [...state.selectedProductStoreIds];
    if (!ids.length) return;
    const value = prompt("请输入数值");
    if (value === null) return;
    const stock = Number(value);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      setError("请检查输入内容");
      return;
    }
    for (const storeId of ids) {
      await saveProductStoreInventory(storeId, stock, false);
    }
    state.selectedProductStoreIds.clear();
    await loadRows();
  }));
  document.querySelectorAll("[data-product-store-save]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      const storeId = el.dataset.productStoreSave;
      const row = el.closest("[data-product-store-row]");
      const input = row?.querySelector("[data-product-store-stock]");
      await saveProductStoreInventory(storeId, Number(input?.value || 0));
    }));
  });
  document.querySelectorAll("[data-product-store-link]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      const storeId = el.dataset.productStoreLink;
      const row = el.closest("[data-product-store-row]");
      const input = row?.querySelector("[data-product-store-stock]");
      await saveProductStoreInventory(storeId, Number(input?.value || 0));
    }));
  });
  document.querySelectorAll("[data-product-store-unlink]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      if (!confirm("确认执行该操作吗？")) return;
      await unlinkProductStoreInventory(el.dataset.productStoreUnlink);
    }));
  });
  document.querySelectorAll("[data-edit]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/edit/${getTable().key}/${encodeURIComponent(el.dataset.edit)}`));
  });
  document.querySelectorAll("[data-product-inline-edit]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/edit/productDetails/${encodeURIComponent(el.dataset.productInlineEdit)}`));
  });
  document.querySelectorAll("[data-product-inline-save]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectProductInlinePayload(el.dataset.productInlineSave);
      const validationError = validateProductInlineForm(form);
      if (validationError) {
        setError(validationError);
        return;
      }
      await withLoading(async () => {
        await table.save(form, { storeId: state.storeId, account: state.account });
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-product-inline-toggle]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectProductInlinePayload(el.dataset.productInlineToggle);
      form.status = form.status === "ON" ? "OFF" : "ON";
      await withLoading(async () => {
        await table.save(form, { storeId: state.storeId, account: state.account });
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-product-inline-delete]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectProductInlinePayload(el.dataset.productInlineDelete);
      if (!confirm("确认执行该操作吗？")) return;
      await withLoading(async () => {
        await table.remove(form, { storeId: state.storeId, account: state.account });
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-store-inline-edit]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/edit/stores/${encodeURIComponent(el.dataset.storeInlineEdit)}`));
  });
  document.querySelectorAll("[data-store-inline-save]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectStoreInlinePayload(el.dataset.storeInlineSave);
      const validationError = validateStoreForm(form);
      if (validationError) {
        setError(validationError);
        return;
      }
      const payload = table.toPayload ? table.toPayload(form) : form;
      await withLoading(async () => {
        await table.save(payload, { storeId: state.storeId, account: state.account });
        await loadStores();
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-category-inline-edit]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/edit/${getTable().key}/${encodeURIComponent(el.dataset.categoryInlineEdit)}`));
  });
  document.querySelectorAll("[data-category-inline-save]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectCategoryInlinePayload(el.dataset.categoryInlineSave);
      const validationError = validateCategoryInlineForm(form, table);
      if (validationError) {
        setError(validationError);
        return;
      }
      const payload = table.toPayload ? table.toPayload(form) : form;
      await withLoading(async () => {
        await table.save(payload, { storeId: state.storeId, account: state.account });
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-category-upload]").forEach((el) => {
    el.addEventListener("click", () => {
      const targetId = String(el.dataset.categoryUpload || "");
      const input = [...document.querySelectorAll("[data-category-upload-input]")]
        .find((item) => String(item.dataset.categoryUploadInput || "") === targetId);
      input?.click();
    });
  });
  document.querySelectorAll("[data-category-upload-input]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const uploaded = await uploadImage(file);
        const url = uploaded.relativeUrl || uploaded.url || "";
        const cell = input.closest("[data-inline-image-cell]");
        const hidden = cell?.querySelector('[data-category-field="icon"]');
        if (hidden) hidden.value = url;
        const oldImage = cell?.querySelector("img");
        if (oldImage) {
          oldImage.src = url;
        } else {
          const empty = cell?.querySelector(".inline-image-empty");
          empty?.remove();
          cell?.insertAdjacentHTML("afterbegin", `<img src="${escapeHtml(url)}" alt="" />`);
        }
        const preview = cell?.querySelector("[data-category-preview]");
        preview?.removeAttribute("disabled");
        if (preview) preview.dataset.categoryPreview = url;
        input.value = "";
      } catch (err) {
        setError(err);
      }
    });
  });
  document.querySelectorAll("[data-category-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      const url = el.dataset.categoryPreview;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    });
  });
  document.querySelectorAll("[data-zone-inline-edit]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/edit/${getTable().key}/${encodeURIComponent(el.dataset.zoneInlineEdit)}`));
  });
  document.querySelectorAll("[data-zone-inline-save]").forEach((el) => {
    el.addEventListener("click", async () => {
      const table = getTable();
      const form = collectZoneInlinePayload(el.dataset.zoneInlineSave);
      const validationError = validateZoneInlineForm(form);
      if (validationError) {
        setError(validationError);
        return;
      }
      const payload = table.toPayload ? table.toPayload(form) : form;
      await withLoading(async () => {
        await table.save(payload, { storeId: state.storeId, account: state.account });
        await loadRows();
      });
    });
  });
  document.querySelectorAll("[data-inline-image-upload]").forEach((el) => {
    el.addEventListener("click", () => {
      const rowId = String(el.dataset.inlineImageUpload || "");
      const field = String(el.dataset.inlineImageField || "");
      const input = [...document.querySelectorAll("[data-inline-image-upload-input]")]
        .find((item) => String(item.dataset.inlineImageUploadInput || "") === rowId && String(item.dataset.inlineImageField || "") === field);
      input?.click();
    });
  });
  document.querySelectorAll("[data-inline-image-upload-input]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const uploaded = await uploadImage(file);
        const url = uploaded.relativeUrl || uploaded.url || "";
        const field = String(input.dataset.inlineImageField || "");
        const cell = input.closest("[data-inline-image-cell]");
        const hidden = cell?.querySelector(`[data-zone-field="${field}"]`);
        if (hidden) hidden.value = url;
        const oldImage = cell?.querySelector("img");
        if (oldImage) {
          oldImage.src = url;
        } else {
          const empty = cell?.querySelector(".inline-image-empty");
          empty?.remove();
          cell?.insertAdjacentHTML("afterbegin", `<img src="${escapeHtml(url)}" alt="" />`);
        }
        const preview = cell?.querySelector("[data-inline-image-preview]");
        preview?.removeAttribute("disabled");
        if (preview) preview.dataset.inlineImagePreview = url;
        input.value = "";
      } catch (err) {
        setError(err);
      }
    });
  });
  document.querySelectorAll("[data-inline-image-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      const url = el.dataset.inlineImagePreview;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    });
  });
}

function bindEditEvents() {
  document.querySelector("#zone-add-search")?.addEventListener("input", (event) => {
    const keyword = String(event.target.value || "").trim().toLowerCase();
    document.querySelectorAll("#zone-add-body tr").forEach((row) => {
      row.classList.toggle("hidden", keyword && !String(row.dataset.keyword || "").includes(keyword));
    });
  });
  document.querySelectorAll("[data-zone-add-check]").forEach((el) => {
    el.addEventListener("change", () => {
      const skuId = String(el.dataset.zoneAddCheck || "");
      if (el.checked) state.selectedZoneAddSkuIds.add(skuId);
      else state.selectedZoneAddSkuIds.delete(skuId);
      render();
    });
  });
  document.querySelectorAll("[data-zone-sku-check]").forEach((el) => {
    el.addEventListener("change", () => {
      const id = String(el.dataset.zoneSkuCheck || "");
      if (el.checked) state.selectedZoneSkuIds.add(id);
      else state.selectedZoneSkuIds.delete(id);
      render();
    });
  });
  document.querySelector("#zone-add-selected")?.addEventListener("click", () => withLoading(async () => {
    const skuIds = [...state.selectedZoneAddSkuIds];
    if (!skuIds.length) return;
    for (const skuId of skuIds) {
      await api.upsertZoneSku({
        type: zoneTypeOf(),
        zoneId: state.form.id || state.form.zoneId,
        skuId,
        status: "ON"
      });
    }
    state.selectedZoneAddSkuIds.clear();
    await reloadZoneForm();
  }));
  document.querySelector("#zone-sku-batch-on")?.addEventListener("click", () => withLoading(async () => {
    await api.batchZoneSkus({ type: zoneTypeOf(), ids: [...state.selectedZoneSkuIds], action: "ON" });
    state.selectedZoneSkuIds.clear();
    await reloadZoneForm();
  }));
  document.querySelector("#zone-sku-batch-off")?.addEventListener("click", () => withLoading(async () => {
    await api.batchZoneSkus({ type: zoneTypeOf(), ids: [...state.selectedZoneSkuIds], action: "OFF" });
    state.selectedZoneSkuIds.clear();
    await reloadZoneForm();
  }));
  document.querySelector("#zone-sku-batch-delete")?.addEventListener("click", () => withLoading(async () => {
    const ids = [...state.selectedZoneSkuIds];
    if (!ids.length) return;
      if (!confirm("确认执行该操作吗？")) return;
    await api.batchZoneSkus({ type: zoneTypeOf(), ids, action: "DELETE" });
    state.selectedZoneSkuIds.clear();
    await reloadZoneForm();
  }));
  document.querySelectorAll("[data-zone-sku-save]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      await api.upsertZoneSku(collectZoneSkuPayload(el.dataset.zoneSkuSave));
      await reloadZoneForm();
    }));
  });
  document.querySelectorAll("[data-zone-sku-delete]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      if (!confirm("确认执行该操作吗？")) return;
      await api.deleteZoneSku({ type: zoneTypeOf(), zoneSkuId: el.dataset.zoneSkuDelete });
      await reloadZoneForm();
    }));
  });
  document.querySelector("#store-selector")?.addEventListener("change", async (event) => {
    state.storeId = event.target.value;
    await withLoading(loadForm);
  });
  document.querySelectorAll("[data-field]").forEach((el) => {
    el.addEventListener("input", () => syncFieldValue(el));
    el.addEventListener("change", () => syncFieldValue(el));
  });
  document.querySelectorAll("[data-store-check]").forEach((el) => {
    el.addEventListener("change", syncStoreChecks);
  });
  document.querySelectorAll("[data-form-image-cell]").forEach((el) => {
    el.addEventListener("click", () => {
      if (el.classList.contains("readonly")) return;
      const key = el.dataset.formImageCell;
      const input = [...document.querySelectorAll("[data-upload]")]
        .find((item) => item.dataset.upload === key);
      input?.click();
    });
  });
  document.querySelector("#save-btn")?.addEventListener("click", async () => {
    const table = getTable();
    collectForm();
    const validationError = validateForm(table);
    if (validationError) {
      setError(validationError);
      return;
    }
    const payload = table.toPayload ? table.toPayload(state.form) : { ...state.form };
    await withLoading(async () => {
      await table.save(payload, { storeId: state.storeId, account: state.account });
      navigate(`/table/${table.key}`);
    });
  });
  document.querySelector("#delete-btn")?.addEventListener("click", async () => {
    const table = getTable();
      if (!confirm("确认执行该操作吗？")) return;
    collectForm();
    const payload = { ...state.form };
    await withLoading(async () => {
      await table.remove(payload, { storeId: state.storeId, account: state.account });
      navigate(`/table/${table.key}`);
    });
  });
  document.querySelectorAll("[data-upload]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      collectForm();
      await withLoading(async () => {
        const uploaded = await uploadImage(file);
        state.form[input.dataset.upload] = uploaded.relativeUrl || uploaded.url || "";
        render();
      });
    });
  });
  document.querySelectorAll("[data-upload-list]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      collectForm();
      await withLoading(async () => {
        const current = splitLines(state.form[input.dataset.uploadList] || "");
        const table = getTable();
        const field = table.fields.find((item) => item.key === input.dataset.uploadList);
        if (field?.maxItems && current.length >= Number(field.maxItems)) {
          throw new Error("文本");
        }
        const uploaded = await uploadImage(file);
        current.push(uploaded.relativeUrl || uploaded.url || "");
        state.form[input.dataset.uploadList] = current.join(";");
        render();
      });
    });
  });
  document.querySelectorAll("[data-remove-image]").forEach((btn) => {
    btn.addEventListener("click", () => {
      collectForm();
      const key = btn.dataset.removeImage;
      const images = splitLines(state.form[key] || "");
      images.splice(Number(btn.dataset.index || 0), 1);
      state.form[key] = images.join(";");
      render();
    });
  });
  document.querySelectorAll("[data-order-action]").forEach((btn) => {
    btn.addEventListener("click", () => withLoading(async () => {
      await api.progressOrder({ orderId: state.form.orderId, action: btn.dataset.orderAction });
      await loadForm();
    }));
  });
  document.querySelectorAll("[data-review]").forEach((btn) => {
    btn.addEventListener("click", () => withLoading(async () => {
      await api.reviewAfterSale({
        afterSaleId: state.form.afterSaleId,
        decision: btn.dataset.review,
        reviewer: state.account?.username || "admin-html",
        remark: btn.dataset.review === "APPROVE" ? "HTML文本" : "HTML文本",
        approvedAmount: Number(state.form.requestedAmount || 0)
      });
      await loadForm();
    }));
  });
  document.querySelectorAll("[data-refund-request]").forEach((btn) => {
    btn.addEventListener("click", () => withLoading(async () => {
      await api.requestAfterSaleRefund({
        afterSaleId: state.form.afterSaleId,
        operator: state.account?.username || "admin-html",
        reason: "AFTERSALE_REFUND"
      });
      await loadForm();
    }));
  });
  document.querySelectorAll("[data-after-action]").forEach((btn) => {
    btn.addEventListener("click", () => withLoading(async () => {
      await api.progressAfterSale({
        afterSaleId: state.form.afterSaleId,
        action: btn.dataset.afterAction,
        operator: state.account?.username || "admin-html",
        remark: `HTML缁狅紕鎮婇崣鐗堝⒔鐞?${btn.dataset.afterAction}`
      });
      await loadForm();
    }));
  });
  document.querySelectorAll("[data-reverse-action]").forEach((btn) => {
    btn.addEventListener("click", () => withLoading(async () => {
      await api.progressReverseOrder({
        reverseOrderId: state.form.reverseOrderId,
        action: btn.dataset.reverseAction
      });
      await loadForm();
    }));
  });
}

window.addEventListener("hashchange", async () => {
  state.route = parseHash();
  await withLoading(loadRouteData).catch(() => {});
});

ensureCountdownTimer();
bootstrap();
