import { configureApi, get, login, post, put, restoreSession, uploadImage } from "./api.js";

const app = document.querySelector("#app");

const state = {
  view: "all",
  storeId: "",
  page: "home",
  primaryCategory: "全部",
  secondaryCategory: "",
  expandedCategory: "",
  manageCategory: "百亿补贴世界杯",
  productCategoryId: "",
  productStatus: "ALL",
  productPage: 1,
  productPageSize: 10,
  managedProductStatus: "ALL",
  managedProductPage: 1,
  managedProductPageSize: 10,
  managedStoreId: "",
  editingProduct: null,
};

let stores = [
  { id: "", name: "全部门店", status: "", code: "001lch001" },
  { id: "MLD", name: "酒局急送（马连道店）", status: "停业中", code: "001lch001", tone: "closed" },
  { id: "FBD", name: "酒局急送（丰北店）", status: "停业中", code: "001lch001", tone: "closed" },
  { id: "CYS", name: "酒局急送（慈云寺店）", status: "营业中", code: "001lch001", tone: "open" }
];

const allStoreMenu = [
  { title: "商家首页", active: true, icon: "home", items: [] },
  { title: "商品管理", icon: "box", items: ["总部商品库", "管理门店商品", "管理门店分类"] },
  { title: "顾客管理", icon: "user", items: ["顾客评价"] },
  { title: "订单管理", icon: "order", items: ["今日待办", "预订单", "全部订单"] },
  { title: "财务管理", icon: "wallet", items: ["账单对账", "财务统计", "账户管理", "订单查询", "下载专区", "订单开票", "涉税信息"] },
  { title: "经营指导", icon: "chart", items: ["营业分析", "商品分析", "顾客分析", "评价分析"] },
  { title: "门店管理", icon: "store", items: ["门店筹建", "门店信息", "系统设置"] }
];

const singleStoreMenu = [
  { title: "商家首页", active: true, icon: "home", items: [] },
  { title: "商品管理", icon: "box", items: ["商品列表"] },
  { title: "顾客管理", icon: "user", items: ["顾客评价"] },
  { title: "订单管理", icon: "order", items: ["今日待办", "预订单", "全部订单"] },
  { title: "财务管理", icon: "wallet", items: ["账单对账", "财务统计", "账户管理", "订单查询", "下载专区", "订单开票", "涉税信息"] },
  { title: "经营指导", icon: "chart", items: ["营业分析", "商品分析", "顾客分析", "评价分析"] },
  { title: "门店管理", icon: "store", items: ["门店信息", "系统设置"] }
];

let allTodoGroups = [
  {
    title: "门店",
    tone: "blue",
    rows: [
      ["门店资质待更新", 0],
      ["未开业门店结算待录入", 0],
      ["新店待操作营业", 0],
      ["未开业门店信息待修改", 0],
      ["未开业门店商品待提审", 0],
      ["未开业门店配送待签约", 0]
    ]
  },
  { title: "商品", tone: "pink", rows: [["商品信息待优化", 1]] },
  {
    title: "订单",
    tone: "green",
    rows: [
      ["配送异常待处理", 0],
      ["用户催单待处理", 0],
      ["进行中订单待处理", 1],
      ["货损待申请", 0],
      ["售后待处理", 0]
    ]
  },
  {
    title: "其他",
    tone: "orange",
    rows: [
      ["发票待开具", 3, "已过期"],
      ["中差评待回复", 0],
      ["中差评待申诉", 0]
    ]
  }
];

let singleTodoGroups = [
  { title: "门店", tone: "blue", rows: [["门店资质待更新", 0]] },
  { title: "商品", tone: "pink", rows: [["商品信息待优化", 1]] },
  {
    title: "订单",
    tone: "green",
    rows: [
      ["进行中订单待处理", 1],
      ["配送异常待处理", 0],
      ["货损待申请", 0],
      ["售后待处理", 0],
      ["用户催单待处理", 0]
    ]
  },
  {
    title: "其他",
    tone: "orange",
    rows: [
      ["发票待开具", 1],
      ["中差评待申诉", 0],
      ["中差评待回复", 0]
    ]
  }
];

let categoryGroups = [
  { name: "全部", count: 745 },
  { name: "推荐/活动/神价", count: 0, flag: true },
  { name: "百亿补贴世界杯", count: 16 },
  { name: "冰杯冰块", count: 4 },
  { name: "畅饮整箱", count: 68, subcategories: [{ name: "畅饮冰啤S", count: 36 }, { name: "潮饮精酿S", count: 6 }, { name: "新奇果味S", count: 11 }, { name: "顺滑白啤S", count: 13 }, { name: "浓郁黑啤S", count: 2 }] },
  { name: "白葡萄酒", count: 48, subcategories: [{ name: "霞多丽", count: 26 }, { name: "起泡香槟", count: 22 }] },
  { name: "红葡萄酒", count: 52, subcategories: [{ name: "赤霞珠", count: 18 }, { name: "梅洛", count: 12 }, { name: "西拉", count: 8 }, { name: "黑皮诺", count: 7 }, { name: "红酒礼盒", count: 7 }] },
  { name: "精酿潮饮", count: 52, subcategories: [{ name: "果味精酿", count: 28 }, { name: "经典精酿", count: 24 }] },
  { name: "新奇果味", count: 28, subcategories: [{ name: "梅子酒", count: 10 }, { name: "果味酒", count: 12 }, { name: "低度微醺", count: 6 }] },
  { name: "威士忌&", count: 88, subcategories: [{ name: "单一麦芽", count: 42 }, { name: "调和威士忌", count: 30 }, { name: "威士忌礼盒", count: 16 }] },
  { name: "洋酒基酒", count: 56, subcategories: [{ name: "金酒", count: 8 }, { name: "伏特加", count: 8 }, { name: "朗姆酒", count: 8 }, { name: "龙舌兰", count: 8 }, { name: "利口酒", count: 8 }, { name: "鸡尾酒", count: 8 }, { name: "调酒套装", count: 8 }] },
  { name: "白兰地&", count: 10 },
  { name: "日本清酒", count: 10, subcategories: [{ name: "纯米清酒", count: 10 }] },
  { name: "知名白酒", count: 128, subcategories: [{ name: "酱香型", count: 36 }, { name: "浓香型", count: 30 }, { name: "清香型", count: 24 }, { name: "兼香型", count: 20 }, { name: "白酒礼盒", count: 18 }] },
  { name: "套餐嗨啤", count: 55, subcategories: [{ name: "聚会套餐", count: 15 }, { name: "多人畅饮", count: 12 }, { name: "啤酒零食", count: 10 }, { name: "洋酒套餐", count: 9 }, { name: "尝鲜组合", count: 9 }] }
];

