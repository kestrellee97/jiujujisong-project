import { setActorContext, uploadCustomerAvatar, wechatLogin } from "./api";

const STORAGE_KEY = "jjjs_user_session_v1";
const SESSION_VERSION = 2;

function logAuthStep(name, phase, payload) {
  try {
    console.log(`[JJJS AUTH] ${name} ${phase}`, payload);
  } catch (_err) {
    // ignore console failures
  }
}

export function getStoredUserSession() {
  try {
    const stored = wx.getStorageSync(STORAGE_KEY);
    if (!stored || typeof stored !== "object") {
      return null;
    }
    if (stored.authVersion !== SESSION_VERSION) {
      return null;
    }
    if (stored.authorized && !stored.openid && !stored.userId) {
      return null;
    }
    return stored;
  } catch (_err) {
    return null;
  }
}

function getRawStoredUserSession() {
  try {
    const stored = wx.getStorageSync(STORAGE_KEY);
    return stored && typeof stored === "object" ? stored : {};
  } catch (_err) {
    return {};
  }
}

export function syncCustomerActorFromSession() {
  const session = getStoredUserSession();
  if (session?.userId || session?.openid) {
    setActorContext({
      role: "customer",
      operator: session.userId || session.openid
    });
  }
  return session;
}

export function saveUserSession(session) {
  const nextSession = {
    ...(getStoredUserSession() || {}),
    ...(session || {})
  };
  try {
    wx.setStorageSync(STORAGE_KEY, nextSession);
  } catch (_err) {
    // ignore storage failures
  }
  return nextSession;
}

export async function authorizeUserSession(profile = {}) {
  logAuthStep("authorizeUserSession", "start", {});
  const storedProfile = {
    ...getRawStoredUserSession(),
    ...(profile || {})
  };
  const loginRes = await new Promise((resolve) => {
    logAuthStep("wx.login", "request", {});
    wx.login({
      success: (res) => {
        logAuthStep("wx.login", "success", res);
        resolve(res);
      },
      fail: (err) => {
        logAuthStep("wx.login", "fail", err);
        resolve({});
      }
    });
  });
  if (!loginRes.code) {
    throw new Error("微信登录失败，请稍后重试");
  }

  let avatarUrl = String(storedProfile.avatarUrl || "").trim();
  const shouldUploadAvatar =
    avatarUrl &&
    !/^https?:\/\//i.test(avatarUrl) &&
    !avatarUrl.startsWith("/uploads/") &&
    typeof wx.uploadFile === "function";
  if (shouldUploadAvatar) {
    try {
      const uploadRes = await uploadCustomerAvatar(avatarUrl);
      avatarUrl = uploadRes?.url || uploadRes?.relativeUrl || avatarUrl;
      updateUserProfile({
        nickName: storedProfile.nickName || "",
        avatarUrl
      });
      logAuthStep("uploadCustomerAvatar", "success", uploadRes);
    } catch (err) {
      logAuthStep("uploadCustomerAvatar", "fail", err);
    }
  }

  const loginSession = await wechatLogin({
    code: loginRes.code,
    nickName: storedProfile.nickName || "",
    avatarUrl
  });
  const user = loginSession?.user || {};
  const actor = loginSession?.actor || {};
  if (!user.openid && !user.userId && !actor.operator) {
    throw new Error("微信登录未返回 openid");
  }
  setActorContext({
    role: actor.role || "customer",
    operator: actor.operator || user.userId || user.openid
  });

  const location = await new Promise((resolve, reject) => {
    logAuthStep("wx.getLocation", "request", { type: "gcj02" });
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        logAuthStep("wx.getLocation", "success", res);
        resolve(res);
      },
      fail: (err) => {
        logAuthStep("wx.getLocation", "fail", err);
        reject(err);
      }
    });
  });

  const session = saveUserSession({
    authorized: true,
    authVersion: SESSION_VERSION,
    userId: user.userId || actor.operator || user.openid || "",
    openid: user.openid || actor.operator || "",
    unionid: user.unionid || "",
    loginCode: loginRes.code || "",
    nickName: user.nickName || storedProfile.nickName || "",
    avatarUrl: user.avatarUrl || avatarUrl || "/assets/rabbit-mascot.png",
    locationAuthorized: true,
    latitude: location.latitude,
    longitude: location.longitude,
    addressText: ""
  });
  logAuthStep("authorizeUserSession", "success", session);
  return session;
}

export function updateUserProfile(profile = {}) {
  logAuthStep("updateUserProfile", "request", profile);
  const rawSession = getRawStoredUserSession() || {};
  const hasIdentity = Boolean(rawSession.openid || rawSession.userId);
  const session = saveUserSession({
    ...rawSession,
    authorized: hasIdentity ? rawSession.authorized : false,
    loginCode: hasIdentity ? rawSession.loginCode || "" : "",
    nickName: String(profile.nickName || "").trim(),
    avatarUrl: profile.avatarUrl || ""
  });
  logAuthStep("updateUserProfile", "success", session);
  return session;
}
