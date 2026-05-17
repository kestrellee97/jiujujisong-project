import { estimateEtaMinutes, haversineKm } from "./lbs.js";

const QQ_MAP_KEY = process.env.QQ_MAP_KEY || "";

function fallbackRouteEstimate(warehouse, lat, lng) {
  const distanceKm = haversineKm(lat, lng, warehouse.lat, warehouse.lng);
  return {
    provider: "haversine-fallback",
    distanceKm,
    etaMinutes: estimateEtaMinutes(distanceKm)
  };
}

function buildTencentMatrixUrl(warehouse, lat, lng) {
  const params = new URLSearchParams({
    key: QQ_MAP_KEY,
    mode: "riding",
    from: `${warehouse.lat},${warehouse.lng}`,
    to: `${lat},${lng}`
  });
  return `https://apis.map.qq.com/ws/distance/v1/matrix?${params.toString()}`;
}

export async function getRouteEstimate(warehouse, lat, lng) {
  if (!QQ_MAP_KEY) {
    return fallbackRouteEstimate(warehouse, lat, lng);
  }

  try {
    const url = buildTencentMatrixUrl(warehouse, lat, lng);
    const response = await fetch(url);
    if (!response.ok) {
      return fallbackRouteEstimate(warehouse, lat, lng);
    }

    const payload = await response.json();
    const element = payload?.result?.rows?.[0]?.elements?.[0];
    const distanceM = Number(element?.distance);
    const durationS = Number(element?.duration);
    if (!Number.isFinite(distanceM) || !Number.isFinite(durationS)) {
      return fallbackRouteEstimate(warehouse, lat, lng);
    }

    return {
      provider: "tencent-matrix",
      distanceKm: distanceM / 1000,
      etaMinutes: Math.max(8, Math.ceil(durationS / 60) + 6)
    };
  } catch (_err) {
    return fallbackRouteEstimate(warehouse, lat, lng);
  }
}
