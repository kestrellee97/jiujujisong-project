// V2 重构 M3 Round D.3b + M5.3：10 个 aftersale-domain 路由
// D.3b 实迁 6 条（客户端 + ops 审/进单）；M5.3 追加 4 条 ops（refund-reconcile + sla 各 2）。
// 全部 handler 体从 server.js 逐字搬入，零行为变化。
//   GET  /api/aftersale/list           列表查询
//   GET  /api/aftersale/:afterSaleId   单据详情
//   POST /api/aftersale/apply          走幂等：客户申请售后
//   POST /api/aftersale/review         ops/admin 审核（含 audit log）
//   POST /api/aftersale/progress       ops/warehouse/finance/admin 推进单据（含 audit + refund-ledger）
//   POST /api/aftersale/refund/request finance/admin 走幂等：申请 WeChat 退款（含 in-flight 去重锁）
//
// 同步迁移：server.js L281 的 `inFlightRefundRequests` Set
// —— 仅由 /api/aftersale/refund/request handler 使用（3 处），整体搬到本文件模块作用域。

import { Router } from "express";

import { runWithIdempotency } from "../middlewares/idempotency-wrapper.js";
import { resolveActor, requireRoles } from "../middlewares/auth.js";
import { logInfo, logWarn } from "../utils/logger.js";
import { appendAuditLog } from "../services/audit/audit.service.js";
import {
  createAfterSaleTicket,
  getAfterSaleTicket,
  listAfterSaleTickets,
  progressAfterSaleTicket,
  remindAfterSaleTicket,
  reviewAfterSaleTicket
} from "../services/aftersale/review.service.js";
import {
  listRefundReconcileRuns,
  requestAfterSaleRefund,
  runRefundReconcileSweep
} from "../services/aftersale/refund.service.js";

import {
  listAfterSaleSlaRuns,
  runAfterSaleSlaSweep
} from "../services/aftersale/sla.service.js";
import { recordRefundFinanceLedger } from "../services/aftersale/refund-ledger.service.js";
import { toAfterSaleResponse } from "../services/aftersale/presenter.js";
import { getOrder } from "../services/order/order.service.js";
import {
  canAccessWarehouse,
  resolveAdminSession
} from "../services/admin/admin-auth.service.js";
import {
  getWechatRefundMode,
  requestWechatRefund,
  submitWechatRefund
} from "../services/payment/payment.service.js";

// 进程内 in-flight 去重（仅 /api/aftersale/refund/request 使用）
// 从 server.js L281 搬来；并发语义保持不变（单进程 Set）。
const inFlightRefundRequests = new Set();

const router = Router();

function getAdminSessionFromRequest(req) {
  return resolveAdminSession(String(req.headers["x-admin-token"] || ""));
}

function canAccessAfterSaleTicket(req, ticket) {
  const actor = req.actor || resolveActor(req);
  if (!ticket) return false;
  if (actor.role === "customer") {
    return String(ticket.applicant || "") === String(actor.operator || "");
  }
  if (actor.role === "admin" || actor.role === "merchant") {
    const session = getAdminSessionFromRequest(req);
    if (!session) return false;
    if (session.account.role === "admin") return true;
    const order = getOrder(ticket.orderId);
    return Boolean(order?.warehouseId && canAccessWarehouse(session, order.warehouseId));
  }
  return true;
}

function filterTicketsByActor(req, tickets = []) {
  const actor = req.actor || resolveActor(req);
  if (actor.role === "customer") {
    return tickets.filter((ticket) => String(ticket.applicant || "") === String(actor.operator || ""));
  }
  if (actor.role === "admin" || actor.role === "merchant") {
    return tickets.filter((ticket) => canAccessAfterSaleTicket(req, ticket));
  }
  return tickets;
}

function toMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(num.toFixed(2));
}

