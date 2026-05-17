// V2 重构 M3 Round D.3b：6 个 aftersale 路由实迁
// 从 server.js 搬入；逐字复制 handler 体，零行为变化。
// 实际 6 条路由（M3 doc §一 写 "5/6" 模糊，§五 详表明确 6 行）：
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
import { logWarn } from "../logger.js";
import { appendAuditLog } from "../audit.js";
import {
  createAfterSaleTicket,
  getAfterSaleTicket,
  listAfterSaleTickets,
  progressAfterSaleTicket,
  reviewAfterSaleTicket
} from "../services/aftersale/review.service.js";
import { requestAfterSaleRefund } from "../services/aftersale/refund.service.js";
import { recordRefundFinanceLedger } from "../services/aftersale/refund-ledger.service.js";
import { toAfterSaleResponse } from "../services/aftersale/presenter.js";
import { getOrder } from "../services/order/order.service.js";
import {
  requestWechatRefund,
  submitWechatRefund
} from "../services/payment/payment.service.js";

// 进程内 in-flight 去重（仅 /api/aftersale/refund/request 使用）
// 从 server.js L281 搬来；并发语义保持不变（单进程 Set）。
const inFlightRefundRequests = new Set();

const router = Router();

router.get("/api/aftersale/list", (req, res) => {
  const orderId = String(req.query.orderId || "");
  const status = String(req.query.status || "");
  const type = String(req.query.type || "");
  const limit = Number(req.query.limit || 50);
  const tickets = listAfterSaleTickets({ orderId, status, type, limit }).map(toAfterSaleResponse);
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
  return res.json({ ok: true, ticket: toAfterSaleResponse(ticket) });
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
      const applicant = String(req.body?.applicant || "customer");
      if (!orderId || !type || !reason) {
        return {
          statusCode: 400,
          body: {
            code: "INVALID_AFTERSALE_REQUEST",
            message: "缺少 orderId / type / reason"
          }
        };
      }

      const result = createAfterSaleTicket({
        orderId,
        type,
        reason,
        description,
        requestedAmount,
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

router.post("/api/aftersale/review", requireRoles(["ops", "admin"]), (req, res) => {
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

router.post("/api/aftersale/progress", requireRoles(["ops", "warehouse", "finance", "admin"]), (req, res) => {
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

export default router;
