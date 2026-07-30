// post-v2 #5：riders 池仓储层
// 之前硬编码 fixture 在 services/dispatch/capacity.service.js 顶部；本文件接管：
//   - 启动时从 SQL 加载（schema migration 20260517_004_post_v2_riders）
//   - 表为空时灌入默认 3 个骑手（dev/test 一致）
//   - 暴露可变 `riders` 数组（保留与 capacity.service.js 原 shape 兼容）
//   - 暴露 upsertRider / reloadRiders 给 admin 操作 + 单测使用
//
// rider row shape: { riderId, riderName, phone, status, warehouseId, zone, maxInFlight,
//                    createdAt, updatedAt }
// 兼容字段：active（status === 'active'）—— capacity.service 内部仍用 active boolean

import { getStateDb } from "./state-store.js";
import { RIDER_MAX_ACTIVE_ORDERS } from "../config/constants.js";

const ENABLE_DEFAULT_RIDER_SEED = String(process.env.MALL_ENABLE_DEFAULT_RIDER_SEED ?? "true")
  .trim()
  .toLowerCase() !== "false";

const DEFAULT_RIDERS = [
  { riderId: "rider_001", riderName: "张三", phone: "13800000001" },
  { riderId: "rider_002", riderName: "李四", phone: "13800000002" },
  { riderId: "rider_003", riderName: "王五", phone: "13800000003" }
];

function rowToRider(row) {
  if (!row) return null;
  const status = String(row.status || "active").toLowerCase();
  return {
    riderId: String(row.rider_id || ""),
    riderName: String(row.rider_name || ""),
    phone: String(row.phone || ""),
    status,
    active: status === "active",
    warehouseId: String(row.warehouse_id || ""),
    zone: String(row.zone || ""),
    maxInFlight: Number(row.max_in_flight || RIDER_MAX_ACTIVE_ORDERS),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

function loadRidersFromDb(db) {
  const rows = db.prepare("SELECT * FROM riders ORDER BY rider_id ASC").all();
  return rows.map(rowToRider).filter(Boolean);
}

function seedDefaultRidersIfEmpty(db) {
  const count = Number(
    db.prepare("SELECT COUNT(*) AS count FROM riders").get()?.count || 0
  );
  if (count > 0) return;
  const now = Date.now();
  const insert = db.prepare(`
    INSERT INTO riders (rider_id, rider_name, phone, status, warehouse_id, zone, max_in_flight, created_at, updated_at)
    VALUES (?, ?, ?, 'active', '', '', ?, ?, ?)
  `);
  for (const r of DEFAULT_RIDERS) {
    insert.run(r.riderId, r.riderName, r.phone, RIDER_MAX_ACTIVE_ORDERS, now, now);
  }
}

const db = getStateDb();
if (ENABLE_DEFAULT_RIDER_SEED) {
  seedDefaultRidersIfEmpty(db);
}

// 可变数组导出（与原 fixture shape 一致）；reload 后内容会被原位刷新但引用不变。
export const riders = loadRidersFromDb(db);

export function reloadRiders() {
  const fresh = loadRidersFromDb(db);
  riders.length = 0;
  for (const r of fresh) riders.push(r);
  return riders;
}

export function findRider(riderId = "") {
  const id = String(riderId || "").trim();
  if (!id) return null;
  return riders.find((r) => r.riderId === id) || null;
}

export function upsertRider(payload = {}) {
  const riderId = String(payload.riderId || "").trim();
  if (!riderId) {
    return { ok: false, code: "INVALID_RIDER_ID", message: "缺少 riderId" };
  }
  const existing = findRider(riderId);
  const now = Date.now();
  const next = {
    riderId,
    riderName: String(payload.riderName ?? existing?.riderName ?? riderId),
    phone: String(payload.phone ?? existing?.phone ?? ""),
    status: String(payload.status ?? existing?.status ?? "active").toLowerCase(),
    warehouseId: String(payload.warehouseId ?? existing?.warehouseId ?? ""),
    zone: String(payload.zone ?? existing?.zone ?? ""),
    maxInFlight: Number.isFinite(Number(payload.maxInFlight))
      ? Math.max(1, Number(payload.maxInFlight))
      : (existing?.maxInFlight ?? RIDER_MAX_ACTIVE_ORDERS),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  };
  db.prepare(`
    INSERT INTO riders (rider_id, rider_name, phone, status, warehouse_id, zone, max_in_flight, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(rider_id) DO UPDATE SET
      rider_name = excluded.rider_name,
      phone = excluded.phone,
      status = excluded.status,
      warehouse_id = excluded.warehouse_id,
      zone = excluded.zone,
      max_in_flight = excluded.max_in_flight,
      updated_at = excluded.updated_at
  `).run(
    next.riderId, next.riderName, next.phone, next.status,
    next.warehouseId, next.zone, next.maxInFlight,
    next.createdAt, next.updatedAt
  );
  reloadRiders();
  return { ok: true, rider: findRider(riderId) };
}
