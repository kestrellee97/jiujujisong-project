const QQ_MAP_KEY = process.env.QQ_MAP_KEY || "";

function buildTencentGeocoderUrl(lat, lng) {
  const params = new URLSearchParams({
    key: QQ_MAP_KEY,
    location: `${lat},${lng}`,
    get_poi: "0"
  });
  return `https://apis.map.qq.com/ws/geocoder/v1/?${params.toString()}`;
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
    const result = payload?.result;
    if (!result) {
      return null;
    }

    return {
      provider: "tencent-geocoder",
      formattedAddress: result.address || "",
      addressComponent: result.address_component || null
    };
  } catch (_err) {
    return null;
  }
}
