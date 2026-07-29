import { ensureCloudContainerReady } from "./utils/runtime";
import { syncCustomerActorFromSession } from "./utils/user-session";

App({
  globalData: {
    userSession: null
  },

  async onLaunch() {
    await ensureCloudContainerReady();
    this.globalData.userSession = syncCustomerActorFromSession();
  }
});
