import { estimateDeliveryFee } from "../../utils/lbs.js";
import {
  calcAdjustedEta,
  getWarehouseCapacityStatus,
  selectWarehouseByRules
} from "../dispatch/capacity.service.js";

function buildNoMatchingStoreResult() {
  return {
    serviceable: false,
    code: "NO_MATCHING_STORE",
    message: "该地址超出配送范围"
  };
}

export async function buildDispatchDecision(lat, lng) {
  const selection = await selectWarehouseByRules(lat, lng);
  const best = selection.best;
  if (!best) {
    return buildNoMatchingStoreResult();
  }

  const { warehouse, route } = best;
  const capacity = getWarehouseCapacityStatus(warehouse.id);
  const adjustedEtaMinutes = calcAdjustedEta(route.etaMinutes, capacity.etaMultiplier);
  return {
    serviceable: true,
    warehouse: {
      id: warehouse.id,
      name: warehouse.name,
      city: warehouse.city,
      businessHours: warehouse.businessHours,
      distanceKm: Number(route.distanceKm.toFixed(2)),
      etaMinutes: adjustedEtaMinutes,
      baseEtaMinutes: route.etaMinutes,
      deliveryFee: estimateDeliveryFee(route.distanceKm),
      routeProvider: route.provider,
      serviceCheck: "polygon",
      capacity
    }
  };
}
