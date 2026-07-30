const STORAGE_KEY = "admin_v2_session";

let baseUrl = "http://127.0.0.1:3201";
let accessToken = "";

export function configureApi(url) {
  baseUrl = String(url || baseUrl).replace(/\/+$/, "");
}

export function restoreSession() {
  try {
    const session = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    baseUrl = session.baseUrl || baseUrl;
    accessToken = session.accessToken || "";
    return Boolean(accessToken);
  } catch {
    return false;
  }
}

async function request(path, options = {}) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.code !== 0) {
    throw new Error(payload?.message || `请求失败（${response.status}）`);
  }
  return payload.data;
}

export async function login(username, password) {
  const data = await request("/api/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  accessToken = data.access_token;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ baseUrl, accessToken }));
  return data;
}

export function get(path) {
  return request(path);
}

export function post(path, body) {
  return request(path, { method: "POST", body: JSON.stringify(body) });
}

export function put(path, body) {
  return request(path, { method: "PUT", body: JSON.stringify(body) });
}

export function uploadImage(file) {
  const body = new FormData();
  body.append("file", file);
  return request("/api/admin/uploads/image", { method: "POST", body });
}
