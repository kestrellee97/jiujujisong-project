// V2 重构 M3 Round C.2：marketing 域临时占位
// M3 把 server.js 中下单链路的 marketing helper 物理放到 services/marketing/ —— M5 在本 service 内深化，
// 不再从 server.js 抢救。
//
// 来源（逐字搬迁，行为零变化）：
//   - server.js L1288-1293 normalizeChannelCode
//   - server.js L1295-1337 applyMarketingDiscountToSummary

import { resolveBestFullReductionRule } from "./full-reduction.service.js";

export function normalizeChannelCode(channelCode = "") {
  const normalized = String(channelCode || "")
    .trim()
    .toUpperCase();
  return normalized || "DIRECT";
}

export function applyMarketingDiscountToSummary({
  summary,
  warehouse,
  userId = "",
  hasCoupon = false
}) {
  const baseOriginal = Number(summary?.originalTotalAmount || 0);
  const couponDiscountAmount = Number(summary?.discountAmount || 0);
  const matched = resolveBestFullReductionRule({
    amount: baseOriginal,
    city: warehouse?.city || "",
    warehouseId: warehouse?.id || "",
    at: Date.now()
  });
  let marketingDiscountAmount = 0;
  if (matched && (!hasCoupon || matched.stackableWithCoupon)) {
    marketingDiscountAmount = Math.min(
      Math.max(0, baseOriginal - couponDiscountAmount),
      Number(matched.discountAmount || 0)
    );
  }
  const totalDiscountAmount = Number((couponDiscountAmount + marketingDiscountAmount).toFixed(2));
  const totalAmount = Number(Math.max(0, baseOriginal - totalDiscountAmount).toFixed(2));
  const marketingTags = [];
  if (matched && marketingDiscountAmount > 0) {
    marketingTags.push({
      type: "FULL_REDUCTION",
      ruleId: matched.ruleId,
      name: matched.name,
      discountAmount: marketingDiscountAmount
    });
  }
  return {
    ...summary,
    discountAmount: totalDiscountAmount,
    totalAmount,
    couponDiscountAmount: Number(couponDiscountAmount.toFixed(2)),
    marketingDiscountAmount: Number(marketingDiscountAmount.toFixed(2)),
    marketingTags,
    channelCode: normalizeChannelCode(summary?.channelCode || ""),
    pricingVersion: "v3.marketing_risk"
  };
}
