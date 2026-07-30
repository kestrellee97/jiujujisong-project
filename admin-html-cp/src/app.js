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
  allProducts: [],
  storeId: "",
  rows: [],
  form: {},
  productFilter: "ALL",
  catalogFilter: "ALL",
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

const SIDEBAR_SECTIONS = [
  {
    label: "商品管理",
    icon: "bag",
    items: [
      { label: "商品列表", table: "productDetails" },
      { label: "商品管家", table: "catalog" }
    ]
  },
  {
    label: "顾客管理",
    icon: "user",
    items: [
      { label: "顾客评价" },
      { label: "粉丝群管理" },
      { label: "消息权益中心", wide: true }
    ]
  },
  {
    label: "订单管理",
    icon: "order",
    items: [
      { label: "今日待办", table: "orders" },
      { label: "预订单", table: "orderReservations" },
      { label: "全部订单", table: "orders" }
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
  {
    label: "安心闪购",
    icon: "shield",
    route: ""
  },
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
  return Boolean(item.table && state.route.table === item.table);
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
  if (parts[0] === "table") return { page: "table", table: parts[1] || "stores" };
  if (parts[0] === "edit") return { page: "edit", table: parts[1] || "stores", id: decodeURIComponent(parts[2] || "") };
  if (parts[0] === "create") return { page: "create", table: parts[1] || "stores" };
  return { page: "home" };
}

function navigate(path) {
  location.hash = path;
}

function setError(error) {
  state.error = error?.message || error || "";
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
    await loadStores();
    await loadRouteData();
    render();
  } catch (_err) {
    clearSession();
    renderLogin();
  }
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
  if (state.route.page === "edit" || state.route.page === "create") {
    await loadForm();
  }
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
    const [categoryRes, subCategoryRes] = await Promise.all([
      api.listCategories(),
      api.listSubCategories({}).catch(() => ({ categories: [] }))
    ]);
    state.categories = categoryRes.categories || [];
    state.subCategories = subCategoryRes.categories || subCategoryRes.subCategories || [];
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
    const [categoryRes, subCategoryRes] = await Promise.all([
      api.listCategories(),
      api.listSubCategories({}).catch(() => ({ categories: [] }))
    ]);
    state.categories = categoryRes.categories || [];
    state.subCategories = subCategoryRes.categories || subCategoryRes.subCategories || [];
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
        <h1>酒局急送管理台</h1>
        <p>维护店铺、商品、库存、订单履约和售后数据。</p>
        <div class="form-row">
          <div class="form-label">后端地址</div>
          <input id="login-base-url" class="input" value="${escapeHtml(getBaseUrl())}" />
        </div>
        <div class="form-row">
          <div class="form-label">账号</div>
          <input id="login-username" class="input" value="admin" />
        </div>
        <div class="form-row">
          <div class="form-label">密码</div>
          <input id="login-password" class="input" type="password" value="admin123456" />
        </div>
        <button id="login-submit" class="btn primary" style="width:100%;margin-top:8px;">登录</button>
        <div id="login-error" class="notice error hidden" style="margin-top:14px;"></div>
      </section>
    </main>
  `;
  document.querySelector("#login-submit").addEventListener("click", async () => {
    const errorEl = document.querySelector("#login-error");
    errorEl.classList.add("hidden");
    try {
      setBaseUrl(document.querySelector("#login-base-url").value);
      await loginAdmin({
        username: document.querySelector("#login-username").value,
        password: document.querySelector("#login-password").value
      });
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
        ${state.route.page === "table" ? renderTablePage() : ""}
        ${state.route.page === "edit" || state.route.page === "create" ? renderEditPage() : ""}
        ${renderProductStoreModal()}
      </main>
    </div>
  `;
  bindCommonEvents();
  if (state.route.page === "support") bindSupportEvents();
  if (state.route.page === "table") bindTableEvents();
  if (state.route.page === "edit" || state.route.page === "create") bindEditEvents();
  initStoreMapPicker();
  updateDeliveryCountdowns();
}

function renderSidebar() {
  return h`
    <aside class="sidebar">
      <div class="side-scroll">
        <button class="side-main-link ${state.route.page === "home" ? "active" : ""}" data-nav="#/">
          ${sidebarIcon("home")}
          <span>商家首页</span>
        </button>
        <button class="side-main-link ${state.route.page === "support" ? "active" : ""}" data-nav="#/support">
          ${sidebarIcon("user")}
          <span>在线客服</span>
          ${supportUnreadCount() ? `<span class="side-count">${supportUnreadCount()}</span>` : ""}
        </button>
        ${SIDEBAR_SECTIONS.map((section) => h`
          <section class="side-group">
            ${section.route !== undefined && !section.items?.length
              ? renderSidebarItem({ label: section.label, route: section.route, icon: section.icon }, "side-main-link")
              : h`
                <div class="side-group-head">
                  ${sidebarIcon(section.icon)}
                  <span>${escapeHtml(section.label)}</span>
                  <span class="side-chevron">⌃</span>
                </div>
                <div class="side-subgrid">
                  ${(section.items || []).map((item) => renderSidebarItem(item)).join("")}
                </div>
              `}
          </section>
        `)
        .join("")}
      </div>
      <div class="side-collapse">
        ${sidebarIcon("store")}
        <span>向左收起</span>
      </div>
    </aside>
  `;
}

function renderTopbar() {
  const title =
    state.route.page === "home"
      ? "管理首页"
      : state.route.page === "support"
        ? "在线客服"
      : state.route.page === "create"
        ? `新增${getTable().title}`
        : state.route.page === "edit"
          ? `编辑${getTable().title}`
          : getTable().title;
  return h`
    <section class="topbar">
      <div>
        <div class="page-title">${escapeHtml(title)}</div>
        <div class="page-sub">当前后端：${escapeHtml(getBaseUrl())}${state.loading ? " · 加载中..." : ""}</div>
      </div>
      <div class="top-actions">
        <button class="btn" id="refresh-btn">刷新</button>
        <button class="btn ghost" id="logout-btn">退出</button>
      </div>
    </section>
  `;
}

function renderHome() {
  const tables = getVisibleTables();
  return h`
    <div class="grid stats-grid">
      <section class="card stat-card">
        <div class="stat-title">可管理店铺</div>
        <div class="stat-value">${state.stores.length}</div>
      </section>
      <section class="card stat-card">
        <div class="stat-title">账号角色</div>
        <div class="stat-value">${escapeHtml(state.account?.role || "-")}</div>
      </section>
      <section class="card stat-card">
        <div class="stat-title">维护模块</div>
        <div class="stat-value">${tables.length}</div>
      </section>
      <section class="card stat-card">
        <div class="stat-title">当前店铺</div>
        <div class="stat-value" style="font-size:20px;">${escapeHtml(currentStore()?.name || "-")}</div>
      </section>
    </div>
    <div class="grid module-grid">
      ${tables
        .map((table) => h`
          <section class="card module-card" data-nav="#/table/${table.key}">
            <div class="module-title">${escapeHtml(table.title)}</div>
            <div class="module-desc">${escapeHtml(table.desc)}</div>
            <div class="module-foot">进入维护 →</div>
          </section>
        `)
        .join("")}
    </div>
  `;
}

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
        <input id="support-keyword" class="input" value="${escapeHtml(state.supportKeyword)}" placeholder="搜索用户、订单号、商品、消息" />
        <button class="btn primary" id="support-search-btn">搜索</button>
      </div>
    </section>
    <section class="support-console">
      <aside class="card support-list">
        <div class="support-list-head">
          <strong>会话列表</strong>
          <span>${state.supportConversations.length} 条</span>
        </div>
        <div class="support-list-body">
          ${state.supportConversations.length ? state.supportConversations.map((item) => renderSupportConversationItem(item)).join("") : `<div class="empty">暂无客服会话</div>`}
        </div>
      </aside>
      <section class="card support-chat">
        ${active ? renderSupportChat(active) : `<div class="support-empty">请选择左侧会话</div>`}
      </section>
    </section>
  `;
}

function renderSupportConversationItem(item = {}) {
  const unread = Number(item.unreadAdminCount || 0);
  const isActive = item.conversationId === state.supportActiveId;
  const title = item.customerName || item.customerId || "匿名用户";
  const meta = [supportSourceLabel(item.source), item.orderId ? `订单 ${item.orderId}` : "", item.skuId ? `商品 ${item.skuId}` : ""].filter(Boolean).join(" · ");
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
          <div class="support-chat-meta">${escapeHtml(contextItems.join(" · "))}</div>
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

function currentStore() {
  return state.stores.find((item) => item.id === state.storeId) || null;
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
  if (table.key === "stores") {
    return renderStoreTablePage(canAdd);
  }
  if (table.key === "categories" || table.key === "subCategories") {
    return renderCategoryTablePage(table, canAdd);
  }
  if (isZoneTable(table)) {
    return renderZoneTablePage(table, canAdd);
  }
  if (table.key === "catalog") {
    return renderCatalogOpsTablePage(canAdd);
  }
  if (table.key === "productDetails") {
    return renderProductOpsTablePage(canAdd);
  }
  if (table.key === "orders") {
    return renderOrderTablePage();
  }
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        ${renderStoreSelector()}
        <input id="row-search" class="input" style="width:260px;" placeholder="搜索记录" />
        <span class="tag">${state.rows.length} 条</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card">
      <table class="table">
        <thead>
          <tr>
            <th>名称</th>
            <th>说明</th>
            <th>状态/备注</th>
            <th style="width:160px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderRows(state.rows)}
        </tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无数据</div>`}
    </section>
  `;
}

function renderStoreTablePage(canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="搜索店铺" />
        <span class="tag">${state.rows.length} 条</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card store-maintenance-card">
      <table class="table store-maintenance-table">
        <thead>
          <tr>
            <th>店铺ID</th>
            <th>店铺名称</th>
            <th>店铺地址</th>
            <th>是否开店</th>
            <th>配送范围/半径</th>
            <th style="width:160px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderStoreRows(state.rows)}
        </tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无店铺数据</div>`}
    </section>
  `;
}

function renderStoreRows(rows) {
  return rows
    .map((item) => {
      const keyword = [item.id, item.name, item.storeAddress, item.store_address, item.status, item.serviceRadiusKm]
        .join(" ")
        .toLowerCase();
      return h`
        <tr data-store-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td>
            <input class="input inline-input" data-store-field="id" value="${escapeHtml(item.id || "")}" readonly />
          </td>
          <td>
            <input class="input inline-input" data-store-field="name" value="${escapeHtml(item.name || "")}" />
          </td>
          <td>
            <input class="input inline-input" data-store-field="storeAddress" value="${escapeHtml(item.storeAddress || item.store_address || "")}" />
          </td>
          <td>
            <select class="select inline-input" data-store-field="status">
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>开店</option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>关店</option>
            </select>
          </td>
          <td>
            <div class="inline-radius">
              <input class="input inline-input" data-store-field="serviceRadiusKm" type="number" min="0" step="0.1" value="${escapeHtml(item.serviceRadiusKm ?? "")}" />
              <span class="muted">km</span>
            </div>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-store-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-store-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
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
  const placeholder = `<option value="">请选择二级分类</option>`;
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
            <th style="width:160px;">操作</th>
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

