import {
  claimMemberCoupon,
  getMemberBenefits,
  getMemberProfile,
  listAfterSaleTickets,
  listMemberCoupons
} from "../../utils/api";
import { getStoredUserSession } from "../../utils/user-session";

function formatAmount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0.00";
  }
  return num.toFixed(2);
}

function mapLevelText(level) {
  const key = String(level || "").toUpperCase();
  if (key === "PLATINUM") return "铂金会员";
  if (key === "GOLD") return "黄金会员";
  if (key === "SILVER") return "白银会员";
  return "青铜会员";
}

function resolveCouponUsableMeta(currentlyUsable) {
  return currentlyUsable
    ? { usableText: "当前可用", usableTagClass: "jjjs-tag--success" }
    : { usableText: "当前不可用", usableTagClass: "jjjs-tag--warning" };
}

function resolveLedgerSourceText(item = {}) {
  const sourceType = String(item.sourceType || "").trim();
  const sourceId = String(item.sourceId || "").trim();
  if (sourceType && sourceId) {
    return `${sourceType} · ${sourceId}`;
  }
  if (sourceType) return sourceType;
  if (sourceId) return sourceId;
  return "系统记账";
}

function resolveAfterSaleTypeText(type) {
  const value = String(type || "").toUpperCase();
  if (value === "REFUND") return "未收货退款";
  if (value === "RETURN") return "已收货退款";
  if (value === "RESEND") return "换货";
  return "售后申请";
}

function resolveAfterSaleStatusMeta(status) {
  const value = String(status || "").toUpperCase();
  if (value === "APPLIED") {
    return { text: "已提交", className: "jjjs-tag--warning", progress: "等待客服审核" };
  }
  if (value === "APPROVED") {
    return { text: "已受理", className: "jjjs-tag--info", progress: "客服已受理，等待后续处理" };
  }
  if (value === "PROCESSING") {
    return { text: "处理中", className: "jjjs-tag--brand", progress: "售后处理中" };
  }
  if (value === "COMPLETED") {
    return { text: "已完成", className: "jjjs-tag--success", progress: "售后已完成" };
  }
  if (value === "REJECTED") {
    return { text: "未通过", className: "jjjs-tag--error", progress: "申请未通过" };
  }
  return { text: value || "未知", className: "jjjs-tag--warning", progress: "等待更新" };
}

function formatAfterSaleTime(ts) {
  const value = Number(ts || 0);
  if (!Number.isFinite(value) || value <= 0) return "";
  const date = new Date(value);
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  return `${month}-${day} ${hour}:${minute}`;
}

function normalizeAfterSaleTicket(ticket = {}) {
  const meta = resolveAfterSaleStatusMeta(ticket.status);
  const logs = Array.isArray(ticket.logs) ? ticket.logs : [];
  const latestLog = logs[logs.length - 1] || null;
  return {
    ...ticket,
    typeText: resolveAfterSaleTypeText(ticket.type),
    statusText: meta.text,
    statusClass: meta.className,
    progressText: latestLog?.remark || meta.progress,
    createdAtText: formatAfterSaleTime(ticket.createdAt),
    amountText: formatAmount(ticket.requestedAmount)
  };
}

