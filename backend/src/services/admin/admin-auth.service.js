import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();
const SESSION_TTL_MS = Math.max(3600, Number(process.env.ADMIN_SESSION_TTL_SECONDS || 7 * 24 * 3600)) * 1000;

function now() {
  return Date.now();
}

function hashPassword(password = "", salt = "") {
  return createHash("sha256")
    .update(`${salt}:${String(password || "")}`)
    .digest("hex");
}

function publicAccount(row, warehouseIds = []) {
  if (!row) return null;
  return {
    accountId: String(row.id || row.account_id || ""),
    username: String(row.username || ""),
    role: String(row.role || "").toLowerCase(),
    displayName: String(row.display_name || ""),
    status: String(row.status || "ACTIVE").toUpperCase(),
    warehouseIds,
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

function getWarehouseIds(accountId = "") {
  return db
    .prepare(
      `
      SELECT store_main_info_id
      FROM admin_account_store
      WHERE admin_account_id = ?
      ORDER BY store_main_info_id ASC
    `
    )
    .all(String(accountId || ""))
    .map((row) => String(row.store_main_info_id || ""))
    .filter(Boolean);
}

function ensureDefaultAdmin() {
  const count = Number(db.prepare("SELECT COUNT(*) AS count FROM admin_account").get()?.count || 0);
  if (count > 0) return;
  const username = String(process.env.ADMIN_DEFAULT_USERNAME || "admin").trim();
  const password = String(process.env.ADMIN_DEFAULT_PASSWORD || "admin123456");
  createAccount({
    username,
    password,
    role: "admin",
    displayName: "系统管理员",
    warehouseIds: []
  });
}

export function createAccount({
  username = "",
  password = "",
  role = "merchant",
  displayName = "",
  warehouseIds = [],
  status = "ACTIVE"
} = {}) {
  const normalizedUsername = String(username || "").trim();
  const normalizedPassword = String(password || "");
  const normalizedRole = String(role || "merchant").trim().toLowerCase();
  if (!normalizedUsername || normalizedPassword.length < 6) {
    return { ok: false, code: "INVALID_ACCOUNT", message: "账号不能为空，密码至少 6 位" };
  }
  if (!["admin", "merchant"].includes(normalizedRole)) {
    return { ok: false, code: "INVALID_ACCOUNT_ROLE", message: "角色仅支持 admin / merchant" };
  }
  const existing = db
    .prepare("SELECT id FROM admin_account WHERE username = ?")
    .get(normalizedUsername);
  if (existing?.id) {
    return { ok: false, code: "ACCOUNT_EXISTS", message: "账号已存在" };
  }
  const accountId = randomUUID();
  const salt = randomBytes(12).toString("hex");
  const currentTs = now();
  db.prepare(
    `
    INSERT INTO admin_account (
      id, username, password_hash, salt, role, display_name, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    accountId,
    normalizedUsername,
    hashPassword(normalizedPassword, salt),
    salt,
    normalizedRole,
    String(displayName || normalizedUsername).trim(),
    String(status || "ACTIVE").trim().toUpperCase() === "DISABLED" ? "DISABLED" : "ACTIVE",
    currentTs,
    currentTs
  );
  setAccountWarehouses(accountId, warehouseIds);
  return { ok: true, account: getAccountById(accountId) };
}

export function upsertAccount(payload = {}) {
  const accountId = String(payload.accountId || "").trim();
  if (!accountId) {
    return createAccount(payload);
  }
  const existing = db.prepare("SELECT * FROM admin_account WHERE id = ?").get(accountId);
  if (!existing) {
    return { ok: false, code: "ACCOUNT_NOT_FOUND", message: "账号不存在" };
  }
  const role = String(payload.role ?? existing.role).trim().toLowerCase();
  if (!["admin", "merchant"].includes(role)) {
    return { ok: false, code: "INVALID_ACCOUNT_ROLE", message: "角色仅支持 admin / merchant" };
  }
  const status = String(payload.status ?? existing.status).trim().toUpperCase() === "DISABLED" ? "DISABLED" : "ACTIVE";
  const password = String(payload.password || "");
  const salt = password ? randomBytes(12).toString("hex") : existing.salt;
  const passwordHash = password ? hashPassword(password, salt) : existing.password_hash;
  db.prepare(
    `
    UPDATE admin_account
    SET password_hash = ?, salt = ?, role = ?, display_name = ?, status = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    passwordHash,
    salt,
    role,
    String(payload.displayName ?? existing.display_name ?? existing.username).trim(),
    status,
    now(),
    accountId
  );
  if (Array.isArray(payload.warehouseIds)) {
    setAccountWarehouses(accountId, payload.warehouseIds);
  }
  return { ok: true, account: getAccountById(accountId) };
}

export function deleteAccount(accountId = "") {
  const normalizedAccountId = String(accountId || "").trim();
  if (!normalizedAccountId) {
    return { ok: false, code: "INVALID_ACCOUNT", message: "accountId 不能为空" };
  }
  const existing = db.prepare("SELECT * FROM admin_account WHERE id = ?").get(normalizedAccountId);
  if (!existing) {
    return { ok: false, code: "ACCOUNT_NOT_FOUND", message: "账号不存在" };
  }
  if (String(existing.role || "").toLowerCase() === "admin") {
    const adminCount = Number(
      db
        .prepare("SELECT COUNT(*) AS count FROM admin_account WHERE role = 'admin' AND status = 'ACTIVE'")
        .get()?.count || 0
    );
    if (adminCount <= 1) {
      return { ok: false, code: "LAST_ADMIN_ACCOUNT", message: "不能删除最后一个管理员账号" };
    }
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM admin_session WHERE admin_account_id = ?").run(normalizedAccountId);
    db.prepare("DELETE FROM admin_account_store WHERE admin_account_id = ?").run(normalizedAccountId);
    const result = db.prepare("DELETE FROM admin_account WHERE id = ?").run(normalizedAccountId);
    db.exec("COMMIT");
    return { ok: true, deleted: Number(result.changes || 0) > 0 };
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_rollbackErr) {
      // ignore rollback failure
    }
    throw err;
  }
}

export function setAccountWarehouses(accountId = "", warehouseIds = []) {
  const normalizedAccountId = String(accountId || "").trim();
  const uniqueIds = Array.from(new Set((warehouseIds || []).map((item) => String(item || "").trim()).filter(Boolean)));
  const currentTs = now();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM admin_account_store WHERE admin_account_id = ?").run(normalizedAccountId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO admin_account_store (id, admin_account_id, store_main_info_id, created_at) VALUES (?, ?, ?, ?)"
    );
    uniqueIds.forEach((warehouseId) => insert.run(randomUUID(), normalizedAccountId, warehouseId, currentTs));
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_rollbackErr) {
      // ignore rollback failure
    }
    throw err;
  }
}

