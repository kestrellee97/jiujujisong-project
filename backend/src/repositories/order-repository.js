import { getStateDb } from "./state-store.js";

function now() {
  return Date.now();
}

function toCents(value) {
  return Math.max(0, Math.round(Number(value || 0) * 100));
}

function fromCents(value) {
  return Number((Math.max(0, Math.trunc(Number(value || 0))) / 100).toFixed(2));
}

const STATUS_TO_CODE = new Map([
  ["PENDING_PAYMENT", 10],
  ["PAID", 20],
  ["FULFILLING", 30],
  ["COMPLETED", 40],
  ["CANCELLED", 90]
]);

const CODE_TO_STATUS = new Map(Array.from(STATUS_TO_CODE.entries()).map(([status, code]) => [code, status]));

function statusCode(status = "PENDING_PAYMENT") {
  return STATUS_TO_CODE.get(String(status || "").trim().toUpperCase()) || 10;
}

function statusText(code = 10) {
  return CODE_TO_STATUS.get(Number(code || 10)) || "PENDING_PAYMENT";
}

function parseJson(raw, fallback) {
  try {
    const parsed = JSON.parse(String(raw || ""));
    return parsed ?? fallback;
  } catch (_err) {
    return fallback;
  }
}

function getProductRefs(db, skuId = "") {
  const row = db
    .prepare(
      `
      SELECT
        ps.id AS product_spec_price_info_id,
        ps.product_main_info_id,
        ps.spec_name,
        pm.product_name
      FROM product_spec_price_info ps
      INNER JOIN product_main_info pm ON pm.id = ps.product_main_info_id
      WHERE ps.sku_id = ?
      LIMIT 1
    `
    )
    .get(String(skuId || ""));
  return {
    productMainInfoId: String(row?.product_main_info_id || ""),
    productSpecPriceInfoId: String(row?.product_spec_price_info_id || ""),
    productName: String(row?.product_name || skuId || ""),
    specName: String(row?.spec_name || "")
  };
}

