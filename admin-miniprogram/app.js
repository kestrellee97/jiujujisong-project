import { ensureCloudContainerReady } from "./utils/runtime";

App({
  async onLaunch() {
    await ensureCloudContainerReady();
  }
});
