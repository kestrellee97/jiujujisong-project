// V2 重构 M3 Round A：aftersale presenter
// 来源：原 server.js 1837-1875（toAfterSaleResponse）

export function toAfterSaleResponse(ticket) {
  return {
    afterSaleId: ticket.afterSaleId,
    orderId: ticket.orderId,
    type: ticket.type,
    status: ticket.status,
    reason: ticket.reason,
    description: ticket.description,
    requestedAmount: ticket.requestedAmount,
    approvedAmount: ticket.approvedAmount,
    refundStatus: ticket.refundStatus,
    reverseStatus: ticket.reverseStatus,
    resendStatus: ticket.resendStatus,
    logisticsNo: ticket.logisticsNo,
    reverseWaybillNo: ticket.reverseWaybillNo,
    refundDoneAt: ticket.refundDoneAt,
    reversePickedAt: ticket.reversePickedAt,
    reverseReceivedAt: ticket.reverseReceivedAt,
    reverseRestockedAt: ticket.reverseRestockedAt,
    resendShippedAt: ticket.resendShippedAt,
    resendDeliveredAt: ticket.resendDeliveredAt,
    refundId: ticket.refundId,
    refundRequestedAmount: ticket.refundRequestedAmount,
    refundRequestedAt: ticket.refundRequestedAt,
    refundFailReason: ticket.refundFailReason,
    channelRefundNo: ticket.channelRefundNo,
    refundLastProbeAt: ticket.refundLastProbeAt,
    refundProviderStatus: ticket.refundProviderStatus,
    refundProviderMessage: ticket.refundProviderMessage,
    reviewRemark: ticket.reviewRemark,
    completeRemark: ticket.completeRemark,
    applicant: ticket.applicant,
    reviewer: ticket.reviewer,
    operator: ticket.operator,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    logs: Array.isArray(ticket.logs) ? ticket.logs : []
  };
}
