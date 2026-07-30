const app = document.querySelector("#app");

const state = {
  view: "all",
  storeId: "",
  page: "home",
  primaryCategory: "全部",
  secondaryCategory: "",
  expandedCategory: "",
  manageCategory: "百亿补贴世界杯"
};

const stores = [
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

const allTodoGroups = [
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

const singleTodoGroups = [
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

const categoryGroups = [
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

const products = [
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
  document.querySelector("#loginBtn").addEventListener("click", renderHome);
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
  if (["createProduct", "batchCreateProduct"].includes(state.page) && groupTitle === "商品管理" && item === "总部商品库") return true;
  if (["singleCreateProduct", "singleBatchCreateProduct"].includes(state.page) && groupTitle === "商品管理" && item === "商品列表") return true;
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
            <button class="active">全部<strong>635</strong></button><button>售卖中283</button><button>已售罄<em>223</em></button><button>已下架129</button>
            <span>草稿箱<em>0</em></span><span>回收站8</span>
          </div>
          <div class="batch-row">
            <label><input type="checkbox" /> 全选本页</label><span>已选0个</span>
            ${["上架", "下架", "修改库存", "修改分类", "修改可售时间", "修改单点不送", "修改力荐标签", "删除"].map((item) => `<button>${item}</button>`).join("")}
          </div>
          <table class="product-table single-product-table">
            <thead><tr><th></th><th>商品信息</th><th>条形码/店内码/货号</th><th>价格↕</th><th>月售↕</th><th>库存</th><th>操作</th></tr></thead>
            <tbody>${products.slice(0, 9).map((product, index) => `
              <tr>
                <td><input type="checkbox" /></td>
                <td><div class="product-info"><div class="product-thumb ${index % 5 === 0 ? "brown" : index % 5 === 1 ? "red" : index % 5 === 2 ? "gold" : "green"}"></div><strong>${index % 2 ? "【组合装】范佳乐/教士 小麦黑啤11.75°P啤酒450ml*6瓶" : product[0]}</strong></div></td>
                <td>条形码：${index ? "6948960110435" : "4072725303649"}<br />店内码/货号：20617213...</td>
                <td>¥ ${index % 2 ? "69" : product[2].replace("¥", "")}<br /><small class="price-tag">折扣价￥${index % 2 ? "52.9" : "68"}</small></td>
                <td>0</td>
                <td><em class="danger">${index % 3 === 0 ? 0 : index}</em></td>
                <td class="row-actions"><button>编辑</button><button>下架</button><button>删除</button><button>操作记录</button></td>
              </tr>
            `).join("")}</tbody>
          </table>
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
    button.addEventListener("click", () => {
      state.storeId = button.dataset.storeSelect || "";
      state.view = state.storeId ? "single" : "all";
      state.page = "home";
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
    button.addEventListener("click", () => {
      const category = button.dataset.primaryCategory;
      const item = categoryGroups.find((group) => group.name === category);
      const isExpanded = state.expandedCategory === category;
      state.primaryCategory = category;
      state.secondaryCategory = "";
      state.expandedCategory = item?.subcategories?.length && !isExpanded ? category : "";
      renderHome();
    });
  });

  document.querySelectorAll("[data-secondary-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.primaryCategory = button.dataset.parentCategory;
      state.secondaryCategory = button.dataset.secondaryCategory;
      state.expandedCategory = button.dataset.parentCategory;
      renderHome();
    });
  });

  document.querySelectorAll("[data-manage-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.manageCategory = button.dataset.manageCategory;
      renderHome();
    });
  });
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
  return `
    <div class="create-product-page">
      <section class="create-product-search">
        <label><strong>选择关联门店</strong><select><option>请选择关联门店</option>${stores.slice(1).map((store) => `<option>${store.name}</option>`).join("")}</select></label>
        <div><span>⌕</span><input placeholder="输入商品名称/条形码/品牌查找，直接使用平台商品库信息创建，更快捷~" /><button>搜索平台商品</button><em>推荐</em></div>
        <nav><button class="active">总部基础信息</button><button>总部售卖信息</button></nav>
      </section>

      <form class="create-product-form">
        <section class="create-form-section">
          <h1>总部基础信息</h1>
          <label class="create-field required">
            <span>商品名称</span>
            <div><input maxlength="45" placeholder="规范命名有利于顾客选购" /><small>0/45</small><p>为了提升顾客购物体验，您填写的商品名称在部分场景可能被精简展示，优化后选购浏览更一目了然，帮助提升商品转化　<button type="button">查看详情</button></p></div>
          </label>
          <label class="create-field required">
            <span>商品类目</span>
            <div><select><option>请输入类目关键词，例如苹果</option><option>酒水茶饮 ＞ 啤酒</option><option>酒水茶饮 ＞ 白酒</option><option>酒水茶饮 ＞ 葡萄酒</option></select></div>
          </label>
          <div class="create-field required upload-field">
            <span>商品图片</span>
            <div><p>图片支持 1:1（1200px × 1200px），最多上传10张图，拖拽可调整图片顺序</p><button class="upload-box" type="button" aria-label="添加商品图片">＋</button></div>
          </div>
          <div class="create-field upload-field">
            <span>封面视频</span>
            <div><button class="upload-box" type="button" aria-label="添加封面视频">＋</button><p>封面视频可使顾客更好地了解商品，进而提升商品销量</p></div>
          </div>
          <div class="create-detail-block">
            <h2>商品详情</h2>
            <label class="create-field"><span>商品卖点</span><div class="counter-input"><input maxlength="15" placeholder="15字以内突出商品卖点" /><small>0/15</small></div></label>
            <div class="create-field"><span>卖点展示周期</span><div class="radio-row"><label><input type="radio" name="sellingPointTime" checked /> 全时段展示</label><label><input type="radio" name="sellingPointTime" /> 指定时间段展示</label></div></div>
            <label class="create-field"><span>文字详情</span><div class="counter-input textarea-input"><textarea maxlength="200" placeholder="请填写商品的详细介绍，200字以内"></textarea><small>0/200</small></div></label>
          </div>
        </section>

        <section class="create-form-section sale-section">
          <h1>总部售卖信息</h1>
          <label class="create-field required"><span>店内分类</span><div><select><option>请输入或点击选择</option>${categoryGroups.slice(2).map((item) => `<option>${item.name}</option>`).join("")}</select></div></label>
          <div class="sku-block">
            <h2>规格信息</h2>
            <button type="button">＋ 给所有门店添加规格</button>
            <small>可添加商品规格，对应生成以下规格列表</small>
            <div class="sku-table-scroll">
              <table class="sku-create-table">
                <thead><tr><th>规格名称</th><th>* 条形码</th><th>* 总部价格</th><th>* 库存</th><th>* 毛重</th><th>店内码/货号</th><th>操作</th></tr></thead>
                <tbody><tr>
                  <td><input placeholder="请输入" /></td>
                  <td><input placeholder="请输入" /><small>商品没有条形码？<button type="button">点击这里</button></small></td>
                  <td><input placeholder="¥ 请输入" /></td>
                  <td><input value="0" /></td>
                  <td><input placeholder="约 请输入" /></td>
                  <td><input /></td>
                  <td><label class="sku-status">已上架<input type="checkbox" checked /></label></td>
                </tr></tbody>
              </table>
            </div>
            <p class="sku-summary">共1个规格　价格 ¥0　总库存 0</p>
          </div>
          <div class="advanced-settings">
            <h2>高级设置</h2>
            <div class="create-field"><span>发货模式</span><div class="radio-row"><label><input type="radio" name="deliveryMode" checked /> 现货直发</label><label><input type="radio" name="deliveryMode" /> 预售</label><button type="button">顾客端效果</button></div></div>
            <div class="create-field"><span>可售时间</span><div class="radio-row"><label><input type="radio" name="saleTime" checked /> 营业全时段可售</label><label><input type="radio" name="saleTime" /> 周期性可售</label><label><input type="radio" name="saleTime" /> 指定时间可售</label></div></div>
            <div class="create-field"><span>商品属性</span><div><button type="button" class="orange-link">⊕ 添加属性</button></div></div>
            <div class="create-field"><span>上/下架</span><div class="radio-row"><label><input type="radio" name="shelfState" checked /> 上架</label><label><input type="radio" name="shelfState" /> 下架</label></div></div>
          </div>
        </section>

        <footer class="create-product-footer">
          <button type="button" data-page="hqProducts">取消</button>
          <button type="button" class="publish-product">确认发布商品</button>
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

      <form class="create-product-form">
        <section class="create-form-section single-basic-section">
          <h1>基本信息</h1>
          <label class="create-field required"><span>商品名称</span><div class="counter-input"><input maxlength="45" placeholder="规范命名有利于顾客选购" /><small>0/45</small><p>为了提升顾客购物体验，您填写的商品名称在部分场景可能被精简展示，优化后选购浏览更一目了然，帮助提升商品转化　<button type="button">查看详情</button></p></div></label>
          <label class="create-field required"><span>商品类目</span><div><select><option>请输入类目关键词，例如苹果</option><option>酒水茶饮 ＞ 啤酒</option><option>酒水茶饮 ＞ 白酒</option></select></div></label>
          <label class="create-field required"><span>店内分类</span><div><select><option>请输入或点击选择</option>${categoryGroups.slice(2).map((item) => `<option>${item.name}</option>`).join("")}</select></div></label>
          <div class="create-field required upload-field"><span>商品图片</span><div><p>图片支持 1:1（1200px × 1200px），最多上传10张，拖拽可调整图片顺序</p><button class="upload-box" type="button" aria-label="添加商品图片">＋</button></div></div>
          <div class="create-field upload-field single-video-field"><span>封面视频</span><div><p>1. 视频尺寸建议为1:1、3:4、16:9，支持上传200MB以内 mp4等格式视频。<br />2. 封面视频可使顾客更好地了解商品，进而提升商品销量</p><button class="upload-box" type="button" aria-label="上传封面视频">＋<small>上传视频</small></button></div></div>
        </section>

        <section class="create-form-section single-detail-section">
          <h1>商品详情</h1>
          <label class="create-field"><span>商品卖点</span><div class="counter-input"><input maxlength="15" placeholder="15字以内突出商品卖点" /><small>0/15</small></div></label>
          <div class="create-field"><span>卖点展示期</span><div class="radio-row"><label><input type="radio" name="singlePointTime" checked /> 全时段展示</label><label><input type="radio" name="singlePointTime" /> 指定时间段展示</label></div></div>
          <label class="create-field"><span>文字详情</span><div class="counter-input textarea-input"><textarea maxlength="200" placeholder="请填写商品的详细介绍，200字以内"></textarea><small>0/200</small></div></label>
          <div class="create-field image-detail-field"><span>图片详情</span><div><p>建议图片宽度≥640像素、高度≤50000像素；单张图片20M以内，最多可上传40张。</p><div class="detail-image-editor"><button type="button">＋ 上传图片</button></div></div></div>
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
  return products
    .map((product, index) => ({ product, index, taxonomy: productTaxonomy[index] }))
    .filter(({ taxonomy }) => {
      if (state.primaryCategory === "全部") return true;
      if (taxonomy[0] !== state.primaryCategory) return false;
      return !state.secondaryCategory || taxonomy[1] === state.secondaryCategory;
    });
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
      <td><strong>${product[3]}</strong><br /><small>50%</small></td>
      <td>${product[2]}</td>
      <td><strong>${product[4]}</strong><br /><small>100%</small></td>
      <td><strong>${product[5]}</strong><br /><small>${product[5] === "0/1" ? "0%" : "100%"}</small></td>
      <td><strong>${product[6]}</strong><br /><small>${product[6] === "0/1" ? "0%" : "50%"}</small></td>
      <td>${product[7]}<br />13:32:13</td>
      <td class="row-actions"><button>编辑</button><button>设置库存</button><button>上架</button><button>下架</button><button>删除</button></td>
    </tr>
  `).join("");
}

