import { createMapStoreRepository } from "./map-store-repository.js";
import { getStateDb, loadStateEntries } from "./state-store.js";

function now() {
  return Date.now();
}

export function createOrderRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "reservationsRaw",
        table: "order_reservations",
        keyColumn: "reservation_token",
        legacyKey: "reservations",
        insertSql: `
          INSERT INTO order_reservations (
            reservation_token, warehouse_id, status, expires_at, created_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (token, reservation) => {
          const expiresAt = Number(reservation?.expiresAt || 0);
          const used = Boolean(reservation?.used);
          const status = used ? "USED" : expiresAt > now() ? "ACTIVE" : "EXPIRED";
          return [
            String(token || ""),
            String(reservation?.warehouseId || ""),
            status,
            expiresAt,
            Number(reservation?.createdAt || now()),
            now(),
            JSON.stringify(reservation || {})
          ];
        }
      },
      {
        name: "ordersRaw",
        table: "orders",
        keyColumn: "order_id",
        legacyKey: "orders",
        insertSql: `
          INSERT INTO orders (
            order_id, status, warehouse_id, customer_id, pay_expire_at, paid_at, completed_at, cancelled_at,
            dispatch_status, rider_id, created_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (orderId, order) => [
          String(orderId || ""),
          String(order?.status || ""),
          String(order?.warehouseId || ""),
          String(order?.customerId || ""),
          Number(order?.payExpireAt || 0),
          Number(order?.paidAt || 0),
          Number(order?.completedAt || 0),
          Number(order?.cancelledAt || 0),
          String(order?.dispatchStatus || ""),
          String(order?.riderId || ""),
          Number(order?.createdAt || now()),
          now(),
          JSON.stringify(order || {})
        ]
      },
      {
        name: "pendingPaymentLocksRaw",
        table: "order_payment_locks",
        keyColumn: "order_id",
        legacyKey: "pendingPaymentLocks",
        insertSql: `
          INSERT INTO order_payment_locks (
            order_id, warehouse_id, active, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (orderId, lock) => [
          String(orderId || ""),
          String(lock?.warehouseId || ""),
          lock?.active ? 1 : 0,
          now(),
          JSON.stringify(lock || {})
        ]
      },
      {
        name: "afterSalesRaw",
        table: "after_sale_tickets",
        keyColumn: "after_sale_id",
        legacyKey: "afterSales",
        insertSql: `
          INSERT INTO after_sale_tickets (
            after_sale_id, order_id, type, status, refund_status, reverse_status, resend_status,
            created_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (afterSaleId, ticket) => [
          String(afterSaleId || ""),
          String(ticket?.orderId || ""),
          String(ticket?.type || ""),
          String(ticket?.status || ""),
          String(ticket?.refundStatus || ""),
          String(ticket?.reverseStatus || ""),
          String(ticket?.resendStatus || ""),
          Number(ticket?.createdAt || now()),
          now(),
          JSON.stringify(ticket || {})
        ]
      },
      {
        name: "refundReconcileRunsRaw",
        table: "refund_reconcile_runs",
        keyColumn: "run_id",
        legacyKey: "refundReconcileRuns",
        insertSql: `
          INSERT INTO refund_reconcile_runs (
            run_id, mode, trigger, run_at, payload_json
          ) VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (runId, run) => [
          String(runId || ""),
          String(run?.mode || "MOCK"),
          String(run?.trigger || "manual"),
          Number(run?.runAt || now()),
          JSON.stringify(run || {})
        ]
      }
    ]
  });

  let persistTimer = null;
  function persistNow() {
    repository.persist();
  }
  function schedulePersist() {
    if (persistTimer) {
      return;
    }
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistNow();
    }, 120);
  }

  function wrapAutoPersistMap(sourceMap) {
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
            if (deleted) {
              schedulePersist();
            }
            return deleted;
          };
        }
        if (prop === "clear") {
          return () => {
            if (target.size === 0) {
              return undefined;
            }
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

  const reservations = wrapAutoPersistMap(repository.maps.reservationsRaw);
  const orders = wrapAutoPersistMap(repository.maps.ordersRaw);
  const pendingPaymentLocks = wrapAutoPersistMap(repository.maps.pendingPaymentLocksRaw);
  const afterSales = wrapAutoPersistMap(repository.maps.afterSalesRaw);
  const refundReconcileRuns = wrapAutoPersistMap(repository.maps.refundReconcileRunsRaw);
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
