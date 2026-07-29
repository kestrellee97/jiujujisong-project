const SUPPORT_CONTEXT_KEY = "jjjs_support_context_v1";

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "0";
  return Number(num.toFixed(2)).toString();
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value) !== "");
}

export function getProductImage(item = {}) {
  return (
    firstValue(
      item.displayImage,
      item.homeImage,
      item.homeDisplayImage,
      item.coverImage,
      item.image,
      item.mainImage,
      item.thumbnail
    ) || ""
  );
}

export function normalizeSupportProduct(item = {}, extra = {}) {
  const qty = Math.max(1, Number(extra.qty ?? item.qty ?? item.quantity ?? 1));
  const price = Number(extra.price ?? item.price ?? item.salePrice ?? item.effectivePrice ?? item.unitPrice ?? 0);
  const amount = Number(extra.amount ?? item.amount ?? item.lineAmount ?? price * qty);
  const name = String(firstValue(extra.name, item.name, item.productName, item.title, item.skuName, item.skuId, "商品") || "");
  return {
    skuId: String(firstValue(extra.skuId, item.skuId, item.productSkuId, item.product_sku_id, "") || ""),
    name,
    qty,
    price,
    amount,
    priceText: toMoney(price),
    amountText: toMoney(amount),
    image: String(firstValue(extra.image, getProductImage(item), "") || ""),
    spec: String(firstValue(extra.spec, item.spec, item.subtitle, item.description, "") || "")
  };
}

export function normalizeSupportOrder(order = {}) {
  const items = Array.isArray(order.items) ? order.items : Array.isArray(order.products) ? order.products : [];
  const summary = order.summary || {};
  const paidAmount = Number(
    firstValue(
      summary.paidAmount,
      summary.actualPaidAmount,
      summary.totalAmount,
      order.paidAmount,
      order.actualPaidAmount,
      order.payAmount,
      order.totalAmount,
      0
    )
  );
  return {
    orderId: String(order.orderId || order.id || ""),
    paidAmount,
    paidAmountText: toMoney(paidAmount),
    items: items.map((item) => normalizeSupportProduct(item, {
      qty: item.qty ?? item.quantity,
      price: item.price ?? item.salePrice ?? item.unitPrice,
      amount: item.amount ?? item.lineAmount ?? item.totalAmount
    }))
  };
}

export function saveSupportContext(context = {}) {
  const contextId = `ctx_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const payload = {
    ...context,
    contextId,
    createdAt: Date.now()
  };
  try {
    wx.setStorageSync(SUPPORT_CONTEXT_KEY, payload);
  } catch (_err) {
    // Storage failure should not block customer service entry.
  }
  return contextId;
}

export function getSupportContext(contextId = "") {
  try {
    const stored = wx.getStorageSync(SUPPORT_CONTEXT_KEY);
    if (!stored || typeof stored !== "object") return null;
    if (contextId && stored.contextId !== contextId) return null;
    return stored;
  } catch (_err) {
    return null;
  }
}