Page({
  data: {
    loading: false,
    claiming: false,
    profile: null,
    benefits: null,
    userSession: null,
    pointsLedger: [],
    coupons: [],
    afterSaleTickets: [],
    claimCouponCode: "",
    error: ""
  },

  onShow() {
    this.syncUserSession();
    this.fetchMemberData();
  },

  syncUserSession() {
    this.setData({
      userSession: getStoredUserSession()
    });
  },

  onPullDownRefresh() {
    this.fetchMemberData(true);
  },

  onInputClaimCouponCode(event) {
    this.setData({
      claimCouponCode: String(event.detail.value || "")
        .trim()
        .toUpperCase()
    });
  },

  async fetchMemberData(stopPullDown = false) {
    this.setData({ loading: true, error: "" });
    try {
      const [profileRes, couponsRes, benefitsRes, afterSaleRes] = await Promise.all([
        getMemberProfile({ limit: 30 }),
        listMemberCoupons(),
        getMemberBenefits(),
        listAfterSaleTickets({ limit: 20 })
      ]);
      const profile = profileRes?.profile || null;
      const pointsLedger = Array.isArray(profileRes?.pointsLedger) ? profileRes.pointsLedger : [];
      const coupons = Array.isArray(couponsRes?.coupons) ? couponsRes.coupons : [];
      const afterSaleTickets = Array.isArray(afterSaleRes?.tickets) ? afterSaleRes.tickets : [];
      this.setData({
        profile: profile
          ? {
              ...profile,
              levelText: mapLevelText(profile.level),
              totalSpentAmountText: formatAmount(profile.totalSpentAmount)
            }
          : null,
        benefits: benefitsRes?.snapshot
          ? {
              currentLevel: mapLevelText(benefitsRes.snapshot.currentLevel),
              deliveryPriorityText: benefitsRes.snapshot.benefits?.deliveryPriorityText || "标准出单",
              exclusiveCouponCodes: Array.isArray(benefitsRes.snapshot.benefits?.exclusiveCouponCodes)
                ? benefitsRes.snapshot.benefits.exclusiveCouponCodes.join("、")
                : "",
              nextLevel: benefitsRes.snapshot.nextLevel
                ? {
                    level: mapLevelText(benefitsRes.snapshot.nextLevel.level),
                    pointsToNextLevel: Number(benefitsRes.snapshot.nextLevel.pointsToNextLevel || 0)
                  }
                : null
            }
          : null,
        pointsLedger: pointsLedger.map((item) => ({
          ...item,
          deltaText: `${Number(item.delta || 0) > 0 ? "+" : ""}${Number(item.delta || 0)}`,
          deltaClass: Number(item.delta || 0) >= 0 ? "plus" : "minus",
          sourceText: resolveLedgerSourceText(item)
        })),
        coupons: coupons.map((item) => ({
          ...item,
          rowKey: `${item?.claim?.couponCode || ""}_${item?.claim?.claimedAt || 0}`,
          ...resolveCouponUsableMeta(Boolean(item.currentlyUsable)),
          coupon: {
            ...item.coupon,
            discountAmountText: formatAmount(item?.coupon?.discountAmount),
            minSpendAmountText: formatAmount(item?.coupon?.minSpendAmount)
          }
        })),
        afterSaleTickets: afterSaleTickets.map(normalizeAfterSaleTicket)
      });
    } catch (err) {
      this.setData({ error: err?.message || "加载会员数据失败" });
    } finally {
      this.setData({ loading: false });
      if (stopPullDown) {
        wx.stopPullDownRefresh();
      }
    }
  },

  async onTapClaimCoupon() {
    const couponCode = String(this.data.claimCouponCode || "").trim().toUpperCase();
    if (!couponCode) {
      wx.showToast({ title: "请输入优惠券码", icon: "none" });
      return;
    }
    this.setData({ claiming: true, error: "" });
    try {
      await claimMemberCoupon(couponCode);
      wx.showToast({ title: "领券成功", icon: "success" });
      this.setData({ claimCouponCode: "" });
      await this.fetchMemberData();
    } catch (err) {
      this.setData({ error: err?.message || "领券失败" });
    } finally {
      this.setData({ claiming: false });
    }
  },

  onTapAddressManager() {
    wx.navigateTo({
      url: "/pages/address-manager/index"
    });
  },

  onTapCustomerService() {
    wx.navigateTo({
      url: "/pages/customer-service/index?source=member"
    });
  },

  onTapShakeDice() {
    wx.navigateTo({
      url: "/pages/shake-dice/index"
    });
  },

  onTapOpenAfterSale(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    wx.navigateTo({
      url: orderId ? `/pages/aftersale/index?orderId=${encodeURIComponent(orderId)}` : "/pages/aftersale/index"
    });
  },

  onTapOpenOrderList() {
    wx.switchTab({
      url: "/pages/order-list/index"
    });
  }
});
