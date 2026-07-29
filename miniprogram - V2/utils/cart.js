const CART_KEY = "jjjs_cart_qty_v1";

export function getCartQtyMap() {
  try {
    const stored = wx.getStorageSync(CART_KEY);
    return stored && typeof stored === "object" ? stored : {};
  } catch (_err) {
    return {};
  }
}

export function setCartQtyMap(nextMap = {}) {
  try {
    wx.setStorageSync(CART_KEY, nextMap);
  } catch (_err) {
    // ignore storage failures
  }
  return nextMap;
}

export function setCartQty(skuId, qty) {
  const id = String(skuId || "");
  if (!id) {
    return getCartQtyMap();
  }
  const nextMap = {
    ...getCartQtyMap(),
    [id]: Math.max(0, Number(qty || 0))
  };
  return setCartQtyMap(nextMap);
}

export function addCartQty(skuId, qty) {
  const id = String(skuId || "");
  const currentMap = getCartQtyMap();
  const current = Number(currentMap[id] || 0);
  return setCartQty(id, current + Number(qty || 0));
}
