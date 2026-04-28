import {
  claimMemberCoupon,
  getMemberBenefits,
  getMemberProfile,
  listMemberCoupons
} from "../../utils/api";

function formatAmount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0.00";
  }
  return num.toFixed(2);
}

function mapLevelText(level) {
  const key = String(level || "").toUpperCase();
  if (key === "PLATINUM") {
    return "铂金会员";
  }
  if (key === "GOLD") {
    return "黄金会员";
  }
  if (key === "SILVER") {
    return "白银会员";
  }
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
  if (sourceType) {
    return sourceType;
  }
  if (sourceId) {
    return sourceId;
  }
  return "系统记账";
}

Page({
  data: {
    loading: false,
    claiming: false,
    profile: null,
    benefits: null,
    pointsLedger: [],
    coupons: [],
    claimCouponCode: "",
    error: ""
  },

  onShow() {
    this.fetchMemberData();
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
      const [profileRes, couponsRes, benefitsRes] = await Promise.all([
        getMemberProfile({ limit: 30 }),
        listMemberCoupons(),
        getMemberBenefits()
      ]);
      const profile = profileRes?.profile || null;
      const pointsLedger = Array.isArray(profileRes?.pointsLedger) ? profileRes.pointsLedger : [];
      const coupons = Array.isArray(couponsRes?.coupons) ? couponsRes.coupons : [];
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
        }))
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
  }
});
