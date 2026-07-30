import { createHash } from "node:crypto";

const QQ_MAP_KEY = process.env.QQ_MAP_KEY || process.env.TENCENT_MAP_KEY || "";
const QQ_MAP_SK = process.env.QQ_MAP_SK || process.env.TENCENT_MAP_SK || "";
const MUNICIPALITIES = ["北京市", "天津市", "上海市", "重庆市"];

function buildTencentGeocoderUrl(lat, lng) {
  const path = "/ws/geocoder/v1/";
  const payload = {
    key: QQ_MAP_KEY,
    location: `${lat},${lng}`,
    get_poi: "0",
    output: "json"
  };
  if (QQ_MAP_SK) {
    const rawQuery = Object.keys(payload)
      .sort()
      .map((key) => `${key}=${payload[key]}`)
      .join("&");
    payload.sig = createHash("md5").update(`${path}?${rawQuery}${QQ_MAP_SK}`).digest("hex");
  }
  const params = new URLSearchParams(payload);
  return `https://apis.map.qq.com${path}?${params.toString()}`;
}

function normalizeMunicipalityAddress(address = "", component = {}) {
  let output = String(address || "").trim();
  const province = String(component?.province || "").trim();
  const city = String(component?.city || "").trim();
  const district = String(component?.district || "").trim();
  const street = String(component?.street || "").trim();
  const streetNumber = String(component?.street_number || "").trim();
  const municipality = MUNICIPALITIES.includes(province)
    ? province
    : MUNICIPALITIES.includes(city)
      ? city
      : "";
  if (!municipality) {
    return output;
  }
  while (output.startsWith(`${municipality}${municipality}`)) {
    output = `${municipality}${output.slice((municipality + municipality).length)}`;
  }
  if (output) {
    return output;
  }
  const tail = [district, street, streetNumber].filter(Boolean).join("");
  return `${municipality}${tail}`;
}

export async function reverseGeocode(lat, lng) {
  if (!QQ_MAP_KEY) {
    return {
      provider: "fallback",
      formattedAddress: `坐标(${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      addressComponent: null
    };
  }

  try {
    const response = await fetch(buildTencentGeocoderUrl(lat, lng));
    if (!response.ok) {
      return null;
    }

    const payload = await response.json();
    if (Number(payload?.status || 0) !== 0) {
      return null;
    }

    const result = payload?.result;
    if (!result) {
      return null;
    }

    const addressComponent = result.address_component || null;
    return {
      provider: "tencent-geocoder",
      formattedAddress: normalizeMunicipalityAddress(result.address || "", addressComponent),
      addressComponent
    };
  } catch (_err) {
    return null;
  }
}
