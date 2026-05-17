// V2 重构 M6.1：marketing 渠道归因
// 拆自 backend/src/marketing.js (M6.1)
// State：channelStats + channelEventIndex (via marketing-store.js)

import {
  channelEventIndex,
  channelStats,
  schedulePersist
} from "./marketing-store.js";

function now() {
  return Date.now();
}

function normalizeCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function toAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Number(num.toFixed(2));
}

function toBoolean(value, fallback = false) {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "yes") {
    return true;
  }
  if (normalized === "0" || normalized === "false" || normalized === "no") {
    return false;
  }
  return fallback;
}

function toTs(value, fallback) {
  const ts = Number(value);
  return Number.isFinite(ts) && ts > 0 ? Math.trunc(ts) : fallback;
}

function dayKey(ts = now()) {
  const date = new Date(Number(ts || now()));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function parseDayRange(date) {
  const raw = String(date || "").trim();
  const matched = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) {
    return null;
  }
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const start = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
  const end = start + 24 * 3600 * 1000;
  return {
    start,
    end
  };
}

export function recordChannelEvent({
  eventKey = "",
  channelCode = "",
  userId = "",
  orderId = "",
  eventType = "ORDER_CREATED",
  amount = 0,
  ts = 0
} = {}) {
  const normalizedEventKey = String(eventKey || "").trim();
  if (!normalizedEventKey) {
    return {
      ok: false,
      code: "INVALID_CHANNEL_EVENT_KEY",
      message: "缺少 eventKey"
    };
  }
  if (channelEventIndex.has(normalizedEventKey)) {
    return {
      ok: true,
      idempotent: true
    };
  }
  const normalizedChannelCode = normalizeCode(channelCode || "DIRECT");
  const normalizedEventType = normalizeCode(eventType || "ORDER_CREATED");
  const normalizedTs = toTs(ts, now());
  const key = `${dayKey(normalizedTs)}::${normalizedChannelCode}`;
  const existing = channelStats.get(key) || {
    day: dayKey(normalizedTs),
    channelCode: normalizedChannelCode,
    uniqueUsers: {},
    orderCreatedCount: 0,
    orderPaidCount: 0,
    orderCreatedAmount: 0,
    orderPaidAmount: 0,
    updatedAt: normalizedTs
  };
  const normalizedUserId = String(userId || "").trim();
  if (normalizedUserId) {
    existing.uniqueUsers[normalizedUserId] = 1;
  }
  if (normalizedEventType === "ORDER_PAID") {
    existing.orderPaidCount += 1;
    existing.orderPaidAmount = Number((existing.orderPaidAmount + toAmount(amount)).toFixed(2));
  } else {
    existing.orderCreatedCount += 1;
    existing.orderCreatedAmount = Number((existing.orderCreatedAmount + toAmount(amount)).toFixed(2));
  }
  existing.updatedAt = normalizedTs;
  channelStats.set(key, existing);
  channelEventIndex.set(normalizedEventKey, {
    eventKey: normalizedEventKey,
    channelCode: normalizedChannelCode,
    orderId: String(orderId || "").trim(),
    eventType: normalizedEventType,
    ts: normalizedTs
  });
  schedulePersist();
  return {
    ok: true,
    idempotent: false
  };
}

export function getChannelReport({ fromDate = "", toDate = "", channelCode = "", limit = 300 } = {}) {
  const fromRange = fromDate ? parseDayRange(fromDate) : null;
  const toRange = toDate ? parseDayRange(toDate) : null;
  const normalizedChannelCode = normalizeCode(channelCode);
  const max = Math.max(1, Math.min(1000, Number(limit || 300)));
  const list = [];
  for (const item of channelStats.values()) {
    const dayStart = parseDayRange(item.day)?.start;
    if (!dayStart) {
      continue;
    }
    if (fromRange && dayStart < fromRange.start) {
      continue;
    }
    if (toRange && dayStart >= toRange.end) {
      continue;
    }
    if (normalizedChannelCode && item.channelCode !== normalizedChannelCode) {
      continue;
    }
    list.push({
      day: item.day,
      channelCode: item.channelCode,
      userCount: Object.keys(item.uniqueUsers || {}).length,
      orderCreatedCount: Number(item.orderCreatedCount || 0),
      orderPaidCount: Number(item.orderPaidCount || 0),
      orderCreatedAmount: Number(item.orderCreatedAmount || 0),
      orderPaidAmount: Number(item.orderPaidAmount || 0),
      conversionRate:
        Number(item.orderCreatedCount || 0) > 0
          ? Number((Number(item.orderPaidCount || 0) / Number(item.orderCreatedCount || 1)).toFixed(4))
          : 0
    });
  }
  list.sort((a, b) => {
    const dayDiff = String(b.day).localeCompare(String(a.day));
    if (dayDiff !== 0) {
      return dayDiff;
    }
    return String(a.channelCode).localeCompare(String(b.channelCode));
  });
  return list.slice(0, max);
}

