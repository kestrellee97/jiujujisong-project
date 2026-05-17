// V2 重构 M8.6：catalog 域共享 store 单例
// Mirror services/marketing/marketing-store.js — createProductCenterRepository
// 一次性调用，maps + schedulePersist 集中导出。catalog + inventory sub-services 共享。

import { createProductCenterRepository } from "../../repositories/product-center-repository.js";

const {
  spus,
  skuRules,
  inventoryBatchesByWhSku,
  persist: persistProductCenterStores
} = createProductCenterRepository();

let persistTimer = null;

persistProductCenterStores();

export function schedulePersist() {
  if (persistTimer) {
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistProductCenterStores();
  }, 120);
}

process.on("beforeExit", () => {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistProductCenterStores();
});

export { spus, skuRules, inventoryBatchesByWhSku };
