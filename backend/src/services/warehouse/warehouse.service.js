// V2 重构 M4.1：warehouse 域抽出
// 高层 warehouse 决策入口聚合在本文件。当前只承载 buildDispatchDecision —— 给定 lat/lng，
// 决定是否可配送 + 选最优仓 + 计算 ETA/距离/配送费。
//
// 与 services/dispatch/capacity.service.js 的边界：
//   capacity.service 提供原子工具（selectWarehouseByRules / getWarehouseCapacityStatus /
//   calcAdjustedEta / rider 池等）。warehouse.service 走 import 组合调用 capacity 的工具
//   形成可对外暴露的决策结果。**warehouse → dispatch capacity 是同向 service-to-service
//   依赖**，不构成反层。
//
// 调用方（M4.1 commit 时）：
//   - server.js 中 /api/dispatch/match / /api/shop/home / /api/address/check 3 个 handler
//     直接调本函数（后两条 handler 在 M4.3+M4.4 commit 中实迁到 routes/{shop,address}.routes.js）

import { MAX_DELIVERY_DISTANCE_KM } from "../../config/constants.js";
import { estimateDeliveryFee } from "../../utils/lbs.js";
import {
  calcAdjustedEta,
  getWarehouseCapacityStatus,
  selectWarehouseByRules
} from "../dispatch/capacity.service.js";

export async function buildDispatchDecision(lat, lng) {
  const selection = await selectWarehouseByRules(lat, lng);
  const best = selection.best;
  if (!best) {
    if (selection.rawCandidates.length > 0 && selection.withinDistanceCandidates.length === 0) {
      return {
        serviceable: false,
        code: "OUT_OF_MAX_DISTANCE",
        message: `可选仓配送距离超过 ${MAX_DELIVERY_DISTANCE_KM}km，暂不支持配送`
      };
    }
    return {
      serviceable: false,
      code: "OUT_OF_ZONE",
      message: "当前位置暂无可配送前置仓"
    };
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