function renderCategoryIconCell(rowId, icon = "") {
  return h`
    <div class="inline-image-cell" data-inline-image-cell="${escapeHtml(rowId)}">
      ${icon ? `<img src="${escapeHtml(icon)}" alt="" />` : `<div class="inline-image-empty">无图</div>`}
      <div class="inline-image-actions">
        <button class="icon-action" title="上传图标" data-category-upload="${escapeHtml(rowId)}">上传</button>
        <button class="icon-action" title="查看大图" data-category-preview="${escapeHtml(icon)}" ${icon ? "" : "disabled"}>查看</button>
      </div>
      <input type="file" accept="image/*" class="hidden" data-category-upload-input="${escapeHtml(rowId)}" />
      <input type="hidden" data-category-field="icon" value="${escapeHtml(icon)}" />
    </div>
  `;
}

function renderInlineImageCell(rowId, field, value = "") {
  return h`
    <div class="inline-image-cell" data-inline-image-cell="${escapeHtml(rowId)}">
      ${value ? `<img src="${escapeHtml(value)}" alt="" />` : `<div class="inline-image-empty">点击上传</div>`}
      <div class="inline-image-actions">
        <button class="icon-action" title="上传图片" data-inline-image-upload="${escapeHtml(rowId)}" data-inline-image-field="${escapeHtml(field)}">上传</button>
        <button class="icon-action" title="查看大图" data-inline-image-preview="${escapeHtml(value)}" ${value ? "" : "disabled"}>查看</button>
      </div>
      <input type="file" accept="image/*" class="hidden" data-inline-image-upload-input="${escapeHtml(rowId)}" data-inline-image-field="${escapeHtml(field)}" />
      <input type="hidden" data-zone-field="${escapeHtml(field)}" value="${escapeHtml(value)}" />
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
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>上架</option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>下架</option>
            </select>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-category-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-category-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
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
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>上架</option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>下架</option>
            </select>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-category-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-category-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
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
          <button class="btn" data-edit="${escapeHtml(item.rowId)}">查看/编辑</button>
        </td>
      </tr>
    `)
    .join("");
}

function renderZoneTablePage(table, canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:300px;" placeholder="搜索专区ID/名称/副标题" />
        <span class="tag">${state.rows.length} 条</span>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card zone-maintenance-card">
      <table class="table zone-maintenance-table">
        <thead>
          <tr>
            <th>专区ID</th>
            <th>专区名称</th>
            <th>副标题</th>
            <th>Banner图</th>
            <th>背景图</th>
            <th>主题色</th>
            <th>排序</th>
            <th>状态</th>
            <th style="width:170px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderZoneRows(state.rows)}
        </tbody>
      </table>
      ${state.rows.length ? "" : `<div class="empty">暂无专区数据</div>`}
    </section>
  `;
}

function renderZoneRows(rows) {
  return rows
    .map((item) => {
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
              <option value="ON" ${item.status === "ON" ? "selected" : ""}>上架</option>
              <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>下架</option>
            </select>
          </td>
          <td>
            <div class="inline-actions">
              <button class="btn primary" data-zone-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-zone-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderOrderStoreSelector() {
  return h`
    <select class="select" id="order-store-selector" style="width:260px;">
      <option value="" ${state.orderStoreId ? "" : "selected"}>\u5168\u90e8\u5e97\u94fa</option>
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
    { key: "ALL", label: "\u5168\u90e8", count: counts.ALL },
    { key: "PENDING_PAYMENT", label: "\u5f85\u652f\u4ed8", count: counts.PENDING_PAYMENT },
    { key: "WAITING_ACCEPT", label: "\u5f85\u63a5\u5355", count: counts.WAITING_ACCEPT },
    { key: "WAITING_DELIVERY", label: "\u5f85\u6d3e\u9001", count: counts.WAITING_DELIVERY },
    { key: "DELIVERING", label: "\u914d\u9001\u4e2d", count: counts.DELIVERING },
    { key: "COMPLETED", label: "\u5df2\u5b8c\u6210", count: counts.COMPLETED }
  ];
}

function filteredOrderRows() {
  const filter = state.orderFilter || "ALL";
  if (filter === "ALL") return state.rows;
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
  if (!items.length) return `<div class="muted">\u6682\u65e0\u5546\u54c1\u660e\u7ec6</div>`;
  return items
    .map((item) => h`
      <div class="order-item-line">
        <strong>${escapeHtml(item.name || item.skuId || "-")}</strong>
        <div class="muted">SKU\u003a ${escapeHtml(item.skuId || "-")}</div>
        <div class="muted">\u5546\u5bb6\u7f16\u7801\u003a ${escapeHtml(item.merchantCode || "-")}</div>
      </div>
    `)
    .join("");
}

function renderOrderTablePage() {
  const rows = filteredOrderRows();
  return h`
    <section class="card product-filter-card">
      <div class="product-status-tabs">
        ${orderStageOptions().map((item) => h`
          <button class="product-status-tab ${state.orderFilter === item.key ? "active" : ""}" data-order-filter="${item.key}">
            ${escapeHtml(item.label)} <span>${escapeHtml(item.count)}</span>
          </button>
        `).join("")}
      </div>
    </section>
    <section class="card toolbar">
      <div class="toolbar-left">
        ${renderOrderStoreSelector()}
        <input id="row-search" class="input" style="width:260px;" placeholder="\u641c\u7d22\u8ba2\u5355\u53f7/\u5546\u54c1/\u6536\u4ef6\u4eba" />
        <span class="tag">${rows.length} \u6761</span>
      </div>
    </section>
    <section class="card order-maintenance-card">
      <table class="table order-maintenance-table">
        <thead>
          <tr>
            <th>\u5546\u54c1\u4fe1\u606f</th>
            <th>\u4e0b\u5355\u6570\u91cf</th>
            <th>\u91d1\u989d</th>
            <th>\u5e97\u94fa</th>
            <th>\u6536\u8d27\u4fe1\u606f</th>
            <th style="width:150px;">\u64cd\u4f5c</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderOrderRows(rows)}
        </tbody>
      </table>
      ${rows.length ? "" : `<div class="empty">\u6682\u65e0\u8ba2\u5355\u6570\u636e</div>`}
    </section>
  `;
}

