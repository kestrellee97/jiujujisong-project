export const USE_MOCK_API = false;
export const TRANSPORT_MODE = "https";
export const BASE_URL = "http://127.0.0.1:3201";
// export const BASE_URL = "https://developers.cloudflare.com/cloudflare-one/connections/connect-apps";
export const TENCENT_MAP_KEY = "I6PBZ-EUD6W-SSQRQ-3CKXV-UVTKK-Z7F2A";
export const TENCENT_MAP_SK = "q4GETHWtXfucxDgj7lWYsmKIYbf5wgVV";

export const CLOUD_CONTAINER_CONFIG = {
  enabled: false,
  env: "prod-d9g4vg1dibd0fc49f",
  service: "express-i1pf",
  preferFallbackHttp: true
};

let cloudInited = false;

export async function ensureCloudContainerReady() {
  if (!CLOUD_CONTAINER_CONFIG.enabled || TRANSPORT_MODE !== "cloudContainer") {
    return { enabled: false, initialized: false };
  }
  if (cloudInited) {
    return { enabled: true, initialized: true, cached: true };
  }
  if (!wx || !wx.cloud || typeof wx.cloud.init !== "function") {
    return {
      enabled: true,
      initialized: false,
      code: "WX_CLOUD_UNAVAILABLE",
      message: "当前环境不支持 wx.cloud"
    };
  }
  try {
    wx.cloud.init({
      env: CLOUD_CONTAINER_CONFIG.env,
      traceUser: true
    });
    cloudInited = true;
    return { enabled: true, initialized: true };
  } catch (err) {
    return {
      enabled: true,
      initialized: false,
      code: "WX_CLOUD_INIT_FAILED",
      message: err?.errMsg || err?.message || "wx.cloud.init 失败"
    };
  }
}
