// V2 重构 M6.1：marketing 域共享 store 单例
// Mirror services/order/order-store.js 体例 —— marketing-repository 一次性
// 调用，maps + persist 集中导出。4 个 sub-service 按需 import 切片。

import { createMarketingRepository } from "../../repositories/marketing-repository.js";

const {
  fullReductionRules,
  abExperiments,
  abAssignments,
  abExperimentStats,
  abExposureEventIndex,
  abConversionEventIndex,
  channelStats,
  channelEventIndex,
  newUserGiftConfigMap,
  newUserGiftClaims,
  persist: persistMarketingStores
} = createMarketingRepository();

let persistTimer = null;
persistMarketingStores();

export function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistMarketingStores();
  }, 120);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistMarketingStores();
});

export {
  fullReductionRules,
  abExperiments,
  abAssignments,
  abExperimentStats,
  abExposureEventIndex,
  abConversionEventIndex,
  channelStats,
  channelEventIndex,
  newUserGiftConfigMap,
  newUserGiftClaims
};
