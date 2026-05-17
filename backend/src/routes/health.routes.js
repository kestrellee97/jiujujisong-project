// V2 重构 M2 Round B：实迁 health 域路由（1 条）
// 来源：原 server.js 3118-3151

import { Router } from "express";
import { analyzeWechatOpenApiSecurityStatus } from "../utils/wechat-open-api-security.js";
import { getStateStoreMeta } from "../utils/storage-meta.js";
import { getRiskPolicyConfig } from "../services/risk/risk-control.service.js";
import { getNewUserGiftConfig } from "../services/marketing/new-user-gift.service.js";
import { getWechatRefundMode } from "../services/payment/payment.service.js";
import {
  RIDER_MAX_ACTIVE_ORDERS,
  DISPATCH_WAITING_TIMEOUT_MINUTES,
  DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
} from "../config/constants.js";

const router = Router();

router.get("/health", (_req, res) => {
  const openApiSecurity = analyzeWechatOpenApiSecurityStatus();
  res.json({
    ok: true,
    service: "wechat-liquor-backend",
    realtime: { wsPath: "/ws" },
    storage: getStateStoreMeta(),
    dispatch: {
      riderMaxActiveOrders: RIDER_MAX_ACTIVE_ORDERS,
      waitingTimeoutMinutes: DISPATCH_WAITING_TIMEOUT_MINUTES,
      autoReassignIntervalSeconds: DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS
    },
    risk: {
      config: getRiskPolicyConfig()
    },
    marketing: {
      newUserGift: getNewUserGiftConfig()
    },
    refund: {
      mode: getWechatRefundMode()
    },
    wechatOpenApiSecurity: {
      ready: Boolean(openApiSecurity.ready),
      checks: {
        aesKeyIdConfigured: Boolean(openApiSecurity?.aes256?.keyIdConfigured),
        aesKeyConfigured: Boolean(openApiSecurity?.aes256?.configured),
        aesLengthOk: Boolean(openApiSecurity?.aes256?.lengthOk),
        rsaKeyIdConfigured: Boolean(openApiSecurity?.rsaPublicKey?.keyIdConfigured),
        rsaPemValid: Boolean(openApiSecurity?.rsaPublicKey?.pemValid),
        rsaPemSource: String(openApiSecurity?.rsaPublicKey?.providedBy || "unknown")
      }
    }
  });
});

export default router;
