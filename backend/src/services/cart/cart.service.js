// V2 重构 M7.1：cart 域抽出
// 来源：backend/src/cart-service.js 整体搬迁（246 行，7 export，业务行为零变化）
// 注：cart 域 M3-M6 一直未迁，M7 一并清完。

import { createCartRepository } from "../../repositories/cart-repository.js";

const { cartsByUserId, persist: persistCartStores } = createCartRepository();
persistCartStores();

let persistTimer = null;

function now() {
  return Date.now();
}

function normalizeUserId(userId) {
  return String(userId || "").trim();
}

function normalizeSkuId(skuId) {
  return String(skuId || "").trim();
}

function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistCartStores();
  }, 120);
}

function sanitizeCartItem(item = {}) {
  return {
    skuId: normalizeSkuId(item.skuId),
    qty: Math.max(0, Math.floor(Number(item.qty || 0))),
    checked: item.checked !== false,
    updatedAt: now()
  };
}

function ensureCart(userId) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return null;
  }
  const existing = cartsByUserId.get(normalizedUserId);
  if (existing) {
    return existing;
  }
  const cart = {
    userId: normalizedUserId,
    selectedAddressText: "",
    selectedCoords: null,
    items: [],
    createdAt: now(),
    updatedAt: now()
  };
  cartsByUserId.set(normalizedUserId, cart);
  schedulePersist();
  return cart;
}

export function getUserCart(userId) {
  const cart = ensureCart(userId);
  if (!cart) {
    return null;
  }
  return {
    ...cart,
    items: Array.isArray(cart.items) ? cart.items : []
  };
}

export function setUserCartAddress(userId, { selectedAddressText = "", selectedCoords = null } = {}) {
  const cart = ensureCart(userId);
  if (!cart) {
    return {
      ok: false,
      code: "INVALID_USER_ID",
      message: "缺少用户标识"
    };
  }
  cart.selectedAddressText = String(selectedAddressText || "").trim();
  cart.selectedCoords =
    selectedCoords &&
    Number.isFinite(Number(selectedCoords.lat)) &&
    Number.isFinite(Number(selectedCoords.lng))
      ? {
          lat: Number(selectedCoords.lat),
          lng: Number(selectedCoords.lng)
        }
      : null;
  cart.updatedAt = now();
  cartsByUserId.set(cart.userId, cart);
  schedulePersist();
  return {
    ok: true,
    cart: getUserCart(cart.userId)
  };
}

export function addUserCartItem(userId, input = {}) {
  const cart = ensureCart(userId);
  if (!cart) {
    return {
      ok: false,
      code: "INVALID_USER_ID",
      message: "缺少用户标识"
    };
  }
  const item = sanitizeCartItem(input);
  if (!item.skuId || item.qty <= 0) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      message: "skuId/qty 非法"
    };
  }
  const list = Array.isArray(cart.items) ? cart.items : [];
  const idx = list.findIndex((it) => it.skuId === item.skuId);
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      qty: Math.max(1, Number(list[idx].qty || 0) + item.qty),
      checked: item.checked,
      updatedAt: now()
    };
  } else {
    list.push(item);
  }
  cart.items = list;
  cart.updatedAt = now();
  cartsByUserId.set(cart.userId, cart);
  schedulePersist();
  return {
    ok: true,
    cart: getUserCart(cart.userId)
  };
}

export function updateUserCartItem(userId, input = {}) {
  const cart = ensureCart(userId);
  if (!cart) {
    return {
      ok: false,
      code: "INVALID_USER_ID",
      message: "缺少用户标识"
    };
  }
  const skuId = normalizeSkuId(input.skuId);
  if (!skuId) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      message: "skuId 非法"
    };
  }
  const qty = Number(input.qty);
  const list = Array.isArray(cart.items) ? cart.items : [];
  const idx = list.findIndex((item) => item.skuId === skuId);
  if (idx < 0) {
    return {
      ok: false,
      code: "CART_ITEM_NOT_FOUND",
      message: "购物车商品不存在"
    };
  }
  if (Number.isFinite(qty) && Math.floor(qty) <= 0) {
    list.splice(idx, 1);
  } else {
    if (Number.isFinite(qty)) {
      list[idx].qty = Math.max(1, Math.floor(qty));
    }
    if (input.checked !== undefined) {
      list[idx].checked = input.checked !== false;
    }
    list[idx].updatedAt = now();
  }
  cart.items = list;
  cart.updatedAt = now();
  cartsByUserId.set(cart.userId, cart);
  schedulePersist();
  return {
    ok: true,
    cart: getUserCart(cart.userId)
  };
}

export function removeUserCartItem(userId, skuId) {
  const cart = ensureCart(userId);
  if (!cart) {
    return {
      ok: false,
      code: "INVALID_USER_ID",
      message: "缺少用户标识"
    };
  }
  const normalizedSkuId = normalizeSkuId(skuId);
  cart.items = (cart.items || []).filter((item) => item.skuId !== normalizedSkuId);
  cart.updatedAt = now();
  cartsByUserId.set(cart.userId, cart);
  schedulePersist();
  return {
    ok: true,
    cart: getUserCart(cart.userId)
  };
}

export function clearUserCart(userId) {
  const cart = ensureCart(userId);
  if (!cart) {
    return {
      ok: false,
      code: "INVALID_USER_ID",
      message: "缺少用户标识"
    };
  }
  cart.items = [];
  cart.updatedAt = now();
  cartsByUserId.set(cart.userId, cart);
  schedulePersist();
  return {
    ok: true,
    cart: getUserCart(cart.userId)
  };
}

export function listCheckedCartItems(userId) {
  const cart = getUserCart(userId);
  if (!cart) {
    return [];
  }
  return (cart.items || [])
    .filter((item) => item.checked !== false)
    .map((item) => ({
      skuId: item.skuId,
      qty: Number(item.qty || 0)
    }))
    .filter((item) => item.skuId && item.qty > 0);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistCartStores();
});
