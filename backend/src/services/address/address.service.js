// V2 重构 M8.5：address 域抽出
// 来源：backend/src/c-end-shop.js 用户地址 CRUD 部分（M8.5 拆分）
// 职责：用户收货地址 CRUD + 默认地址管理
// 共享 state：user_addresses table（DB-backed via state-store）

import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function ensureAddressSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_addresses (
      address_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      receiver_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      detail TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_addresses_user_default
      ON user_addresses(user_id, is_default DESC, updated_at DESC);
  `);
}

ensureAddressSchema();

function normalizeUserId(value) {
  return String(value || "").trim();
}

function normalizeAddressRow(row = {}) {
  return {
    id: String(row.address_id || ""),
    receiverName: String(row.receiver_name || ""),
    phone: String(row.phone || ""),
    city: String(row.city || ""),
    detail: String(row.detail || ""),
    lat: Number(row.lat || 0),
    lng: Number(row.lng || 0),
    isDefault: Number(row.is_default || 0) === 1,
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

export function listUserAddresses(userId) {
  const normalizedUserId = normalizeUserId(userId);
  return db
    .prepare(
      `
      SELECT *
      FROM user_addresses
      WHERE user_id = ?
      ORDER BY is_default DESC, updated_at DESC
    `
    )
    .all(normalizedUserId)
    .map(normalizeAddressRow);
}

export function upsertUserAddress(userId, input = {}) {
  const normalizedUserId = normalizeUserId(userId);
  const receiverName = String(input.receiverName || input.name || "").trim();
  const phone = String(input.phone || "").trim();
  const city = String(input.city || "上海市").trim();
  const detail = String(input.detail || "").trim();
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!receiverName || !phone || !detail || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      ok: false,
      code: "INVALID_ADDRESS",
      message: "请补全收货人、电话、详细地址和经纬度"
    };
  }
  const currentTs = now();
  const requestedAddressId = String(input.id || input.addressId || "").trim();
  const addressId =
    requestedAddressId && requestedAddressId !== "addr_default_shanghai"
      ? requestedAddressId
      : `addr_${currentTs}_${Math.floor(Math.random() * 10000)}`;
  const isDefault = input.isDefault !== false;
  if (isDefault) {
    db.prepare("UPDATE user_addresses SET is_default = 0, updated_at = ? WHERE user_id = ?").run(
      currentTs,
      normalizedUserId
    );
  }
  db.prepare(
    `
    INSERT INTO user_addresses (
      address_id, user_id, receiver_name, phone, city, detail, lat, lng, is_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(address_id) DO UPDATE SET
      receiver_name = excluded.receiver_name,
      phone = excluded.phone,
      city = excluded.city,
      detail = excluded.detail,
      lat = excluded.lat,
      lng = excluded.lng,
      is_default = excluded.is_default,
      updated_at = excluded.updated_at
  `
  ).run(
    addressId,
    normalizedUserId,
    receiverName,
    phone,
    city,
    detail,
    lat,
    lng,
    isDefault ? 1 : 0,
    currentTs,
    currentTs
  );
  const row = db.prepare("SELECT * FROM user_addresses WHERE address_id = ? LIMIT 1").get(addressId);
  return {
    ok: true,
    address: normalizeAddressRow(row)
  };
}

export function setDefaultUserAddress(userId, addressId) {
  const normalizedUserId = normalizeUserId(userId);
  const normalizedAddressId = String(addressId || "").trim();
  const existing = db
    .prepare("SELECT * FROM user_addresses WHERE user_id = ? AND address_id = ? LIMIT 1")
    .get(normalizedUserId, normalizedAddressId);
  if (!existing) {
    return {
      ok: false,
      code: "ADDRESS_NOT_FOUND",
      message: "地址不存在"
    };
  }
  const currentTs = now();
  db.prepare("UPDATE user_addresses SET is_default = 0, updated_at = ? WHERE user_id = ?").run(
    currentTs,
    normalizedUserId
  );
  db.prepare("UPDATE user_addresses SET is_default = 1, updated_at = ? WHERE address_id = ?").run(
    currentTs,
    normalizedAddressId
  );
  const row = db.prepare("SELECT * FROM user_addresses WHERE address_id = ? LIMIT 1").get(normalizedAddressId);
  return {
    ok: true,
    address: normalizeAddressRow(row)
  };
}

export function deleteUserAddress(userId, addressId) {
  const normalizedUserId = normalizeUserId(userId);
  const normalizedAddressId = String(addressId || "").trim();
  const result = db
    .prepare("DELETE FROM user_addresses WHERE user_id = ? AND address_id = ?")
    .run(normalizedUserId, normalizedAddressId);
  return {
    ok: true,
    deleted: Number(result.changes || 0) > 0
  };
}