function buildRequestedAfterSaleItems(order = {}, rawItems = [], fallbackAmount = 0) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { items: [], requestedAmount: toMoney(fallbackAmount) };
  }
  const orderItems = Array.isArray(order.items) ? order.items : [];
  const orderItemMap = new Map(orderItems.map((item) => [String(item.skuId || ""), item]));
  const completedQtyMap = getCompletedAfterSaleQtyBySku(order.orderId);
  const overLimitItems = [];
  const items = rawItems
    .map((raw) => {
      const skuId = String(raw?.skuId || "").trim();
      const source = orderItemMap.get(skuId);
      if (!skuId || !source) return null;
      const orderQty = Math.max(0, Number(source.qty || source.quantity || 0));
      const completedQty = Math.max(0, Number(completedQtyMap.get(skuId) || 0));
      const availableQty = Math.max(0, orderQty - completedQty);
      const requestedQty = Math.max(0, Number(raw?.qty || 0));
      if (requestedQty > availableQty) {
        overLimitItems.push({
          skuId,
          name: String(source.name || raw?.name || skuId),
          requestedQty,
          availableQty,
          completedQty
        });
      }
      const selectedQty = Math.max(0, Math.min(availableQty, requestedQty));
      if (selectedQty <= 0) return null;
      const sourceLineAmount = toMoney(source.lineAmount || 0);
      const sourceActualLineAmount = toMoney(source.actualLinePaidAmount ?? sourceLineAmount);
      const sourceActualUnitPrice = toMoney(
        source.actualUnitPaidAmount ??
          (orderQty > 0 ? sourceActualLineAmount / orderQty : source.price || 0)
      );
      const selectedLineAmount = selectedQty >= orderQty
        ? sourceActualLineAmount
        : toMoney(sourceActualUnitPrice * selectedQty);
      return {
        skuId,
        name: String(source.name || raw?.name || skuId),
        qty: selectedQty,
        unitPrice: sourceActualUnitPrice,
        lineAmount: selectedLineAmount,
        actualUnitPaidAmount: sourceActualUnitPrice,
        actualLinePaidAmount: selectedLineAmount,
        originalUnitPrice: toMoney(source.unitPrice || (orderQty > 0 ? sourceLineAmount / orderQty : 0)),
        originalLineAmount: toMoney(
          selectedQty >= orderQty
            ? sourceLineAmount
            : (orderQty > 0 ? sourceLineAmount / orderQty : 0) * selectedQty
        )
      };
    })
    .filter(Boolean);
  const requestedAmount = items.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0);
  return { items, requestedAmount: toMoney(requestedAmount), overLimitItems };
}

function getCompletedAfterSaleQtyBySku(orderId = "") {
  const qtyMap = new Map();
  for (const ticket of listAfterSaleTickets({ orderId, status: "COMPLETED", limit: 200 })) {
    for (const item of Array.isArray(ticket.items) ? ticket.items : []) {
      const skuId = String(item?.skuId || "").trim();
      const qty = Number(item?.qty || 0);
      if (!skuId || qty <= 0) continue;
      qtyMap.set(skuId, Number(qtyMap.get(skuId) || 0) + qty);
    }
  }
  return qtyMap;
}

async function submitRefundForTicket({ ticket, actor, reason = "AFTERSALE_REVIEW_APPROVED" }) {
  const order = getOrder(ticket.orderId);
  const amount = Number(ticket.approvedAmount || ticket.requestedAmount || 0);
  const totalAmount = Number(order?.summary?.totalAmount || amount);
  const wechatReq = requestWechatRefund({
    afterSaleId: ticket.afterSaleId,
    orderId: ticket.orderId,
    amount,
    totalAmount,
    reason,
    operator: actor.operator
  });
  if (!wechatReq.ok) {
    return { ok: false, statusCode: 400, code: wechatReq.code, message: wechatReq.message };
  }
  const submitted = await submitWechatRefund(wechatReq.request);
  if (!submitted.ok) {
    return {
      ok: false,
      statusCode: 502,
      code: submitted.code,
      message: submitted.message,
      providerStatus: submitted.providerStatus,
      providerResponse: submitted.providerResponse
    };
  }
  const result = requestAfterSaleRefund({
    afterSaleId: ticket.afterSaleId,
    refundId: submitted.request.refundId,
    amount,
    operator: actor.operator,
    reason
  });
  if (!result.ok) {
    return { ok: false, statusCode: 400, code: result.code, message: result.message };
  }
  return { ok: true, refund: submitted.request, ticket: result.ticket };
}

