import {
  clearAdminSession,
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
  listReverseOrders,
  listAfterSaleTickets
} from "../../utils/api";

const TABLE_ENTRIES = [
  {
    key: "warehouses",
    title: "店铺维护",
    tableName: "store_main_info",
    adminOnly: false,
    desc: "维护店铺地址、坐标、营业时间和配送半径。"
  },
  {
    key: "catalog",
    title: "店铺库存",
    tableName: "store_product_inventory",
    adminOnly: false,
    desc: "按店铺维护 SKU 库存和上下架状态，商品主数据统一在全局商品中维护。"
  },
  {
    key: "productDetails",
    title: "商品主信息",
    tableName: "product_main_info + product_*",
    adminOnly: false,
    desc: "维护全局商品基础信息、价格、秒杀标记、首页图、主图、详情图和商品参数。"
  },
  {
    key: "categories",
    title: "商品分类",
    tableName: "shop_categories",
    adminOnly: true,
    desc: "维护 C 端首页和点单页的分类导航。"
  },
  {
    key: "subCategories",
    title: "商品二级分类",
    tableName: "product_sub_category",
    adminOnly: true,
    desc: "维护挂在一级分类下的二级分类，用于商品精细分类。"
  },
  {
    key: "banners",
    title: "首页 Banner",
    tableName: "shop_banners",
    adminOnly: true,
    desc: "维护 C 端首页 Banner 图片、文案和跳转配置。"
  },
  {
    key: "orders",
    title: "订单接单",
    tableName: "order_main_info",
    adminOnly: false,
    readonly: true,
    desc: "查看权限内订单，并推进接单、配送和完成状态。"
  },
  {
    key: "aftersales",
    title: "售后单",
    tableName: "after_sale_main_info",
    adminOnly: false,
    readonly: true,
    desc: "查看权限内售后申请，审核退款、退货、换货并推进处理进度。"
  },
  {
    key: "reverseOrders",
    title: "退货/换货订单",
    tableName: "after_sale_reverse_order",
    adminOnly: false,
    readonly: true,
    desc: "售后通过后生成的退货、换货履约订单。"
  },
  {
    key: "accounts",
    title: "后台账号",
    tableName: "admin_accounts",
    adminOnly: true,
    desc: "维护管理员和商家账号、店铺授权范围。"
  }
];

async function safeCount(loader) {
  try {
    const res = await loader();
    return (
      res.count ??
      res.items?.length ??
      res.details?.length ??
      res.tickets?.length ??
      res.warehouses?.length ??
      res.orders?.length ??
      res.accounts?.length ??
      res.categories?.length ??
      res.subCategories?.length ??
      res.banners?.length ??
      0
    );
  } catch (_err) {
    return 0;
  }
}

async function countAcrossWarehouses(warehouses, loader) {
  const warehouseIds = warehouses.map((warehouse) => warehouse.id).filter(Boolean);
  if (warehouseIds.length === 0) {
    return 0;
  }
  const counts = await Promise.all(
    warehouseIds.map((warehouseId) => safeCount(() => loader(warehouseId)))
  );
  return counts.reduce((sum, count) => sum + Number(count || 0), 0);
}

Page({
  data: {
    loading: false,
    error: "",
    account: null,
    isAdmin: false,
    warehouseText: "",
    entries: []
  },

  async onLoad() {
    const session = getAdminSession();
    if (!session?.token) {
      wx.redirectTo({ url: "/pages/login/index" });
      return;
    }
    await this.refreshHome();
  },

  async onShow() {
    if (getAdminSession()?.token && this.data.account) {
      await this.refreshHome();
    }
  },

  async refreshHome() {
    this.setData({ loading: true, error: "" });
    try {
      const me = await getAdminMe();
      const account = me.account;
      const isAdmin = account?.role === "admin";
      const whRes = await listAdminWarehouses();
      const warehouses = whRes.warehouses || [];
      const visible = TABLE_ENTRIES.filter((entry) => isAdmin || !entry.adminOnly);

      const counts = await Promise.all(
        visible.map((entry) => {
          if (entry.key === "warehouses") return safeCount(() => listAdminWarehouses());
          if (entry.key === "catalog") {
            return countAcrossWarehouses(warehouses, (warehouseId) => listAdminCatalog(warehouseId));
          }
          if (entry.key === "productDetails") {
            return safeCount(() => listAdminProductDetails({}));
          }
          if (entry.key === "categories") return safeCount(() => listAdminCategories());
          if (entry.key === "subCategories") return safeCount(() => listAdminSubCategories());
          if (entry.key === "banners") return safeCount(() => listAdminBanners());
          if (entry.key === "orders") return safeCount(() => listAdminOrders({ limit: 100 }));
          if (entry.key === "aftersales") return safeCount(() => listAfterSaleTickets({ limit: 100 }));
          if (entry.key === "reverseOrders") return safeCount(() => listReverseOrders({ limit: 100 }));
          if (entry.key === "accounts") return safeCount(() => listAdminAccounts());
          return Promise.resolve(0);
        })
      );

      this.setData({
        account,
        isAdmin,
        warehouseText: warehouses.length > 0 ? `${warehouses.length} 个可管理店铺` : "暂无授权店铺",
        entries: visible.map((entry, index) => ({ ...entry, count: counts[index] }))
      });
    } catch (err) {
      this.setData({ error: err?.message || "加载后台首页失败" });
      if (String(err?.code || "") === "ADMIN_UNAUTHENTICATED") {
        clearAdminSession();
        wx.redirectTo({ url: "/pages/login/index" });
      }
    } finally {
      this.setData({ loading: false });
    }
  },

  onTapEntry(event) {
    const table = String(event.currentTarget.dataset.table || "");
    if (!table) return;
    wx.navigateTo({ url: `/pages/table-list/index?table=${table}` });
  },

  onTapLogout() {
    clearAdminSession();
    wx.redirectTo({ url: "/pages/login/index" });
  }
});