export function getAccountById(accountId = "") {
  const row = db.prepare("SELECT * FROM admin_account WHERE id = ?").get(String(accountId || ""));
  return publicAccount(row, row ? getWarehouseIds(row.id) : []);
}

export function listAccounts() {
  return db
    .prepare("SELECT * FROM admin_account ORDER BY created_at DESC")
    .all()
    .map((row) => publicAccount(row, getWarehouseIds(row.id)));
}

export function loginAdminAccount({ username = "", password = "" } = {}) {
  ensureDefaultAdmin();
  const row = db.prepare("SELECT * FROM admin_account WHERE username = ?").get(String(username || "").trim());
  if (!row || String(row.status || "").toUpperCase() !== "ACTIVE") {
    return { ok: false, code: "INVALID_LOGIN", message: "账号或密码错误" };
  }
  const passwordHash = hashPassword(password, row.salt);
  if (passwordHash !== row.password_hash) {
    return { ok: false, code: "INVALID_LOGIN", message: "账号或密码错误" };
  }
  const token = randomBytes(24).toString("hex");
  const currentTs = now();
  const expiresAt = currentTs + SESSION_TTL_MS;
  db.prepare(
    "INSERT INTO admin_session (token, admin_account_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(token, row.id, row.role, expiresAt, currentTs);
  return {
    ok: true,
    token,
    expiresAt,
    account: publicAccount(row, getWarehouseIds(row.id))
  };
}

export function resolveAdminSession(token = "") {
  const normalizedToken = String(token || "").trim();
  if (!normalizedToken) return null;
  const session = db.prepare("SELECT * FROM admin_session WHERE token = ?").get(normalizedToken);
  if (!session || Number(session.expires_at || 0) <= now()) {
    return null;
  }
  const account = getAccountById(session.admin_account_id);
  if (!account || account.status !== "ACTIVE") {
    return null;
  }
  return {
    token: normalizedToken,
    expiresAt: Number(session.expires_at || 0),
    account,
    actor: {
      role: account.role,
      operator: account.username,
      accountId: account.accountId,
      warehouseIds: account.warehouseIds
    }
  };
}

export function requireAdminRole(req, allowedRoles = []) {
  const token = String(req.headers["x-admin-token"] || "");
  const session = resolveAdminSession(token);
  if (!session) {
    return { ok: false, statusCode: 401, body: { code: "ADMIN_UNAUTHENTICATED", message: "请先登录后台账号" } };
  }
  const allowed = new Set((allowedRoles || []).map((item) => String(item).toLowerCase()));
  if (allowed.size > 0 && !allowed.has(session.account.role)) {
    return { ok: false, statusCode: 403, body: { code: "FORBIDDEN", message: "当前账号无权限" } };
  }
  req.adminSession = session;
  req.actor = session.actor;
  return { ok: true, session };
}

export function canAccessWarehouse(session, warehouseId = "") {
  if (!session?.account) return false;
  if (session.account.role === "admin") return true;
  return session.account.warehouseIds.includes(String(warehouseId || "").trim());
}
