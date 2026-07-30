// V2 重构 M5.2：review.service —— 售后单 ticket lifecycle
// 拆自 services/aftersale/aftersale.service.js (M3 Round C.5 临时收纳)
// 职责：创建 / 查询 / 列表 / 审核 / 推进进度
// 共享 state：afterSales (order-store.js 单例)
// 跨 service 复用：
//   - getOrder from services/order/order.service.js (reviewAfterSaleTicket 计算退款上限)
//   - validateOrderExists from services/order/state-machine.service.js (createAfterSaleTicket)

import { afterSales } from "../order/order-store.js";
import { getOrder } from "../order/order.service.js";
import { validateOrderExists } from "../order/state-machine.service.js";

function now() {
  return Date.now();
}

function canCreateAfterSale(order) {
  return ["PAID", "FULFILLING", "COMPLETED"].includes(String(order?.status || ""));
}

function toAmount(num) {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Number(value.toFixed(2));
}

function normalizeAfterSaleType(type) {
  const value = String(type || "")
    .trim()
    .toUpperCase();
  const valid = ["REFUND", "RETURN", "RESEND", "TICKET"];
  return valid.includes(value) ? value : "";
}

function appendAfterSaleLog(ticket, action, remark = "", operator = "system") {
  ticket.logs = Array.isArray(ticket.logs) ? ticket.logs : [];
  ticket.logs.push({
    at: now(),
    action: String(action || ""),
    operator: String(operator || "system"),
    remark: String(remark || "")
  });
}

function splitEvidenceImages(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  return String(value || "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function createAfterSaleTicket({
  orderId,
  type,
  reason,
  description = "",
  requestedAmount = 0,
  items = [],
  applicant = "customer"
}) {
  const result = validateOrderExists(orderId);
  if (!result.ok) {
    return result;
  }
  const { order } = result;
  if (!canCreateAfterSale(order)) {
    return {
      ok: false,
      code: "INVALID_ORDER_STATE",
      message: `当前状态 ${order.status} 不可发起售后`
    };
  }

  const normalizedType = normalizeAfterSaleType(type);
  if (!normalizedType) {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_TYPE",
      message: "售后类型仅支持 REFUND / RETURN / RESEND / TICKET"
    };
  }
  const normalizedReason = String(reason || "").trim();
  if (!normalizedReason) {
    return {
      ok: false,
      code: "MISSING_AFTERSALE_REASON",
      message: "请填写售后原因"
    };
  }

  const activeStatuses = new Set(["APPLIED", "APPROVED", "PROCESSING"]);
  for (const ticket of afterSales.values()) {
    if (ticket.orderId !== orderId || ticket.type !== normalizedType) {
      continue;
    }
    if (activeStatuses.has(ticket.status)) {
      return {
        ok: false,
        code: "AFTERSALE_ALREADY_ACTIVE",
        message: `该订单已有进行中的 ${normalizedType} 售后单`
      };
    }
  }

  const maxAmount = toAmount(order?.summary?.totalAmount || 0);
  const ticket = {
    afterSaleId: `as_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    orderId,
    type: normalizedType,
    status: "APPLIED",
    reason: normalizedReason,
    description: String(description || "").trim(),
    requestedAmount: Math.min(toAmount(requestedAmount), maxAmount),
    items: Array.isArray(items)
      ? items
          .map((item) => ({
            skuId: String(item?.skuId || "").trim(),
            name: String(item?.name || "").trim(),
            qty: Number(item?.qty || 0),
            unitPrice: toAmount(item?.unitPrice || 0),
            lineAmount: toAmount(item?.lineAmount || 0),
            actualUnitPaidAmount: toAmount(item?.actualUnitPaidAmount ?? item?.unitPrice ?? 0),
            actualLinePaidAmount: toAmount(item?.actualLinePaidAmount ?? item?.lineAmount ?? 0),
            originalUnitPrice: toAmount(item?.originalUnitPrice || 0),
            originalLineAmount: toAmount(item?.originalLineAmount || 0)
          }))
          .filter((item) => item.skuId && item.qty > 0)
      : [],
    approvedAmount: 0,
    refundStatus: "NONE",
    reverseStatus: "NONE",
    resendStatus: "NONE",
    logisticsNo: "",
    reverseWaybillNo: "",
    refundDoneAt: null,
    reversePickedAt: null,
    reverseReceivedAt: null,
    reverseRestockedAt: null,
    resendShippedAt: null,
    resendDeliveredAt: null,
    reviewRemark: "",
    reviewEvidenceImages: [],
    completeRemark: "",
    createdAt: now(),
    updatedAt: now(),
    applicant: String(applicant || "customer"),
    reviewer: "",
    operator: "",
    logs: []
  };
  appendAfterSaleLog(ticket, "APPLIED", normalizedReason, applicant || "customer");
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function getAfterSaleTicket(afterSaleId) {
  return afterSales.get(afterSaleId) || null;
}

export function listAfterSaleTickets({ orderId = "", status = "", type = "", applicant = "", limit = 50 } = {}) {
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  const normalizedType = normalizeAfterSaleType(type);
  const normalizedApplicant = String(applicant || "").trim();
  return Array.from(afterSales.values())
    .filter((ticket) => (!orderId ? true : ticket.orderId === orderId))
    .filter((ticket) => (!status ? true : ticket.status === status))
    .filter((ticket) => (!type ? true : ticket.type === normalizedType))
    .filter((ticket) => (!normalizedApplicant ? true : String(ticket.applicant || "") === normalizedApplicant))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max);
}

export function listAfterSaleTicketsForAnalytics({ limit = 5000 } = {}) {
  const max = Math.max(1, Math.min(50000, Number(limit) || 5000));
  return Array.from(afterSales.values())
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, max);
}

export function remindAfterSaleTicket({ afterSaleId, operator = "customer", remark = "用户催促售后处理" }) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (["COMPLETED", "REJECTED"].includes(String(ticket.status || "").toUpperCase())) {
    return {
      ok: false,
      code: "AFTERSALE_CLOSED",
      message: "当前售后单已结束，无需催处理"
    };
  }
  ticket.remindCount = Number(ticket.remindCount || 0) + 1;
  ticket.lastRemindedAt = now();
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, "CUSTOMER_REMIND", remark, operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function reviewAfterSaleTicket({
  afterSaleId,
  approve,
  reviewer = "ops",
  remark = "",
  evidenceImages = [],
  approvedAmount
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPLIED") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可审核`
    };
  }

  ticket.status = approve ? "APPROVED" : "REJECTED";
  ticket.reviewer = String(reviewer || "ops");
  ticket.reviewRemark = String(remark || "");
  ticket.reviewEvidenceImages = splitEvidenceImages(evidenceImages);
  if (approve && ticket.type === "REFUND") {
    const order = getOrder(ticket.orderId);
    const maxAmount = toAmount(order?.summary?.totalAmount || 0);
    const fallback = ticket.requestedAmount > 0 ? ticket.requestedAmount : maxAmount;
    ticket.approvedAmount = Math.min(
      toAmount(approvedAmount || fallback),
      maxAmount
    );
  }
  ticket.updatedAt = now();
  appendAfterSaleLog(
    ticket,
    approve ? "APPROVED" : "REJECTED",
    ticket.reviewRemark,
    ticket.reviewer
  );
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}

