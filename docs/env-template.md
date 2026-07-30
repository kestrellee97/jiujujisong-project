# 酒局急送环境变量模板（云托管）

更新时间：2026-05-08

说明：
- 以下分为 `staging`（预发）与 `production`（生产）两套建议值。
- 所有密钥请在云托管环境变量中配置，不要写入仓库。
- `MALL_ENABLE_LEGACY_STATE_FALLBACK=false` 为正式关系型模式开关，预发/生产都建议关闭。
- 仓库内可直接参考：
  - `backend/config/env.staging.example`
  - `backend/config/env.production.example`
  - `backend/config/bootstrap.seed.dev.json`
  - `backend/config/bootstrap.seed.staging.json`
  - `backend/config/bootstrap.seed.production.json`

## staging（预发）模板

```dotenv
NODE_ENV=production
PORT=3100

MALL_DB_PATH=/app/data/mall.db
MALL_ENABLE_LEGACY_STATE_FALLBACK=false
MALL_BOOTSTRAP_SEED_PROFILE=staging

WECHAT_MINI_APP_ID=wxxxxxxxxxxxxxxxxx
WECHAT_MINI_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

WECHAT_OPEN_API_AES_KEY_ID=your_aes_key_id
WECHAT_OPEN_API_AES_KEY=your_44char_base64_aes_key
WECHAT_OPEN_API_RSA_KEY_ID=your_rsa_key_id
WECHAT_OPEN_API_RSA_PUBLIC_KEY_PEM=-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----

WECHAT_CALLBACK_SIGN_SECRET=change_me_strong_secret
WECHAT_REFUND_MODE=MOCK

QQ_MAP_KEY=your_tencent_map_key
QQ_MAP_SK=your_tencent_map_sk_optional

RIDER_MAX_ACTIVE_ORDERS=3
DISPATCH_WAITING_TIMEOUT_MINUTES=3
DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS=60

RISK_REQUIRE_REALNAME=false
RISK_BLOCK_SCORE_THRESHOLD=80
RISK_REVIEW_SCORE_THRESHOLD=60
```

## production（生产）模板

```dotenv
NODE_ENV=production
PORT=3100

MALL_DB_PATH=/app/data/mall.db
MALL_ENABLE_LEGACY_STATE_FALLBACK=false
MALL_BOOTSTRAP_SEED_PROFILE=production

WECHAT_MINI_APP_ID=wxxxxxxxxxxxxxxxxx
WECHAT_MINI_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

WECHAT_OPEN_API_AES_KEY_ID=your_aes_key_id
WECHAT_OPEN_API_AES_KEY=your_44char_base64_aes_key
WECHAT_OPEN_API_RSA_KEY_ID=your_rsa_key_id
WECHAT_OPEN_API_RSA_PUBLIC_KEY_PEM=-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----

WECHAT_CALLBACK_SIGN_SECRET=change_me_strong_secret
WECHAT_REFUND_MODE=V3
WECHATPAY_MCH_ID=your_mchid
WECHATPAY_MCH_SERIAL=your_mch_serial
WECHATPAY_MCH_PRIVATE_KEY_PEM=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----
WECHATPAY_PLATFORM_SERIAL=your_platform_serial
WECHATPAY_PLATFORM_PUBLIC_KEY_PEM=-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----
WECHATPAY_REFUND_NOTIFY_URL=https://api.yourdomain.com/api/payment/wechat/refund/callback/v3

QQ_MAP_KEY=your_tencent_map_key
QQ_MAP_SK=your_tencent_map_sk_optional

RIDER_MAX_ACTIVE_ORDERS=3
DISPATCH_WAITING_TIMEOUT_MINUTES=3
DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS=60

RISK_REQUIRE_REALNAME=true
RISK_BLOCK_SCORE_THRESHOLD=80
RISK_REVIEW_SCORE_THRESHOLD=60

REFUND_RECONCILE_INTERVAL_SECONDS=300
REFUND_ALERT_ERROR_THRESHOLD=1
REFUND_ALERT_WEBHOOK_URL=https://hooks.example.com/notify

OPS_MONITOR_SWEEP_INTERVAL_SECONDS=60
OPS_MONITOR_WINDOW_MINUTES=5
OPS_MONITOR_ERROR_RATE_THRESHOLD=0.10
OPS_MONITOR_FORBIDDEN_THRESHOLD=30
OPS_MONITOR_5XX_THRESHOLD=10
OPS_MONITOR_ALERT_COOLDOWN_MINUTES=10
OPS_ALERT_WEBHOOK_URL=https://hooks.example.com/notify
```

## 最小上线检查

1. 健康检查：`/health` 返回 `"ok": true`
2. 安全检查：`/health` 中 `wechatOpenApiSecurity.ready` 为 `true`
3. 关键链路：匹配仓 -> 下单 -> 支付 -> 取消回补库存 -> 售后
