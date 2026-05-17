const EARTH_RADIUS_KM = 6371;

function toRadians(value) {
  return (value * Math.PI) / 180;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function estimateEtaMinutes(distanceKm) {
  const basePickPack = 8;
  const ridingMinutes = Math.ceil((distanceKm / 18) * 60);
  return basePickPack + ridingMinutes;
}

export function estimateDeliveryFee(distanceKm) {
  const startFee = 6;
  if (distanceKm <= 2) {
    return startFee;
  }
  return startFee + Math.ceil((distanceKm - 2) * 2);
}

// V2 重构 M2 Round A：从 server.js 抽出
export function parseLatLng(body) {
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  const valid = Number.isFinite(lat) && Number.isFinite(lng);
  return valid ? { lat, lng } : null;
}
