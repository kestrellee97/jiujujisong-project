import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createCouponRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "coupons",
        table: "coupons",
        keyColumn: "coupon_code",
        legacyKey: "coupons",
        insertSql: `
          INSERT INTO coupons (
            coupon_code, status, discount_amount, min_spend_amount, valid_from, valid_to, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (couponCode, coupon) => [
          String(couponCode || ""),
          String(coupon?.status || "ACTIVE"),
          Number(coupon?.discountAmount || 0),
          Number(coupon?.minSpendAmount || 0),
          Number(coupon?.validFrom || 0),
          Number(coupon?.validTo || 0),
          Number(coupon?.updatedAt || now()),
          JSON.stringify(coupon || {})
        ]
      },
      {
        name: "couponUsagesByOrderId",
        table: "coupon_usages",
        keyColumn: "order_id",
        legacyKey: "couponUsagesByOrderId",
        insertSql: `
          INSERT INTO coupon_usages (
            order_id, coupon_code, user_id, status, used_at, released_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (orderId, usage) => [
          String(orderId || ""),
          String(usage?.couponCode || ""),
          String(usage?.userId || ""),
          String(usage?.status || ""),
          Number(usage?.usedAt || 0),
          Number(usage?.releasedAt || 0),
          JSON.stringify(usage || {})
        ]
      },
      {
        name: "couponClaimsByUserCode",
        table: "coupon_claims",
        keyColumn: "user_coupon_key",
        legacyKey: "couponClaimsByUserCode",
        insertSql: `
          INSERT INTO coupon_claims (
            user_coupon_key, user_id, coupon_code, status, claimed_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (claimKeyId, claim) => [
          String(claimKeyId || ""),
          String(claim?.userId || ""),
          String(claim?.couponCode || ""),
          String(claim?.status || "CLAIMED"),
          Number(claim?.claimedAt || now()),
          Number(claim?.updatedAt || now()),
          JSON.stringify(claim || {})
        ]
      }
    ]
  });
  return {
    coupons: repository.maps.coupons,
    couponUsagesByOrderId: repository.maps.couponUsagesByOrderId,
    couponClaimsByUserCode: repository.maps.couponClaimsByUserCode,
    persist: repository.persist
  };
}
