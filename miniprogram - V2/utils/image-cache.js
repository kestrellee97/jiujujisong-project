import { BASE_URL } from "./runtime";

const imageCache = {};

function getBaseUrl() {
  return String(BASE_URL || "").trim().replace(/\/$/, "");
}

function resolveAssetUrl(url = "") {
  const text = String(url || "").replace(/\\/g, "/");
  if (text.startsWith("/uploads/")) {
    return `${getBaseUrl()}${text}`;
  }
  if (text.startsWith("uploads/")) {
    return `${getBaseUrl()}/${text}`;
  }
  const absoluteUploadMatch = text.match(/^https?:\/\/[^/]+(\/uploads\/.*)$/i);
  if (absoluteUploadMatch) {
    return `${getBaseUrl()}${absoluteUploadMatch[1]}`;
  }
  return text;
}

function isNgrokFreeUrl(url = "") {
  const text = resolveAssetUrl(url);
  return /^https?:\/\/[^/]*\.ngrok-free\.(app|dev)(\/|$)/i.test(text);
}

function shouldCacheWithHeader(url = "") {
  const text = resolveAssetUrl(url);
  if (!text) return false;
  if (!text.includes("/uploads/")) return false;
  return isNgrokFreeUrl(text) || /^http:\/\/(127\.0\.0\.1|localhost|192\.168\.|10\.|172\.(1[6-9]|2\d|3[0-1])\.)/i.test(text);
}

export function cacheImageUrl(url = "") {
  const text = resolveAssetUrl(url);
  if (!shouldCacheWithHeader(text)) {
    return Promise.resolve(text);
  }
  if (imageCache[text]) {
    return Promise.resolve(imageCache[text]);
  }
  return new Promise((resolve) => {
    wx.downloadFile({
      url: text,
      header: {
        "ngrok-skip-browser-warning": "true"
      },
      success: (res) => {
        if (Number(res.statusCode) >= 200 && Number(res.statusCode) < 300 && res.tempFilePath) {
          imageCache[text] = res.tempFilePath;
          resolve(res.tempFilePath);
          return;
        }
        resolve(text);
      },
      fail: () => resolve(text)
    });
  });
}

export async function cacheImageList(urls = []) {
  return Promise.all((Array.isArray(urls) ? urls : []).map((url) => cacheImageUrl(url)));
}

export function isDevTunnelAssetUrl(url = "") {
  return shouldCacheWithHeader(url) || (isNgrokFreeUrl(BASE_URL) && String(url || "").includes("/uploads/"));
}