let products = [
  ["金汤力调酒洋酒组合 鸡尾酒套餐约2800ml/套", "19939158...", "¥158", "2/2", "2/2", "1/2", "1/2", "2026.07.23"],
  ["角瓶嗨棒M调酒洋酒组合 鸡尾酒调酒套餐约2...", "19939015...", "¥178", "1/2", "1/1", "1/1", "0/1", "2026.07.23"],
  ["【单听】青岛啤酒8度纯生大听500ml/罐", "19638722...", "¥9.9", "1/2", "1/1", "1/1", "0/1", "2026.07.23"],
  ["【整箱】黄尾袋鼠 霞多丽白葡萄酒750ml*6...", "19881443...", "¥388", "1/2", "1/1", "1/1", "0/1", "2026.07.23"],
  ["国台 53度年份酒10年酱香型白酒500ml/瓶", "19305040...", "¥480", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["红星二锅头 42度纯粮兼香型白酒500ml*6瓶...", "19856453...", "¥188", "1/2", "1/1", "0/1", "0/1", "2026.07.23"],
  ["【单瓶】青岛啤酒桂香诗韵桂花白啤9度500ml/罐", "19639040...", "¥11.8", "1/2", "1/1", "1/1", "0/1", "2026.07.23"],
  ["【单罐】青岛啤酒轻干8度0糖低卡 冰镇啤酒50...", "19638889...", "¥9.9", "1/2", "1/1", "1/1", "0/1", "2026.07.23"],
  ["【单瓶】青岛啤酒11度棕金296ml/瓶", "19638838...", "¥6.8", "1/2", "1/1", "0/1", "0/1", "2026.07.23"],
  ["麦芽苏格兰威士忌*700ml", "18971802...", "¥620", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["泰斯卡25年单一麦芽苏格兰威士忌*700ml", "18971803...", "¥4880", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["Choya俏雅梅酒 微醺梅子酒820ml/瓶 女士酒日...", "18953981...", "¥139", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["泰斯卡11年单一麦芽苏格兰威士忌2022珍藏限...", "18971803...", "¥1380", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["苏格登25年单一麦芽苏格兰威士忌700ml（日场）", "18971803...", "¥3980", "1/2", "1/1", "1/1", "1/1", "2026.07.23"],
  ["轩尼诗百乐廷珍享干邑白兰地*700ml", "18971804...", "¥9880", "1/2", "1/1", "1/1", "1/1", "2026.07.23"]
];

const productTaxonomy = [
  ["洋酒基酒", "调酒套装"],
  ["洋酒基酒", "鸡尾酒"],
  ["畅饮整箱", "畅饮冰啤S"],
  ["白葡萄酒", "霞多丽"],
  ["知名白酒", "酱香型"],
  ["知名白酒", "兼香型"],
  ["畅饮整箱", "潮饮精酿S"],
  ["畅饮整箱", "顺滑白啤S"],
  ["畅饮整箱", "浓郁黑啤S"],
  ["威士忌&", "单一麦芽"],
  ["威士忌&", "单一麦芽"],
  ["新奇果味", "梅子酒"],
  ["威士忌&", "威士忌礼盒"],
  ["威士忌&", "单一麦芽"],
  ["白兰地&", ""]
];

let apiState = {
  bootstrap: null,
  dashboard: null,
  hqProducts: null,
  storeProducts: null,
  managedStoreProducts: null,
  reviewSummary: null,
  reviews: [],
  orderSummary: null,
  orders: [],
  storeResult: null,
  createMetadata: null,
  hqCategoryTree: null,
  storeCategoryTree: null,
};

let selectedCreateStoreIds = [];

function formatMoney(cents) {
  return `¥${(Number(cents || 0) / 100).toFixed(2).replace(/\.00$/, "")}`;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).replaceAll("/", ".");
}

function bindImageUploader(form, {
  inputName,
  pickerSelector,
  listSelector,
  initialImages = [],
  maxCount,
}) {
  const input = form.elements[inputName];
  const picker = form.querySelector(pickerSelector);
  const list = form.querySelector(listSelector);
  let images = (initialImages || []).map((item) => ({
    url: typeof item === "string" ? item : item.url,
    name: typeof item === "string" ? "已上传图片" : item.file_name || "已上传图片",
    pending: false,
  })).filter((item) => item.url);
  let pending = Promise.resolve();

  const render = () => {
    if (!list) return;
    list.innerHTML = images.map((item, index) => `
      <figure class="upload-image-item">
        <img src="${item.url}" alt="${item.name}" />
        ${item.pending ? "<span>上传中...</span>" : ""}
        <button type="button" data-remove-upload-image="${index}" aria-label="删除图片">×</button>
      </figure>
    `).join("");
    list.querySelectorAll("[data-remove-upload-image]").forEach((button) => {
      button.addEventListener("click", () => {
        const [removed] = images.splice(Number(button.dataset.removeUploadImage), 1);
        if (removed?.pending && removed.url.startsWith("blob:")) URL.revokeObjectURL(removed.url);
        render();
      });
    });
    if (picker) {
      picker.disabled = images.length >= maxCount;
      picker.textContent = images.length >= maxCount ? `已达${maxCount}张` : "＋";
    }
  };

  picker?.addEventListener("click", () => input?.click());
  input?.addEventListener("change", () => {
    const remaining = Math.max(0, maxCount - images.length);
    const files = [...(input.files || [])].slice(0, remaining);
    if ((input.files?.length || 0) > remaining) window.alert(`最多只能上传${maxCount}张图片`);
    const placeholders = files.map((file) => ({
      url: URL.createObjectURL(file),
      name: file.name,
      pending: true,
      file,
    }));
    images.push(...placeholders);
    input.value = "";
    render();
    pending = pending.then(async () => {
      for (const placeholder of placeholders) {
        if (!images.includes(placeholder)) continue;
        try {
          const uploaded = await uploadImage(placeholder.file);
          URL.revokeObjectURL(placeholder.url);
          placeholder.url = uploaded.url;
          placeholder.pending = false;
          delete placeholder.file;
          render();
        } catch (error) {
          URL.revokeObjectURL(placeholder.url);
          images = images.filter((item) => item !== placeholder);
          render();
          window.alert(error.message);
        }
      }
    });
  });
  render();
  return {
    wait: () => pending,
    urls: () => images.filter((item) => !item.pending).map((item) => item.url),
  };
}

function mapCategoryTree(data) {
  return [
    { id: "", name: "全部", count: data?.total_product_count || 0 },
    { id: "recommended", name: "推荐/活动/神价", count: 0, flag: true },
    ...(data?.categories || []).map((item) => ({
      id: item.category_id,
      name: item.name,
      count: item.product_count,
      subcategories: (item.children || []).map((child) => ({
        id: child.category_id,
        name: child.name,
        count: child.product_count,
      })),
    })),
  ];
}

function mapProducts(list) {
  return (list || []).map((item) => {
    const totalStores = item.total_store_count ?? 0;
    const relatedStores = item.related_store_count ?? 0;
    return [
      item.name,
      item.barcode || item.merchant_code || item.product_id,
      formatMoney(item.price ?? item.sale_price),
      `${relatedStores}/${totalStores}`,
      `${item.price_consistent_store_count ?? 0}/${relatedStores}`,
      `${item.on_shelf_store_count ?? 0}/${relatedStores}`,
      `${item.in_stock_store_count ?? 0}/${relatedStores}`,
      formatDate(item.created_at),
      item,
    ];
  });
}

function mapTodoGroups(groups) {
  return (groups || []).map((group) => ({
    title: group.group_name,
    tone: group.tone,
    rows: (group.items || []).map((item) => [item.label, item.count, item.tag]),
  }));
}

async function loadProductsByCategory(categoryId = "") {
  state.productCategoryId = categoryId && categoryId !== "recommended" ? categoryId : "";
  state.productPage = 1;
  if (state.view === "single") {
    await loadStoreProducts();
    return;
  }
  await loadHqProducts();
}

async function loadHqProducts() {
  const params = new URLSearchParams({
    page: String(state.productPage),
    page_size: String(state.productPageSize),
  });
  if (state.productCategoryId) params.set("category_id", state.productCategoryId);
  const data = await get(`/api/admin/hq-products?${params}`);
  apiState.hqProducts = data;
  state.productPage = data.pagination?.page || state.productPage;
  products = mapProducts(data.list);
}

async function loadStoreProducts() {
  const params = new URLSearchParams({
    page: String(state.productPage),
    page_size: String(state.productPageSize),
    status: state.productStatus,
  });
  if (state.productCategoryId) params.set("category_id", state.productCategoryId);
  const data = await get(`/api/admin/stores/${encodeURIComponent(state.storeId)}/products?${params}`);
  apiState.storeProducts = data;
  state.productPage = data.pagination?.page || state.productPage;
  products = mapProducts(data.list);
}

async function loadManagedStoreProducts() {
  const params = new URLSearchParams({
    page: String(state.managedProductPage),
    page_size: String(state.managedProductPageSize),
    status: state.managedProductStatus,
  });
  if (state.managedStoreId) params.set("store_ids", state.managedStoreId);
  const data = await get(`/api/admin/store-products?${params}`);
  apiState.managedStoreProducts = data;
  state.managedProductPage = data.pagination?.page || state.managedProductPage;
}

async function loadApiData() {
  const bootstrap = await get("/api/admin/bootstrap");
  const primaryStoreId = bootstrap.stores?.[0]?.store_id || "";
  const requests = await Promise.all([
    get("/api/admin/dashboard"),
    get("/api/admin/product-categories/tree?scope=HQ"),
    get(`/api/admin/hq-products?page=1&page_size=${state.productPageSize}`),
    primaryStoreId ? get(`/api/admin/stores/${primaryStoreId}/products?page=1&page_size=200`) : Promise.resolve(null),
    get("/api/admin/reviews/summary"),
    get("/api/admin/reviews?page=1&page_size=200"),
    get("/api/admin/orders/summary"),
    get("/api/admin/orders?page=1&page_size=200"),
    get("/api/admin/stores?page=1&page_size=200"),
    get("/api/admin/products/create-metadata"),
    get(`/api/admin/store-products?page=1&page_size=${state.managedProductPageSize}&status=ALL`),
  ]);
  const [dashboard, categoryTree, hqProducts, storeProducts, reviewSummary, reviewList, orderSummary, orderList, storeResult, createMetadata, managedStoreProducts] = requests;
  apiState = {
    bootstrap, dashboard, hqProducts, storeProducts, managedStoreProducts, reviewSummary,
    reviews: reviewList?.list || reviewList || [],
    orderSummary,
    orders: orderList?.list || orderList || [],
    storeResult,
    createMetadata,
    hqCategoryTree: categoryTree,
    storeCategoryTree: null,
  };
  stores = [
    { id: "", name: "全部门店", status: "", code: bootstrap.merchant?.merchant_code || "001lch001" },
    ...(bootstrap.stores || []).map((store) => ({
      id: store.store_id,
      name: store.store_name,
      status: store.business_status_label,
      code: store.merchant_code,
      tone: store.business_status === "OPEN" ? "open" : "closed",
      raw: store,
    })),
  ];
  categoryGroups = mapCategoryTree(categoryTree);
  products = mapProducts(hqProducts?.list);
  allTodoGroups = mapTodoGroups(dashboard?.todo_groups);
  singleTodoGroups = allTodoGroups;
}

const pageByMenuItem = {
  商家首页: "home",
  总部商品库: "hqProducts",
  管理门店商品: "storeProducts",
  管理门店分类: "storeCategories",
  商品列表: "singleProducts",
  顾客评价: "reviews",
  今日待办: "todayOrders",
  预订单: "preOrders",
  全部订单: "allOrders",
  门店信息: "storeInfo"
};

function renderLogin() {
  app.innerHTML = `
    <main class="login-page">
      <section class="login-card">
        <h1>酒局后台管理</h1>
        <p>请输入后台服务地址和管理员账号，登录后维护门店、商品、订单、活动和售后数据。</p>
        <label>后端服务地址<input value="http://127.0.0.1:3201" /></label>
        <label>账号<input value="admin" /></label>
        <label>密码<input value="admin123456" type="password" /></label>
        <button id="loginBtn">登录</button>
      </section>
    </main>
  `;
  document.querySelector("#loginBtn").addEventListener("click", async () => {
    const button = document.querySelector("#loginBtn");
    const inputs = document.querySelectorAll(".login-card input");
    button.disabled = true;
    button.textContent = "登录中...";
    try {
      configureApi(inputs[0].value);
      await login(inputs[1].value, inputs[2].value);
      await loadApiData();
      renderHome();
    } catch (error) {
      button.disabled = false;
      button.textContent = "登录";
      window.alert(error.message);
    }
  });
}

function icon(name) {
  const map = { home: "⌂", box: "▣", user: "♙", order: "▤", wallet: "▭", chart: "▥", store: "◎" };
  return map[name] || "·";
}

function currentStore() {
  return stores.find((store) => store.id === state.storeId) || stores[0];
}

function shortStoreName(store) {
  return store.id ? store.name.replace("慈云寺店", "慈...") : store.name;
}

function renderSidebar() {
  const menu = state.view === "single" ? singleStoreMenu : allStoreMenu;
  return `
    <aside class="sidebar">
      <div class="side-scroll">
        ${menu.map((group) => `
          <section class="nav-group">
            <button class="nav-head ${group.title === "商家首页" && state.page === "home" ? "active" : ""}" data-page="${pageByMenuItem[group.title] || ""}">
              <span class="nav-icon">${icon(group.icon)}</span>
              <span>${group.title}</span>
              ${group.items.length ? '<span class="chevron">⌃</span>' : ""}
            </button>
            ${group.items.length ? `<div class="nav-sub">${group.items.map((item, index) => `<button data-page="${pageByMenuItem[item] || ""}" class="${isSubActive(group.title, item, index) ? "sub-active" : ""}">${item}</button>`).join("")}</div>` : ""}
          </section>
        `).join("")}
      </div>
      <button class="collapse">⇱　向左收起</button>
    </aside>
  `;
}

function isSubActive(groupTitle, item, index) {
  const page = pageByMenuItem[item];
  if (page && state.page === page) return true;
  if (["createProduct", "editProduct", "batchCreateProduct"].includes(state.page) && groupTitle === "商品管理" && item === "总部商品库") return true;
  if (["singleCreateProduct", "singleEditProduct", "singleBatchCreateProduct"].includes(state.page) && groupTitle === "商品管理" && item === "商品列表") return true;
  return state.page === "home" && index === 0 && groupTitle === "商品管理";
}

function renderStorePopover() {
  return `
    <div class="store-popover">
      <input class="store-search" placeholder="输入门店名称或门店ID即可快速查询" />
      <button class="store-option all-option" data-store-select="">全部门店</button>
      ${stores.slice(1).map((store) => `
        <button class="store-option" data-store-select="${store.id}">
          <span>${store.name}</span>
          <em class="${store.tone}">${store.status}</em>
        </button>
      `).join("")}
      <button class="store-manage">门店管理 ›</button>
    </div>
  `;
}

function renderTopbar() {
  const store = currentStore();
  return `
    <header class="topbar">
      <div class="brand"><span class="flash">▰</span><strong>美团闪购商家中心</strong></div>
      <div class="search">⌕ <input placeholder="订单序号/订单号/手机号后4位地址" /></div>
      <button class="voice"><span>AI</span>${state.view === "single" ? "商品卖不动？快看滞销分析" : "用评价分析，读懂顾客心声"}　›</button>
      <div class="top-spacer"></div>
      <div class="store-switcher">
        <button class="select-btn store-trigger" type="button">${shortStoreName(store)}⌄</button>
        ${renderStorePopover()}
      </div>
      ${state.view === "single" ? `<button class="select-btn status-select">${store.status}⌄</button>` : ""}
      <button class="select-btn">${store.code}⌄</button>
      <span class="top-sep"></span>
      <button class="top-link red-dot">▣</button>
      <button class="top-link bell">平台消息</button>
      <button class="top-link online">在线联系</button>
    </header>
  `;
}

function renderSingleProductListPage() {
  const summary = apiState.storeProducts?.summary || {};
  const pagination = apiState.storeProducts?.pagination || { page: 1, total_pages: 1, total: products.length };
  const statusTabs = [
    ["ALL", "全部", summary.total || 0],
    ["SELLING", "售卖中", summary.selling || 0],
    ["SOLD_OUT", "已售罄", summary.sold_out || 0],
    ["OFF_SHELF", "已下架", summary.off_shelf || 0],
  ];
  return `
    <div class="product-page single-product-page">
      <section class="product-toolbar">
        <h1>商品列表</h1>
        <div class="product-actions">
          ${["新建单个商品", "Excel批量新建", "批量修改商品", "批量修改类目属性", "分类/商品排序", "处理进度", "新功能", "查询操作记录"].map((action, index) => {
            const targetPage = action === "新建单个商品" ? "singleCreateProduct" : action === "Excel批量新建" ? "singleBatchCreateProduct" : "";
            return `<button ${targetPage ? `data-page="${targetPage}"` : ""}><span>${index % 3 === 0 ? "✚" : index % 3 === 1 ? "▣" : "◷"}</span>${action}</button>`;
          }).join("")}
          <button class="more-action">更多功能 ●</button>
        </div>
      </section>
      ${renderProductNotice()}
      <section class="product-filters">
        <div class="filter-row">
          <input class="product-search" placeholder="请输入商品名称/品牌/条码/货号" />
          <select class="stock-select"><option>库存状态</option></select>
          <div class="price-filter month-filter"><input placeholder="月销量小值" /><span>-</span><input placeholder="月销量大值" /></div>
          <button>更多⌄</button>
          <div class="filter-spacer"></div>
          <button>↓ 下载全部商品</button>
          <button class="outline-btn">重置</button>
          <button class="dark-btn">查询</button>
        </div>
      </section>
      <div class="product-layout">
        ${renderCategoryPanel({ managementDisabled: true })}
        <section class="product-list-card">
          <div class="status-tabs single-tabs">
            ${statusTabs.map(([code, label, count]) => `<button class="${state.productStatus === code ? "active" : ""}" data-product-status="${code}">${label}<strong>${count}</strong></button>`).join("")}
            <span>草稿箱<em>${summary.draft || 0}</em></span><span>回收站${summary.recycle_bin || 0}</span>
          </div>
          <div class="batch-row">
            <label><input type="checkbox" /> 全选本页</label><span>已选0个</span>
            ${["上架", "下架", "修改库存", "修改分类", "修改可售时间", "修改单点不送", "修改力荐标签", "删除"].map((item) => `<button>${item}</button>`).join("")}
          </div>
          <table class="product-table single-product-table">
            <thead><tr><th></th><th>商品信息</th><th>条形码/店内码/货号</th><th>价格↕</th><th>月售↕</th><th>库存</th><th>操作</th></tr></thead>
            <tbody>${products.map((product, index) => `
              <tr>
                <td><input type="checkbox" /></td>
                <td><div class="product-info"><div class="product-thumb ${index % 5 === 0 ? "brown" : index % 5 === 1 ? "red" : index % 5 === 2 ? "gold" : "green"}"></div><strong>${product[0]}</strong></div></td>
                <td>条形码：${product[8]?.barcode || "-"}<br />店内码/货号：${product[8]?.specifications?.[0]?.internal_code || "-"}</td>
                <td>${product[2]}</td>
                <td>0</td>
                <td><em class="danger">${product[8]?.stock || 0}</em></td>
                <td class="row-actions"><button data-edit-store-product="${product[8]?.store_product_id || product[8]?.sku_id || ""}">编辑</button><button>下架</button><button>删除</button><button>操作记录</button></td>
              </tr>
            `).join("")}</tbody>
          </table>
          <div class="single-product-pagination">
            <span>共 ${pagination.total || 0} 条数据</span>
            <select data-product-page-size><option value="10" ${state.productPageSize === 10 ? "selected" : ""}>10 条/页</option><option value="20" ${state.productPageSize === 20 ? "selected" : ""}>20 条/页</option><option value="50" ${state.productPageSize === 50 ? "selected" : ""}>50 条/页</option></select>
            <button data-product-page="${pagination.page - 1}" ${pagination.page <= 1 ? "disabled" : ""}>‹</button>
            <strong>${pagination.page || 1} / ${Math.max(1, pagination.total_pages || 1)}</strong>
            <button data-product-page="${pagination.page + 1}" ${pagination.page >= pagination.total_pages ? "disabled" : ""}>›</button>
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderNotice() {
  return `
    <div class="notice">
      <span>新版首页上线啦，待办、数据、重要消息一键直达，快来试试吧~ 如暂时用不习惯可点右侧切回旧版。</span>
      <button>切回旧版</button>
      <button class="notice-close">×</button>
    </div>
  `;
}

function renderStoreSummary() {
  const store = currentStore();
  if (state.view !== "single") return "";
  return `
    <section class="main-card store-summary">
      <div class="store-badge">酒局</div>
      <h1>${store.name}</h1>
      <div class="store-score">
        <span>今日体验分 <strong>94.3</strong> 分</span>
        <span>顾客举报展示 <strong>4.9</strong> 分</span>
        <span><b>王者</b>等级权益 <strong>3</strong> 个</span>
      </div>
    </section>
  `;
}

function renderTodoCard(group) {
  return `
    <section class="todo-card ${group.tone}">
      <div class="todo-watermark"></div>
      <h3>${group.title}</h3>
      ${group.rows.map(([label, value, tag]) => `
        <button class="todo-row">
          <span>${label}${tag ? `<em>${tag}</em>` : ""}</span>
          <strong>${value}</strong>
          <i>›</i>
        </button>
      `).join("")}
    </section>
  `;
}

function renderAllDashboard() {
  return `
    <section class="main-card data-section">
      <div class="data-head">
        <h2>数据简览</h2>
        <button class="tab active">今日</button>
        <button class="tab">昨日</button>
        <nav>商家等级　|　营业分析　|　订单管理　|　◎ 自定义指标</nav>
      </div>
      <div class="data-body">
        <div class="level-block">
          <p>门店等级分布</p>
          <div class="legend">
            <span><i class="c1"></i>青铜 0家</span><span><i class="c2"></i>白银 0家</span>
            <span><i class="c3"></i>黄金 0家</span><span><i class="c4"></i>钻石 0家</span><span><i class="c5"></i>王者 1家</span>
          </div>
          <div class="donut"></div>
        </div>
        ${metric("营业额", "¥1,397.7", "较昨日 ↑ 274.22%")}
        ${metric("今日收入", "¥994.82", "较昨日 ↑ 418.87%")}
        ${metric("有效订单数", "4", "较昨日 持平")}
      </div>
      <div class="bottom-metrics">
        ${metric("订单量", "4")}
        ${metric("完成订单量", "3")}
        ${metric("取消订单量", "0")}
        ${metric("今日预约单", "0")}
      </div>
    </section>
  `;
}

function renderSingleDashboard() {
  return `
    <section class="main-card data-section single-data">
      <div class="data-head">
        <h2>数据简览</h2>
        <button class="tab active">今日</button>
        <button class="tab">昨日</button>
        <nav>营业分析　|　订单管理　|　◎ 自定义指标</nav>
      </div>
      <div class="single-metrics">
        ${metric("营业额", "¥1,393.7", "较昨日 ↑ 135.62%")}
        ${metric("今日收入", "¥994.82", "较昨日 ↑ 217.19%")}
        ${metric("有效订单数", "4", "较昨日 ↓ 33.33%")}
        ${metric("订单量", "4")}
        ${metric("完成订单量", "3")}
        ${metric("取消订单量", "0")}
        ${metric("今日预约单", "0")}
      </div>
    </section>
  `;
}

function renderDashboard() {
  const todoGroups = state.view === "single" ? singleTodoGroups : allTodoGroups;
  return `
    ${renderStoreSummary()}
    <section class="main-card todo-section">
      <div class="section-head">
        <h2>待办事项 <small>更新时间:2026-07-29 ${state.view === "single" ? "15:12:01" : "14:58:08"}</small></h2>
        <button>◎ 自定义待办</button>
      </div>
      <div class="todo-grid">${todoGroups.map(renderTodoCard).join("")}</div>
    </section>
    ${state.view === "single" ? renderSingleDashboard() : renderAllDashboard()}
  `;
}

function metric(label, value, sub = "") {
  return `<div class="metric"><p>${label}</p><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ""}</div>`;
}

function renderRightRail() {
  if (state.view === "single") {
    return `
      <aside class="right-rail">
        <section class="hello single-hello">
          <h3><em>Hi</em> 下午好！<span>生意兴隆，日进斗金~</span></h3>
          <p>欢迎您的访问，当前共3条未读，尽快查看吧~</p>
          <div class="announce-head"><strong>平台重要公告</strong><button>查看全部 ›</button></div>
          <ul class="announce-list">
            <li><em>规则</em><span>美团闪购商家找店指引上传通知</span><time>07-16</time></li>
            <li><em>考核</em><span>闪购礼赠包装图/尺寸图等升级</span><time>07-07</time></li>
            <li><em>规则</em><span>5/29闪购类目调整及标准升级</span><time>05-07</time></li>
          </ul>
        </section>
        <section class="promo single-promo">
          <strong>线上补发即将上线<br />换留收入与用户</strong>
          <div class="promo-img"></div>
        </section>
        <button class="float-ai">AI</button>
      </aside>
    `;
  }

  return `
    <aside class="right-rail">
      <section class="hello">
        <h3><em>Hi</em> 下午好！<span>生意兴隆，日进斗金~</span></h3>
        <p>您离开的2天里，新增至4条未读，尽快查看吧~</p>
        <div class="announce-head"><strong>平台重要公告</strong><button>查看全部 ›</button></div>
        <p>暂无新公告，有重要消息会第一时间通知您~</p>
      </section>
      <section class="promo">
        <strong>极速开票标签已上线</strong>
        <div class="promo-img"></div>
      </section>
      <button class="float-ai">AI</button>
    </aside>
  `;
}

function bindInteractions() {
  document.querySelector(".notice-close")?.addEventListener("click", (event) => {
    event.currentTarget.closest(".notice").remove();
  });

  document.querySelectorAll("[data-store-select]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.storeId = button.dataset.storeSelect || "";
      state.view = state.storeId ? "single" : "all";
      state.page = "home";
      state.productStatus = "ALL";
      state.productCategoryId = "";
      state.productPage = 1;
      if (state.storeId) {
        try {
          const [dashboard, storeProducts, storeCategoryTree] = await Promise.all([
            get(`/api/admin/dashboard?store_id=${encodeURIComponent(state.storeId)}`),
            get(`/api/admin/stores/${encodeURIComponent(state.storeId)}/products?page=1&page_size=${state.productPageSize}&status=ALL`),
            get(`/api/admin/product-categories/tree?scope=STORE&store_id=${encodeURIComponent(state.storeId)}`),
          ]);
          apiState.dashboard = dashboard;
          apiState.storeProducts = storeProducts;
          apiState.storeCategoryTree = storeCategoryTree;
          singleTodoGroups = mapTodoGroups(dashboard.todo_groups);
          products = mapProducts(storeProducts.list);
          categoryGroups = mapCategoryTree(storeCategoryTree);
        } catch (error) {
          window.alert(error.message);
        }
      } else if (apiState.hqProducts) {
        products = mapProducts(apiState.hqProducts.list);
        categoryGroups = mapCategoryTree(apiState.hqCategoryTree);
        allTodoGroups = mapTodoGroups(apiState.dashboard?.todo_groups);
      }
      renderHome();
    });
  });

  const storeSwitcher = document.querySelector(".store-switcher");
  const storeTrigger = document.querySelector(".store-trigger");
  storeTrigger?.addEventListener("click", (event) => {
    event.stopPropagation();
    storeSwitcher?.classList.toggle("open");
  });
  document.querySelector(".store-popover")?.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  document.onclick = (event) => {
    if (!event.target.closest(".store-switcher")) {
      document.querySelector(".store-switcher")?.classList.remove("open");
    }
  };

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const page = button.dataset.page;
      if (!page) return;
      state.page = page;
      renderHome();
    });
  });

  document.querySelectorAll("[data-category-modal]").forEach((button) => {
    button.addEventListener("click", () => openCategoryModal(button.dataset.categoryModal));
  });

  document.querySelectorAll("[data-primary-category]").forEach((button) => {
    button.addEventListener("click", async () => {
      const category = button.dataset.primaryCategory;
      const item = categoryGroups.find((group) => group.name === category);
      const isExpanded = state.expandedCategory === category;
      state.primaryCategory = category;
      state.secondaryCategory = "";
      state.expandedCategory = item?.subcategories?.length && !isExpanded ? category : "";
      try {
        await loadProductsByCategory(item?.id || "");
      } catch (error) {
        window.alert(error.message);
      }
      renderHome();
    });
  });

  document.querySelectorAll("[data-secondary-category]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.primaryCategory = button.dataset.parentCategory;
      state.secondaryCategory = button.dataset.secondaryCategory;
      state.expandedCategory = button.dataset.parentCategory;
      const parent = categoryGroups.find((group) => group.name === state.primaryCategory);
      const child = parent?.subcategories?.find((item) => item.name === state.secondaryCategory);
      try {
        await loadProductsByCategory(child?.id || "");
      } catch (error) {
        window.alert(error.message);
      }
      renderHome();
    });
  });

  document.querySelectorAll("[data-manage-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.manageCategory = button.dataset.manageCategory;
      renderHome();
    });
  });

  document.querySelectorAll("[data-product-stores]").forEach((button) => {
    button.addEventListener("click", () => openProductStoreDetails(button.dataset.productStores));
  });

  document.querySelectorAll("[data-edit-hq-product]").forEach((button) => {
    button.addEventListener("click", () => openProductEditor(button.dataset.editHqProduct, false));
  });

  document.querySelectorAll("[data-edit-store-product]").forEach((button) => {
    button.addEventListener("click", () => openProductEditor(button.dataset.editStoreProduct, true));
  });

  document.querySelectorAll("[data-product-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.productStatus = button.dataset.productStatus;
      state.productPage = 1;
      try {
        await loadStoreProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelectorAll("[data-product-page]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      state.productPage = Number(button.dataset.productPage);
      try {
        await loadStoreProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelector("[data-product-page-size]")?.addEventListener("change", async (event) => {
    state.productPageSize = Number(event.target.value);
    state.productPage = 1;
    try {
      await loadStoreProducts();
      renderHome();
    } catch (error) {
      window.alert(error.message);
    }
  });

  document.querySelectorAll("[data-hq-product-page]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      state.productPage = Number(button.dataset.hqProductPage);
      try {
        await loadHqProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelector("[data-hq-product-page-size]")?.addEventListener("change", async (event) => {
    state.productPageSize = Number(event.target.value);
    state.productPage = 1;
    try {
      await loadHqProducts();
      renderHome();
    } catch (error) {
      window.alert(error.message);
    }
  });

  document.querySelectorAll("[data-managed-product-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.managedProductStatus = button.dataset.managedProductStatus;
      state.managedProductPage = 1;
      try {
        await loadManagedStoreProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelectorAll("[data-managed-store-id]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.managedStoreId = button.dataset.managedStoreId || "";
      state.managedProductPage = 1;
      try {
        await loadManagedStoreProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelectorAll("[data-managed-product-page]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      state.managedProductPage = Number(button.dataset.managedProductPage);
      try {
        await loadManagedStoreProducts();
        renderHome();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelector("[data-managed-product-page-size]")?.addEventListener("change", async (event) => {
    state.managedProductPageSize = Number(event.target.value);
    state.managedProductPage = 1;
    try {
      await loadManagedStoreProducts();
      renderHome();
    } catch (error) {
      window.alert(error.message);
    }
  });

  bindCreateProductForm();
  bindEditProductForm();
  bindSingleCreateImageForm();
}

function bindSingleCreateImageForm() {
  const form = document.querySelector("#singleProductForm");
  if (!form) return;
  bindImageUploader(form, {
    inputName: "singleMainImages",
    pickerSelector: ".single-main-image-picker",
    listSelector: ".single-main-image-list",
    maxCount: 10,
  });
  bindImageUploader(form, {
    inputName: "singleDetailImages",
    pickerSelector: ".single-detail-image-picker",
    listSelector: ".single-detail-image-list",
    maxCount: 40,
  });
}

function bindCreateProductForm() {
  const form = document.querySelector("#hqProductForm");
  if (!form) return;
  document.querySelector(".store-drawer-trigger")?.addEventListener("click", openStoreSelectionDrawer);

  form.querySelectorAll("input[maxlength], textarea[maxlength]").forEach((field) => {
    const counter = field.parentElement?.querySelector(":scope > small");
    const update = () => {
      if (counter) counter.textContent = `${field.value.length}/${field.maxLength}`;
    };
    field.addEventListener("input", update);
    update();
  });

  const primaryCategorySelect = form.elements.storePrimaryCategoryId;
  const secondaryCategorySelect = form.elements.storeSecondaryCategoryId;
  primaryCategorySelect?.addEventListener("change", () => {
    const primaryId = primaryCategorySelect.value;
    secondaryCategorySelect.value = "";
    secondaryCategorySelect.disabled = !primaryId;
    secondaryCategorySelect.options[0].textContent = primaryId ? "暂不设置" : "请先选择一级分类";
    [...secondaryCategorySelect.options].slice(1).forEach((option) => {
      option.hidden = option.dataset.primaryId !== primaryId;
      option.disabled = option.dataset.primaryId !== primaryId;
    });
  });

  const mainImageUploader = bindImageUploader(form, {
    inputName: "mainImages",
    pickerSelector: ".product-image-picker",
    listSelector: ".main-image-list",
    maxCount: 10,
  });
  const detailImageUploader = bindImageUploader(form, {
    inputName: "detailImages",
    pickerSelector: ".detail-image-picker",
    listSelector: ".detail-image-list",
    maxCount: 40,
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    await Promise.all([mainImageUploader.wait(), detailImageUploader.wait()]);
    const mainImages = mainImageUploader.urls();
    if (!mainImages.length) {
      window.alert("请至少选择一张商品图片");
      return;
    }
    const button = form.querySelector(".publish-product");
    const payload = {
      name: form.elements.productName.value.trim(),
      platform_category_id: form.elements.platformCategoryId.value,
      store_primary_category_id: primaryCategorySelect.value,
      store_secondary_category_id: secondaryCategorySelect.value,
      store_ids: [...selectedCreateStoreIds],
      main_images: mainImages,
      detail_images: detailImageUploader.urls(),
      selling_point: form.elements.sellingPoint.value.trim(),
      description: form.elements.description.value.trim(),
      specifications: [{
        spec_name: form.elements.specName.value.trim(),
        barcode: form.elements.barcode.value.trim(),
        price: Math.round(Number(form.elements.price.value) * 100),
        stock: Number(form.elements.stock.value),
        weight: { value: Number(form.elements.weight.value || 0), unit: "g" },
        internal_code: form.elements.internalCode.value.trim(),
        minimum_purchase_quantity: 1,
      }],
      delivery_mode: form.elements.deliveryMode.value,
      sale_time: { type: "ALL_BUSINESS_HOURS" },
      recommended: false,
      attributes: [],
      status: form.elements.shelfState.value,
    };
    button.disabled = true;
    button.textContent = "发布中...";
    try {
      await post("/api/admin/hq-products", payload);
      state.productPage = 1;
      state.productCategoryId = "";
      await loadHqProducts();
      state.primaryCategory = "全部";
      state.secondaryCategory = "";
      state.page = "hqProducts";
      selectedCreateStoreIds = [];
      renderHome();
    } catch (error) {
      button.disabled = false;
      button.textContent = "确认发布商品";
      window.alert(error.message);
    }
  });
}

async function openProductEditor(productId, singleStore) {
  if (!productId) return;
  try {
    const path = singleStore
      ? `/api/admin/stores/${encodeURIComponent(state.storeId)}/products/${encodeURIComponent(productId)}`
      : `/api/admin/hq-products/${encodeURIComponent(productId)}`;
    state.editingProduct = await get(path);
    selectedCreateStoreIds = [...(state.editingProduct.store_ids || [])];
    state.page = singleStore ? "singleEditProduct" : "editProduct";
    renderHome();
  } catch (error) {
    window.alert(error.message);
  }
}

function renderEditProductPage({ singleStore = false } = {}) {
  const detail = state.editingProduct || {};
  const spec = detail.specifications?.[0] || {};
  const productCategories = apiState.createMetadata?.product_categories || [];
  const primaryCategories = categoryGroups.slice(2);
  const secondaryCategories = primaryCategories.flatMap((item) => (
    (item.subcategories || []).map((child) => ({ ...child, primaryId: item.id, primaryName: item.name }))
  ));
  const returnPage = singleStore ? "singleProducts" : "hqProducts";
  return `
    <div class="create-product-page edit-product-page ${singleStore ? "single-create-product-page" : ""}">
      <section class="create-product-search edit-product-heading">
        <h1>${singleStore ? "编辑门店商品" : "编辑总部商品"}</h1>
        <p>商品ID：${detail.product_id || detail.store_product_id || "-"}</p>
        ${singleStore ? `<p>所属门店：${currentStore().name}</p>` : `<label class="store-association-field"><strong>关联门店（非必选）</strong><button type="button" class="store-drawer-trigger">${selectedCreateStoreIds.length ? `已选择 ${selectedCreateStoreIds.length} 家门店` : "请选择关联门店"}</button></label>`}
        <nav><button class="active" type="button">基础信息</button><button type="button">售卖信息</button><button type="button">高级设置</button></nav>
      </section>
      <form class="create-product-form" id="editProductForm" data-single-store="${singleStore}">
        <section class="create-form-section">
          <h1>基本信息</h1>
          <label class="create-field required"><span>商品名称</span><div class="counter-input"><input name="productName" maxlength="45" required value="${detail.name || ""}" /><small>${(detail.name || "").length}/45</small></div></label>
          <label class="create-field required"><span>商品类目</span><div><select name="platformCategoryId" required><option value="">请选择商品类目</option>${productCategories.map((item) => `<option value="${item.category_id}" ${detail.platform_category_id === item.category_id ? "selected" : ""}>${item.name}</option>`).join("")}</select></div></label>
          <div class="create-field upload-field"><span>商品图片</span><div><p>最多上传10张图片</p><button class="upload-box edit-image-picker" type="button">＋</button><input name="editImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list edit-main-image-list"></div></div></div>
          <div class="create-field upload-field image-detail-field"><span>商品详情图</span><div><p>最多上传40张图片</p><button class="upload-box edit-detail-image-picker" type="button">＋</button><input name="editDetailImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list edit-detail-image-list"></div></div></div>
          <label class="create-field"><span>店内一级分类</span><div><select name="storePrimaryCategoryId"><option value="">暂不设置</option>${primaryCategories.map((item) => `<option value="${item.id}" ${detail.store_primary_category_id === item.id ? "selected" : ""}>${item.name}</option>`).join("")}</select></div></label>
          <label class="create-field"><span>店内二级分类</span><div><select name="storeSecondaryCategoryId" ${detail.store_primary_category_id ? "" : "disabled"}><option value="">${detail.store_primary_category_id ? "暂不设置" : "请先选择一级分类"}</option>${secondaryCategories.map((item) => `<option value="${item.id}" data-primary-id="${item.primaryId}" ${item.primaryId !== detail.store_primary_category_id ? "hidden disabled" : ""} ${detail.store_secondary_category_id === item.id ? "selected" : ""}>${item.primaryName} ＞ ${item.name}</option>`).join("")}</select></div></label>
        </section>
        <section class="create-form-section sale-section">
          <h1>${singleStore ? "门店售卖信息" : "总部售卖信息"}</h1>
          <div class="sku-block">
            <h2>规格信息</h2>
            <div class="sku-table-scroll">
              <table class="sku-create-table">
                <thead><tr><th>规格名称</th><th>条形码</th><th>价格</th><th>库存</th><th>毛重(g)</th><th>店内码/货号</th></tr></thead>
                <tbody><tr>
                  <td><input name="specName" value="${spec.spec_name || ""}" /></td>
                  <td><input name="barcode" value="${spec.barcode || ""}" /></td>
                  <td><input name="price" type="number" min="0.01" step="0.01" required value="${((singleStore ? detail.store_price : spec.price) || 0) / 100}" /></td>
                  <td><input name="stock" type="number" min="0" step="1" required value="${singleStore ? detail.store_stock ?? spec.stock ?? 0 : spec.stock ?? 0}" /></td>
                  <td><input name="weight" type="number" min="0" step="1" value="${spec.weight?.value || 0}" /></td>
                  <td><input name="internalCode" value="${spec.internal_code || ""}" /></td>
                </tr></tbody>
              </table>
            </div>
          </div>
          <div class="advanced-settings">
            <h2>高级设置</h2>
            <div class="create-field"><span>上/下架</span><div class="radio-row"><label><input type="radio" name="shelfState" value="ON_SHELF" ${detail.status !== "OFF_SHELF" ? "checked" : ""} /> 上架</label><label><input type="radio" name="shelfState" value="OFF_SHELF" ${detail.status === "OFF_SHELF" ? "checked" : ""} /> 下架</label></div></div>
          </div>
        </section>
        <footer class="create-product-footer"><button type="button" data-page="${returnPage}">取消</button><button type="submit" class="save-product">保存修改</button></footer>
      </form>
    </div>
  `;
}

function bindEditProductForm() {
  const form = document.querySelector("#editProductForm");
  if (!form) return;
  const singleStore = form.dataset.singleStore === "true";
  if (!singleStore) document.querySelector(".store-drawer-trigger")?.addEventListener("click", openStoreSelectionDrawer);
  const primarySelect = form.elements.storePrimaryCategoryId;
  const secondarySelect = form.elements.storeSecondaryCategoryId;
  primarySelect.addEventListener("change", () => {
    secondarySelect.value = "";
    secondarySelect.disabled = !primarySelect.value;
    secondarySelect.options[0].textContent = primarySelect.value ? "暂不设置" : "请先选择一级分类";
    [...secondarySelect.options].slice(1).forEach((option) => {
      option.hidden = option.dataset.primaryId !== primarySelect.value;
      option.disabled = option.dataset.primaryId !== primarySelect.value;
    });
  });
  const mainImageUploader = bindImageUploader(form, {
    inputName: "editImages",
    pickerSelector: ".edit-image-picker",
    listSelector: ".edit-main-image-list",
    initialImages: state.editingProduct?.main_images || [],
    maxCount: 10,
  });
  const detailImageUploader = bindImageUploader(form, {
    inputName: "editDetailImages",
    pickerSelector: ".edit-detail-image-picker",
    listSelector: ".edit-detail-image-list",
    initialImages: state.editingProduct?.detail_images || [],
    maxCount: 40,
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    await Promise.all([mainImageUploader.wait(), detailImageUploader.wait()]);
    const detail = state.editingProduct;
    const originalSpec = detail.specifications?.[0] || {};
    const payload = {
      name: form.elements.productName.value.trim(),
      platform_category_id: form.elements.platformCategoryId.value,
      store_primary_category_id: primarySelect.value,
      store_secondary_category_id: secondarySelect.value,
      ...(singleStore ? {} : { store_ids: [...selectedCreateStoreIds] }),
      main_images: mainImageUploader.urls(),
      detail_images: detailImageUploader.urls(),
      specifications: [{
        sku_id: originalSpec.sku_id,
        spec_name: form.elements.specName.value.trim(),
        barcode: form.elements.barcode.value.trim(),
        price: Math.round(Number(form.elements.price.value) * 100),
        stock: Number(form.elements.stock.value),
        weight: { value: Number(form.elements.weight.value || 0), unit: "g" },
        internal_code: form.elements.internalCode.value.trim(),
      }],
      status: form.elements.shelfState.value,
    };
    const button = form.querySelector(".save-product");
    button.disabled = true;
    button.textContent = "保存中...";
    try {
      const path = singleStore
        ? `/api/admin/stores/${encodeURIComponent(state.storeId)}/products/${encodeURIComponent(detail.store_product_id || originalSpec.sku_id)}`
        : `/api/admin/hq-products/${encodeURIComponent(detail.product_id)}`;
      await put(path, payload);
      state.editingProduct = null;
      if (singleStore) {
        await loadStoreProducts();
        state.page = "singleProducts";
      } else {
        await loadHqProducts();
        state.page = "hqProducts";
      }
      renderHome();
    } catch (error) {
      button.disabled = false;
      button.textContent = "保存修改";
      window.alert(error.message);
    }
  });
}

function renderStoreSelectionDrawer(draftIds) {
  const selectedStores = stores.slice(1).filter((store) => draftIds.includes(store.id));
  return `
    <div class="store-drawer-backdrop">
      <aside class="store-selection-drawer" role="dialog" aria-modal="true" aria-label="选择关联门店">
        <header class="store-drawer-head">
          <nav><button class="active" type="button">搜索选择</button><button type="button">按ID批量选择</button></nav>
          <button class="store-drawer-close" type="button">收起　›</button>
        </header>
        <div class="store-drawer-body">
          <section class="store-candidate-panel">
            <div class="store-drawer-search"><input placeholder="城市名称" /><input class="store-name-search" placeholder="门店名称或ID" /><button type="button">⌕</button></div>
            <div class="store-select-tools"><label><input class="store-select-all" type="checkbox" /> 全选</label><small>（已选择<span>${draftIds.length}</span>个门店）</small><button type="button">⟳刷新</button></div>
            <div class="store-candidate-list">
              ${stores.slice(1).map((store) => `
                <label class="store-candidate" data-store-search="${store.id} ${store.name}">
                  <input type="checkbox" value="${store.id}" ${draftIds.includes(store.id) ? "checked" : ""} />
                  <span>门店ID：${store.id}<strong>${store.name}</strong><small>${store.raw?.city_name || "北京市"}</small></span>
                </label>
              `).join("")}
            </div>
            <footer><span>‹</span><b>1</b><span>›</span><button class="store-add-selected" type="button">添加</button></footer>
          </section>
          <section class="store-selected-panel">
            <header><strong>已选门店：<span>${selectedStores.length}</span>个</strong><button class="store-clear-selected" type="button">♲ 清空</button></header>
            <div class="store-selected-list">
              ${selectedStores.map((store) => `
                <article>
                  <span>门店ID：${store.id}<strong>${store.name}</strong></span>
                  <button type="button" data-remove-store="${store.id}">×</button>
                </article>
              `).join("")}
            </div>
          </section>
        </div>
        <footer class="store-drawer-footer">
          <p>找不到门店？不想管理其他门店？<button type="button">点击提交设置</button></p>
          <div><button class="store-drawer-cancel" type="button">取消</button><button class="store-drawer-confirm" type="button">确定</button></div>
        </footer>
      </aside>
    </div>
  `;
}

function openStoreSelectionDrawer() {
  let draftIds = [...selectedCreateStoreIds];
  const renderDrawer = () => {
    document.querySelector(".store-drawer-backdrop")?.remove();
    document.body.insertAdjacentHTML("beforeend", renderStoreSelectionDrawer(draftIds));
    const backdrop = document.querySelector(".store-drawer-backdrop");
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close();
    });
    backdrop.querySelectorAll(".store-drawer-close, .store-drawer-cancel").forEach((button) => button.addEventListener("click", close));
    backdrop.querySelector(".store-name-search").addEventListener("input", (event) => {
      const keyword = event.target.value.trim().toLowerCase();
      backdrop.querySelectorAll(".store-candidate").forEach((row) => {
        row.hidden = Boolean(keyword) && !row.dataset.storeSearch.toLowerCase().includes(keyword);
      });
    });
    backdrop.querySelector(".store-select-all").addEventListener("change", (event) => {
      backdrop.querySelectorAll(".store-candidate:not([hidden]) input").forEach((input) => {
        input.checked = event.target.checked;
      });
    });
    backdrop.querySelector(".store-add-selected").addEventListener("click", () => {
      draftIds = [...new Set([...draftIds, ...[...backdrop.querySelectorAll(".store-candidate input:checked")].map((input) => input.value)])];
      renderDrawer();
    });
    backdrop.querySelector(".store-clear-selected").addEventListener("click", () => {
      draftIds = [];
      renderDrawer();
    });
    backdrop.querySelectorAll("[data-remove-store]").forEach((button) => {
      button.addEventListener("click", () => {
        draftIds = draftIds.filter((id) => id !== button.dataset.removeStore);
        renderDrawer();
      });
    });
    backdrop.querySelector(".store-drawer-confirm").addEventListener("click", () => {
      selectedCreateStoreIds = [...draftIds];
      close();
      const trigger = document.querySelector(".store-drawer-trigger");
      if (trigger) trigger.textContent = selectedCreateStoreIds.length ? `已选择 ${selectedCreateStoreIds.length} 家门店` : "请选择关联门店";
    });
  };
  renderDrawer();
}

function renderProductStoreDetails(data, tab = "associated", keyword = "") {
  const product = data.product || {};
  const summary = data.summary || {};
  const storesForTab = (data.stores || []).filter((store) => (
    tab === "associated" ? store.associated : !store.associated
  )).filter((store) => {
    const text = `${store.store_id} ${store.store_name}`.toLowerCase();
    return !keyword || text.includes(keyword.toLowerCase());
  });
  return `
    <div class="product-store-backdrop">
      <aside class="product-store-drawer" role="dialog" aria-modal="true" aria-label="关联门店详情">
        <header><h2>关联门店详情</h2><button class="product-store-close" type="button">×</button></header>
        <section class="product-store-summary">
          <div class="product-thumb blue"></div>
          <p><strong>${product.name || ""}</strong><span>店内码：${product.specifications?.[0]?.internal_code || "-"}</span></p>
        </section>
        <nav class="product-store-tabs">
          <button class="${tab === "unassociated" ? "active" : ""}" data-store-detail-tab="unassociated">未关联门店 <em>${summary.unassociated_store_count || 0}</em></button>
          <button class="${tab === "associated" ? "active" : ""}" data-store-detail-tab="associated">已关联门店 ${summary.associated_store_count || 0}</button>
          <span>↓ 下载门店明细</span>
        </nav>
        <div class="product-store-filter"><input value="${keyword}" placeholder="输入门店名称/ID搜索" /><span>关联商品</span><span>操作</span></div>
        <div class="product-store-detail-list">
          ${storesForTab.length ? storesForTab.map((store) => `
            <article>
              <p><strong>${store.store_name}</strong><span>门店ID：${store.store_id}</span><span>${store.city_name || ""}　${store.address || ""}</span></p>
              <div><span>${store.associated ? product.name : "尚未关联"}</span>${store.price != null ? `<strong>${formatMoney(store.price)}</strong>` : ""}</div>
              <button type="button">${store.associated ? "取消关联" : "关联商品"}</button>
            </article>
          `).join("") : '<div class="product-store-empty">暂无门店</div>'}
        </div>
        <footer><select><option>20 条/页</option></select><button disabled>‹</button><b>1</b><button disabled>›</button><button class="product-store-close dark-btn" type="button">查看关联门店详情</button></footer>
      </aside>
    </div>
  `;
}

async function openProductStoreDetails(productId) {
  if (!productId) return;
  try {
    const data = await get(`/api/admin/hq-products/${encodeURIComponent(productId)}/stores`);
    let activeTab = "associated";
    let keyword = "";
    const renderDrawer = () => {
      document.querySelector(".product-store-backdrop")?.remove();
      document.body.insertAdjacentHTML("beforeend", renderProductStoreDetails(data, activeTab, keyword));
      const backdrop = document.querySelector(".product-store-backdrop");
      const close = () => backdrop.remove();
      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) close();
      });
      backdrop.querySelectorAll(".product-store-close").forEach((button) => button.addEventListener("click", close));
      backdrop.querySelectorAll("[data-store-detail-tab]").forEach((button) => {
        button.addEventListener("click", () => {
          activeTab = button.dataset.storeDetailTab;
          renderDrawer();
        });
      });
      backdrop.querySelector(".product-store-filter input").addEventListener("input", (event) => {
        keyword = event.target.value;
        backdrop.querySelectorAll(".product-store-detail-list article").forEach((row) => {
          row.hidden = !row.textContent.toLowerCase().includes(keyword.toLowerCase());
        });
      });
    };
    renderDrawer();
  } catch (error) {
    window.alert(error.message);
  }
}

function renderProductToolbar() {
  const actions = ["新建单个商品", "处理进度", "Excel批量新建商品", "批量搬品至门店", "商品审核", "商品信息优化", "新功能", "查询操作记录"];
  return `
    <section class="product-toolbar">
      <h1>总部商品库</h1>
      <div class="product-actions">
        ${actions.map((action, index) => {
          const targetPage = action === "新建单个商品" ? "createProduct" : action === "Excel批量新建商品" ? "batchCreateProduct" : "";
          return `<button ${targetPage ? `data-page="${targetPage}"` : ""}><span>${index % 3 === 0 ? "✚" : index % 3 === 1 ? "◷" : "▣"}</span>${action}${action === "商品信息优化" ? "<em>欠佳</em>" : ""}</button>`;
        }).join("")}
        <button class="more-action">更多功能 ●</button>
      </div>
    </section>
  `;
}

function renderCreateProductPage() {
  const productCategoryOptions = (apiState.createMetadata?.product_categories || [
    { category_id: "ALCOHOL", name: "酒水" },
    { category_id: "SNACK", name: "零食" },
  ]).map((item) => `<option value="${item.category_id}">${item.name}</option>`).join("");
  const primaryOptions = categoryGroups
    .slice(2)
    .map((item) => `<option value="${item.id || ""}">${item.name}</option>`)
    .join("");
  const secondaryOptions = categoryGroups
    .slice(2)
    .flatMap((item) => (item.subcategories || []).map((child) => (
      `<option value="${child.id || ""}" data-primary-id="${item.id || ""}">${item.name} ＞ ${child.name}</option>`
    )))
    .join("");
  return `
    <div class="create-product-page">
      <section class="create-product-search">
        <label class="store-association-field"><strong>选择关联门店（非必选）</strong><button type="button" class="store-drawer-trigger">${selectedCreateStoreIds.length ? `已选择 ${selectedCreateStoreIds.length} 家门店` : "请选择关联门店"}</button></label>
        <div><span>⌕</span><input placeholder="输入商品名称/条形码/品牌查找，直接使用平台商品库信息创建，更快捷~" /><button>搜索平台商品</button><em>推荐</em></div>
        <nav><button class="active">总部基础信息</button><button>总部售卖信息</button></nav>
      </section>

      <form class="create-product-form" id="hqProductForm">
        <section class="create-form-section">
          <h1>总部基础信息</h1>
          <label class="create-field required">
            <span>商品名称</span>
            <div><input name="productName" maxlength="45" required placeholder="规范命名有利于顾客选购" /><small>0/45</small><p>为了提升顾客购物体验，您填写的商品名称在部分场景可能被精简展示，优化后选购浏览更一目了然，帮助提升商品转化　<button type="button">查看详情</button></p></div>
          </label>
          <label class="create-field required">
            <span>商品类目</span>
            <div><select name="platformCategoryId" required><option value="">请选择商品类目</option>${productCategoryOptions}</select></div>
          </label>
          <div class="create-field required upload-field">
            <span>商品图片</span>
            <div><p>图片支持 1:1（1200px × 1200px），最多上传10张图</p><button class="upload-box product-image-picker" type="button" aria-label="添加商品图片">＋</button><input name="mainImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list main-image-list"></div></div>
          </div>
          <div class="create-field upload-field">
            <span>封面视频</span>
            <div><button class="upload-box" type="button" aria-label="添加封面视频">＋</button><p>封面视频可使顾客更好地了解商品，进而提升商品销量</p></div>
          </div>
          <div class="create-detail-block">
            <h2>商品详情</h2>
            <label class="create-field"><span>商品卖点</span><div class="counter-input"><input name="sellingPoint" maxlength="15" placeholder="15字以内突出商品卖点" /><small>0/15</small></div></label>
            <div class="create-field"><span>卖点展示周期</span><div class="radio-row"><label><input type="radio" name="sellingPointTime" checked /> 全时段展示</label><label><input type="radio" name="sellingPointTime" /> 指定时间段展示</label></div></div>
            <label class="create-field"><span>文字详情</span><div class="counter-input textarea-input"><textarea name="description" maxlength="200" placeholder="请填写商品的详细介绍，200字以内"></textarea><small>0/200</small></div></label>
            <div class="create-field upload-field image-detail-field"><span>商品详情图</span><div><p>最多上传40张图片</p><button class="upload-box detail-image-picker" type="button" aria-label="添加商品详情图">＋</button><input name="detailImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list detail-image-list"></div></div></div>
          </div>
        </section>

        <section class="create-form-section sale-section">
          <h1>总部售卖信息</h1>
          <label class="create-field"><span>店内一级分类</span><div><select name="storePrimaryCategoryId"><option value="">暂不设置</option>${primaryOptions}</select></div></label>
          <label class="create-field"><span>店内二级分类</span><div><select name="storeSecondaryCategoryId" disabled><option value="">请先选择一级分类</option>${secondaryOptions}</select><p>一级、二级分类均非必填；选择二级分类时必须先选择其所属一级分类。</p></div></label>
          <div class="sku-block">
            <h2>规格信息</h2>
            <button type="button">＋ 给所有门店添加规格</button>
            <small>可添加商品规格，对应生成以下规格列表</small>
            <div class="sku-table-scroll">
              <table class="sku-create-table">
                <thead><tr><th>规格名称</th><th>* 条形码</th><th>* 总部价格</th><th>* 库存</th><th>* 毛重</th><th>店内码/货号</th><th>操作</th></tr></thead>
                <tbody><tr>
                  <td><input name="specName" required placeholder="请输入" /></td>
                  <td><input name="barcode" required placeholder="请输入" /><small>商品没有条形码？<button type="button">点击这里</button></small></td>
                  <td><input name="price" required type="number" min="0.01" step="0.01" placeholder="¥ 请输入" /></td>
                  <td><input name="stock" required type="number" min="0" step="1" value="0" /></td>
                  <td><input name="weight" type="number" min="0" step="1" placeholder="约 请输入" /></td>
                  <td><input name="internalCode" /></td>
                  <td><label class="sku-status">已上架<input name="skuEnabled" type="checkbox" checked /></label></td>
                </tr></tbody>
              </table>
            </div>
            <p class="sku-summary">共1个规格　价格 ¥0　总库存 0</p>
          </div>
          <div class="advanced-settings">
            <h2>高级设置</h2>
            <div class="create-field"><span>发货模式</span><div class="radio-row"><label><input type="radio" name="deliveryMode" value="DELIVERY" checked /> 现货直发</label><label><input type="radio" name="deliveryMode" value="PREORDER" /> 预售</label><button type="button">顾客端效果</button></div></div>
            <div class="create-field"><span>可售时间</span><div class="radio-row"><label><input type="radio" name="saleTime" checked /> 营业全时段可售</label><label><input type="radio" name="saleTime" /> 周期性可售</label><label><input type="radio" name="saleTime" /> 指定时间可售</label></div></div>
            <div class="create-field"><span>商品属性</span><div><button type="button" class="orange-link">⊕ 添加属性</button></div></div>
            <div class="create-field"><span>上/下架</span><div class="radio-row"><label><input type="radio" name="shelfState" value="ON_SHELF" checked /> 上架</label><label><input type="radio" name="shelfState" value="OFF_SHELF" /> 下架</label></div></div>
          </div>
        </section>

        <footer class="create-product-footer">
          <button type="button" data-page="hqProducts">取消</button>
          <button type="submit" class="publish-product">确认发布商品</button>
        </footer>
      </form>
    </div>
  `;
}

function renderSingleCreateProductPage() {
  return `
    <div class="create-product-page single-create-product-page">
      <section class="single-create-search">
        <div><input placeholder="输入商品名称/条形码/品牌查找，直接使用平台商品库信息创建，更快捷~" /><button>⌕ 搜索平台商品</button><em>推荐</em></div>
        <nav><button class="active">基本信息</button><button>商品详情</button><button>售卖信息</button><button>高级设置</button></nav>
      </section>

      <form class="create-product-form" id="singleProductForm">
        <section class="create-form-section single-basic-section">
          <h1>基本信息</h1>
          <label class="create-field required"><span>商品名称</span><div class="counter-input"><input maxlength="45" placeholder="规范命名有利于顾客选购" /><small>0/45</small><p>为了提升顾客购物体验，您填写的商品名称在部分场景可能被精简展示，优化后选购浏览更一目了然，帮助提升商品转化　<button type="button">查看详情</button></p></div></label>
          <label class="create-field required"><span>商品类目</span><div><select><option>请输入类目关键词，例如苹果</option><option>酒水茶饮 ＞ 啤酒</option><option>酒水茶饮 ＞ 白酒</option></select></div></label>
          <label class="create-field required"><span>店内分类</span><div><select><option>请输入或点击选择</option>${categoryGroups.slice(2).map((item) => `<option>${item.name}</option>`).join("")}</select></div></label>
          <div class="create-field required upload-field"><span>商品图片</span><div><p>图片支持 1:1（1200px × 1200px），最多上传10张</p><button class="upload-box single-main-image-picker" type="button" aria-label="添加商品图片">＋</button><input name="singleMainImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list single-main-image-list"></div></div></div>
          <div class="create-field upload-field single-video-field"><span>封面视频</span><div><p>1. 视频尺寸建议为1:1、3:4、16:9，支持上传200MB以内 mp4等格式视频。<br />2. 封面视频可使顾客更好地了解商品，进而提升商品销量</p><button class="upload-box" type="button" aria-label="上传封面视频">＋<small>上传视频</small></button></div></div>
        </section>

        <section class="create-form-section single-detail-section">
          <h1>商品详情</h1>
          <label class="create-field"><span>商品卖点</span><div class="counter-input"><input maxlength="15" placeholder="15字以内突出商品卖点" /><small>0/15</small></div></label>
          <div class="create-field"><span>卖点展示期</span><div class="radio-row"><label><input type="radio" name="singlePointTime" checked /> 全时段展示</label><label><input type="radio" name="singlePointTime" /> 指定时间段展示</label></div></div>
          <label class="create-field"><span>文字详情</span><div class="counter-input textarea-input"><textarea maxlength="200" placeholder="请填写商品的详细介绍，200字以内"></textarea><small>0/200</small></div></label>
          <div class="create-field upload-field image-detail-field"><span>商品详情图</span><div><p>最多上传40张图片</p><button class="upload-box single-detail-image-picker" type="button" aria-label="添加商品详情图">＋</button><input name="singleDetailImages" type="file" accept="image/*" multiple hidden /><div class="upload-image-list single-detail-image-list"></div></div></div>
        </section>

        <section class="create-form-section single-sale-section">
          <h1>售卖信息</h1>
          <div class="single-sku-row">
            <strong><span>*</span> 价格/库存</strong>
            <div class="single-sku-scroll">
              <table>
                <thead><tr><th>规格名称</th><th>条形码</th><th>* 价格</th><th>* 库存</th><th>* 毛重</th><th>店内码/货号</th><th>* 起购数</th><th>货架码/位置</th><th>操作</th></tr></thead>
                <tbody><tr>
                  <td><input /></td><td><input /></td><td><input placeholder="¥ 请输入" /></td><td><input value="0" /></td><td><input placeholder="约 请输入" /></td><td><input /></td><td><input value="1" /></td><td><input /></td><td><label class="sku-status">已上架<input type="checkbox" checked /></label></td>
                </tr></tbody>
              </table>
            </div>
            <button type="button">＋ 添加规格</button>
          </div>
        </section>

        <section class="create-form-section single-advanced-section">
          <h1>高级设置</h1>
          <div class="create-field"><span>发货模式</span><div class="radio-row"><label><input type="radio" name="singleDelivery" checked /> 现货直发</label><label><input type="radio" name="singleDelivery" /> 预售</label><button type="button">顾客端效果</button></div></div>
          <p class="advanced-note">注：营销活动期间，若修改发货模式，可能导致商品从活动中退出，请谨慎设置。</p>
          <div class="create-field"><span>可售时间</span><div class="radio-row"><label><input type="radio" name="singleSaleTime" checked /> 营业全时段可售</label><label><input type="radio" name="singleSaleTime" /> 周期性可售</label><label><input type="radio" name="singleSaleTime" /> 指定时间可售</label></div></div>
          <div class="create-field"><span>单点不送</span><div class="switch-setting"><label class="mini-switch"><input type="checkbox" /><i></i></label><span>开启后，顾客单独购买此商品不可下单</span><button type="button">用户端效果展示</button></div></div>
          <div class="create-field"><span>力荐标签</span><div><label class="mini-switch"><input type="checkbox" /><i></i></label></div></div>
          <div class="create-field"><span>商品属性</span><div><button type="button" class="orange-link">＋ 添加属性</button></div></div>
          <div class="create-field"><span>上/下架</span><div class="radio-row"><label><input type="radio" name="singleShelf" checked /> 上架</label><label><input type="radio" name="singleShelf" /> 下架</label></div></div>
        </section>

        <footer class="create-product-footer">
          <button type="button" data-page="singleProducts">取消</button>
          <button type="button" class="publish-product">确认发布商品</button>
        </footer>
      </form>
    </div>
  `;
}

function renderBatchCreateProductPage({ singleStore = false } = {}) {
  const steps = ["上传Excel", "预览与完善信息", "创建中", "创建完成"];
  return `
    <div class="batch-create-page ${singleStore ? "single-batch-create-page" : ""}">
      <div class="batch-create-breadcrumb">${singleStore ? "商品列表" : "总部商品库"}　›　<strong>批量Excel新建</strong></div>
      <section class="batch-create-head">
        <div>
          <h1>批量Excel新建</h1>
          <nav class="batch-create-links">${singleStore ? '<button>◴ 处理进度</button>' : '<button>◯ 常见问题</button><button>▣ 教程</button><button>◴ 处理进度</button>'}</nav>
        </div>
        <div class="batch-create-steps">
          ${steps.map((step, index) => `
            <div class="${index === 0 ? "active" : ""}">
              <span>${index + 1}</span>
              <strong>${step}</strong>
              ${index < steps.length - 1 ? "<i></i>" : ""}
            </div>
          `).join("")}
        </div>
        <aside><button>创建失败记录</button><button>草稿箱</button></aside>
      </section>

      <section class="batch-create-content">
        <div class="batch-step-section">
          <span class="batch-step-number">1</span>
          <div>
            <h2>下载Excel模板</h2>
            <article class="excel-template-card">
              <strong class="excel-icon">X</strong>
              <div><b>批量创建模板.xlsx</b><small>2026-01-30更新</small></div>
              <button type="button">下载</button>
            </article>
          </div>
        </div>

        <div class="batch-step-section platform-settings">
          <span class="batch-step-number">2</span>
          <div>
            <h2>使用平台商品库信息辅助建品设置 <small>使用平台商品库信息即代表您同意《平台商品信息使用协议》</small></h2>
            <div class="platform-setting-row">
              <strong>商品基础信息</strong>
              <label><input type="radio" name="baseInfoMode" ${singleStore ? "checked" : ""} /> 使用商品库信息<small>使用商品库信息填充标题、类目、规格、属性描述等信息，需检查系统填充信息与商品实际信息的一致性</small></label>
              <label><input type="radio" name="baseInfoMode" ${singleStore ? "" : "checked"} /> 手动录入<small>手动补充商品基础信息</small></label>
            </div>
            <div class="platform-setting-row">
              <strong>商品图片信息</strong>
              <label><input type="radio" name="imageInfoMode" ${singleStore ? "checked" : ""} /> 使用商品库信息<small>使用平台商品库信息填充商品图片信息，需检查系统填充信息与商品实际信息的一致性</small></label>
              <label><input type="radio" name="imageInfoMode" ${singleStore ? "" : "checked"} /> 手动录入<small>手动补充商品图片信息</small></label>
            </div>
          </div>
        </div>

        <div class="batch-step-section upload-excel-section">
          <span class="batch-step-number">3</span>
          <div>
            <h2>填写表格并上传</h2>
            <p>“有条形码”与“无条形码”商品可在一个表格中填写。 <button type="button">模板填写教程</button>　平台会对新建商品设置“无理由退货”默认值，<button type="button">点击下载设置规则</button></p>
            <label class="excel-upload-dropzone">
              <input type="file" accept=".xlsx,.xls" />
              <strong>⇧</strong>
              <span>请点击或拖拽表格文件至此上传</span>
              <small>仅支持 .xlsx、.xls 格式的文件</small>
            </label>
          </div>
        </div>
      </section>

      <footer class="batch-create-footer">
        <button type="button" data-page="${singleStore ? "singleProducts" : "hqProducts"}">取消</button>
        <button type="button" class="batch-next-btn">下一步，预览导入商品</button>
      </footer>
    </div>
  `;
}

function renderSingleBatchCreateProductPage() {
  return renderBatchCreateProductPage({ singleStore: true });
}

function renderProductNotice() {
  return `
    <div class="product-message">
      <strong>平台消息</strong>
      <span>为了提升顾客购物体验，您填写的商品名称在部分场景可能被精简展示，优化后选购浏览更一目了然，帮助提升商品转化</span>
      <button>查看详情</button>
      <button>不再提示</button>
      <div class="message-pager">‹　1/2　›</div>
    </div>
  `;
}

function renderProductFilters() {
  return `
    <section class="product-filters">
      <div class="filter-row">
        <input class="product-search" placeholder="请输入商品名称/品牌/条码/货号" />
        <div class="price-filter"><b>¥</b><input placeholder="价格最小" /><span>-</span><input placeholder="价格最大" /></div>
        <button>更多⌄</button>
        <div class="filter-spacer"></div>
        <button>↓ 下载全部商品</button>
        <button class="outline-btn">重置</button>
        <button class="dark-btn">查询</button>
      </div>
    </section>
  `;
}

function renderCategoryPanel({ managementDisabled = false } = {}) {
  return `
    <aside class="category-panel">
      <div class="category-tools ${managementDisabled ? "category-tools-disabled" : ""}">
        <div class="category-create">
          <button class="category-create-trigger" type="button" ${managementDisabled ? 'disabled title="单个门店无新增分类权限"' : ""}>新增分类</button>
          ${managementDisabled ? "" : `
            <div class="category-create-menu" role="menu">
              <button type="button" data-category-modal="primary">新增一级分类</button>
              <button type="button" data-category-modal="secondary">新增二级分类</button>
            </div>
          `}
        </div>
        <button type="button" ${managementDisabled ? 'disabled title="单个门店无分类排序权限"' : ""}>分类/商品排序</button>
      </div>
      <input placeholder="请输入分类名称搜索" />
      <div class="category-list">
        ${categoryGroups.map((item) => {
          const hasChildren = Boolean(item.subcategories?.length);
          const isExpanded = state.expandedCategory === item.name;
          const isActive = state.primaryCategory === item.name && !state.secondaryCategory;
          return `
            <section class="category-node">
              <button type="button" class="primary-category ${isActive ? "active" : ""}" data-primary-category="${item.name}" aria-expanded="${hasChildren ? isExpanded : false}">
                <span>${hasChildren ? `<b class="category-arrow">${isExpanded ? "⌄" : "›"}</b>` : ""}${item.name}${item.flag ? "<i></i>" : ""}</span>
                <small>${hasChildren ? `二级分类 ${item.subcategories.length}　` : ""}商品 ${item.count}</small>
              </button>
              ${hasChildren && isExpanded ? `
                <div class="subcategory-list">
                  ${item.subcategories.map((subcategory) => `
                    <button type="button" class="${state.secondaryCategory === subcategory.name ? "active" : ""}" data-parent-category="${item.name}" data-secondary-category="${subcategory.name}">
                      <span>${subcategory.name}</span>
                      <small>商品 ${subcategory.count}</small>
                    </button>
                  `).join("")}
                </div>
              ` : ""}
            </section>
          `;
        }).join("")}
      </div>
      <button class="uncategorized">ⓘ 未分类（商品将置底）<small>商品 1</small></button>
    </aside>
  `;
}

function primaryCategoryOptions() {
  return categoryGroups
    .filter((item) => item.name !== "全部" && !item.flag)
    .map((item) => `<option value="${item.name}">${item.name}（商品 ${item.count}）</option>`)
    .join("");
}

function renderCategoryModal(type) {
  const isPrimary = type === "primary";
  return `
    <div class="category-modal-backdrop" data-category-dialog="${type}">
      <section class="category-modal" role="dialog" aria-modal="true" aria-labelledby="categoryModalTitle">
        <header>
          <h2 id="categoryModalTitle">新建${isPrimary ? "一级" : "二级"}分类</h2>
          <button class="category-modal-close" type="button" aria-label="关闭">×</button>
        </header>
        <form class="category-form" data-category-form="${type}">
          ${isPrimary ? `
            <label class="category-field required">
              <span>分类名称：</span>
              <div class="category-input-wrap">
                <input name="categoryName" maxlength="8" placeholder="最多输入8个字" autocomplete="off" />
                <small><b>0</b>/8</small>
              </div>
            </label>
            <label class="category-field switch-field">
              <span>限时置顶：</span>
              <input class="switch-input" name="pinned" type="checkbox" />
              <i class="switch-control"></i>
              <small>可根据该品类的热销时段进行设置，有利于提高单量</small>
            </label>
            <section class="secondary-preview">
              <div><strong>二级分类</strong><small>（非必填）</small><button type="button">⊕ 添加</button></div>
            </section>
          ` : `
            <label class="category-field required">
              <span>归属一级分类：</span>
              <select name="parentCategory">${primaryCategoryOptions()}</select>
            </label>
            <section class="secondary-editor">
              <div class="secondary-editor-title"><strong>二级分类</strong><small>（非必填）</small><button type="button" data-add-secondary>⊕ 添加</button></div>
              <div class="secondary-row">
                <div class="category-input-wrap">
                  <input name="secondaryName" maxlength="8" value="白葡萄酒&" autocomplete="off" />
                  <small><b>5</b>/8</small>
                </div>
                <input name="secondaryCode" value="1991759859075207187" aria-label="二级分类编码" />
                <button type="button" class="secondary-handle" aria-label="调整顺序">☰</button>
                <button type="button" class="secondary-delete" aria-label="删除">♲</button>
              </div>
              <div class="secondary-row">
                <div class="category-input-wrap">
                  <input name="secondaryName" maxlength="8" value="起泡香槟" autocomplete="off" />
                  <small><b>4</b>/8</small>
                </div>
                <input name="secondaryCode" value="1991759984694349833" aria-label="二级分类编码" />
                <button type="button" class="secondary-handle" aria-label="调整顺序">☰</button>
                <button type="button" class="secondary-delete" aria-label="删除">♲</button>
              </div>
            </section>
          `}
          <fieldset class="sync-scope">
            <legend><span>*</span> 同步范围</legend>
            <label><input type="radio" name="syncScope" value="all" checked /> 所有门店 <small>若门店含有同名分类，则调整；如无，则新建</small></label>
            <label><input type="radio" name="syncScope" value="selected" /> 指定门店</label>
          </fieldset>
          <p class="category-form-error" role="alert"></p>
          <footer>
            <button class="category-modal-cancel" type="button">取消</button>
            <button class="category-modal-confirm" type="submit">确定</button>
          </footer>
        </form>
      </section>
    </div>
  `;
}

function openCategoryModal(type) {
  document.querySelector(".category-modal-backdrop")?.remove();
  document.body.insertAdjacentHTML("beforeend", renderCategoryModal(type));
  const dialog = document.querySelector(".category-modal-backdrop");
  const firstInput = dialog?.querySelector("input:not([type='radio']):not([type='checkbox']), select");
  firstInput?.focus();

  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest(".category-modal-close, .category-modal-cancel")) {
      dialog.remove();
    }
  });

  dialog?.querySelectorAll("input[maxlength]").forEach((input) => {
    input.addEventListener("input", () => {
      const counter = input.closest(".category-input-wrap")?.querySelector("small b");
      if (counter) counter.textContent = input.value.length;
    });
  });

  dialog?.querySelectorAll(".secondary-delete").forEach((button) => {
    button.addEventListener("click", () => button.closest(".secondary-row")?.remove());
  });

  dialog?.querySelector("[data-add-secondary]")?.addEventListener("click", () => {
    const editor = dialog.querySelector(".secondary-editor");
    const row = document.createElement("div");
    row.className = "secondary-row";
    row.innerHTML = `<div class="category-input-wrap"><input name="secondaryName" maxlength="8" placeholder="最多输入8个字" /><small><b>0</b>/8</small></div><input name="secondaryCode" placeholder="请输入分类编码" aria-label="二级分类编码" /><button type="button" class="secondary-handle" aria-label="调整顺序">☰</button><button type="button" class="secondary-delete" aria-label="删除">♲</button>`;
    editor.appendChild(row);
    const nameInput = row.querySelector("input[maxlength]");
    nameInput.addEventListener("input", () => {
      row.querySelector("small b").textContent = nameInput.value.length;
    });
    row.querySelector(".secondary-delete").addEventListener("click", () => row.remove());
    nameInput.focus();
  });

  dialog?.querySelector("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector(".category-form-error");
    if (type === "primary") {
      const name = form.elements.categoryName.value.trim();
      if (!name) {
        error.textContent = "请输入分类名称";
        form.elements.categoryName.focus();
        return;
      }
      categoryGroups.push({ name, count: 0 });
    } else {
      const names = [...form.querySelectorAll("[name='secondaryName']")]
        .map((input) => input.value.trim())
        .filter(Boolean);
      if (!names.length) {
        error.textContent = "请至少填写一个二级分类名称";
        form.querySelector("[name='secondaryName']")?.focus();
        return;
      }
      const parent = categoryGroups.find((item) => item.name === form.elements.parentCategory.value);
      if (parent) {
        parent.subcategories ||= [];
        names.forEach((name) => parent.subcategories.push({ name, count: 0 }));
      }
    }
    dialog.remove();
    renderHome();
  });
}

function filteredProducts() {
  // 分类切换后 products 已经是后端按 category_id 筛选的结果，
  // 这里不能再使用旧 Mock 的数组下标关系进行二次过滤。
  return products.map((product, index) => ({ product, index }));
}

function renderProductRows() {
  const visibleProducts = filteredProducts();
  if (!visibleProducts.length) {
    return `<tr><td colspan="10"><div class="product-empty"><strong>暂无相关商品</strong><span>当前分类下还没有商品，请选择其他分类</span></div></td></tr>`;
  }
  return visibleProducts.map(({ product, index }) => `
    <tr>
      <td><input type="checkbox" /></td>
      <td>
        <div class="product-info">
          <div class="product-thumb ${index % 5 === 0 ? "gold" : index % 5 === 1 ? "brown" : index % 5 === 2 ? "green" : index % 5 === 3 ? "red" : "blue"}"></div>
          <strong>${product[0]}</strong>
        </div>
      </td>
      <td>条形码：-${"<br />"}店内码/货号： ${product[1]}</td>
      <td><button class="product-store-link" type="button" data-product-stores="${product[8]?.product_id || product[8]?.sku_id || ""}"><strong>${product[3]}</strong><small>${product[8]?.total_store_count ? Math.round((product[8].related_store_count / product[8].total_store_count) * 100) : 0}%</small></button></td>
      <td>${product[2]}</td>
      <td><strong>${product[4]}</strong><br /><small>${product[8]?.related_store_count ? Math.round((product[8].price_consistent_store_count / product[8].related_store_count) * 100) : 0}%</small></td>
      <td><strong>${product[5]}</strong><br /><small>${product[8]?.related_store_count ? Math.round((product[8].on_shelf_store_count / product[8].related_store_count) * 100) : 0}%</small></td>
      <td><strong>${product[6]}</strong><br /><small>${product[8]?.related_store_count ? Math.round((product[8].in_stock_store_count / product[8].related_store_count) * 100) : 0}%</small></td>
      <td>${product[7]}<br />13:32:13</td>
      <td class="row-actions"><button data-edit-hq-product="${product[8]?.product_id || product[8]?.sku_id || ""}">编辑</button><button>设置库存</button><button>上架</button><button>下架</button><button>删除</button></td>
    </tr>
  `).join("");
}

function renderProductTable() {
  const pagination = apiState.hqProducts?.pagination || { page: 1, total_pages: 1, total: products.length };
  const visibleCount = pagination.total || 0;
  return `
    <section class="product-list-card">
      <div class="batch-row">
        <label><input type="checkbox" /> 全选本页</label>
        <span>已选 0个</span>
        <span class="filter-result">当前分类 ${visibleCount} 个商品</span>
        <button>上架</button>
        <button>下架</button>
        <button>修改分类</button>
        <button>设置力荐</button>
        <button>删除</button>
        <span class="draft-count">草稿箱 0</span>
      </div>
      <table class="product-table">
        <thead>
          <tr>
            <th></th>
            <th>商品信息</th>
            <th>条形码/店内码/货号</th>
            <th>关联门店</th>
            <th>总部价格↕</th>
            <th>价格一致门店</th>
            <th>上架门店</th>
            <th>有库存门店</th>
            <th>创建时间↕</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>${renderProductRows()}</tbody>
      </table>
      <div class="table-scrollbar"><span></span></div>
      <div class="pagination">
        <span>共 ${pagination.total || 0} 条数据</span>
        <select data-hq-product-page-size><option value="10" ${state.productPageSize === 10 ? "selected" : ""}>10 条/页</option><option value="20" ${state.productPageSize === 20 ? "selected" : ""}>20 条/页</option><option value="50" ${state.productPageSize === 50 ? "selected" : ""}>50 条/页</option></select>
        <button data-hq-product-page="${pagination.page - 1}" ${pagination.page <= 1 ? "disabled" : ""}>‹</button>
        <button class="active">${pagination.page || 1}</button>
        <span>/ ${Math.max(1, pagination.total_pages || 1)}</span>
        <button data-hq-product-page="${pagination.page + 1}" ${pagination.page >= pagination.total_pages ? "disabled" : ""}>›</button>
      </div>
    </section>
  `;
}

function renderHqProductsPage() {
  return `
    <div class="product-page">
      ${renderProductToolbar()}
      ${renderProductNotice()}
      ${renderProductFilters()}
      <div class="product-layout">
        ${renderCategoryPanel()}
        ${renderProductTable()}
      </div>
    </div>
  `;
}

function manageCategoryProducts() {
  const matched = products
    .map((product, index) => ({ product, index }))
    .filter(({ index }) => productTaxonomy[index]?.[0] === state.manageCategory);
  return matched.length ? matched : products.slice(0, 9).map((product, index) => ({ product, index }));
}

function renderManageStoreCategoriesPage() {
  const selectedCategory = categoryGroups.find((item) => item.name === state.manageCategory) || categoryGroups[2];
  const visibleProducts = manageCategoryProducts();
  return `
    <div class="store-category-page">
      <div class="store-category-breadcrumb">总部商品库　›　<strong>管理总部分类/商品排序</strong></div>
      <div class="store-category-notice">
        <strong>操作须知</strong>
        <span>本页面内所有调整会在总部商品库直接生效，如需同步到门店，请点击右下角“同步至门店”</span>
        <button>不再提醒</button>
      </div>
      <div class="store-category-workspace">
        <aside class="manage-category-side">
          <header>
            <h1>总部分类</h1>
            <span>分类智能排序</span>
            <label class="mini-switch"><input type="checkbox" /><i></i></label>
            <button>查看门店分类情况</button>
          </header>
          <div class="manage-category-tools">
            <button>＋ 新建分类</button>
            <input placeholder="⌕ 分类名称" />
          </div>
          <p class="manage-category-summary">22个一级分类、54个二级分类将按您设置的顺序在顾客端展示</p>
          <div class="manage-category-list">
            ${categoryGroups.filter((item) => item.name !== "全部" && !item.flag).map((item) => `
              <button type="button" class="${state.manageCategory === item.name ? "active" : ""}" data-manage-category="${item.name}">
                <span>${item.subcategories?.length ? "› " : ""}${item.name}</span>
                <small>${item.subcategories?.length ? `二级分类 ${item.subcategories.length}　` : ""}商品 ${item.count}</small>
                <em>${state.manageCategory === item.name ? "☰" : "↑　☰"}</em>
              </button>
            `).join("")}
          </div>
          <div class="manage-uncategorized">ⓘ 未分类（商品将置底）<small>商品 1</small></div>
        </aside>
        <main class="manage-category-main">
          <header class="manage-category-head">
            <h2>${selectedCategory.name}</h2>
            <span>商品智能排序</span>
            <label class="mini-switch yellow"><input type="checkbox" checked /><i></i></label>
            <p>60个分类已开启、0个分类已关闭商品智能排序 ›</p>
          </header>
          <div class="manage-product-actions">
            <label><input type="checkbox" /> 全选本页</label>
            <span>已选0个</span>
            <button disabled>调整商品所在分类</button>
            <button>添加商品</button>
          </div>
          <section class="pinned-products">
            <h3>置顶商品(0)</h3>
            <p>点击下方 ⊞ 可置顶商品进行优先展示、不参与智能排序</p>
          </section>
          <p class="manage-result-title">以下${selectedCategory.count}款商品将由算法根据用户偏好排序</p>
          <div class="manage-product-list">
            ${visibleProducts.map(({ product, index }) => `
              <article>
                <input type="checkbox" aria-label="选择${product[0]}" />
                <div class="product-thumb ${index % 5 === 0 ? "green" : index % 5 === 1 ? "red" : index % 5 === 2 ? "blue" : "brown"}"></div>
                <div>
                  <strong>${product[0]}</strong>
                  <small>上架门店 ${product[5]}　库存充足门店 ${product[6]}</small>
                </div>
                <b>${product[2]}</b>
                <button aria-label="置顶${product[0]}">＋</button>
              </article>
            `).join("")}
          </div>
          <footer class="manage-category-footer">
            <span>ⓘ 调整分类及商品排序后请及时同步，否则将不会在门店生效</span>
            <button>不再提示</button>
            <button class="sync-store-btn">同步到门店</button>
          </footer>
        </main>
      </div>
    </div>
  `;
}

function renderStoreProductsPage() {
  const result = apiState.managedStoreProducts || {};
  const summary = result.summary || {};
  const storeItems = result.stores || [];
  const productItems = result.list || [];
  const pagination = result.pagination || { page: 1, total: 0, total_pages: 1 };
  const statuses = [
    ["ALL", "全部", summary.total || 0],
    ["SELLING", "售卖中", summary.selling || 0],
    ["SOLD_OUT", "已售罄", summary.sold_out || 0],
    ["OFF_SHELF", "已下架", summary.off_shelf || 0],
  ];
  return `
    <div class="admin-page store-product-page">
      <section class="simple-head">
        <h1>管理门店商品</h1>
        <div class="simple-filters">
          <input placeholder="请选择门店" />
          <input placeholder="门店商品名称/品牌/条码/货号" />
          <button class="orange-text">批量选择</button>
          <input placeholder="请选择关联的总部商品" />
          <button>更多⌄</button>
          <span></span>
          <button>↓ 下载全部商品</button>
          <button class="outline-btn">重置</button>
          <button class="dark-btn">查询</button>
        </div>
      </section>
      <div class="store-product-layout">
        <aside class="store-list-panel">
          <div class="store-list-head">门店列表⌄ <button>收起</button></div>
          <button class="store-list-item ${state.managedStoreId ? "" : "active"}" data-managed-store-id=""><strong>全部门店 ${storeItems.length}</strong></button>
          ${storeItems.map((store) => `
            <button class="store-list-item ${state.managedStoreId === store.store_id ? "active" : ""}" data-managed-store-id="${store.store_id}">
              <strong>${store.store_name || store.store_id}</strong>
              <small>门店ID：${store.store_id}<br />${store.city_name || ""}${store.first_online_at ? `｜首次上线：${formatDate(store.first_online_at)}` : ""}</small>
            </button>
          `).join("")}
        </aside>
        <section class="store-product-table">
          <div class="status-tabs">
            ${statuses.map(([value, label, count]) => `<button class="${state.managedProductStatus === value ? "active" : ""}" data-managed-product-status="${value}">${label} <strong class="${value === "SOLD_OUT" ? "danger" : ""}">${count}</strong></button>`).join("")}
          </div>
          <table class="ops-table">
            <thead><tr><th>商品信息</th><th>所属门店</th><th>店内分类</th><th>条形码/店内码/货号</th><th>价格↕</th><th>月售↕</th><th>库存</th><th>起购数</th><th>创建时间</th><th>操作</th></tr></thead>
            <tbody>${productItems.map((product, index) => {
              const specification = product.specifications?.[0] || {};
              return `
              <tr>
                <td><div class="product-info">${product.main_image_url ? `<img class="product-thumb" src="${product.main_image_url}" alt="" />` : `<div class="product-thumb ${index % 5 === 0 ? "blue" : index % 5 === 1 ? "red" : index % 5 === 2 ? "green" : "brown"}"></div>`}<strong>${product.name || "-"}</strong></div></td>
                <td>${product.store?.store_name || product.store_id || "-"}<br /><small>门店ID：${product.store?.store_id || product.store_id || "-"}</small></td>
                <td>${product.store_category?.name || "未分类"}</td>
                <td>条形码：${product.barcode || "-"}<br />店内码/货号：${specification.internal_code || "-"}</td>
                <td>${formatMoney(product.price)}</td><td>0</td><td><em class="${Number(product.stock || 0) <= 0 ? "danger" : ""}">${product.stock || 0}</em></td><td>${specification.minimum_purchase_quantity || 1}</td><td>${formatDate(product.created_at) || "-"}</td>
                <td class="link-actions"><button>${product.status === "ON_SHELF" ? "下架" : "上架"}</button><button>删除</button></td>
              </tr>
            `}).join("")}</tbody>
          </table>
          ${productItems.length ? "" : `<div class="empty-state"><strong>暂无相关商品</strong><span>当前筛选条件下没有商品</span></div>`}
          <div class="single-product-pagination">
            <span>共 ${pagination.total || 0} 条数据</span>
            <select data-managed-product-page-size><option value="10" ${state.managedProductPageSize === 10 ? "selected" : ""}>10 条/页</option><option value="20" ${state.managedProductPageSize === 20 ? "selected" : ""}>20 条/页</option><option value="50" ${state.managedProductPageSize === 50 ? "selected" : ""}>50 条/页</option></select>
            <button data-managed-product-page="${Math.max(1, pagination.page - 1)}" ${pagination.page <= 1 ? "disabled" : ""}>‹</button>
            <strong>${pagination.page || 1} / ${pagination.total_pages || 1}</strong>
            <button data-managed-product-page="${Math.min(pagination.total_pages || 1, pagination.page + 1)}" ${pagination.page >= (pagination.total_pages || 1) ? "disabled" : ""}>›</button>
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderReviewsPage() {
  const reviews = apiState.reviews;
  const summary = apiState.reviewSummary || {};
  return `
    <div class="admin-page review-page ${state.view === "single" ? "single-review-page" : ""}">
      <section class="review-top">
        <div class="review-stats">
          <h1>昨日数据概览</h1>
          ${[
            ["差评数 (1-2星)", summary.bad_count || 0],
            ["中评数 (3星)", summary.medium_count || 0],
            ["好评数 (4-5星)", summary.good_count || 0],
            ["中差评率", `${summary.medium_bad_rate || 0}%`],
          ].map(([label, value]) => `<div><p>${label}</p><strong>${value}</strong><span>›</span></div>`).join("")}
          <button>历史趋势 ›</button>
        </div>
        <aside class="review-todo"><h2>待办事项</h2><p>昨日有 ${summary.pending_reply_count || 0}条中差评待回复 <button>去回复</button></p><p>昨日有 ${summary.pending_appeal_count || 0}条中差评待申诉 <button>去申诉</button></p></aside>
      </section>
      <section class="review-main">
        <nav class="page-tabs"><button class="active">评价明细</button><button>评价分析</button><button>评价申诉</button><button>规则帮助</button></nav>
        <div class="review-filters">
          ${["评价等级  1星  2星  3星  4星  5星", "是否回复  全部  未回复  已回复", "是否发起申诉  全部  已发起  未发起", "是否有效  全部  有效  无责  屏蔽", "选择时间  昨日  近7天  近30天  自定义"].map((row) => `<p>${row.split("  ").map((item, index) => `<button class="${index === 1 ? "active" : ""}">${item}</button>`).join("")}</p>`).join("")}
          <div class="filter-tail"><button>展开⌄</button><button class="outline-btn">重置</button></div>
        </div>
        <div class="review-list">
          <div class="review-batch"><label><input type="checkbox" /> 全选本页（0/${reviews.length}条）</label><button>批量回复</button><span>下载全部评价（共${summary.total_review_count || reviews.length}条）</span></div>
          ${reviews.map((review) => `
            <article class="review-item">
              <label><input type="checkbox" /></label>
              <div class="stars">★★★★★ <span>总分 ${review.ratings?.total || 0}　商品品质 ${review.ratings?.product || 0}　包装 ${review.ratings?.packaging || 0}　配送 ${review.ratings?.delivery || 0}</span></div>
              <p class="review-meta">👍 ${review.product?.name || ""} <span>${review.customer?.masked_name || "用户"} ｜ ${formatDate(review.created_at)} ｜ ${review.store?.store_name || ""}</span></p>
              <p class="merchant-reply"><strong>商家回复</strong> ${review.merchant_reply?.content || "暂未回复"}</p>
              <button>修改回复</button>${state.view === "single" ? "<button>发券</button>" : ""}<button>申诉</button>
            </article>
          `).join("")}
        </div>
      </section>
    </div>
  `;
}

function renderOrderSide() {
  const storeName = state.view === "single" ? "酒局急送（慈云寺店）" : "全部门店";
  return `
    <aside class="order-side">
      <section><h2>今日订单状况</h2><p>${storeName}</p><strong>4单，预计总收入¥994.82</strong><ul><li class="green">已完成3单</li><li class="blue">进行中1单</li><li class="red">已取消/拒单0单</li></ul></section>
      ${state.view === "single" ? `<section class="after-sale"><h2>售后表现</h2><div><button class="active">近30天</button><button>近7天</button><span>统计时间：2026-06-26 至 2026-07-26</span></div><div class="after-sale-grid"><p>平台售后判责率<small>ⓘ</small><strong>0.00%<em>优秀</em></strong><span>优秀值≤0.01%</span></p><p>退款处理时长<small>ⓘ</small><strong>1分11秒<em>优秀</em></strong><span>优秀值≤10分33秒</span></p><p>退货退款处理时长<small>ⓘ</small><strong>1分12秒<em>优秀</em></strong><span>优秀值≤2小时56分</span></p></div></section>` : ""}
      <section><h2>订单发票</h2><p class="green">本月已开发票 15张</p><p class="blue">待开票 3张 <span>前往开票 ›</span></p><p class="red">超时未开 2张 <span>立刻开票 ›</span></p></section>
      <section><h2>订单设置 <button>⌃</button></h2><p>微信接单公众号 <span>未关注 ›</span></p><p>消息铃声设置 <span>›</span></p><p>订单商品列表 <span>图片 ›</span></p><p>订单列表设置 <span>›</span></p></section>
      <section><h2>如何高效使用订单管理</h2><p>订单管理使用帮助 <span>›</span></p></section>
    </aside>
  `;
}

function renderOrderCard({ compact = false } = {}) {
  return `
    <article class="order-card">
      <div class="order-title"><strong>#4</strong><span>15:17前送达</span><em>骑手已送达</em></div>
      <div class="customer-block"><h3>吕先生 <small>下单2次</small></h3><button>发起聊天</button><p>ⓘ 为保证服务体验，您在拨打或者接听隐私号电话时，可能会被录音</p><p>隐私号码　13426346818 转 2621</p><p>备用号码1　18400620644 转 0967</p><p>备用号码2　13401104232 转 7439</p><p>顾客电话　手机号9776</p><p>顾客地址　<button>点击查看</button></p></div>
      <h3 class="order-step">拣货完成 <span>用时00:00:33</span></h3>
      <div class="delivery-block"><h3>订单已送达 ›</h3><p>魏秋霞 <em>美团配送</em> <b>查看骑手详情</b></p><p>15:09 已送达</p><button>查看地图</button><button>评价骑手</button></div>
      <div class="order-products"><h3>${compact ? "2件商品，商家预计收入￥71.90" : "2件商品"} <button>${compact ? "展开⌄" : "收起⌃"}</button></h3>${compact ? "" : `<div class="order-product-row"><div class="product-thumb blue"></div><p><strong>【整箱新日期】雪花啤酒 勇闯天涯8°P冰镇啤酒 500ml*12罐/箱</strong><br /><small>规格 常温　UPC 6949352200036</small></p><span>¥59.90</span><em>x2</em><b>¥119.80</b></div>`}</div>
      <div class="order-money"><p>订单金额合计 <span>¥128.80</span></p><p>商品小计 <span>¥119.80</span></p><p>打包费 <span>¥1.00</span></p><p>配送费 <span>¥8.00</span></p></div>
      <footer>所属门店：北京市 酒局急送（慈云寺店） ｜ 07-29 14:45 下单 ｜ 订单编号：302232881390108044 <button>复制单号</button><div><button>取消订单</button><button>部分退款</button></div></footer>
    </article>
  `;
}

function renderTodayOrdersPage() {
  return `
    <div class="order-page">
      <main>
        ${state.view === "single" ? '<div class="manual-tip">本台电脑正在手动接单</div>' : ""}
        <section class="order-filter"><h1>订单</h1><button>售后</button><button>货损赔付</button><div></div><select><option>全国</option></select><select><option>${state.view === "single" ? "酒局急送（慈云寺店）" : "全部门店"}</option></select><button>▣</button><button>☰</button></section>
        <section class="order-status-tabs">${["全部", "进行中 1", "待接单 0", "待发配送 0", "待骑手接单 0", "待骑手取货 0", "配送中 0", "已取消"].map((item, index) => `<button class="${index === 1 ? "active" : ""}">${item}</button>`).join("")}</section>
        <section class="order-list-head"><span>共 1 单</span><nav>≡ 收起商品信息　|　筛选⌄　|　按下单时间倒序⌄</nav></section>
        ${renderOrderCard()}
      </main>
      ${renderOrderSide()}
    </div>
  `;
}

function renderPreOrdersPage() {
  const dates = ["即将到时 0单", "今日 0单", "明日 0单", "31日 0单", "01日 0单", "02日 0单", "03日 0单", "04日 0单", "05日 0单", "06日及以后 0单"];
  return `
    <div class="order-page">
      <main>
        <section class="order-filter"><h1>预订单</h1><div></div><select><option>全国</option></select><select><option>${state.view === "single" ? "酒局急送（慈云寺店）" : "全部门店"}</option></select><button>▣</button><button>☰</button></section>
        <section class="date-tabs"><span>送达时间</span>${dates.map((date, index) => `<button class="${index === 1 ? "active" : ""}">${date}</button>`).join("")}</section>
        <section class="empty-orders"><div class="order-list-head"><span>共 0 单</span><nav>≡ 收起商品信息　|　按预计送达时间倒序⌄</nav></div><div class="empty-icon">◒</div><p>暂无相关订单</p><div class="pagination mini"><button disabled>‹</button><button class="active">1</button><button disabled>›</button></div></section>
      </main>
      ${renderOrderSide()}
    </div>
  `;
}

function renderAllOrdersPage() {
  return `
    <div class="order-page">
      <main>
        <section class="all-order-filter">
          <h1>全部订单</h1><select><option>全国</option></select><select><option>${state.view === "single" ? "酒局急送（慈云寺店）" : "全部门店"}</option></select><button>▣</button><button>☰</button>
          <p><span>下单时间</span><button class="active">今日</button><button>昨日</button><button>2026-07-29　-　2026-07-29　▣</button></p>
          <p><span>订单状态</span>${["全部", "已完成", "已取消", "已处理催单", "已处理退款", "已处理货损赔付"].map((item, index) => `<button class="${index === 0 ? "radio-active" : ""}">${item}</button>`).join("")}</p>
          <p><span>订单标签</span>${["全部", "预订单", "有备注", "预售", "到店自取"].map((item, index) => `<button class="${index === 0 ? "active" : ""}">${item}</button>`).join("")}</p>
        </section>
        <section class="order-list-head"><span>共 4 单</span><nav>≡ 展开商品信息　|　按下单时间倒序⌄</nav></section>
        ${renderOrderCard({ compact: true })}
      </main>
      ${renderOrderSide()}
    </div>
  `;
}

function renderStoreInfoPage() {
  if (state.view === "single") return renderSingleStoreInfoPage();
  return `
    <div class="admin-page store-info-page">
      <nav class="store-tabs"><button class="active">营业设置</button><button>极速退款</button><button>退货商家取件</button><button>青山公益行动</button></nav>
      <div class="yellow-tip"><span>门店信息页升级上线！批量设置订单限量功能仍可在旧版页面使用，点击右侧即可切换。</span><button>切回旧版</button><button>×</button></div>
      <section class="store-info-cards">
        <div><h2>营业时长统计 <small>统计日期：2026-07-28</small><button>查看全部 ›</button></h2><p>营业时长不足门店 <strong>2</strong></p><p>实际平均营业时长 <strong>5.16</strong> 小时</p></div>
        <div><h2>门店信息审核记录 <button>查看全部 ›</button></h2><p>审核中 <strong>0</strong></p><p>7日内通过 <strong>0</strong> <small>待查看 2</small></p><p>7日内驳回 <strong>0</strong> <small>待查看 5</small></p></div>
        <div class="todo-glow"><h2>待办事项</h2><p>很棒~ 当前没有待办事项</p></div>
      </section>
      <section class="store-info-main">
        <nav class="page-tabs"><button class="active">全部 3</button><button>营业中 1</button><button>休息中 2</button><button>下线 0</button></nav>
        <div class="store-query">
          <label>门店名称 <input placeholder="请输入门店名称" /></label><label>门店ID <input placeholder="请输入门店ID" /></label><label>内部编码 <input placeholder="请输入内部编码" /></label><button>更多⌄</button><button class="outline-btn">重置</button><button class="dark-btn">查询</button>
        </div>
        <div class="table-tools"><span>共3家门店</span><button>批量设置门店信息</button><button>批量任务列表</button><div></div><button>字段配置</button><button>导出全部数据</button></div>
        <table class="store-info-table">
          <thead><tr><th>门店名称/ID/内部编码</th><th>营业状态</th><th>所在城市</th><th>营业时间</th><th>配送方式</th><th>操作</th></tr></thead>
          <tbody>${stores.slice(1).map((store, index) => `<tr><td><strong>${store.name}</strong><br /><small>门店ID：${index === 0 ? "28053604" : index === 1 ? "6853711" : "16604556"} ⧉<br />内部编码：-</small></td><td><em class="${store.tone}">● ${store.status === "营业中" ? "营业中" : "休息中"}</em><br /><button>查看原因 ›</button></td><td>北京市</td><td>周一至周日 ${index === 0 ? "08:00-22:30" : index === 1 ? "09:00-21:00" : "00:00-00:30;09:00-23:59"}</td><td>美团配送企客版+美团企客远距离</td><td class="link-actions"><button>查看详情</button><button>${store.status === "营业中" ? "暂停营业" : "恢复营业"}</button><button>更多⌄</button></td></tr>`).join("")}</tbody>
        </table>
        <div class="pagination store-page-footer"><span>共 3 条数据</span><select><option>10 条/页</option></select><button disabled>‹</button><button class="active">1</button><button disabled>›</button></div>
      </section>
    </div>
  `;
}

function renderSingleStoreInfoPage() {
  return `
    <div class="admin-page single-store-info-page">
      <nav class="store-tabs"><button class="active">门店信息</button><button>到店自取</button><button>极速退款</button><button>退货商家取件</button><button>准时宝</button><button>青山公益行动</button><button>营业资质</button><button>合同协议中心</button><button>放心买</button></nav>
      <section class="single-store-hero">
        <div class="liquor-logo">酒局急送<br /><small>Liquor Store</small></div>
        <h1>酒局急送（慈云寺店）</h1>
        <span>门店ID 16604556</span><button>复制ID</button><span>品牌内部门店编码 -</span><button>修改</button><span>门店链接</span><button>复制链接</button>
        <button class="wallet-btn">我的钱包</button>
      </section>
      ${renderInfoBlock("基本信息", [["门店logo", '<div class="liquor-logo mini">酒局急送</div>'], ["门店名称", "酒局急送（慈云寺店）"], ["门脸牌匾", '<div class="store-photo"></div>'], ["门店实拍视频", '<div class="store-photo wide"></div>'], ["经营品类", "主营：酒水茶饮 ＞ 酒水店"], ["门店地址", "北京市朝阳区八里庄西里60号楼3-101号"]], true)}
      ${renderInfoBlock("营业设置", [["营业时间", "周一至周日　　　　00:00 - 00:30　｜　09:00 - 23:59"], ["预订单设置", "休息时间支持预订"], ["商家接受预定日期", "仅支持当天到第7天的预订单"], ["预订单提醒", "送达时间60分钟前提醒拣货"]])}
      ${renderInfoBlock("公告设置", [["门店公告", "酒局急送好酒速达：严选白酒、红酒、洋酒、啤酒全品类；正品保真、品质可溯、喝的放心。点亮右上角五星可收藏本店噢，以最好服务体验和品质，敬您每一份期待！"]])}
      ${renderInfoBlock("电话设置", [["商家联系电话", "商家电话：13241515631<br />商家电话：01085861169"]])}
      ${renderInfoBlock("退货地址设置", [["● 返回门店", '<input class="return-address" value="北京市朝阳区八里庄西里60号楼3-101号　（收）" disabled />']])}
      ${renderInfoBlock("打包费设置", [["打包费", "1元"]])}
    </div>
  `;
}

function renderInfoBlock(title, rows, doubleButton = false) {
  return `
    <section class="info-block">
      <h2>${title}</h2>
      <div class="info-actions">${doubleButton ? "<button>修改记录</button>" : ""}<button>修改</button></div>
      ${rows.map(([label, value]) => `<div class="info-row"><label>${label}</label><div>${value}</div></div>`).join("")}
    </section>
  `;
}

function renderPage() {
  const pages = {
    hqProducts: renderHqProductsPage,
    createProduct: renderCreateProductPage,
    editProduct: () => renderEditProductPage(),
    singleCreateProduct: renderSingleCreateProductPage,
    singleEditProduct: () => renderEditProductPage({ singleStore: true }),
    batchCreateProduct: renderBatchCreateProductPage,
    singleBatchCreateProduct: renderSingleBatchCreateProductPage,
    singleProducts: renderSingleProductListPage,
    storeProducts: renderStoreProductsPage,
    storeCategories: renderManageStoreCategoriesPage,
    reviews: renderReviewsPage,
    todayOrders: renderTodayOrdersPage,
    preOrders: renderPreOrdersPage,
    allOrders: renderAllOrdersPage,
    storeInfo: renderStoreInfoPage
  };
  if (pages[state.page]) return pages[state.page]();
  return `
    ${renderNotice()}
    <div class="content-grid">
      <div class="main-column">${renderDashboard()}</div>
      ${renderRightRail()}
    </div>
  `;
}

function renderHome() {
  const isBatchCreatePage = ["batchCreateProduct", "singleBatchCreateProduct"].includes(state.page);
  app.innerHTML = `
    <div class="shell ${isBatchCreatePage ? "batch-create-shell" : ""}">
      ${renderSidebar()}
      <main class="workspace">
        ${renderTopbar()}
        <div class="page">
          ${renderPage()}
        </div>
      </main>
    </div>
  `;
  bindInteractions();
}

async function startApp() {
  if (!restoreSession()) {
    renderLogin();
    return;
  }
  try {
    await loadApiData();
    renderHome();
  } catch {
    renderLogin();
  }
}

startApp();