function renderProductTable() {
  const visibleCount = filteredProducts().length;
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
        <select><option>50 条/页</option><option>20 条/页</option><option>100 条/页</option></select>
        <button disabled>‹</button>
        <button class="active">1</button>
        <button>2</button>
        <button>3</button>
        <button>4</button>
        <button>5</button>
        <span>...</span>
        <button>15</button>
        <button>›</button>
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
          <button class="store-list-item active"><strong>全部门店 2</strong></button>
          <button class="store-list-item"><strong>酒局急送（马连道店）</strong><small>门店ID：28053604<br />北京市｜首次上线：2025.05.29</small></button>
          <button class="store-list-item"><strong>酒局急送（丰北店）</strong><small>门店ID：6853711<br />北京市｜首次上线：2019.09.04</small></button>
        </aside>
        <section class="store-product-table">
          <div class="status-tabs">
            <button class="active">全部 <strong>1104</strong></button><button>售卖中 428</button><button>已售罄 <em>540</em></button><button>已下架 136</button>
          </div>
          <table class="ops-table">
            <thead><tr><th>商品信息</th><th>所属门店</th><th>店内分类</th><th>条形码/店内码/货号</th><th>价格↕</th><th>月售↕</th><th>库存</th><th>起购数</th><th>创建时间</th><th>操作</th></tr></thead>
            <tbody>${products.slice(0, 10).map((product, index) => `
              <tr>
                <td><div class="product-info"><div class="product-thumb ${index % 5 === 0 ? "blue" : index % 5 === 1 ? "red" : index % 5 === 2 ? "green" : "brown"}"></div><strong>${product[0]}</strong></div></td>
                <td>酒局急送（丰北店）<br /><small>门店id：6853711</small></td>
                <td>${index % 2 ? "套餐嗨啤>顺滑白啤A" : "调酒DIY>聚会畅饮套餐"}</td>
                <td>条形码：${product[1]}<br />店内码/货号：${product[1]}</td>
                <td>${product[2]}</td><td>0</td><td><em class="danger">${index % 3 === 0 ? 0 : index}</em></td><td>1</td><td>2026.07.23<br />15:12</td>
                <td class="link-actions"><button>${index ? "下架" : "上架"}</button><button>删除</button></td>
              </tr>
            `).join("")}</tbody>
          </table>
        </section>
      </div>
    </div>
  `;
}

function renderReviewsPage() {
  const reviews = [
    ["脸***~", "2026-07-28", "感谢您对我们产品的关注与支持，您的满意是我们不懈的追求，我们将持续提供更优质的服务和商品，期待与您再次相遇，祝您生活愉快！"],
    ["脸***~", "2026-07-27", "感谢您的关注与支持！您的满意是我们前进的动力，我们将持续优化服务与商品品质，期待为您提供更优质的购物体验。"],
    ["A***1", "2026-07-26", "亲爱的顾客，非常感谢您的支持与认可！您的满意是我们最大的动力，我们会继续努力，为您提供优质的服务和商品。"]
  ];
  return `
    <div class="admin-page review-page ${state.view === "single" ? "single-review-page" : ""}">
      <section class="review-top">
        <div class="review-stats">
          <h1>昨日数据概览</h1>
          ${["差评数 (1-2星)", "中评数 (3星)", "好评数 (4-5星)", "中差评率"].map((label, index) => `<div><p>${label}</p><strong>${index === 2 ? 1 : index === 3 ? "0.0%" : 0}</strong><span>›</span></div>`).join("")}
          <button>历史趋势 ›</button>
        </div>
        <aside class="review-todo"><h2>待办事项</h2><p>昨日有 0条中差评待回复 <button>去回复</button></p><p>昨日有 0条中差评待申诉 <button>去申诉</button></p></aside>
      </section>
      <section class="review-main">
        <nav class="page-tabs"><button class="active">评价明细</button><button>评价分析</button><button>评价申诉</button><button>规则帮助</button></nav>
        <div class="review-filters">
          ${["评价等级  1星  2星  3星  4星  5星", "是否回复  全部  未回复  已回复", "是否发起申诉  全部  已发起  未发起", "是否有效  全部  有效  无责  屏蔽", "选择时间  昨日  近7天  近30天  自定义"].map((row) => `<p>${row.split("  ").map((item, index) => `<button class="${index === 1 ? "active" : ""}">${item}</button>`).join("")}</p>`).join("")}
          <div class="filter-tail"><button>展开⌄</button><button class="outline-btn">重置</button></div>
        </div>
        <div class="review-list">
          <div class="review-batch"><label><input type="checkbox" /> 全选本页（0/0条）</label><button>批量回复</button><span>下载全部评价（共21条）</span></div>
          ${reviews.map((review) => `
            <article class="review-item">
              <label><input type="checkbox" /></label>
              <div class="stars">★★★★★ <span>总分 5.0　商品品质 5.0　包装 5.0　配送 满意</span></div>
              <p class="review-meta">👍 【整箱】燕京啤酒 德式原浆白啤12°P冰镇啤酒 500ml*12罐/箱 <span>${review[0]} ｜ ${review[1]} ｜ 酒局急送（慈云寺店）</span></p>
              <p class="merchant-reply"><strong>商家回复(当天)</strong> ${review[2]}</p>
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
    singleCreateProduct: renderSingleCreateProductPage,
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

renderLogin();