router.get("/api/aftersale/list", (req, res) => {
  const actor = resolveActor(req);
  req.actor = actor;
  const orderId = String(req.query.orderId || "");
  const status = String(req.query.status || "");
  const type = String(req.query.type || "");
  const applicant = actor.role === "customer" ? actor.operator : String(req.query.applicant || "");
  const limit = Number(req.query.limit || 50);
  const tickets = filterTicketsByActor(
    req,
    listAfterSaleTickets({ orderId, status, type, applicant, limit })
  ).map(toAfterSaleResponse);
  return res.json({
    ok: true,
    tickets,
    count: tickets.length
  });
});

router.get("/api/aftersale/:afterSaleId", (req, res) => {
  const afterSaleId = String(req.params.afterSaleId || "");
  const ticket = getAfterSaleTicket(afterSaleId);
  if (!ticket) {
    return res.status(404).json({ code: "AFTERSALE_NOT_FOUND", message: "售后单不存在" });
  }
  if (!canAccessAfterSaleTicket(req, ticket)) {
    return res.status(403).json({ code: "AFTERSALE_FORBIDDEN", message: "无权查看该售后申请" });
  }
  return res.json({ ok: true, ticket: toAfterSaleResponse(ticket) });
});

router.post("/api/aftersale/remind", (req, res) => {
  const afterSaleId = String(req.body?.afterSaleId || "");
  const remark = String(req.body?.remark || "用户催促售后处理");
  if (!afterSaleId) {
    return res.status(400).json({ code: "MISSING_AFTERSALE_ID", message: "缺少 afterSaleId" });
  }
  const ticket = getAfterSaleTicket(afterSaleId);
  if (!ticket) {
    return res.status(404).json({ code: "AFTERSALE_NOT_FOUND", message: "售后单不存在" });
  }
  if (!canAccessAfterSaleTicket(req, ticket)) {
    return res.status(403).json({ code: "AFTERSALE_FORBIDDEN", message: "无权催促该售后单" });
  }
  const actor = resolveActor(req);
  const result = remindAfterSaleTicket({
    afterSaleId,
    operator: actor.operator,
    remark
  });
  if (!result.ok) {
    return res.status(result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_CUSTOMER_REMIND",
    targetType: "afterSale",
    targetId: afterSaleId,
    result: "SUCCESS",
    message: remark
  });
  return res.json({ ok: true, ticket: toAfterSaleResponse(result.ticket) });
});

router.post("/api/aftersale/apply", (req, res) =>
  runWithIdempotency(req, res, {
    scope: "aftersale:apply",
    handler: async () => {
      const orderId = String(req.body?.orderId || "");
      const type = String(req.body?.type || "");
      const reason = String(req.body?.reason || "");
      const description = String(req.body?.description || "");
      const requestedAmount = Number(req.body?.requestedAmount || 0);
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      const actor = resolveActor(req);
      const applicant = String(actor.operator || req.body?.applicant || "customer");
      if (!orderId || !type || !reason) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_AFTERSALE_REQUEST",
            message: "缺少 orderId / type / reason"
          }
        };
      }
      const order = getOrder(orderId);
      if (!order) {
        return {
          statusCode: 404,
          body: { code: "ORDER_NOT_FOUND", message: "订单不存在" }
        };
      }
      if (actor.role === "customer" && String(order.customerId || "") !== applicant) {
        return {
          statusCode: 403,
          body: { code: "ORDER_FORBIDDEN", message: "无权为该订单申请售后" }
        };
      }
      const requestedSelection = buildRequestedAfterSaleItems(order, items, requestedAmount);
      if (requestedSelection.overLimitItems?.length > 0) {
        const first = requestedSelection.overLimitItems[0];
        return {
          statusCode: 400,
          body: {
            code: "AFTERSALE_QTY_EXCEEDED",
            message: `${first.name} 可申请售后数量仅剩 ${first.availableQty}`
          }
        };
      }
      if (Array.isArray(items) && items.length > 0 && requestedSelection.items.length === 0) {
        return {
          statusCode: 400,
          body: {
            code: "AFTERSALE_NO_AVAILABLE_QTY",
            message: "所选商品已完成售后，不能重复申请"
          }
        };
      }

      const result = createAfterSaleTicket({
        orderId,
        type,
        reason,
        description,
        requestedAmount: String(type || "").toUpperCase() === "RESEND" ? 0 : requestedSelection.requestedAmount,
        items: requestedSelection.items,
        applicant
      });
      if (!result.ok) {
        return {
          statusCode: result.code === "ORDER_NOT_FOUND" ? 404 : 400,
          body: {
            code: result.code,
            message: result.message
          }
        };
      }
      return {
        statusCode: 200,
        body: { ok: true, ticket: toAfterSaleResponse(result.ticket) }
      };
    }
  })
);

