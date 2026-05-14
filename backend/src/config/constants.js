// V2 重构 M1 Round 1：业务常量集中
// 原值来自 server.js 191-323 行，**值与计算逻辑保持一致**，未优化、未合并、未改默认。
// 有状态对象（riders / wsClients / orderStateMachineConfig 等）不在本文件，等对应领域迁移时处理。

// ───────── 配送 ─────────
export const MAX_DELIVERY_DISTANCE_KM = 10;

// ───────── 会员 ─────────
export const MEMBER_POINTS_PER_CNY = Math.max(0, Number(process.env.MEMBER_POINTS_PER_CNY || 1));

// ───────── 延迟补偿 ─────────
export const DELIVERY_DELAY_COMPENSATION_COUPON_CODE = String(
  process.env.DELIVERY_DELAY_COMPENSATION_COUPON_CODE || "DELAY8"
)
  .trim()
  .toUpperCase();

export const DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES = Math.max(
  0,
  Number(process.env.DELIVERY_DELAY_COMPENSATION_THRESHOLD_MINUTES || 20)
);

// ───────── 仓库拥堵阈值 ─────────
export const WAREHOUSE_BUSY_ORDER_THRESHOLD = Math.max(
  5,
  Number(process.env.WAREHOUSE_BUSY_ORDER_THRESHOLD || 20)
);

export const WAREHOUSE_SATURATED_ORDER_THRESHOLD = Math.max(
  WAREHOUSE_BUSY_ORDER_THRESHOLD + 1,
  Number(process.env.WAREHOUSE_SATURATED_ORDER_THRESHOLD || 35)
);

// ───────── 地址封禁关键词 ─────────
export const ADDRESS_BLOCKED_KEYWORDS = String(
  process.env.ADDRESS_BLOCKED_KEYWORDS || "学校,中学,小学,幼儿园"
)
  .split(",")
  .map((item) => String(item || "").trim())
  .filter(Boolean);

// ───────── 库存扣减策略 ─────────
export const STOCK_DEDUCT_POLICY = ["CREATE", "PAY"].includes(
  String(process.env.ORDER_STOCK_DEDUCT_POLICY || "CREATE").toUpperCase()
)
  ? String(process.env.ORDER_STOCK_DEDUCT_POLICY || "CREATE").toUpperCase()
  : "CREATE";

// ───────── 骑手 / 调度 ─────────
export const RIDER_MAX_ACTIVE_ORDERS = Math.max(
  1,
  Number(process.env.RIDER_MAX_ACTIVE_ORDERS || 3)
);

export const DISPATCH_WAITING_TIMEOUT_MINUTES = Math.max(
  1,
  Number(process.env.DISPATCH_WAITING_TIMEOUT_MINUTES || 3)
);

export const DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS = Math.max(
  30,
  Number(process.env.DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS || 60)
);

// ───────── 售后 SLA ─────────
export const AFTERSALE_REVIEW_SLA_HOURS = Math.max(
  1,
  Number(process.env.AFTERSALE_REVIEW_SLA_HOURS || 24)
);

export const AFTERSALE_PROCESS_SLA_HOURS = Math.max(
  1,
  Number(process.env.AFTERSALE_PROCESS_SLA_HOURS || 48)
);

export const AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES = Math.max(
  10,
  Number(process.env.AFTERSALE_SLA_ALERT_COOLDOWN_MINUTES || 240)
);

// ───────── 运营监控阈值 ─────────
export const OPS_MONITOR_WINDOW_MINUTES = Math.max(
  1,
  Number(process.env.OPS_MONITOR_WINDOW_MINUTES || 5)
);

export const OPS_MONITOR_ERROR_RATE_THRESHOLD = Math.max(
  0.01,
  Number(process.env.OPS_MONITOR_ERROR_RATE_THRESHOLD || 0.1)
);

export const OPS_MONITOR_FORBIDDEN_THRESHOLD = Math.max(
  1,
  Number(process.env.OPS_MONITOR_FORBIDDEN_THRESHOLD || 30)
);

export const OPS_MONITOR_5XX_THRESHOLD = Math.max(
  1,
  Number(process.env.OPS_MONITOR_5XX_THRESHOLD || 10)
);

export const OPS_MONITOR_ALERT_COOLDOWN_MINUTES = Math.max(
  1,
  Number(process.env.OPS_MONITOR_ALERT_COOLDOWN_MINUTES || 10)
);

// ───────── 订单状态机告警动作（用于 ops 配置变更日志归类） ─────────
export const ORDER_STATE_MACHINE_ALERT_ACTIONS = [
  "ORDER_STATE_MACHINE_PREVIEW",
  "ORDER_STATE_MACHINE_UPDATE"
];

// ───────── 微信开放平台安全（payment 域，M3 可能再调整位置） ─────────
export const WECHAT_OPEN_API_AES_KEY_ID = String(
  process.env.WECHAT_OPEN_API_AES_KEY_ID || ""
).trim();
export const WECHAT_OPEN_API_AES_KEY = String(process.env.WECHAT_OPEN_API_AES_KEY || "").trim();
export const WECHAT_OPEN_API_RSA_KEY_ID = String(
  process.env.WECHAT_OPEN_API_RSA_KEY_ID || ""
).trim();
export const WECHAT_OPEN_API_PUBLIC_KEY_PATH = String(
  process.env.WECHAT_OPEN_API_PUBLIC_KEY_PATH || "./secrets/wechat_open_api_public_key.pem"
).trim();
export const WECHAT_OPEN_API_PUBLIC_KEY_PEM = String(
  process.env.WECHAT_OPEN_API_PUBLIC_KEY_PEM || ""
).trim();