function renderOrderRows(rows) {
  return rows
    .map((order) => {
      const keyword = [
        order.orderId,
        order.status,
        order.dispatchStatus,
        order.deliveryStatus,
        orderStoreName(order),
        order.address,
        order.receiverName,
        order.receiverPhone,
        ...(order.items || []).flatMap((item) => [item.name, item.skuId, item.merchantCode])
      ].join(" ").toLowerCase();
      return h`
        <tr data-keyword="${escapeHtml(keyword)}">
          <td>
            <div class="order-id-line">${escapeHtml(order.orderId || "-")}</div>
            <div class="muted">下单：${escapeHtml(formatDateTime(order.createdAt))}</div>
            <div class="muted">期望送达：${escapeHtml(formatDateTime(order.expectedDeliveryAt))}</div>
            ${shouldShowDeliveryCountdown(order) ? `<div class="muted">剩余配送时间：<span data-delivery-countdown-at="${escapeHtml(order.expectedDeliveryAt || "")}">${escapeHtml(formatRemainingTime(order.expectedDeliveryAt))}</span></div>` : ""}
            ${renderOrderItems(order.items || [])}
          </td>
          <td>
            <strong>${escapeHtml(orderQuantity(order))}</strong>
            <div class="muted">\u4ef6</div>
          </td>
          <td>
            <div class="order-money-stack">
              <strong>\u5b9e\u4ed8\uff1a\u00a5${escapeHtml(money(order.paidAmount ?? order.payableAmount ?? 0))}</strong>
              <span>\u9884\u8ba1\u6536\u5165\uff1a\u00a5${escapeHtml(money(orderEstimatedIncome(order)))}</span>
            </div>
          </td>
          <td>
            <strong>${escapeHtml(orderStoreName(order))}</strong>
            <div class="muted">${escapeHtml(order.storeId || order.warehouseId || "")}</div>
          </td>
          <td>
            <div class="order-address-cell">
              <strong>${escapeHtml(order.address || "-")}</strong>
              <span>${escapeHtml(order.receiverName || "-")} ${escapeHtml(order.receiverPhone || "")}</span>
            </div>
          </td>
          <td>
            <button class="btn" data-edit="${escapeHtml(order.orderId || "")}">\u67e5\u770b/\u7f16\u8f91</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function paymentMethodText(value = "") {
  const key = String(value || "").toUpperCase();
  if (key === "WECHAT_PAY") return "\u5fae\u4fe1\u652f\u4ed8";
  if (key === "UNPAID") return "\u672a\u652f\u4ed8";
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
    PENDING_PAYMENT: "\u5f85\u652f\u4ed8",
    WAITING_ACCEPT: "\u5f85\u63a5\u5355",
    WAITING_DELIVERY: "\u5f85\u6d3e\u9001",
    DELIVERING: "\u914d\u9001\u4e2d",
    COMPLETED: "\u5df2\u5b8c\u6210"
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
          <span>\u8ba2\u5355\u72b6\u6001</span>
          <strong>${escapeHtml(orderStageLabel(order))}</strong>
          <em>${escapeHtml(order.status || "-")}</em>
        </div>
        <div class="ticket-main-info">
          <div class="ticket-row">
            <div class="ticket-field wide">
              <span>\u95e8\u5e97</span>
              <strong>${escapeHtml(orderStoreName(order))}</strong>
            </div>
            <div class="ticket-field">
              <span>\u9884\u8ba1\u9001\u8fbe</span>
              <strong>${escapeHtml(order.expectedDeliveryText || order.estimatedDeliveryText || formatDateTime(order.expectedDeliveryAt) || "30-45\u5206\u949f\u5185\u9001\u8fbe")}</strong>
            </div>
            <div class="ticket-field">
              <span>\u4e0b\u5355\u65f6\u95f4</span>
              <strong>${escapeHtml(formatDateTime(order.createdAt))}</strong>
            </div>
          </div>
          <div class="ticket-order-line">
            <span>\u8ba2\u5355\u53f7</span>
            <strong>${escapeHtml(order.orderId || "-")}</strong>
            <span class="mini-pill">${escapeHtml(order.dispatchStatus || "-")}</span>
            <span class="mini-pill">${escapeHtml(order.deliveryStatus || "-")}</span>
          </div>
        </div>
        <button class="btn" data-nav="#/table/orders">\u8fd4\u56de\u5217\u8868</button>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">\u987e\u5ba2\u4e0e\u914d\u9001\u4fe1\u606f</div>
        <div class="ticket-customer-grid">
          <div class="ticket-field">
            <span>\u987e\u5ba2\u59d3\u540d</span>
            <strong>${escapeHtml(order.receiverName || "-")}</strong>
          </div>
          <div class="ticket-field">
            <span>\u987e\u5ba2\u624b\u673a</span>
            <strong>${escapeHtml(order.receiverPhone || "-")}</strong>
          </div>
          <div class="ticket-field address">
            <span>\u8be6\u7ec6\u5730\u5740</span>
            <strong>${escapeHtml(order.address || "-")}</strong>
          </div>
        </div>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">\u5546\u54c1\u6982\u89c8</div>
        <div class="ticket-summary-strip">
          <div><span>\u5546\u54c1\u79cd\u7c7b</span><strong>${escapeHtml(skuCount)} SKU</strong></div>
          <div><span>\u5546\u54c1\u603b\u4ef6\u6570</span><strong>${escapeHtml(totalQuantity)} \u4ef6</strong></div>
          <div class="income"><span>\u9884\u8ba1\u6536\u5165</span><strong>\u00a5${escapeHtml(money(estimatedIncome))}</strong></div>
          <div class="paid"><span>\u7528\u6237\u652f\u4ed8\u91d1\u989d</span><strong>\u00a5${escapeHtml(money(paidAmount))}</strong></div>
        </div>
      </section>

      <section class="card order-ticket-section">
        <div class="ticket-section-title">\u91d1\u989d\u660e\u7ec6</div>
        <div class="ticket-amount-line">
          <div><span>\u8ba2\u5355\u603b\u91d1\u989d</span><strong>\u00a5${escapeHtml(money(totalAmount))}</strong></div>
          <div><span>\u5546\u54c1\u603b\u91d1\u989d</span><strong>\u00a5${escapeHtml(money(goodsAmount))}</strong></div>
          <div><span>\u914d\u9001\u8d39</span><strong>\u00a5${escapeHtml(money(deliveryFee))}</strong></div>
          <div><span>\u5546\u54c1\u4f18\u60e0</span><strong>\u00a5${escapeHtml(money(discountAmount))}</strong></div>
          <div><span>\u652f\u4ed8\u65b9\u5f0f</span><strong>${escapeHtml(paymentMethodText(order.paymentMethod))}</strong></div>
        </div>
        <div class="ticket-detail-list">
          <div class="ticket-detail-title">费用明细</div>
          ${(order.feeDetails || []).map((row) => h`
            <div class="ticket-detail-row">
              <span>${escapeHtml(row.name || row.label || "-")}</span>
              <strong>¥${escapeHtml(money(row.amount || 0))}</strong>
            </div>
          `).join("") || `<div class="muted">暂无费用明细</div>`}
        </div>
        <div class="ticket-detail-list">
          <div class="ticket-detail-title">优惠明细</div>
          ${(order.discountDetails || []).map((row) => h`
            <div class="ticket-detail-row">
              <span>${escapeHtml(row.name || row.couponCode || row.couponId || "优惠券")}</span>
              <strong>-¥${escapeHtml(money(row.discountAmount || row.amount || 0))}</strong>
            </div>
          `).join("") || `<div class="muted">暂无优惠</div>`}
        </div>
      </section>

      <section class="card order-ticket-section order-detail-items-card">
        <div class="ticket-section-title">\u5546\u54c1\u8be6\u7ec6</div>
        <table class="table order-detail-items-table">
          <thead>
            <tr>
              <th>\u5546\u54c1\u540d\u79f0</th>
              <th>SKU ID</th>
              <th>\u5546\u5bb6\u7f16\u7801</th>
              <th>\u6570\u91cf</th>
              <th>\u5546\u54c1\u5355\u4f4d\u552e\u4ef7</th>
              <th>\u5546\u54c1\u603b\u91d1\u989d</th>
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
                  <td>\u00a5${escapeHtml(money(unitPrice))}</td>
                  <td>\u00a5${escapeHtml(money(lineAmount))}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        ${items.length ? "" : `<div class="empty">\u6682\u65e0\u5546\u54c1\u660e\u7ec6</div>`}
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
          <button class="btn" data-nav="#/table/${table.key}">返回列表</button>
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
  const linkedRows = zoneLinkedSkus();
  const linkedSkuSet = zoneLinkedSkuSet();
  const selectedLinkedCount = [...state.selectedZoneSkuIds].length;
  const selectedAddCount = [...state.selectedZoneAddSkuIds].length;
  const availableRows = state.allProducts || [];
  return h`
    <section class="card zone-products-card">
      <div class="section-head">
        <div>
          <div class="module-title">专区内商品</div>
          <div class="muted">已加入 ${linkedRows.length} 个商品，可勾选后批量上架、下架或删除</div>
        </div>
        <div class="top-actions">
          <button class="btn" id="zone-sku-batch-on" ${selectedLinkedCount ? "" : "disabled"}>批量上架</button>
          <button class="btn" id="zone-sku-batch-off" ${selectedLinkedCount ? "" : "disabled"}>批量下架</button>
          <button class="btn danger" id="zone-sku-batch-delete" ${selectedLinkedCount ? "" : "disabled"}>批量删除</button>
        </div>
      </div>
      <div class="zone-table-wrap">
        <table class="table zone-sku-table">
          <thead>
            <tr>
              <th style="width:52px;">选择</th>
              <th>商品信息</th>
              <th>展示标题</th>
              <th>促销信息</th>
              <th>排序</th>
              <th>状态</th>
              <th style="width:160px;">操作</th>
            </tr>
          </thead>
          <tbody>
            ${linkedRows.map((item) => renderLinkedZoneSkuRow(item)).join("")}
          </tbody>
        </table>
        ${linkedRows.length ? "" : `<div class="empty">暂无专区商品</div>`}
      </div>
    </section>

    <section class="card zone-products-card">
      <div class="section-head">
        <div>
          <div class="module-title">添加商品到专区</div>
          <div class="muted">展示所有商品，已在专区内的商品会标记为已添加</div>
        </div>
        <button class="btn primary" id="zone-add-selected" ${selectedAddCount ? "" : "disabled"}>批量添加已勾选商品（${selectedAddCount}）</button>
      </div>
      <div class="toolbar-left" style="margin:12px 0 14px;">
        <input id="zone-add-search" class="input" style="width:320px;" placeholder="搜索商品名称/SKU/商家编码" />
      </div>
      <div class="zone-table-wrap">
        <table class="table zone-add-table">
          <thead>
            <tr>
              <th style="width:52px;">选择</th>
              <th>商品信息</th>
              <th>价格</th>
              <th>状态</th>
              <th style="width:110px;">专区状态</th>
            </tr>
          </thead>
          <tbody id="zone-add-body">
            ${availableRows.map((item) => renderZoneAddProductRow(item, linkedSkuSet)).join("")}
          </tbody>
        </table>
        ${availableRows.length ? "" : `<div class="empty">暂无可添加商品</div>`}
      </div>
    </section>
  `;
}

function renderZoneProductThumb(image = "") {
  return h`
    <div class="product-thumb">
      ${image ? `<img src="${escapeHtml(image)}" alt="" />` : `<span>图</span>`}
    </div>
  `;
}

function renderLinkedZoneSkuRow(item = {}) {
  const id = String(item.zoneSkuId || item.id || "");
  const checked = state.selectedZoneSkuIds.has(id);
  return h`
    <tr data-zone-sku-row="${escapeHtml(id)}">
      <td><input type="checkbox" data-zone-sku-check="${escapeHtml(id)}" ${checked ? "checked" : ""} /></td>
      <td>
        <div class="product-info-cell">
          ${renderZoneProductThumb(item.homeImage || "")}
          <div class="product-meta">
            <strong>${escapeHtml(item.productName || item.skuId || "-")}</strong>
            <div class="muted">SKU：${escapeHtml(item.skuId || item.productSkuId || "-")}</div>
            <div class="muted">商家编码：${escapeHtml(item.merchantCode || "-")}</div>
          </div>
        </div>
      </td>
      <td>
        <input class="input inline-input" data-zone-sku-field="displayTitle" value="${escapeHtml(item.displayTitle || "")}" placeholder="默认使用商品名称" />
        <input class="input inline-input" data-zone-sku-field="displaySubtitle" value="${escapeHtml(item.displaySubtitle || "")}" placeholder="展示副标题" style="margin-top:8px;" />
      </td>
      <td>
        <input class="input inline-input" data-zone-sku-field="promoLabel" value="${escapeHtml(item.promoLabel || "")}" placeholder="促销标签" />
        <input class="input inline-input" data-zone-sku-field="promoPriceText" value="${escapeHtml(item.promoPriceText || "")}" placeholder="促销价文案" style="margin-top:8px;" />
        <input class="input inline-input" data-zone-sku-field="badgeText" value="${escapeHtml(item.badgeText || "")}" placeholder="角标文案" style="margin-top:8px;" />
      </td>
      <td><input class="input inline-number" data-zone-sku-field="sortOrder" type="number" value="${escapeHtml(item.sortOrder ?? 0)}" /></td>
      <td>
        <select class="select inline-input" data-zone-sku-field="status">
          <option value="ON" ${item.status === "ON" ? "selected" : ""}>上架</option>
          <option value="OFF" ${item.status === "OFF" ? "selected" : ""}>下架</option>
        </select>
      </td>
      <td>
        <div class="inline-actions product-actions">
          <button class="btn primary" data-zone-sku-save="${escapeHtml(id)}">保存</button>
          <button class="btn danger" data-zone-sku-delete="${escapeHtml(id)}">删除</button>
        </div>
      </td>
    </tr>
  `;
}

function renderZoneAddProductRow(item = {}, linkedSkuSet = new Set()) {
  const payload = productPayload(item);
  const skuId = String(item.skuId || payload.skuId || item.rowId || "");
  const homeImage = payload.homeImage || payload.mainImage || (Array.isArray(payload.images) ? payload.images[0] : "") || "";
  const linked = linkedSkuSet.has(skuId);
  const checked = state.selectedZoneAddSkuIds.has(skuId);
  const keyword = [skuId, payload.name, payload.shortTitle, payload.merchantCode].join(" ").toLowerCase();
  return h`
    <tr data-zone-add-row="${escapeHtml(skuId)}" data-keyword="${escapeHtml(keyword)}">
      <td><input type="checkbox" data-zone-add-check="${escapeHtml(skuId)}" ${checked ? "checked" : ""} ${linked ? "disabled" : ""} /></td>
      <td>
        <div class="product-info-cell">
          ${renderZoneProductThumb(homeImage)}
          <div class="product-meta">
            <strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong>
            <div class="muted">SKU：${escapeHtml(skuId)}</div>
            <div class="muted">商家编码：${escapeHtml(payload.merchantCode || "-")}</div>
          </div>
        </div>
      </td>
      <td>
        <strong>¥${escapeHtml(money(payload.salePrice ?? payload.price ?? 0))}</strong>
        <div class="muted">原价 ¥${escapeHtml(money(payload.originalPrice ?? payload.salePrice ?? payload.price ?? 0))}</div>
      </td>
      <td>${escapeHtml(payload.status || item.status || "ON")}</td>
      <td>${linked ? `<span class="mini-pill">已添加</span>` : `<span class="mini-pill danger">可添加</span>`}</td>
    </tr>
  `;
}

function collectZoneSkuPayload(zoneSkuId) {
  const source = zoneLinkedSkus().find((item) => String(item.zoneSkuId || item.id || "") === String(zoneSkuId)) || {};
  const row = [...document.querySelectorAll("[data-zone-sku-row]")].find((item) => item.dataset.zoneSkuRow === String(zoneSkuId));
  const valueOf = (key, fallback = "") => row?.querySelector(`[data-zone-sku-field="${key}"]`)?.value ?? fallback;
  return {
    type: zoneTypeOf(),
    zoneId: state.form.id || state.form.zoneId,
    zoneSkuId,
    skuId: source.skuId || source.productSkuId,
    displayTitle: valueOf("displayTitle", source.displayTitle || ""),
    displaySubtitle: valueOf("displaySubtitle", source.displaySubtitle || ""),
    promoLabel: valueOf("promoLabel", source.promoLabel || ""),
    promoPriceText: valueOf("promoPriceText", source.promoPriceText || ""),
    badgeText: valueOf("badgeText", source.badgeText || ""),
    sortOrder: valueOf("sortOrder", source.sortOrder ?? 0),
    status: valueOf("status", source.status || "ON")
  };
}

async function reloadZoneForm() {
  await loadForm();
}

function productPayload(item = {}) {
  return item.payload || item;
}

function money(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "0.00";
  return number.toFixed(2);
}

function productTotalStock(item = {}) {
  const payload = productPayload(item);
  return Number(payload.totalStock ?? item.totalStock ?? 0) || 0;
}

function productStatusKey(item = {}) {
  const payload = productPayload(item);
  const status = item.status || payload.status || "ON";
  const totalStock = productTotalStock(item);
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

function productFilterOptions() {
  const counts = { ALL: state.rows.length, OFF: 0, ON: 0, SOLD_OUT: 0, LOW_STOCK: 0 };
  state.rows.forEach((item) => {
    const key = productStatusKey(item);
    if (key === "OFF") counts.OFF += 1;
    if (key === "SOLD_OUT") counts.SOLD_OUT += 1;
    if (key === "LOW_STOCK") counts.LOW_STOCK += 1;
    if (key === "ON") counts.ON += 1;
  });
  return [
    { key: "ALL", label: "全部", count: counts.ALL },
    { key: "OFF", label: "已下架", count: counts.OFF },
    { key: "ON", label: "售卖中", count: counts.ON },
    { key: "SOLD_OUT", label: "已售罄", count: counts.SOLD_OUT },
    { key: "LOW_STOCK", label: "即将售罄", count: counts.LOW_STOCK }
  ];
}

function filteredProductRows() {
  const filter = state.productFilter || "ALL";
  if (filter === "ALL") return state.rows;
  return state.rows.filter((item) => {
    const key = productStatusKey(item);
    if (filter === "ON") return key === "ON";
    return key === filter;
  });
}

function selectedProductRows() {
  return state.rows.filter((item) => state.selectedProductIds.has(String(item.rowId)));
}

function catalogStatusKey(item = {}) {
  if (!item.associated) return "UNLINKED";
  const status = item.status || "ON";
  const stock = Number(item.stock || 0);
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

function catalogFilterOptions() {
  const counts = { ALL: state.rows.length, ON: 0, UNLINKED: 0, SOLD_OUT: 0, LOW_STOCK: 0 };
  state.rows.forEach((item) => {
    const key = catalogStatusKey(item);
    if (key === "UNLINKED") counts.UNLINKED += 1;
    if (key === "SOLD_OUT") counts.SOLD_OUT += 1;
    if (key === "LOW_STOCK") counts.LOW_STOCK += 1;
    if (key === "ON") counts.ON += 1;
  });
  return [
    { key: "ALL", label: "全部", count: counts.ALL },
    { key: "ON", label: "售卖中", count: counts.ON },
    { key: "UNLINKED", label: "未关联", count: counts.UNLINKED },
    { key: "SOLD_OUT", label: "已售罄", count: counts.SOLD_OUT },
    { key: "LOW_STOCK", label: "即将售罄", count: counts.LOW_STOCK }
  ];
}

function filteredCatalogRows() {
  const filter = state.catalogFilter || "ALL";
  if (filter === "ALL") return state.rows;
  return state.rows.filter((item) => {
    const key = catalogStatusKey(item);
    if (filter === "ON") return key === "ON";
    return key === filter;
  });
}

function catalogAvailableHint(item = {}) {
  if (item.availableToAllocateStock !== undefined && item.availableToAllocateStock !== null) {
    return Math.max(0, Number(item.availableToAllocateStock || 0));
  }
  const total = Number(item.totalStock || 0);
  const allocated = Number(item.allocatedStock || 0);
  return Math.max(0, total - allocated);
}

function renderProductTablePage(canAdd) {
  return h`
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="搜索商品名称/商品ID/商家编码" />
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
              <div class="product-thumb">
                ${homeImage ? `<img src="${escapeHtml(homeImage)}" alt="" />` : `<span>图</span>`}
              </div>
              <div class="product-meta">
                <strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong>
                <div class="muted">商品ID：${escapeHtml(skuId)}</div>
                <div class="muted">商家编码：${escapeHtml(payload.merchantCode || "未填")}</div>
                <div class="product-tags">
                  <span class="mini-pill">${escapeHtml(status)}</span>
                  ${payload.isFlashSale ? `<span class="mini-pill danger">秒杀</span>` : ""}
                </div>
              </div>
            </div>
          </td>
          <td>
            <div class="inline-money">
              <span>¥</span>
              <input class="input inline-number" data-product-field="salePrice" type="number" min="0" step="0.01" value="${escapeHtml(money(salePrice))}" />
            </div>
            <div class="muted">原价 ¥${escapeHtml(money(originalPrice))}</div>
          </td>
          <td>
            <input class="input inline-number" data-product-field="totalStock" type="number" min="0" step="1" value="${escapeHtml(totalStock)}" />
            <div class="stock-stack">
              <span>已分配 ${escapeHtml(allocatedStock)}</span>
              <span>可分配 ${escapeHtml(availableStock)}</span>
            </div>
            <button class="link-button" data-product-store-modal="${escapeHtml(item.rowId)}">已关联店铺 ${escapeHtml(linkedStoreCount)}</button>
          </td>
          <td>
            <strong>${escapeHtml(item.salesCount ?? 0)}</strong>
          </td>
          <td>
            <div class="inline-actions product-actions">
              <button class="btn primary" data-product-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-product-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
              <button class="btn" data-product-inline-toggle="${escapeHtml(item.rowId)}">${status === "ON" ? "下架" : "上架"}</button>
              <button class="btn danger" data-product-inline-delete="${escapeHtml(item.rowId)}">删除</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderCatalogOpsTablePage(canAdd) {
  const rows = filteredCatalogRows();
  return h`
    <section class="card product-filter-card">
      <div class="product-status-tabs">
        ${catalogFilterOptions().map((item) => h`
          <button class="product-status-tab ${state.catalogFilter === item.key ? "active" : ""}" data-catalog-filter="${item.key}">
            ${escapeHtml(item.label)} <span>${escapeHtml(item.count)}</span>
          </button>
        `).join("")}
      </div>
    </section>
    <section class="card toolbar">
      <div class="toolbar-left">
        ${renderStoreSelector()}
        <input id="row-search" class="input" style="width:260px;" placeholder="搜索商品名称/商品ID/商家编码" />
        <span class="tag">${rows.length} 条</span>
      </div>
    </section>
    <section class="card product-maintenance-card">
      <table class="table catalog-maintenance-table">
        <thead>
          <tr>
            <th>商品信息</th>
            <th>库存</th>
            <th>价格</th>
            <th>销量</th>
            <th style="width:190px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderCatalogOpsRows(rows)}
        </tbody>
      </table>
      ${rows.length ? "" : `<div class="empty">暂无符合条件的商品</div>`}
    </section>
  `;
}

function renderCatalogOpsRows(rows) {
  return rows
    .map((item) => {
      const payload = productPayload(item);
      const skuId = item.skuId || payload.skuId || item.rowId || "";
      const homeImage = payload.homeImage || payload.mainImage || (Array.isArray(payload.images) ? payload.images[0] : "") || "";
      const salePrice = payload.salePrice ?? item.salePrice ?? item.price ?? 0;
      const originalPrice = payload.originalPrice ?? item.originalPrice ?? salePrice;
      const primaryCategoryId = payload.primaryCategoryId || payload.categoryId || item.primaryCategoryId || "";
      const secondaryCategoryId = payload.secondaryCategoryId || item.secondaryCategoryId || "";
      const maxAssignable = catalogAvailableHint(item);
      const keyword = [skuId, payload.name || item.name, payload.shortTitle, payload.merchantCode || item.merchantCode, catalogStatusLabel(item), categoryName(primaryCategoryId), subCategoryName(secondaryCategoryId)]
        .join(" ")
        .toLowerCase();
      return h`
        <tr data-catalog-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td>
            <div class="product-info-cell">
              <div class="product-thumb">
                ${homeImage ? `<img src="${escapeHtml(homeImage)}" alt="" />` : `<span>图</span>`}
              </div>
              <div class="product-meta">
                <strong>${escapeHtml(payload.name || item.name || payload.shortTitle || skuId)}</strong>
                <div class="muted">商品ID：${escapeHtml(skuId)}</div>
                <div class="muted">商家编码：${escapeHtml(payload.merchantCode || item.merchantCode || "未填")}</div>
                <div class="muted">${escapeHtml(categoryName(primaryCategoryId))} / ${escapeHtml(subCategoryName(secondaryCategoryId))}</div>
                <div class="product-tags">
                  <span class="mini-pill">${escapeHtml(catalogStatusLabel(item))}</span>
                </div>
              </div>
            </div>
          </td>
          <td>
            <input class="input inline-number" data-catalog-field="stock" type="number" min="0" step="1" value="${escapeHtml(item.stock ?? "")}" ${item.associated ? "" : "disabled"} />
            <div class="stock-stack">
              <span>可分配 ${escapeHtml(maxAssignable)}</span>
              <span>预占 ${escapeHtml(item.reservedStock ?? 0)}</span>
            </div>
          </td>
          <td>
            <strong>¥${escapeHtml(money(salePrice))}</strong>
            <div class="muted">原价 ¥${escapeHtml(money(originalPrice))}</div>
          </td>
          <td>
            <strong>${escapeHtml(item.salesCount ?? 0)}</strong>
          </td>
          <td>
            <div class="inline-actions product-actions">
              ${item.associated
                ? `<button class="btn primary" data-catalog-inline-save="${escapeHtml(item.rowId)}">保存</button>
                   <button class="btn danger" data-catalog-unlink="${escapeHtml(item.rowId)}">取消关联</button>`
                : `<button class="btn primary" data-catalog-link="${escapeHtml(item.rowId)}">去关联</button>`}
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderProductOpsTablePage(canAdd) {
  const rows = filteredProductRows();
  const visibleIds = rows.map((item) => String(item.rowId));
  const selectedCount = selectedProductRows().length;
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selectedProductIds.has(id));
  return h`
    <section class="card product-filter-card">
      <div class="product-status-tabs">
        ${productFilterOptions().map((item) => h`
          <button class="product-status-tab ${state.productFilter === item.key ? "active" : ""}" data-product-filter="${item.key}">
            ${escapeHtml(item.label)} <span>${escapeHtml(item.count)}</span>
          </button>
        `).join("")}
      </div>
    </section>
    <section class="card toolbar">
      <div class="toolbar-left">
        <input id="row-search" class="input" style="width:260px;" placeholder="搜索商品名称/商品ID/商家编码" />
        <label class="check-inline">
          <input type="checkbox" id="product-select-all" ${allVisibleSelected ? "checked" : ""} />
          <span>全选本页（已选 <strong id="product-selected-count">${selectedCount}</strong> 个）</span>
        </label>
      </div>
      <button class="btn primary" id="create-btn" ${canAdd ? "" : "disabled"}>新增</button>
    </section>
    <section class="card product-bulk-card">
      <div class="bulk-actions">
        <button class="btn" data-product-bulk="price" ${selectedCount ? "" : "disabled"}>批量修改价格</button>
        <button class="btn" data-product-bulk="stock" ${selectedCount ? "" : "disabled"}>批量修改库存</button>
        <button class="btn" data-product-bulk="on" ${selectedCount ? "" : "disabled"}>批量上架</button>
        <button class="btn" data-product-bulk="off" ${selectedCount ? "" : "disabled"}>批量下架</button>
        <select class="select" id="bulk-primary-category" ${selectedCount ? "" : "disabled"}>
          <option value="">选择一级分类</option>
          ${categoryOptions("")}
        </select>
        <select class="select" id="bulk-secondary-category" ${selectedCount ? "" : "disabled"}>
          ${subCategoryOptions("", "")}
        </select>
        <button class="btn" data-product-bulk="category" ${selectedCount ? "" : "disabled"}>改分类</button>
      </div>
    </section>
    <section class="card product-maintenance-card">
      <table class="table product-maintenance-table">
        <thead>
          <tr>
            <th style="width:56px;">选择</th>
            <th>商品信息</th>
            <th>分类</th>
            <th>价格</th>
            <th>库存</th>
            <th>销量</th>
            <th style="width:210px;">操作</th>
          </tr>
        </thead>
        <tbody id="rows-body">
          ${renderProductOpsRows(rows)}
        </tbody>
      </table>
      ${rows.length ? "" : `<div class="empty">暂无符合条件的商品</div>`}
    </section>
  `;
}

function renderProductOpsRows(rows) {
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
      const unlinkedStoreCount = Math.max(0, state.stores.length - Number(linkedStoreCount || 0));
      const primaryCategoryId = payload.primaryCategoryId || payload.categoryId || "";
      const secondaryCategoryId = payload.secondaryCategoryId || "";
      const keyword = [skuId, payload.name, payload.shortTitle, payload.merchantCode, productStatusLabel(item), categoryName(primaryCategoryId), subCategoryName(secondaryCategoryId)]
        .join(" ")
        .toLowerCase();
      const checked = state.selectedProductIds.has(String(item.rowId));
      return h`
        <tr data-product-row="${escapeHtml(item.rowId)}" data-keyword="${escapeHtml(keyword)}">
          <td>
            <input type="checkbox" data-product-check="${escapeHtml(item.rowId)}" ${checked ? "checked" : ""} />
          </td>
          <td>
            <div class="product-info-cell">
              <div class="product-thumb">
                ${homeImage ? `<img src="${escapeHtml(homeImage)}" alt="" />` : `<span>图</span>`}
              </div>
              <div class="product-meta">
                <strong>${escapeHtml(payload.name || payload.shortTitle || skuId)}</strong>
                <div class="muted">商品ID：${escapeHtml(skuId)}</div>
                <div class="muted">商家编码：${escapeHtml(payload.merchantCode || "未填")}</div>
                <div class="product-tags">
                  <span class="mini-pill">${escapeHtml(productStatusLabel(item))}</span>
                  ${payload.isFlashSale ? `<span class="mini-pill danger">秒杀</span>` : ""}
                </div>
              </div>
            </div>
          </td>
          <td>
            <div class="category-inline-stack">
              <select class="select inline-category-select" data-product-field="primaryCategoryId">
                <option value="">请选择一级分类</option>
                ${categoryOptions(primaryCategoryId)}
              </select>
              <select class="select inline-category-select" data-product-field="secondaryCategoryId">
                ${subCategoryOptions(primaryCategoryId, secondaryCategoryId)}
              </select>
            </div>
          </td>
          <td>
            <div class="inline-money">
              <span>¥</span>
              <input class="input inline-number" data-product-field="salePrice" type="number" min="0" step="0.01" value="${escapeHtml(money(salePrice))}" />
            </div>
            <div class="muted">原价 ¥${escapeHtml(money(originalPrice))}</div>
          </td>
          <td>
            <input class="input inline-number" data-product-field="totalStock" type="number" min="0" step="1" value="${escapeHtml(totalStock)}" />
            <div class="stock-stack">
              <span>已分配 ${escapeHtml(allocatedStock)}</span>
              <span>可分配 ${escapeHtml(availableStock)}</span>
            </div>
            <div class="store-link-summary">
              <button class="link-button" data-product-store-modal="${escapeHtml(item.rowId)}" data-product-store-mode="linked">\u5df2\u5173\u8054\u5e97\u94fa\uff1a${escapeHtml(linkedStoreCount)}</button>
              <button class="link-button" data-product-store-modal="${escapeHtml(item.rowId)}" data-product-store-mode="unlinked">\u672a\u5173\u8054\u5e97\u94fa\uff1a${escapeHtml(unlinkedStoreCount)}</button>
            </div>
          </td>
          <td>
            <strong>${escapeHtml(item.salesCount ?? 0)}</strong>
          </td>
          <td>
            <div class="inline-actions product-actions">
              <button class="btn primary" data-product-inline-save="${escapeHtml(item.rowId)}">保存</button>
              <button class="btn" data-product-inline-edit="${escapeHtml(item.rowId)}">编辑</button>
              <button class="btn" data-product-inline-toggle="${escapeHtml(item.rowId)}">${(item.status || payload.status || "ON") === "ON" ? "下架" : "上架"}</button>
              <button class="btn danger" data-product-inline-delete="${escapeHtml(item.rowId)}">删除</button>
            </div>
          </td>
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
  const title = mode === "linked" ? "\u5df2\u5173\u8054\u5e97\u94fa" : "\u672a\u5173\u8054\u5e97\u94fa";
  const selectedCount = [...state.selectedProductStoreIds].filter((id) => rows.some((row) => String(row.storeId) === String(id))).length;
  return h`
    <div class="modal-backdrop">
      <section class="modal-card product-store-modal">
        <div class="section-head">
          <div>
            <div class="module-title">${title}</div>
            <div class="muted">${escapeHtml(payload.name || item.skuId)} ? ${escapeHtml(item.skuId || payload.skuId || "")}</div>
          </div>
          <button class="btn ghost" id="product-store-modal-close">\u5173\u95ed</button>
        </div>
        <div class="modal-actions product-store-modal-actions">
          ${mode === "linked"
            ? `<button class="btn danger" id="product-store-clear">\u6e05\u7a7a\u6240\u6709\u5e93\u5b58</button>
               <button class="btn danger" id="product-store-bulk-unlink" ${selectedCount ? "" : "disabled"}>\u6279\u91cf\u53d6\u6d88\u5173\u8054\uff08${selectedCount}\uff09</button>`
            : `<button class="btn primary" id="product-store-bulk-link" ${selectedCount ? "" : "disabled"}>\u6279\u91cf\u5173\u8054\u52fe\u9009\u5e97\u94fa\uff08${selectedCount}\uff09</button>`}
        </div>
        <table class="table product-store-modal-table">
          <thead>
            <tr>
              <th style="width:56px;">\u9009\u62e9</th>
              <th>\u5e97\u94fa\u540d\u79f0</th>
              <th>\u5e97\u94fa\u5e93\u5b58</th>
              <th style="width:210px;">\u64cd\u4f5c</th>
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
                    ${mode === "linked" ? `<div class="muted">\u9884\u5360 ${escapeHtml(store.reservedStock ?? 0)} ? \u53ef\u552e ${escapeHtml(store.availableStock ?? 0)}</div>` : ""}
                  </td>
                  <td>
                    <div class="inline-actions">
                      <button class="btn primary" data-product-store-save="${escapeHtml(store.storeId)}">\u4fdd\u5b58</button>
                      ${mode === "linked"
                        ? `<button class="btn danger" data-product-store-unlink="${escapeHtml(store.storeId)}">\u53d6\u6d88\u5173\u8054</button>`
                        : `<button class="btn" data-product-store-link="${escapeHtml(store.storeId)}">\u5173\u8054\u5e97\u94fa</button>`}
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        ${rows.length ? "" : `<div class="empty">\u6682\u65e0${title}</div>`}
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
            <div class="muted">${readonly ? "只读记录" : "维护所有字段"}</div>
          </div>
          <button class="btn" data-nav="#/table/${table.key}">返回列表</button>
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
  const value = String(fieldValue(field.key));
  const isReadonly = readonly || field.readonly || (field.readonlyOnEdit && state.route.page !== "create");
  const disabled = isReadonly ? "disabled" : "";
  const full = field.type === "textarea" || field.type === "imageList" || field.type === "storeMulti" ? " full" : "";
  const requiredMark = field.required ? `<span class="required-mark">必填</span>` : "";
  const label = `${escapeHtml(field.label)}${requiredMark}`;
  let options = field.options || [];
  if (field.optionsSource === "categories") {
    options = [
      { label: "请选择一级分类", value: "" },
      ...state.categories.map((item) => ({ label: item.name || item.id || item.categoryId, value: item.id || item.categoryId }))
    ];
  }
  if (field.optionsSource === "subCategories") {
    const primaryId = String(state.form.primaryCategoryId || state.form.categoryId || "");
    options = [
      { label: "请选择二级分类", value: "" },
      ...state.subCategories
        .filter((item) => {
          const parentId = String(item.primaryCategoryId || item.categoryId || "");
          return !primaryId || parentId === primaryId;
        })
        .map((item) => ({ label: item.name || item.id || item.subCategoryId, value: item.id || item.subCategoryId }))
    ];
  }
  if (field.type === "select") {
    return h`
      <label class="form-row${full}">
        <div class="form-label">${label}</div>
        <select class="select" data-field="${field.key}" ${disabled}>
          ${options.map((option) => `<option value="${escapeHtml(option.value)}" ${String(option.value) === value ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
        </select>
      </label>
    `;
  }
  if (field.type === "textarea") {
    return h`
      <label class="form-row full">
        <div class="form-label">${label}</div>
        <textarea class="textarea" data-field="${field.key}" ${disabled}>${escapeHtml(value)}</textarea>
      </label>
    `;
  }
  if (field.type === "image") {
    return h`
      <div class="form-row">
        <div class="form-label">${label}</div>
        <div class="form-image-uploader ${disabled ? "readonly" : ""}" data-form-image-cell="${field.key}">
          ${value ? `<img class="form-image-preview" src="${escapeHtml(value)}" alt="" />` : `<div class="form-image-empty">点击上传</div>`}
          ${disabled ? "" : `
            <div class="form-image-actions">
              <span class="form-image-action">上传</span>
            </div>
          `}
        </div>
        <input type="hidden" data-field="${field.key}" value="${escapeHtml(value)}" />
        ${disabled ? "" : `<input class="hidden" type="file" accept="image/*" data-upload="${field.key}" />`}
      </div>
    `;
  }
  if (field.type === "imageList") {
    const images = splitLines(value);
    const ruleText = field.maxItems
      ? `${field.minItems ? `至少 ${field.minItems} 张，` : ""}最多 ${field.maxItems} 张，按上传顺序展示，多个 URL 用 ; 分隔`
      : "按上传顺序展示，多个 URL 用 ; 分隔";
    return h`
      <div class="form-row full">
        <div class="form-label">${label}</div>
        <div class="image-list">
          ${images.map((url, index) => `<div class="image-tile"><img src="${escapeHtml(url)}" /><button data-remove-image="${field.key}" data-index="${index}">移除</button></div>`).join("")}
        </div>
        <div class="help-text">${escapeHtml(ruleText)}</div>
        <textarea class="textarea" style="margin-top:8px;" data-field="${field.key}" ${disabled}>${escapeHtml(images.join(";"))}</textarea>
        ${disabled ? "" : `<input type="file" accept="image/*" data-upload-list="${field.key}" style="margin-top:8px;" />`}
      </div>
    `;
  }
  if (field.type === "storeMulti") {
    const selected = new Set(String(value).split(",").map((item) => item.trim()).filter(Boolean));
    return h`
      <div class="form-row full">
        <div class="form-label">${label}</div>
        <div class="store-picker-list">
          ${state.stores.map((store) => h`
            <label class="check-row">
              <input type="checkbox" data-store-check value="${escapeHtml(store.id)}" ${selected.has(store.id) ? "checked" : ""} ${disabled} />
              <span><strong>${escapeHtml(store.name || store.id)}</strong><br /><span class="muted">${escapeHtml(store.city || "")} · ${escapeHtml(store.id)}</span></span>
            </label>
          `).join("")}
        </div>
      </div>
    `;
  }
  return h`
    <label class="form-row${full}">
      <div class="form-label">${label}</div>
      <input class="input" data-field="${field.key}" type="${field.password ? "password" : field.inputType || "text"}" value="${escapeHtml(value)}" ${disabled} />
    </label>
  `;
}

function renderEditSidePanel(table, readonly) {
  if (table.key === "stores" && !readonly) {
    const lat = fieldValue("lat");
    const lng = fieldValue("lng");
    const city = fieldValue("city") || "北京";
    const storeAddress = fieldValue("storeAddress") || fieldValue("store_address") || "";
    return h`
      <div class="form-label">地图选址</div>
      <p class="muted">支持腾讯地图搜索、地图点选和浏览器定位。选中后会自动写入左侧经纬度、城市、区县和店铺地址。</p>
      <div class="map-search-box">
        <input id="store-map-search-input" class="input" placeholder="搜索店铺地址/楼宇/商圈" value="${escapeHtml(storeAddress)}" />
        <button class="btn primary" id="store-map-search-btn" type="button">搜索</button>
      </div>
      <div id="store-map-results" class="map-result-list hidden"></div>
      <div class="map-coord-card">
        <span>城市：${escapeHtml(city || "-")}</span>
        <span>纬度：${escapeHtml(lat || "-")}</span>
        <span>经度：${escapeHtml(lng || "-")}</span>
      </div>
      <div class="map-actions">
        <button class="btn primary" id="use-current-location-btn" type="button">使用当前位置</button>
        <button class="btn" id="center-map-from-input-btn" type="button">用经纬度定位</button>
        <button class="btn" id="geocode-address-btn" type="button">用地址定位</button>
      </div>
      <div id="store-map" class="store-map"></div>
      <div id="store-map-status" class="map-status muted">正在准备腾讯地图...</div>
    `;
  }
  if (table.scoped) {
    return h`
      <div class="form-label">当前店铺</div>
      ${renderStoreSelector()}
      <p class="muted">商品、库存、商品详情和订单都会按当前店铺加载。</p>
    `;
  }
  return h`
    <div class="form-label">维护说明</div>
    <p class="muted">${escapeHtml(table.desc)}</p>
    <p class="muted">字段名仍沿用后端数据库结构，页面对外统一展示为店铺。</p>
  `;
}

function renderActionArea(table) {
  if (table.key === "orders") return renderOrderActions();
  if (table.key === "reverseOrders") return renderReverseOrderActions();
  if (table.key === "aftersales") return renderAfterSaleActions();
  if (isTableReadonly(table)) return "";
  return h`
    <div class="split" style="margin-top:22px;">
      <button class="btn danger" id="delete-btn" ${state.route.page === "create" ? "disabled" : ""}>删除</button>
      <button class="btn primary" id="save-btn">保存</button>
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
      <div class="module-title">订单操作</div>
      <div class="top-actions">
        <button class="btn" data-order-action="ACCEPT" ${canAccept ? "" : "disabled"}>接单</button>
        <button class="btn" data-order-action="START_DELIVERY" ${canStartDelivery ? "" : "disabled"}>开始配送</button>
        <button class="btn" data-order-action="DELIVERED" ${canDelivered ? "" : "disabled"}>送达</button>
      </div>
    </div>
  `;
}

function renderAfterSaleActions() {
  const status = String(state.form.status || "");
  const type = String(state.form.type || "");
  const canReview = status === "PENDING_REVIEW" || status === "APPLIED";
  return h`
    <div class="section-head" style="margin-top:22px;align-items:flex-start;">
      <div>
        <div class="module-title">售后操作</div>
        <div class="muted">当前状态：${escapeHtml(status || "-")}</div>
      </div>
      <div class="top-actions" style="flex-wrap:wrap;justify-content:flex-end;">
        <button class="btn" data-review="APPROVE" ${canReview ? "" : "disabled"}>审核通过</button>
        <button class="btn danger" data-review="REJECT" ${canReview ? "" : "disabled"}>拒绝</button>
        <button class="btn" data-after-action="REFUND_DONE" ${["REFUND", "UNRECEIVED_REFUND"].includes(type) && (status === "APPROVED" || status === "PROCESSING") ? "" : "disabled"}>退款完成</button>
        <button class="btn" data-after-action="RETURN_RECEIVED" ${["RETURN_REFUND", "RECEIVED_REFUND"].includes(type) && (status === "APPROVED" || status === "PROCESSING") ? "" : "disabled"}>已取退货</button>
        <button class="btn" data-after-action="EXCHANGE_SENT" ${type === "EXCHANGE" && (status === "APPROVED" || status === "PROCESSING") ? "" : "disabled"}>换货发出</button>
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
  if (spans[0]) spans[0].textContent = `城市：${state.form.city || "-"}`;
  if (spans[1]) spans[1].textContent = `纬度：${latText || "-"}`;
  if (spans[2]) spans[2].textContent = `经度：${lngText || "-"}`;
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
  setStoreMapStatus(`腾讯地图已就绪，当前配送范围：${radiusKm}km。`);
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
    setStoreMapStatus(err.message || "逆解析失败，可手动填写店铺地址。", true);
  }
}

function setStoreCoordinates(lat, lng, options = {}) {
  const nextLat = Number(lat);
  const nextLng = Number(lng);
  if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) {
    setStoreMapStatus("坐标无效，请重新选择。", true);
    return;
  }
  const latText = formatCoordinate(nextLat);
  const lngText = formatCoordinate(nextLng);
  setStoreField("lat", latText);
  setStoreField("lng", lngText);
  updateMapCoordCard(latText, lngText);
  setTencentMarker(nextLat, nextLng, options);
  const sourceText = options.source === "geolocation" ? "已使用浏览器定位更新坐标。" : "已更新店铺坐标。";
  const radiusKm = readServiceRadiusKm();
  setStoreMapStatus(radiusKm ? `${sourceText} 配送范围：${radiusKm}km。` : sourceText);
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
  const suffix = radiusKm ? `，配送范围：${radiusKm}km` : "";
  setStoreMapStatus(item.title ? `已选择：${item.title}${suffix}` : `已更新店铺地址${suffix}。`);
}

function renderMapSearchResults(items = []) {
  const box = document.querySelector("#store-map-results");
  if (!box) return;
  if (!items.length) {
    box.innerHTML = `<div class="map-result-empty">暂无匹配地址</div>`;
    box.classList.remove("hidden");
    return;
  }
  box.innerHTML = items.map((item, index) => h`
    <button class="map-result-item" type="button" data-map-result-index="${index}">
      <strong>${escapeHtml(item.title || item.address || "未命名地点")}</strong>
      <span>${escapeHtml([item.city, item.district, item.address].filter(Boolean).join(" · "))}</span>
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
    setStoreMapStatus("请输入要搜索的地址或地点。", true);
    return;
  }
  setStoreMapStatus("正在搜索腾讯地图 POI...");
  try {
    const res = await api.searchMapPoi({
      keyword,
      region: state.form.city || "全国",
      pageSize: 10
    });
    renderMapSearchResults(res.items || []);
    setStoreMapStatus(`找到 ${res.count || 0} 个候选地点。`);
  } catch (err) {
    setStoreMapStatus(err.message || "地址搜索失败。", true);
  }
}

async function runMapGeocode() {
  const address = String(document.querySelector("#store-map-search-input")?.value || state.form.storeAddress || "").trim();
  if (!address) {
    setStoreMapStatus("请输入店铺地址后再定位。", true);
    return;
  }
  setStoreMapStatus("正在解析地址坐标...");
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
    setStoreMapStatus(err.message || "地址解析失败。", true);
  }
}

async function loadTencentMapSdk() {
  if (window.TMap) return window.TMap;
  if (storeMapState.sdkPromise) return storeMapState.sdkPromise;
  storeMapState.sdkPromise = api.getMapConfig().then((config) => new Promise((resolve, reject) => {
    if (!config.key) {
      reject(new Error("腾讯地图 Key 未配置"));
      return;
    }
    const old = document.querySelector("#tencent-map-sdk");
    if (old) old.remove();
    const script = document.createElement("script");
    script.id = "tencent-map-sdk";
    script.src = `https://map.qq.com/api/gljs?v=1.exp&key=${encodeURIComponent(config.key)}`;
    script.onload = () => window.TMap ? resolve(window.TMap) : reject(new Error("腾讯地图 SDK 加载失败"));
    script.onerror = () => reject(new Error("腾讯地图 SDK 加载失败，请检查网络或合法域名配置"));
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
    setStoreMapStatus(err.message || "腾讯地图加载失败。", true);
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
      setStoreMapStatus("请先在左侧填写有效的经纬度。", true);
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
      setStoreMapStatus("当前浏览器不支持定位。", true);
      return;
    }
    setStoreMapStatus("正在获取当前位置...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStoreCoordinates(position.coords.latitude, position.coords.longitude, {
          source: "geolocation",
          reverse: true,
          zoom: 16
        });
      },
      (err) => {
        setStoreMapStatus(err.message || "定位失败，请检查浏览器定位权限。", true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  });

  renderStoreDeliveryCircle(lat, lng);
  updateStoreMapRangeStatus();
  if (!readServiceRadiusKm()) {
    setStoreMapStatus("腾讯地图已就绪，请填写配送半径后预览配送范围。");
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
  const id = String(form.id || "").trim();
  const name = String(form.name || "").trim();
  const city = String(form.city || "").trim();
  const storeAddress = String(form.storeAddress || form.store_address || "").trim();
  const lat = Number(form.lat);
  const lng = Number(form.lng);
  const radius = Number(form.serviceRadiusKm);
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
  if (storeAddress.length > 512) {
    return "\u5e97\u94fa\u5730\u5740\u4e0d\u80fd\u8d85\u8fc7 512 \u4e2a\u5b57\u7b26";
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return "店铺纬度不合法，范围应为 -90 到 90";
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return "店铺经度不合法，范围应为 -180 到 180";
  }
  if (!Number.isFinite(radius) || radius <= 0 || radius > 100) {
    return "配送半径必须大于 0 且不超过 100km";
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(businessHours)) {
    return "营业时间格式应为 HH:mm-HH:mm，例如 09:00-23:00";
  }
  return "";
}

function validateForm(table) {
  if (isZoneTable(table)) {
    const id = String(state.form.id || state.form.zoneId || "").trim();
    const zoneName = String(state.form.zoneName || state.form.title || "").trim();
    const sortOrder = Number(state.form.sortOrder || 0);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(id)) {
      return "专区ID必填，且只能包含字母、数字、下划线或中划线，长度 2-64 位";
    }
    if (!zoneName || zoneName.length > 128) {
      return "专区名称必填，且不能超过 128 个字符";
    }
    if (!Number.isFinite(sortOrder)) {
      return "排序必须是数字";
    }
    return "";
  }
  if (table.key === "stores") {
    return validateStoreForm(state.form);
  }
  if (table.key === "catalog") {
    const skuId = String(state.form.skuId || "").trim();
    const stock = Number(state.form.stock);
    if (!skuId) return "SKU ID 不能为空";
    if (!Number.isFinite(stock) || stock < 0) return "库存必须是大于等于 0 的整数";
    return "";
  }
  if (table.key === "productDetails") {
    const skuId = String(state.form.skuId || "").trim();
    const name = String(state.form.name || "").trim();
    const salePrice = Number(state.form.salePrice);
    const originalPrice = Number(state.form.originalPrice);
    const totalStock = Number(state.form.totalStock);
    if (!Number.isFinite(totalStock) || totalStock < 0 || !Number.isInteger(totalStock)) {
      return "商品总库存必须是大于等于 0 的整数";
    }
    const galleryImages = splitLines(state.form.images || "");
    const detailImages = splitLines(state.form.detailImages || "");
    if (!skuId) return "SKU ID 不能为空";
    if (!name) return "商品名称不能为空";
    if (!Number.isFinite(salePrice) || salePrice < 0) return "到手价必须是大于等于 0 的数字";
    if (!Number.isFinite(originalPrice) || originalPrice < salePrice) {
      return "原价必须大于等于到手价";
    }
    if (galleryImages.length < 1) return "轮播图至少上传 1 张";
    if (galleryImages.length > 5) return "轮播图最多上传 5 张";
    if (detailImages.length > 30) return "详情图最多上传 30 张";
    return "";
  }
  if (table.key === "categories" || table.key === "subCategories") {
    return validateCategoryInlineForm(state.form, table);
  }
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
  const salePrice = Number(form.salePrice);
  const originalPrice = Number(form.originalPrice ?? form.salePrice);
  const totalStock = Number(form.totalStock);
  if (!String(form.skuId || "").trim()) return "商品ID不能为空";
  if (!Number.isFinite(salePrice) || salePrice < 0) return "到手价必须是大于等于 0 的数字";
  if (!Number.isFinite(originalPrice) || originalPrice < salePrice) return "原价必须大于等于到手价";
  if (!Number.isFinite(totalStock) || totalStock < 0 || !Number.isInteger(totalStock)) return "商品总库存必须是大于等于 0 的整数";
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
  const id = String(form.id || form.categoryId || form.subCategoryId || "").trim();
  const name = String(form.name || "").trim();
  const status = String(form.status || "").trim();
  if (!id) return "分类ID不能为空";
  if (!name) return "分类名称不能为空";
  if (name.length > 80) return "分类名称不能超过 80 个字符";
  if (!["ON", "OFF"].includes(status)) return "状态只能是 ON 或 OFF";
  if (table.key === "subCategories" && !String(form.primaryCategoryId || form.categoryId || "").trim()) {
    return "请选择所属一级分类";
  }
  return "";
}

function validateZoneInlineForm(form = {}) {
  const id = String(form.id || form.zoneId || "").trim();
  const zoneName = String(form.zoneName || form.title || "").trim();
  const sortOrder = Number(form.sortOrder ?? 0);
  const status = String(form.status || "").trim();
  if (!id) return "专区ID不能为空";
  if (!zoneName) return "专区名称不能为空";
  if (zoneName.length > 80) return "专区名称不能超过 80 个字符";
  if (!Number.isFinite(sortOrder) || !Number.isInteger(sortOrder)) return "排序必须是整数";
  if (!["ON", "OFF"].includes(status)) return "状态只能是 ON 或 OFF";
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
    setError("请先勾选商品");
    return;
  }
  const forms = rows.map((item) => collectProductInlinePayload(item.rowId));
  if (action === "price") {
    const value = prompt("请输入新的到手价");
    if (value === null) return;
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0) {
      setError("到手价必须是大于等于 0 的数字");
      return;
    }
    forms.forEach((form) => { form.salePrice = price; });
  }
  if (action === "stock") {
    const value = prompt("请输入新的商品总库存");
    if (value === null) return;
    const stock = Number(value);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      setError("商品总库存必须是大于等于 0 的整数");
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
      setError("请选择要批量修改的一级分类");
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
  const stock = Number(form.stock);
  if (!String(form.skuId || "").trim()) return "商品ID不能为空";
  if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return "店铺库存必须是大于等于 0 的整数";
  return "";
}

async function saveCatalogRow(rowId, overrides = {}) {
  const table = getTable();
  const form = collectCatalogInlinePayload(rowId, overrides);
  const validationError = validateCatalogInlineForm(form);
  if (validationError) throw new Error(validationError);
  await table.save(form, { storeId: state.storeId, account: state.account });
  await loadRows();
}

async function unlinkCatalogRow(rowId) {
  const table = getTable();
  const source = state.rows.find((item) => String(item.rowId) === String(rowId)) || {};
  await table.remove({ skuId: source.skuId || source.rowId }, { storeId: state.storeId, account: state.account });
  await loadRows();
}

async function saveProductStoreInventory(storeId, stock, refresh = true) {
  const item = activeProductStoreModalItem();
  const payload = productPayload(item || {});
  const skuId = item?.skuId || payload.skuId || "";
  const nextStock = Number(stock);
  if (!skuId || !storeId) throw new Error("商品或店铺信息缺失");
  if (!Number.isFinite(nextStock) || nextStock < 0 || !Number.isInteger(nextStock)) throw new Error("店铺库存必须是大于等于 0 的整数");
  await api.upsertCatalogItem({ skuId, storeId, warehouseId: storeId, stock: nextStock, status: "ON" });
  if (refresh) await loadRows();
}

async function unlinkProductStoreInventory(storeId, refresh = true) {
  const item = activeProductStoreModalItem();
  const payload = productPayload(item || {});
  const skuId = item?.skuId || payload.skuId || "";
  if (!skuId || !storeId) throw new Error("商品或店铺信息缺失");
  await api.deleteCatalogItem({ skuId, storeId, warehouseId: storeId });
  if (refresh) await loadRows();
}

function bindCommonEvents() {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.nav.replace(/^#/, "")));
  });
  document.querySelectorAll("[data-disabled-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      state.error = "该功能待接入";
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
    if (!confirm("确认关闭当前客服会话？")) return;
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
    document.querySelectorAll("#rows-body tr").forEach((row) => {
      row.classList.toggle("hidden", keyword && !String(row.dataset.keyword || "").includes(keyword));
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
      const value = prompt(`请输入店铺库存，可分配 ${maxAssignable}`, String(Math.min(maxAssignable || 0, Number(source.totalStock || 0) || 0)));
      if (value === null) return;
      await saveCatalogRow(el.dataset.catalogLink, { stock: Number(value), status: "ON" });
    }));
  });
  document.querySelectorAll("[data-catalog-unlink]").forEach((el) => {
    el.addEventListener("click", () => withLoading(async () => {
      if (!confirm("确认取消该商品和当前店铺的库存关联？")) return;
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
    if (!confirm("确认将该商品所有已关联店铺库存清零？")) return;
    for (const store of stores) {
      await saveProductStoreInventory(store.storeId, 0, false);
    }
    await loadRows();
  }));
  document.querySelector("#product-store-bulk-unlink")?.addEventListener("click", () => withLoading(async () => {
    const ids = [...state.selectedProductStoreIds];
    if (!ids.length) return;
    if (!confirm(`确认取消关联 ${ids.length} 个店铺？`)) return;
    for (const storeId of ids) {
      await unlinkProductStoreInventory(storeId, false);
    }
    state.selectedProductStoreIds.clear();
    await loadRows();
  }));
  document.querySelector("#product-store-bulk-link")?.addEventListener("click", () => withLoading(async () => {
    const ids = [...state.selectedProductStoreIds];
    if (!ids.length) return;
    const value = prompt(`请输入关联后设置的店铺库存，将应用到 ${ids.length} 个店铺`, "0");
    if (value === null) return;
    const stock = Number(value);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      setError("店铺库存必须是大于等于 0 的整数");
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
      if (!confirm("确认取消该店铺关联？")) return;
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
      if (!confirm(`确认删除商品 ${form.skuId || ""}？`)) return;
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
    if (!confirm(`确认删除选中的 ${ids.length} 个专区商品？`)) return;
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
      if (!confirm("确认删除该专区商品？")) return;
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
    if (!confirm(`确认删除当前${table.title}记录？`)) return;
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
          throw new Error(`${field.label || "图片"}最多上传 ${field.maxItems} 张`);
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
        remark: btn.dataset.review === "APPROVE" ? "HTML管理台审核通过" : "HTML管理台审核拒绝",
        approvedAmount: Number(state.form.requestedAmount || 0)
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
        remark: `HTML管理台执行 ${btn.dataset.afterAction}`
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