router.post("/api/aftersale/review", requireRoles(["ops", "admin", "merchant"]), (req, res) => {
  const afterSaleId = String(req.body?.afterSaleId || "");
  const decision = String(req.body?.decision || "").toUpperCase();
  const reviewer = String(req.body?.reviewer || "ops");
  const remark = String(req.body?.remark || "");
  const approvedAmount = Number(req.body?.approvedAmount || 0);
  if (!afterSaleId || !decision) {
    return res.status(400).json({
      code: "INVALID_AFTERSALE_REVIEW",
      message: "缺少 afterSaleId / decision"
    });
  }
  const existingTicket = getAfterSaleTicket(afterSaleId);
  if (existingTicket && !canAccessAfterSaleTicket(req, existingTicket)) {
    return res.status(403).json({
      code: "FORBIDDEN",
      message: "当前账号无权处理该售后单"
    });
  }

  const result = reviewAfterSaleTicket({
    afterSaleId,
    approve: decision === "APPROVE",
    reviewer,
    remark,
    approvedAmount
  });
  if (!result.ok) {
    const actor = req.actor || resolveActor(req);
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_REVIEW",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "FAILED",
      message: result.message
    });
    return res.status(result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_REVIEW",
    targetType: "afterSale",
    targetId: afterSaleId,
    result: "SUCCESS",
    before: { decision },
    after: { status: result.ticket.status, approvedAmount: result.ticket.approvedAmount }
  });
  return res.json({ ok: true, ticket: toAfterSaleResponse(result.ticket) });
});

router.post("/api/aftersale/progress", requireRoles(["ops", "warehouse", "finance", "admin", "merchant"]), (req, res) => {
  const afterSaleId = String(req.body?.afterSaleId || "");
  const action = String(req.body?.action || "");
  const operator = String(req.body?.operator || "ops");
  const remark = String(req.body?.remark || "");
  const logisticsNo = String(req.body?.logisticsNo || "");
  const reverseWaybillNo = String(req.body?.reverseWaybillNo || "");
  if (!afterSaleId || !action) {
    return res.status(400).json({
      code: "INVALID_AFTERSALE_PROGRESS",
      message: "缺少 afterSaleId / action"
    });
  }
  const actor = req.actor || resolveActor(req);
  const existingTicket = getAfterSaleTicket(afterSaleId);
  if (existingTicket && !canAccessAfterSaleTicket(req, existingTicket)) {
    return res.status(403).json({
      code: "FORBIDDEN",
      message: "当前账号无权处理该售后单"
    });
  }
  const normalizedAction = action.trim().toUpperCase();
  if (normalizedAction === "REFUND_DONE" && !["finance", "admin"].includes(actor.role)) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_PROGRESS",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "DENIED",
      message: "REFUND_DONE requires finance/admin"
    });
    return res.status(403).json({
      code: "FORBIDDEN",
      message: "仅财务角色可执行退款完成操作"
    });
  }
  const result = progressAfterSaleTicket({
    afterSaleId,
    action,
    operator,
    remark,
    logisticsNo,
    reverseWaybillNo
  });
  if (!result.ok) {
    appendAuditLog({
      operator: actor.operator,
      role: actor.role,
      action: "AFTERSALE_PROGRESS",
      targetType: "afterSale",
      targetId: afterSaleId,
      result: "FAILED",
      message: result.message,
      meta: { action: normalizedAction }
    });
    return res.status(result.code === "AFTERSALE_NOT_FOUND" ? 404 : 400).json({
      code: result.code,
      message: result.message
    });
  }
  if (normalizedAction === "REFUND_DONE") {
    const ledger = recordRefundFinanceLedger({
      ticket: result.ticket,
      source: "aftersale_progress_manual",
      channel: "MANUAL",
      refundId: result.ticket.refundId || `manual_${result.ticket.afterSaleId}`
    });
    if (!ledger.ok) {
      logWarn("finance.refund_ledger_failed", {
        traceId: String(req.traceId || ""),
        afterSaleId,
        code: ledger.code
      });
    }
  }
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_PROGRESS",
    targetType: "afterSale",
    targetId: afterSaleId,
    result: "SUCCESS",
    meta: { action: normalizedAction },
    after: {
      status: result.ticket.status,
      refundStatus: result.ticket.refundStatus,
      reverseStatus: result.ticket.reverseStatus,
      resendStatus: result.ticket.resendStatus
    }
  });
  return res.json({ ok: true, ticket: toAfterSaleResponse(result.ticket) });
});