function buildOrderFromRows(orderRow = {}, itemRows = []) {
  const items = itemRows.map((row) => ({
    skuId: String(row.sku_id_snapshot || ""),
    name: String(row.product_name_snapshot || ""),
    qty: Number(row.qty || 0),
    unitPrice: fromCents(row.unit_price_scaled_snapshot),
    price: fromCents(row.unit_price_scaled_snapshot),
    lineAmount: fromCents(row.line_amount_scaled),
    actualUnitPaidAmount: fromCents(row.actual_unit_paid_amount_scaled),
    actualLinePaidAmount: fromCents(row.actual_line_paid_amount_scaled),
    originalUnitPrice: fromCents(row.original_unit_price_scaled_snapshot),
    originalLineAmount: fromCents(row.original_line_amount_scaled),
    merchantCode: String(row.merchant_code_snapshot || ""),
    abv: String(row.abv_snapshot || ""),
    image: String(row.image_snapshot || "")
  }));
  const goodsAmount = items.reduce((sum, item) => sum + Number(item.lineAmount || 0), 0);
  const totalAmount = fromCents(orderRow.total_amount_scaled);
  const discountAmount = fromCents(orderRow.discount_amount_scaled);
  const actualPaidAmount = fromCents(orderRow.payable_amount_scaled);
  return {
    orderId: String(orderRow.order_no || ""),
    status: statusText(orderRow.order_status),
    createdAt: Number(orderRow.created_at || 0),
    payExpireAt: Number(orderRow.pay_expire_at || 0) || null,
    paidAt: Number(orderRow.paid_at || 0) || null,
    fulfillingAt: Number(orderRow.fulfilling_at || 0) || null,
    completedAt: Number(orderRow.completed_at || 0) || null,
    cancelledAt: Number(orderRow.cancelled_at || 0) || null,
    cancelReason: String(orderRow.cancel_reason || ""),
    stockRestored: Number(orderRow.stock_restored || 0) === 1,
    parentTradeNo: String(orderRow.parent_trade_no || ""),
    splitIndex: Number(orderRow.split_index || 0),
    customerId: String(orderRow.user_id || ""),
    memberLevel: String(orderRow.member_level || "BRONZE"),
    dispatchPriority: Number(orderRow.dispatch_priority || 0),
    dispatchPriorityReason: String(orderRow.dispatch_priority_reason || ""),
    dispatchStatus: String(orderRow.dispatch_status || "NONE"),
    dispatchQueuedAt: Number(orderRow.dispatch_queued_at || 0) || null,
    dispatchAcceptedAt: Number(orderRow.dispatch_accepted_at || 0) || null,
    dispatchReassignedAt: Number(orderRow.dispatch_reassigned_at || 0) || null,
    dispatchReassignReason: String(orderRow.dispatch_reassign_reason || ""),
    riderId: String(orderRow.rider_id || ""),
    riderName: String(orderRow.rider_name || ""),
    deliveryStage: String(orderRow.delivery_stage || "NONE"),
    pickingAt: Number(orderRow.picking_at || 0) || null,
    deliveringAt: Number(orderRow.delivering_at || 0) || null,
    deliveredAt: Number(orderRow.delivered_at || 0) || null,
    riderLastLocation: parseJson(orderRow.rider_last_location_json, null),
    riderTrack: parseJson(orderRow.rider_track_json, []),
    memberRewardIssued: Number(orderRow.member_reward_issued || 0) === 1,
    memberRewardIssuedAt: Number(orderRow.member_reward_issued_at || 0) || null,
    memberRewardPoints: Number(orderRow.member_reward_points || 0),
    memberRewardUserId: String(orderRow.member_reward_user_id || ""),
    reservationToken: String(orderRow.reservation_token || ""),
    warehouseId: String(orderRow.store_main_info_id || ""),
    items,
    summary: {
      warehouseId: String(orderRow.store_main_info_id || ""),
      goodsAmount: Number(goodsAmount.toFixed(2)),
      deliveryFee: fromCents(orderRow.delivery_fee_scaled),
      originalTotalAmount: fromCents(orderRow.original_total_amount_scaled),
      discountAmount,
      totalAmount,
      actualPaidAmount,
      coupon: parseJson(orderRow.coupon_json, null),
      channelCode: String(orderRow.channel_code || "DIRECT"),
      etaMinutes: Number(orderRow.eta_minutes || 0) || null,
      baseEtaMinutes: Number(orderRow.base_eta_minutes || 0) || null,
      capacityStatus: String(orderRow.capacity_status || ""),
      capacityTip: String(orderRow.capacity_tip || ""),
      activeOrderCount: Number(orderRow.active_order_count || 0),
      giftItems: parseJson(orderRow.gift_items_json, []),
      addOnOptions: parseJson(orderRow.add_on_options_json, []),
      pricingTags: parseJson(orderRow.pricing_tags_json, []),
      routeProvider: String(orderRow.route_provider || ""),
      routeDistanceKm: Number(orderRow.route_distance_km || 0) || null,
      linearDistanceKm: Number(orderRow.linear_distance_km || 0) || null,
      riskScore: Number(orderRow.risk_score || 0),
      riskTags: parseJson(orderRow.risk_tags_json, []),
      riskReviewRequired: Number(orderRow.risk_review_required || 0) === 1,
      realNameVerified: Number(orderRow.real_name_verified || 0) === 1,
      deviceFingerprint: String(orderRow.device_fingerprint || "")
    },
    actualPaidAmount,
    position:
      Number.isFinite(Number(orderRow.receiver_lat)) && Number.isFinite(Number(orderRow.receiver_lng))
        ? { lat: Number(orderRow.receiver_lat), lng: Number(orderRow.receiver_lng) }
        : null,
    selectedAddressText: String(orderRow.receiver_address || ""),
    stockDeductPolicy: String(orderRow.stock_deduct_policy || ""),
    stockDeducted: Number(orderRow.stock_deducted || 0) === 1,
    stockDeductedAt: Number(orderRow.stock_deducted_at || 0) || null
  };
}

function loadOrders(db) {
  const orderRows = db.prepare("SELECT * FROM order_main_info ORDER BY created_at ASC").all();
  if (orderRows.length === 0) {
    return new Map();
  }
  const itemRows = db.prepare("SELECT * FROM order_item_info ORDER BY created_at ASC").all();
  const itemMap = new Map();
  for (const item of itemRows) {
    const orderId = String(item.order_main_info_id || "");
    if (!itemMap.has(orderId)) itemMap.set(orderId, []);
    itemMap.get(orderId).push(item);
  }
  return new Map(
    orderRows.map((row) => {
      const order = buildOrderFromRows(row, itemMap.get(String(row.id || "")) || []);
      return [order.orderId, order];
    })
  );
}

