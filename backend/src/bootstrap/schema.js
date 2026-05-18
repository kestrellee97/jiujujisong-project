// V2 重构 M1 Round 2：数据库 schema 集中
// 来源：
//   - 20260508_000_baseline：原 state-store.js + data.js#ensureCatalogSchema 中的 DDL（M1 新引入此 id 以纳入 schema_migrations 跟踪）
//   - 20260508_001 ~ 003：原 migrations.js 内容逐字保留
//
// 规则：
//   - SQL 字面量不优化、不合并、不改字段，与重构前完全一致（结构重构优先，DB 设计延后）
//   - schema_migrations 表跟踪每条 migration 的 id；已 apply 过的跳过
//   - 老库升级安全：所有 CREATE TABLE 都用 IF NOT EXISTS，已存在的表跳过；
//                  schema_migrations 中未记录的 baseline id 会被插入但不会重跑 DDL（因为 IF NOT EXISTS）

const MIGRATIONS = [
  {
    id: "20260508_000_baseline",
    sql: `
      CREATE TABLE IF NOT EXISTS state_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS warehouses (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        city TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        service_radius_km REAL NOT NULL,
        business_hours TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS warehouse_service_area_points (
        warehouse_id TEXT NOT NULL,
        point_order INTEGER NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        PRIMARY KEY (warehouse_id, point_order),
        FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)
      );

      CREATE TABLE IF NOT EXISTS warehouse_catalog_items (
        warehouse_id TEXT NOT NULL,
        sku_id TEXT NOT NULL,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        stock INTEGER NOT NULL,
        abv TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (warehouse_id, sku_id),
        FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_warehouse_catalog_items_sku
        ON warehouse_catalog_items(sku_id);
    `
  },
  {
    id: "20260508_001_order_payment_relational_core",
    sql: `
      CREATE TABLE IF NOT EXISTS order_reservations (
        reservation_token TEXT PRIMARY KEY,
        warehouse_id TEXT NOT NULL,
        status TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_order_reservations_status_expires
        ON order_reservations(status, expires_at);

      CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        warehouse_id TEXT NOT NULL,
        customer_id TEXT NOT NULL DEFAULT '',
        pay_expire_at INTEGER NOT NULL DEFAULT 0,
        paid_at INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER NOT NULL DEFAULT 0,
        cancelled_at INTEGER NOT NULL DEFAULT 0,
        dispatch_status TEXT NOT NULL DEFAULT 'NONE',
        rider_id TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
        ON orders(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_orders_warehouse_status
        ON orders(warehouse_id, status);

      CREATE TABLE IF NOT EXISTS order_payment_locks (
        order_id TEXT PRIMARY KEY,
        warehouse_id TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_order_payment_locks_warehouse_active
        ON order_payment_locks(warehouse_id, active);

      CREATE TABLE IF NOT EXISTS after_sale_tickets (
        after_sale_id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        type TEXT NOT NULL,
        status TEXT NOT NULL,
        refund_status TEXT NOT NULL DEFAULT 'NONE',
        reverse_status TEXT NOT NULL DEFAULT 'NONE',
        resend_status TEXT NOT NULL DEFAULT 'NONE',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_after_sale_tickets_order
        ON after_sale_tickets(order_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_after_sale_tickets_status
        ON after_sale_tickets(status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS refund_reconcile_runs (
        run_id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        trigger TEXT NOT NULL,
        run_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_refund_reconcile_runs_run_at
        ON refund_reconcile_runs(run_at DESC);

      CREATE TABLE IF NOT EXISTS payment_callbacks (
        transaction_id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        callback_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payment_callbacks_order
        ON payment_callbacks(order_id, callback_at DESC);

      CREATE TABLE IF NOT EXISTS payment_refund_requests (
        refund_id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        after_sale_id TEXT NOT NULL,
        mode TEXT NOT NULL,
        requested_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payment_refund_requests_order
        ON payment_refund_requests(order_id, requested_at DESC);
      CREATE INDEX IF NOT EXISTS idx_payment_refund_requests_after_sale
        ON payment_refund_requests(after_sale_id, requested_at DESC);

      CREATE TABLE IF NOT EXISTS payment_refund_callbacks (
        refund_id TEXT PRIMARY KEY,
        after_sale_id TEXT NOT NULL,
        success INTEGER NOT NULL,
        callback_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payment_refund_callbacks_after_sale
        ON payment_refund_callbacks(after_sale_id, callback_at DESC);
    `
  },
  {
    id: "20260508_002_trade_member_coupon_marketing_relational",
    sql: `
      CREATE TABLE IF NOT EXISTS trade_carts (
        user_id TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_trade_carts_updated_at
        ON trade_carts(updated_at DESC);

      CREATE TABLE IF NOT EXISTS trade_orders (
        trade_no TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_trade_orders_user_created_at
        ON trade_orders(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS members (
        user_id TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        points INTEGER NOT NULL,
        total_spent_amount REAL NOT NULL DEFAULT 0,
        total_order_count INTEGER NOT NULL DEFAULT 0,
        last_order_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_members_level_points
        ON members(level, points DESC);

      CREATE TABLE IF NOT EXISTS member_points_ledger (
        ledger_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        delta INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_member_points_ledger_user_created_at
        ON member_points_ledger(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS member_order_stats (
        order_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        completed_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_member_order_stats_user_completed_at
        ON member_order_stats(user_id, completed_at DESC);

      CREATE TABLE IF NOT EXISTS coupons (
        coupon_code TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        discount_amount REAL NOT NULL,
        min_spend_amount REAL NOT NULL,
        valid_from INTEGER NOT NULL,
        valid_to INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_coupons_status_valid_to
        ON coupons(status, valid_to DESC);

      CREATE TABLE IF NOT EXISTS coupon_usages (
        order_id TEXT PRIMARY KEY,
        coupon_code TEXT NOT NULL,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL,
        used_at INTEGER NOT NULL DEFAULT 0,
        released_at INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_status
        ON coupon_usages(coupon_code, status);
      CREATE INDEX IF NOT EXISTS idx_coupon_usages_user_status
        ON coupon_usages(user_id, status);

      CREATE TABLE IF NOT EXISTS coupon_claims (
        user_coupon_key TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        coupon_code TEXT NOT NULL,
        status TEXT NOT NULL,
        claimed_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_coupon_claims_user_claimed_at
        ON coupon_claims(user_id, claimed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coupon_claims_coupon_status
        ON coupon_claims(coupon_code, status);

      CREATE TABLE IF NOT EXISTS marketing_full_reduction_rules (
        rule_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        city TEXT NOT NULL DEFAULT '',
        warehouse_id TEXT NOT NULL DEFAULT '',
        start_at INTEGER NOT NULL,
        end_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_full_reduction_scope
        ON marketing_full_reduction_rules(status, city, warehouse_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS marketing_ab_experiments (
        experiment_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        start_at INTEGER NOT NULL,
        end_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_ab_experiments_status
        ON marketing_ab_experiments(status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS marketing_ab_assignments (
        assignment_key TEXT PRIMARY KEY,
        experiment_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        variant TEXT NOT NULL,
        assigned_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_ab_assignments_user
        ON marketing_ab_assignments(user_id, assigned_at DESC);

      CREATE TABLE IF NOT EXISTS marketing_ab_stats (
        stat_key TEXT PRIMARY KEY,
        day TEXT NOT NULL,
        experiment_id TEXT NOT NULL,
        variant TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_ab_stats_exp_day
        ON marketing_ab_stats(experiment_id, day DESC);

      CREATE TABLE IF NOT EXISTS marketing_ab_exposure_events (
        event_key TEXT PRIMARY KEY,
        experiment_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        variant TEXT NOT NULL,
        ts INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS marketing_ab_conversion_events (
        event_key TEXT PRIMARY KEY,
        experiment_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        variant TEXT NOT NULL,
        order_id TEXT NOT NULL DEFAULT '',
        ts INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS marketing_channel_stats (
        stat_key TEXT PRIMARY KEY,
        day TEXT NOT NULL,
        channel_code TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_channel_stats_day
        ON marketing_channel_stats(day DESC, channel_code);

      CREATE TABLE IF NOT EXISTS marketing_channel_events (
        event_key TEXT PRIMARY KEY,
        channel_code TEXT NOT NULL,
        event_type TEXT NOT NULL,
        order_id TEXT NOT NULL DEFAULT '',
        ts INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS marketing_new_user_gift_config (
        config_key TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS marketing_new_user_gift_claims (
        claim_key TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        claimed_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mkt_new_user_gift_claims_user
        ON marketing_new_user_gift_claims(user_id, claimed_at DESC);
    `
  },
  {
    id: "20260508_003_platform_support_relational",
    sql: `
      CREATE TABLE IF NOT EXISTS pc_spus (
        spu_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pc_spus_status_updated_at
        ON pc_spus(status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS pc_sku_rules (
        sku_id TEXT PRIMARY KEY,
        spu_id TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pc_sku_rules_spu_status
        ON pc_sku_rules(spu_id, status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS pc_inventory_batches (
        wh_sku_key TEXT PRIMARY KEY,
        warehouse_id TEXT NOT NULL,
        sku_id TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pc_inventory_batches_wh_sku
        ON pc_inventory_batches(warehouse_id, sku_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS risk_policy_config (
        config_key TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS risk_user_labels (
        user_id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_risk_user_labels_label_updated
        ON risk_user_labels(label, updated_at DESC);

      CREATE TABLE IF NOT EXISTS risk_device_profiles (
        device_fingerprint TEXT PRIMARY KEY,
        score INTEGER NOT NULL,
        label TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_risk_device_profiles_score_updated
        ON risk_device_profiles(score DESC, updated_at DESC);

      CREATE TABLE IF NOT EXISTS risk_city_compliance_policies (
        city TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL,
        allow_sale INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_risk_city_policies_updated
        ON risk_city_compliance_policies(updated_at DESC);

      CREATE TABLE IF NOT EXISTS risk_evaluation_logs (
        log_id TEXT PRIMARY KEY,
        allowed INTEGER NOT NULL,
        code TEXT NOT NULL,
        user_id TEXT NOT NULL,
        city TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_risk_eval_logs_created_at
        ON risk_evaluation_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_risk_eval_logs_code_user
        ON risk_evaluation_logs(code, user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS finance_ledger_entries (
        ledger_id TEXT PRIMARY KEY,
        event_key TEXT NOT NULL,
        type TEXT NOT NULL,
        order_id TEXT NOT NULL DEFAULT '',
        after_sale_id TEXT NOT NULL DEFAULT '',
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        occurred_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_finance_ledger_occurred_at
        ON finance_ledger_entries(occurred_at DESC);
      CREATE INDEX IF NOT EXISTS idx_finance_ledger_type
        ON finance_ledger_entries(type, occurred_at DESC);

      CREATE TABLE IF NOT EXISTS finance_ledger_event_index (
        event_key TEXT PRIMARY KEY,
        ledger_id TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        at INTEGER NOT NULL,
        operator TEXT NOT NULL,
        role TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        result TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_logs_at
        ON audit_logs(at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action_operator
        ON audit_logs(action, operator, at DESC);

      CREATE TABLE IF NOT EXISTS idempotency_records (
        record_key TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        state TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_idempotency_state_expires
        ON idempotency_records(state, expires_at);

      CREATE TABLE IF NOT EXISTS aftersale_sla_alert_state (
        after_sale_id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        last_alert_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_aftersale_sla_alert_state_code
        ON aftersale_sla_alert_state(code, last_alert_at DESC);

      CREATE TABLE IF NOT EXISTS aftersale_sla_runs (
        run_id TEXT PRIMARY KEY,
        trigger TEXT NOT NULL,
        run_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_aftersale_sla_runs_run_at
        ON aftersale_sla_runs(run_at DESC);

      CREATE TABLE IF NOT EXISTS permission_policy_config (
        config_key TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
    `
  },
  {
    // post-v2 #5: riders 池从硬编码 fixture 迁数据库
    id: "20260517_004_post_v2_riders",
    sql: `
      CREATE TABLE IF NOT EXISTS riders (
        rider_id TEXT PRIMARY KEY,
        rider_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        warehouse_id TEXT NOT NULL DEFAULT '',
        zone TEXT NOT NULL DEFAULT '',
        max_in_flight INTEGER NOT NULL DEFAULT 3,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_riders_status_warehouse
        ON riders(status, warehouse_id);
    `
  }
];

export function applySchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);
  const hasMigrationStmt = db.prepare(
    "SELECT id FROM schema_migrations WHERE id = ? LIMIT 1"
  );
  const addMigrationStmt = db.prepare(
    "INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)"
  );
  for (const migration of MIGRATIONS) {
    if (hasMigrationStmt.get(migration.id)?.id) {
      continue;
    }
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      addMigrationStmt.run(migration.id, Date.now());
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
}