router.post("/api/aftersale/refund/request", requireRoles(["finance", "admin"]), (req, res) =>
  runWithIdempotency(req, res, {
    scope: "aftersale:refund:request",
    handler: async () => {
      const afterSaleId = String(req.body?.afterSaleId || "");
      const operator = String(req.body?.operator || "ops");
      const reason = String(req.body?.reason || "AFTERSALE_REFUND");
      if (!afterSaleId) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_REFUND_REQUEST",
            message: "缺少 afterSaleId"
          }
        };
      }
      const actor = req.actor || resolveActor(req);

      if (inFlightRefundRequests.has(afterSaleId)) {
        return {
          statusCode: 409,
          body: {
            code: "REFUND_REQUEST_IN_PROGRESS",
            message: "该售后单退款正在处理中，请稍后重试"
          }
        };
      }

      inFlightRefundRequests.add(afterSaleId);
      try {
        const ticket = getAfterSaleTicket(afterSaleId);
        if (!ticket) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: "售后单不存在"
          });
          return {
            statusCode: 404,
            body: { code: "AFTERSALE_NOT_FOUND", message: "售后单不存在" }
          };
        }
        if (!canAccessAfterSaleTicket(req, ticket)) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "DENIED",
            message: "warehouse access denied"
          });
          return {
            statusCode: 403,
            body: { code: "FORBIDDEN", message: "当前账号无权处理该售后单" }
          };
        }

        const order = getOrder(ticket.orderId);
        const amount = Number(ticket.approvedAmount || ticket.requestedAmount || 0);
        const totalAmount = Number(order?.summary?.totalAmount || amount);
        const wechatReq = requestWechatRefund({
          afterSaleId,
          orderId: ticket.orderId,
          amount,
          totalAmount,
          reason,
          operator
        });
        if (!wechatReq.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: wechatReq.message
          });
          return {
            statusCode: 400,
            body: {
              code: wechatReq.code,
              message: wechatReq.message
            }
          };
        }

        const submitted = await submitWechatRefund(wechatReq.request);
        if (!submitted.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: submitted.message
          });
          return {
            statusCode: 502,
            body: {
              code: submitted.code,
              message: submitted.message,
              providerStatus: submitted.providerStatus,
              providerResponse: submitted.providerResponse
            }
          };
        }

        const result = requestAfterSaleRefund({
          afterSaleId,
          refundId: submitted.request.refundId,
          amount,
          operator,
          reason
        });
        if (!result.ok) {
          appendAuditLog({
            operator: actor.operator,
            role: actor.role,
            action: "AFTERSALE_REFUND_REQUEST",
            targetType: "afterSale",
            targetId: afterSaleId,
            result: "FAILED",
            message: result.message
          });
          return {
            statusCode: 400,
            body: {
              code: result.code,
              message: result.message
            }
          };
        }

        appendAuditLog({
          operator: actor.operator,
          role: actor.role,
          action: "AFTERSALE_REFUND_REQUEST",
          targetType: "afterSale",
          targetId: afterSaleId,
          result: "SUCCESS",
          meta: { refundId: submitted.request.refundId, amount }
        });
        return {
          statusCode: 200,
          body: {
            ok: true,
            refund: submitted.request,
            ticket: toAfterSaleResponse(result.ticket)
          }
        };
      } finally {
        inFlightRefundRequests.delete(afterSaleId);
      }
    }
  })
);


