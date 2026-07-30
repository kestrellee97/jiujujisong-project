import { getStateDb } from "../../repositories/state-store.js";

const db = getStateDb();

function now() {
  return Date.now();
}

function ensureCustomerUserSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_main_info (
      openid TEXT PRIMARY KEY,
      unionid TEXT NOT NULL DEFAULT '',
      session_key TEXT NOT NULL DEFAULT '',
      nickname TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      last_login_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      auth_provider TEXT NOT NULL DEFAULT 'wechat_miniprogram'
    );
    CREATE INDEX IF NOT EXISTS idx_user_main_info_updated_at
      ON user_main_info(updated_at DESC);
  `);
}

ensureCustomerUserSchema();

function normalizeUserRow(row = {}) {
  return {
    userId: String(row.openid || ""),
    openid: String(row.openid || ""),
    unionid: String(row.unionid || ""),
    nickName: String(row.nickname || ""),
    avatarUrl: String(row.avatar_url || ""),
    lastLoginAt: Number(row.last_login_at || 0),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

function getWechatConfig() {
  return {
    appid: String(process.env.WECHAT_MINI_APP_ID || process.env.WECHAT_APP_ID || "").trim(),
    secret: String(process.env.WECHAT_MINI_APP_SECRET || process.env.WECHAT_APP_SECRET || "").trim()
  };
}

async function code2Session(code) {
  const normalizedCode = String(code || "").trim();
  const config = getWechatConfig();
  if (!config.appid || !config.secret) {
    return {
      ok: false,
      code: "WECHAT_LOGIN_NOT_CONFIGURED",
      message: "未配置 WECHAT_MINI_APP_ID / WECHAT_MINI_APP_SECRET"
    };
  }
  if (!normalizedCode) {
    return {
      ok: false,
      code: "WECHAT_LOGIN_CODE_MISSING",
      message: "缺少微信登录 code"
    };
  }

  const query = new URLSearchParams({
    appid: config.appid,
    secret: config.secret,
    js_code: normalizedCode,
    grant_type: "authorization_code"
  });
  const response = await fetch(`https://api.weixin.qq.com/sns/jscode2session?${query.toString()}`);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.errcode) {
    return {
      ok: false,
      code: "WECHAT_CODE2SESSION_FAILED",
      message: payload.errmsg || "微信 code2Session 调用失败",
      raw: {
        errcode: payload.errcode,
        errmsg: payload.errmsg
      }
    };
  }
  if (!payload.openid) {
    return {
      ok: false,
      code: "WECHAT_OPENID_MISSING",
      message: "微信登录未返回 openid"
    };
  }
  return {
    ok: true,
    session: {
      openid: String(payload.openid || ""),
      unionid: String(payload.unionid || ""),
      sessionKey: String(payload.session_key || "")
    }
  };
}

function upsertWechatUser({ openid, unionid = "", sessionKey = "", nickName = "", avatarUrl = "" }) {
  const ts = now();
  const existing = db.prepare("SELECT * FROM user_main_info WHERE openid = ? LIMIT 1").get(openid);
  db.prepare(
    `
    INSERT INTO user_main_info (
      openid, unionid, session_key, nickname, avatar_url, last_login_at, created_at, updated_at, auth_provider
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(openid) DO UPDATE SET
      unionid = CASE WHEN excluded.unionid != '' THEN excluded.unionid ELSE user_main_info.unionid END,
      session_key = excluded.session_key,
      nickname = CASE WHEN excluded.nickname != '' THEN excluded.nickname ELSE user_main_info.nickname END,
      avatar_url = CASE WHEN excluded.avatar_url != '' THEN excluded.avatar_url ELSE user_main_info.avatar_url END,
      last_login_at = excluded.last_login_at,
      updated_at = excluded.updated_at,
      auth_provider = excluded.auth_provider
  `
  ).run(
    openid,
    unionid,
    sessionKey,
    String(nickName || "").trim(),
    String(avatarUrl || "").trim(),
    ts,
    existing?.created_at || ts,
    ts,
    "wechat_miniprogram"
  );
  return normalizeUserRow(db.prepare("SELECT * FROM user_main_info WHERE openid = ? LIMIT 1").get(openid));
}

export async function loginWechatMiniProgram({ code, nickName = "", avatarUrl = "" } = {}) {
  const sessionResult = await code2Session(code);
  if (!sessionResult.ok) {
    return sessionResult;
  }
  const session = sessionResult.session;
  const user = upsertWechatUser({
    openid: session.openid,
    unionid: session.unionid,
    sessionKey: session.sessionKey,
    nickName,
    avatarUrl,
  });
  return {
    ok: true,
    user,
    actor: {
      role: "customer",
      operator: user.userId
    }
  };
}

export function getWechatUser(openid = "") {
  const row = db.prepare("SELECT * FROM user_main_info WHERE openid = ? LIMIT 1").get(String(openid || "").trim());
  return row ? normalizeUserRow(row) : null;
}