function persistOrders(db, orders) {
  db.prepare("DELETE FROM order_item_info").run();
  db.prepare("DELETE FROM order_payment_info").run();
  db.prepare("DELETE FROM order_main_info").run();
  const insertOrder = db.prepare(`
    INSERT INTO order_main_info (
      id, order_no, user_id, store_main_info_id, receiver_name, receiver_phone, receiver_address,
      receiver_lat, receiver_lng, order_status, total_amount_scaled, discount_amount_scaled,
      payable_amount_scaled, goods_amount_scaled, delivery_fee_scaled, original_total_amount_scaled,
      pay_expire_at, paid_at, fulfilling_at, completed_at, cancelled_at, cancel_reason,
      dispatch_status, dispatch_queued_at, dispatch_accepted_at, dispatch_reassigned_at,
      dispatch_reassign_reason, rider_id, rider_name, delivery_stage, picking_at, delivering_at,
      delivered_at, rider_last_location_json, rider_track_json, parent_trade_no, split_index,
      member_level, dispatch_priority, dispatch_priority_reason, member_reward_issued,
      member_reward_issued_at, member_reward_points, member_reward_user_id, reservation_token,
      stock_deduct_policy, stock_deducted, stock_deducted_at, coupon_json, channel_code,
      eta_minutes, base_eta_minutes, capacity_status, capacity_tip, active_order_count,
      gift_items_json, add_on_options_json, pricing_tags_json, route_provider, route_distance_km,
      linear_distance_km, risk_score, risk_tags_json, risk_review_required, real_name_verified,
      device_fingerprint, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_item_info (
      id, order_main_info_id, product_main_info_id, product_spec_price_info_id, sku_id_snapshot,
      product_name_snapshot, spec_name_snapshot, unit_price_scaled_snapshot, original_unit_price_scaled_snapshot,
      actual_unit_paid_amount_scaled, qty, line_amount_scaled, original_line_amount_scaled,
      actual_line_paid_amount_scaled, merchant_code_snapshot, abv_snapshot, image_snapshot, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPayment = db.prepare(`
    INSERT INTO order_payment_info (
      id, order_main_info_id, payment_no, transaction_id, payment_status, paid_amount_scaled,
      paid_at, callback_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const [orderNo, order] of orders.entries()) {
    const orderId = String(order.orderId || orderNo);
    const summary = order.summary || {};
    const ts = Number(order.createdAt || now());
    const dbId = orderId;
    insertOrder.run(
      dbId,
      orderId,
      String(order.customerId || ""),
      String(order.warehouseId || summary.warehouseId || ""),
      String(order.receiverName || ""),
      String(order.receiverPhone || ""),
      String(order.selectedAddressText || ""),
      order.position?.lat ?? null,
      order.position?.lng ?? null,
      statusCode(order.status),
      toCents(summary.totalAmount),
      toCents(summary.discountAmount),
      toCents(order.actualPaidAmount ?? summary.actualPaidAmount ?? summary.totalAmount),
      toCents(summary.goodsAmount),
      toCents(summary.deliveryFee),
      toCents(summary.originalTotalAmount),
      Number(order.payExpireAt || 0) || null,
      Number(order.paidAt || 0) || null,
      Number(order.fulfillingAt || 0) || null,
      Number(order.completedAt || 0) || null,
      Number(order.cancelledAt || 0) || null,
      String(order.cancelReason || ""),
      String(order.dispatchStatus || "NONE"),
      Number(order.dispatchQueuedAt || 0) || null,
      Number(order.dispatchAcceptedAt || 0) || null,
      Number(order.dispatchReassignedAt || 0) || null,
      String(order.dispatchReassignReason || ""),
      String(order.riderId || ""),
      String(order.riderName || ""),
      String(order.deliveryStage || "NONE"),
      Number(order.pickingAt || 0) || null,
      Number(order.deliveringAt || 0) || null,
      Number(order.deliveredAt || 0) || null,
      JSON.stringify(order.riderLastLocation || null),
      JSON.stringify(order.riderTrack || []),
      String(order.parentTradeNo || ""),
      Number(order.splitIndex || 0),
      String(order.memberLevel || "BRONZE"),
      Number(order.dispatchPriority || 0),
      String(order.dispatchPriorityReason || ""),
      order.memberRewardIssued ? 1 : 0,
      Number(order.memberRewardIssuedAt || 0) || null,
      Number(order.memberRewardPoints || 0),
      String(order.memberRewardUserId || ""),
      String(order.reservationToken || ""),
      String(order.stockDeductPolicy || ""),
      order.stockDeducted ? 1 : 0,
      Number(order.stockDeductedAt || 0) || null,
      JSON.stringify(summary.coupon || null),
      String(summary.channelCode || "DIRECT"),
      Number(summary.etaMinutes || 0) || null,
      Number(summary.baseEtaMinutes || 0) || null,
      String(summary.capacityStatus || ""),
      String(summary.capacityTip || ""),
      Number(summary.activeOrderCount || 0),
      JSON.stringify(summary.giftItems || []),
      JSON.stringify(summary.addOnOptions || []),
      JSON.stringify(summary.pricingTags || []),
      String(summary.routeProvider || ""),
      summary.routeDistanceKm ?? null,
      summary.linearDistanceKm ?? null,
      Number(summary.riskScore || 0),
      JSON.stringify(summary.riskTags || []),
      summary.riskReviewRequired ? 1 : 0,
      summary.realNameVerified ? 1 : 0,
      String(summary.deviceFingerprint || ""),
      ts,
      now()
    );

    for (const item of Array.isArray(order.items) ? order.items : []) {
      const refs = getProductRefs(db, item.skuId);
      insertItem.run(
        `${dbId}:${String(item.skuId || "")}:${Math.random().toString(36).slice(2)}`,
        dbId,
        refs.productMainInfoId,
        refs.productSpecPriceInfoId,
        String(item.skuId || ""),
        String(item.name || refs.productName || item.skuId || ""),
        String(item.specName || refs.specName || ""),
        toCents(item.unitPrice ?? item.price),
        toCents(item.originalUnitPrice ?? item.unitPrice ?? item.price),
        toCents(item.actualUnitPaidAmount ?? item.unitPrice ?? item.price),
        Number(item.qty || 0),
        toCents(item.lineAmount),
        toCents(item.originalLineAmount ?? item.lineAmount),
        toCents(item.actualLinePaidAmount ?? item.lineAmount),
        String(item.merchantCode || ""),
        String(item.abv || ""),
        String(item.image || item.homeImage || item.mainImage || ""),
        ts
      );
    }

    if (order.paidAt) {
      insertPayment.run(
        `pay_${dbId}`,
        dbId,
        `pay_${dbId}`,
        String(order.transactionId || ""),
        "PAID",
        toCents(order.actualPaidAmount ?? summary.actualPaidAmount ?? summary.totalAmount),
        Number(order.paidAt || 0),
        Number(order.paidAt || 0),
        ts,
        now()
      );
    }
  }
}

function loadReservations(db, statusFilter) {
  const rows = db
    .prepare(
      `
      SELECT *
      FROM order_inventory_reservation
      WHERE reservation_status = ?
      ORDER BY created_at ASC
    `
    )
    .all(statusFilter);
  const grouped = new Map();
  for (const row of rows) {
    const token = String(row.reservation_token || "");
    if (!grouped.has(token)) {
      grouped.set(token, {
        token,
        warehouseId: String(row.store_main_info_id || ""),
        items: [],
        summary: {
          warehouseId: String(row.store_main_info_id || ""),
          goodsAmount: fromCents(row.goods_amount_scaled),
          deliveryFee: fromCents(row.delivery_fee_scaled),
          originalTotalAmount: fromCents(row.original_total_amount_scaled),
          discountAmount: fromCents(row.discount_amount_scaled),
          totalAmount: fromCents(row.total_amount_scaled),
          actualPaidAmount: fromCents(row.payable_amount_scaled),
          coupon: parseJson(row.coupon_json, null)
        },
        position:
          Number.isFinite(Number(row.receiver_lat)) && Number.isFinite(Number(row.receiver_lng))
            ? { lat: Number(row.receiver_lat), lng: Number(row.receiver_lng) }
            : null,
        selectedAddressText: String(row.selected_address_text || ""),
        createdAt: Number(row.created_at || 0),
        expiresAt: Number(row.expires_at || 0),
        used: String(row.reservation_status || "") === "USED"
      });
    }
    grouped.get(token).items.push({
      skuId: String(row.sku_id_snapshot || ""),
      name: String(row.product_name_snapshot || ""),
      qty: Number(row.reserved_qty || 0),
      unitPrice: fromCents(row.unit_price_scaled_snapshot),
      price: fromCents(row.unit_price_scaled_snapshot),
      lineAmount: fromCents(row.line_amount_scaled),
      actualUnitPaidAmount: fromCents(row.actual_unit_paid_amount_scaled),
      actualLinePaidAmount: fromCents(row.actual_line_paid_amount_scaled)
    });
  }
  return grouped;
}

function persistReservationMap(db, reservations, pendingPaymentLocks) {
  db.prepare("DELETE FROM order_inventory_reservation").run();
  const insert = db.prepare(`
    INSERT INTO order_inventory_reservation (
      id, reservation_token, order_main_info_id, store_main_info_id, product_main_info_id,
      product_spec_price_info_id, sku_id_snapshot, product_name_snapshot, unit_price_scaled_snapshot,
      actual_unit_paid_amount_scaled, line_amount_scaled, actual_line_paid_amount_scaled, reserved_qty,
      reservation_status, expires_at, selected_address_text, receiver_lat, receiver_lng,
      goods_amount_scaled, delivery_fee_scaled, original_total_amount_scaled, discount_amount_scaled,
      total_amount_scaled, payable_amount_scaled, coupon_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const writeLine = ({ token, orderId = null, warehouseId, line, status, expiresAt, reservation }) => {
    const refs = getProductRefs(db, line.skuId);
    const summary = reservation?.summary || {};
    insert.run(
      `${token}:${String(line.skuId || "")}:${Math.random().toString(36).slice(2)}`,
      token,
      orderId,
      warehouseId,
      refs.productMainInfoId,
      refs.productSpecPriceInfoId,
      String(line.skuId || ""),
      String(line.name || refs.productName || line.skuId || ""),
      toCents(line.unitPrice ?? line.price),
      toCents(line.actualUnitPaidAmount ?? line.unitPrice ?? line.price),
      toCents(line.lineAmount),
      toCents(line.actualLinePaidAmount ?? line.lineAmount),
      Number(line.qty || 0),
      status,
      Number(expiresAt || 0),
      String(reservation?.selectedAddressText || ""),
      reservation?.position?.lat ?? null,
      reservation?.position?.lng ?? null,
      toCents(summary.goodsAmount),
      toCents(summary.deliveryFee),
      toCents(summary.originalTotalAmount),
      toCents(summary.discountAmount),
      toCents(summary.totalAmount),
      toCents(summary.actualPaidAmount ?? summary.totalAmount),
      JSON.stringify(summary.coupon || null),
      Number(reservation?.createdAt || now()),
      now()
    );
  };
  for (const [token, reservation] of reservations.entries()) {
    const status = reservation.used ? "USED" : Number(reservation.expiresAt || 0) > now() ? "ACTIVE" : "EXPIRED";
    for (const line of Array.isArray(reservation.items) ? reservation.items : []) {
      writeLine({
        token,
        warehouseId: String(reservation.warehouseId || ""),
        line,
        status,
        expiresAt: reservation.expiresAt,
        reservation
      });
    }
  }
  for (const [orderId, lock] of pendingPaymentLocks.entries()) {
    for (const line of Array.isArray(lock.items) ? lock.items : []) {
      writeLine({
        token: String(orderId || ""),
        orderId: String(orderId || ""),
        warehouseId: String(lock.warehouseId || ""),
        line,
        status: "PAYMENT_LOCKED",
        expiresAt: now() + 15 * 60 * 1000,
        reservation: {
          token: String(orderId || ""),
          warehouseId: lock.warehouseId,
          items: lock.items,
          summary: {},
          createdAt: now()
        }
      });
    }
  }
}

function loadPaymentLocks(db) {
  const grouped = loadReservations(db, "PAYMENT_LOCKED");
  return new Map(
    Array.from(grouped.entries()).map(([token, reservation]) => [
      token,
      {
        orderId: token,
        warehouseId: reservation.warehouseId,
        items: reservation.items,
        active: true
      }
    ])
  );
}

function loadAfterSales(db) {
  const rows = db.prepare("SELECT * FROM after_sale_main_info ORDER BY created_at ASC").all();
  const itemRows = db.prepare("SELECT * FROM after_sale_item_info ORDER BY created_at ASC").all();
  const itemMap = new Map();
  for (const item of itemRows) {
    const id = String(item.after_sale_main_info_id || "");
    if (!itemMap.has(id)) itemMap.set(id, []);
    itemMap.get(id).push(item);
  }
  return new Map(
    rows.map((row) => [
      String(row.after_sale_no || ""),
      {
        afterSaleId: String(row.after_sale_no || ""),
        orderId: String(row.order_main_info_id || ""),
        type: String(row.after_sale_type || ""),
        status: String(row.after_sale_status || ""),
        reason: String(row.reason || ""),
        description: String(row.description || ""),
        requestedAmount: fromCents(row.requested_amount_scaled),
        approvedAmount: fromCents(row.approved_amount_scaled),
        refundStatus: String(row.refund_status || "NONE"),
        reverseStatus: String(row.reverse_status || "NONE"),
        resendStatus: String(row.resend_status || "NONE"),
        logisticsNo: String(row.logistics_no || ""),
        reverseWaybillNo: String(row.reverse_waybill_no || ""),
        refundDoneAt: Number(row.refund_done_at || 0) || null,
        reversePickedAt: Number(row.reverse_picked_at || 0) || null,
        reverseReceivedAt: Number(row.reverse_received_at || 0) || null,
        reverseRestockedAt: Number(row.reverse_restocked_at || 0) || null,
        resendShippedAt: Number(row.resend_shipped_at || 0) || null,
        resendDeliveredAt: Number(row.resend_delivered_at || 0) || null,
        reviewRemark: String(row.review_remark || ""),
        reviewEvidenceImages: parseJson(row.review_evidence_images_json, []),
        completeRemark: String(row.complete_remark || ""),
        createdAt: Number(row.created_at || 0),
        updatedAt: Number(row.updated_at || 0),
        applicant: String(row.user_id || "customer"),
        reviewer: String(row.reviewer || ""),
        operator: String(row.operator || ""),
        remindCount: Number(row.remind_count || 0),
        lastRemindedAt: Number(row.last_reminded_at || 0) || null,
        logs: parseJson(row.logs_json, []),
        items: (itemMap.get(String(row.id || "")) || []).map((item) => ({
          skuId: String(item.sku_id_snapshot || ""),
          name: String(item.product_name_snapshot || ""),
          qty: Number(item.qty || 0),
          refundAmount: fromCents(item.refund_amount_scaled)
        }))
      }
    ])
  );
}

function persistAfterSales(db, afterSales) {
  db.prepare("DELETE FROM after_sale_item_info").run();
  db.prepare("DELETE FROM refund_info").run();
  db.prepare("DELETE FROM after_sale_main_info").run();
  const insert = db.prepare(`
    INSERT INTO after_sale_main_info (
      id, after_sale_no, order_main_info_id, user_id, after_sale_type, after_sale_status,
      reason, description, requested_amount_scaled, approved_amount_scaled, refund_status,
      reverse_status, resend_status, logistics_no, reverse_waybill_no, refund_done_at,
      reverse_picked_at, reverse_received_at, reverse_restocked_at, resend_shipped_at,
      resend_delivered_at, review_remark, review_evidence_images_json, complete_remark,
      reviewer, operator, remind_count, last_reminded_at, logs_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO after_sale_item_info (
      id, after_sale_main_info_id, order_item_info_id, product_main_info_id, product_spec_price_info_id,
      sku_id_snapshot, product_name_snapshot, spec_name_snapshot, qty, refund_amount_scaled, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertRefund = db.prepare(`
    INSERT INTO refund_info (
      id, after_sale_main_info_id, order_main_info_id, refund_no, third_refund_no, refund_status,
      refund_amount_scaled, requested_at, done_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const [ticketId, ticket] of afterSales.entries()) {
    const id = String(ticket.afterSaleId || ticketId);
    insert.run(
      id,
      id,
      String(ticket.orderId || ""),
      String(ticket.applicant || ""),
      String(ticket.type || ""),
      String(ticket.status || ""),
      String(ticket.reason || ""),
      String(ticket.description || ""),
      toCents(ticket.requestedAmount),
      toCents(ticket.approvedAmount),
      String(ticket.refundStatus || "NONE"),
      String(ticket.reverseStatus || "NONE"),
      String(ticket.resendStatus || "NONE"),
      String(ticket.logisticsNo || ""),
      String(ticket.reverseWaybillNo || ""),
      Number(ticket.refundDoneAt || 0) || null,
      Number(ticket.reversePickedAt || 0) || null,
      Number(ticket.reverseReceivedAt || 0) || null,
      Number(ticket.reverseRestockedAt || 0) || null,
      Number(ticket.resendShippedAt || 0) || null,
      Number(ticket.resendDeliveredAt || 0) || null,
      String(ticket.reviewRemark || ""),
      JSON.stringify(ticket.reviewEvidenceImages || []),
      String(ticket.completeRemark || ""),
      String(ticket.reviewer || ""),
      String(ticket.operator || ""),
      Number(ticket.remindCount || 0),
      Number(ticket.lastRemindedAt || 0) || null,
      JSON.stringify(ticket.logs || []),
      Number(ticket.createdAt || now()),
      now()
    );
    for (const item of Array.isArray(ticket.items) ? ticket.items : []) {
      const refs = getProductRefs(db, item.skuId);
      insertItem.run(
        `${id}:${String(item.skuId || "")}:${Math.random().toString(36).slice(2)}`,
        id,
        "",
        refs.productMainInfoId,
        refs.productSpecPriceInfoId,
        String(item.skuId || ""),
        String(item.name || refs.productName || item.skuId || ""),
        String(item.specName || refs.specName || ""),
        Number(item.qty || 0),
        toCents(item.refundAmount ?? item.actualLinePaidAmount ?? item.lineAmount),
        Number(ticket.createdAt || now())
      );
    }
    if (String(ticket.refundStatus || "") === "REFUNDED" || Number(ticket.approvedAmount || 0) > 0) {
      insertRefund.run(
        `refund_${id}`,
        id,
        String(ticket.orderId || ""),
        `refund_${id}`,
        String(ticket.thirdRefundNo || ""),
        String(ticket.refundStatus || "PROCESSING"),
        toCents(ticket.approvedAmount || ticket.requestedAmount),
        Number(ticket.createdAt || now()),
        Number(ticket.refundDoneAt || 0) || null,
        Number(ticket.createdAt || now()),
        now()
      );
    }
  }
}

function persistAll(db, maps) {
  db.exec("BEGIN");
  try {
    persistOrders(db, maps.orders);
    persistReservationMap(db, maps.reservations, maps.pendingPaymentLocks);
    persistAfterSales(db, maps.afterSales);
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_rollbackErr) {
      // ignore rollback failure
    }
    throw err;
  }
}

function wrapAutoPersistMap(sourceMap, schedulePersist) {
  return new Proxy(sourceMap, {
    get(target, prop, receiver) {
      if (prop === "set") {
        return (mapKey, value) => {
          target.set(mapKey, value);
          schedulePersist();
          return receiver;
        };
      }
      if (prop === "delete") {
        return (mapKey) => {
          const deleted = target.delete(mapKey);
          if (deleted) schedulePersist();
          return deleted;
        };
      }
      if (prop === "clear") {
        return () => {
          if (target.size === 0) return undefined;
          target.clear();
          schedulePersist();
          return undefined;
        };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

export function createOrderRepository() {
  const db = getStateDb();
  let persistTimer = null;
  const maps = {
    reservations: loadReservations(db, "ACTIVE"),
    orders: loadOrders(db),
    pendingPaymentLocks: loadPaymentLocks(db),
    afterSales: loadAfterSales(db),
    refundReconcileRuns: new Map()
  };

  function persistNow() {
    persistAll(db, maps);
  }
  function schedulePersist() {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistNow();
    }, 120);
  }

  const reservations = wrapAutoPersistMap(maps.reservations, schedulePersist);
  const orders = wrapAutoPersistMap(maps.orders, schedulePersist);
  const pendingPaymentLocks = wrapAutoPersistMap(maps.pendingPaymentLocks, schedulePersist);
  const afterSales = wrapAutoPersistMap(maps.afterSales, schedulePersist);
  const refundReconcileRuns = wrapAutoPersistMap(maps.refundReconcileRuns, schedulePersist);
  persistNow();

  return {
    reservations,
    orders,
    pendingPaymentLocks,
    afterSales,
    refundReconcileRuns,
    flush() {
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      persistNow();
    }
  };
}