export function progressAfterSaleTicket({
  afterSaleId,
  action,
  operator = "ops",
  remark = "",
  logisticsNo = "",
  reverseWaybillNo = ""
}) {
  const ticket = afterSales.get(afterSaleId);
  if (!ticket) {
    return {
      ok: false,
      code: "AFTERSALE_NOT_FOUND",
      message: "售后单不存在"
    };
  }
  if (ticket.status !== "APPROVED" && ticket.status !== "PROCESSING") {
    return {
      ok: false,
      code: "INVALID_AFTERSALE_STATE",
      message: `当前状态 ${ticket.status} 不可推进`
    };
  }

  const normalizedAction = String(action || "")
    .trim()
    .toUpperCase();

  if (ticket.type === "REFUND") {
    if (normalizedAction !== "REFUND_DONE") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "REFUND 类型仅支持 REFUND_DONE"
      };
    }
    ticket.status = "COMPLETED";
    ticket.refundStatus = "REFUNDED";
    ticket.refundDoneAt = now();
  } else if (ticket.type === "RETURN") {
    if (normalizedAction === "RETURN_PICKED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "PICKED";
      ticket.reversePickedAt = now();
      if (reverseWaybillNo) {
        ticket.reverseWaybillNo = String(reverseWaybillNo);
      }
    } else if (normalizedAction === "RETURN_RECEIVED") {
      ticket.status = "PROCESSING";
      ticket.reverseStatus = "RECEIVED";
      ticket.reverseReceivedAt = now();
    } else if (normalizedAction === "RETURN_RESTOCKED") {
      ticket.status = "COMPLETED";
      ticket.reverseStatus = "RESTOCKED";
      ticket.reverseRestockedAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RETURN 类型仅支持 RETURN_PICKED / RETURN_RECEIVED / RETURN_RESTOCKED"
      };
    }
  } else if (ticket.type === "RESEND") {
    if (normalizedAction === "RESEND_SHIPPED") {
      ticket.status = "PROCESSING";
      ticket.resendStatus = "SHIPPED";
      ticket.resendShippedAt = now();
      if (logisticsNo) {
        ticket.logisticsNo = String(logisticsNo);
      }
    } else if (normalizedAction === "RESEND_DELIVERED") {
      ticket.status = "COMPLETED";
      ticket.resendStatus = "DELIVERED";
      ticket.resendDeliveredAt = now();
    } else {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "RESEND 类型仅支持 RESEND_SHIPPED / RESEND_DELIVERED"
      };
    }
  } else {
    if (normalizedAction !== "TICKET_RESOLVED") {
      return {
        ok: false,
        code: "INVALID_AFTERSALE_ACTION",
        message: "TICKET 类型仅支持 TICKET_RESOLVED"
      };
    }
    ticket.status = "COMPLETED";
  }

  ticket.operator = String(operator || "ops");
  ticket.completeRemark = String(remark || ticket.completeRemark || "");
  ticket.updatedAt = now();
  appendAfterSaleLog(ticket, normalizedAction, ticket.completeRemark, ticket.operator);
  afterSales.set(ticket.afterSaleId, ticket);
  return { ok: true, ticket };
}