router.post("/api/ops/refund/reconcile/run", requireRoles(["ops", "finance", "admin"]), async (req, res) => {
  const limit = Number(req.body?.limit || 50);
  const minAgeMs = Number(req.body?.minAgeMs || 30 * 1000);
  const result = await runRefundReconcileSweep({
    limit,
    minAgeMs,
    trigger: "manual"
  });
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "REFUND_RECONCILE_RUN",
    targetType: "refundReconcile",
    targetId: result.runId,
    result: "SUCCESS",
    meta: { limit, minAgeMs, summary: result.summary, alert: result.alert }
  });
  logInfo("refund.reconcile_manual", {
    traceId: String(req.traceId || ""),
    runId: result.runId,
    mode: result.mode,
    trigger: "manual",
    scanned: result.summary?.scanned || 0,
    errors: result.summary?.errors || 0
  });
  return res.json({
    ok: true,
    mode: result.mode,
    runId: result.runId,
    runAt: result.runAt,
    summary: result.summary,
    alert: result.alert
  });
});

router.get("/api/ops/refund/reconcile/report/daily", requireRoles(["ops", "finance", "admin"]), (req, res) => {
  const dateText = String(req.query.date || "").trim();
  const date = dateText ? new Date(`${dateText}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({
      code: "INVALID_DATE",
      message: "date 参数格式应为 YYYY-MM-DD"
    });
  }
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  const to = new Date(date);
  to.setHours(23, 59, 59, 999);
  const runs = listRefundReconcileRuns({
    from: from.getTime(),
    to: to.getTime(),
    limit: 500
  });

  const report = {
    date: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(
      from.getDate()
    ).padStart(2, "0")}`,
    runCount: runs.length,
    scanned: 0,
    completed: 0,
    failed: 0,
    processing: 0,
    errors: 0
  };
  for (const run of runs) {
    const summary = run.summary || {};
    report.scanned += Number(summary.scanned || 0);
    report.completed += Number(summary.completed || 0);
    report.failed += Number(summary.failed || 0);
    report.processing += Number(summary.processing || 0);
    report.errors += Number(summary.errors || 0);
  }
  return res.json({
    ok: true,
    mode: getWechatRefundMode(),
    report,
    runs
  });
});

router.post("/api/ops/aftersale/sla/run", requireRoles(["ops", "admin"]), async (req, res) => {
  const limit = Number(req.body?.limit || 300);
  const result = await runAfterSaleSlaSweep({
    trigger: "manual",
    limit
  });
  const actor = req.actor || resolveActor(req);
  appendAuditLog({
    operator: actor.operator,
    role: actor.role,
    action: "AFTERSALE_SLA_RUN",
    targetType: "afterSaleSla",
    targetId: result.runId,
    result: "SUCCESS",
    meta: { limit, summary: result.summary, alert: result.alert }
  });
  return res.json({
    ok: true,
    runId: result.runId,
    runAt: result.runAt,
    summary: result.summary,
    alert: result.alert
  });
});

router.get("/api/ops/aftersale/sla/report/daily", requireRoles(["ops", "admin"]), (req, res) => {
  const dateText = String(req.query.date || "").trim();
  const date = dateText ? new Date(`${dateText}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({
      code: "INVALID_DATE",
      message: "date 参数格式应为 YYYY-MM-DD"
    });
  }
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  const to = new Date(date);
  to.setHours(23, 59, 59, 999);
  const runs = listAfterSaleSlaRuns({
    from: from.getTime(),
    to: to.getTime(),
    limit: 500
  });
  const report = {
    date: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(
      from.getDate()
    ).padStart(2, "0")}`,
    runCount: runs.length,
    scanned: 0,
    overdueReview: 0,
    overdueProcessing: 0,
    alertsSent: 0,
    alertsSkipped: 0
  };
  for (const run of runs) {
    const summary = run.summary || {};
    report.scanned += Number(summary.scanned || 0);
    report.overdueReview += Number(summary.overdueReview || 0);
    report.overdueProcessing += Number(summary.overdueProcessing || 0);
    report.alertsSent += Number(summary.alertsSent || 0);
    report.alertsSkipped += Number(summary.alertsSkipped || 0);
  }
  return res.json({
    ok: true,
    report,
    runs
  });
});

export default router;
