import { haversineKm } from "./lbs.js";

export function isPointInPolygon(pointLat, pointLng, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) {
    return false;
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [latI, lngI] = polygon[i];
    const [latJ, lngJ] = polygon[j];
    const lngDelta = lngJ - lngI || Number.EPSILON;

    const intersects =
      lngI > pointLng !== lngJ > pointLng &&
      pointLat < ((latJ - latI) * (pointLng - lngI)) / lngDelta + latI;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

export function isWithinServiceArea(warehouse, userLat, userLng) {
  if (warehouse.serviceAreaPolygon?.length >= 3) {
    return isPointInPolygon(userLat, userLng, warehouse.serviceAreaPolygon);
  }
  const distanceKm = haversineKm(userLat, userLng, warehouse.lat, warehouse.lng);
  return distanceKm <= warehouse.serviceRadiusKm;
}
