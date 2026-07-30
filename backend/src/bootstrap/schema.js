// V2-only database schema for rebuilt preprod/local databases.
// Old warehouse/order/trade/shop/wechat/admin legacy tables are intentionally not created.

const MIGRATIONS = [
  {
    id: "20260623_001_v2_only_schema",
    sql: `
      CREATE TABLE IF NOT EXISTS state_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_category (
        id TEXT PRIMARY KEY,
        category_name TEXT NOT NULL,
        merchant_code TEXT NOT NULL DEFAULT '',
        icon TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_product_category_status_sort
        ON product_category(status, sort_order ASC);

      CREATE TABLE IF NOT EXISTS product_main_info (
        id TEXT PRIMARY KEY,
        merchant_code TEXT NOT NULL UNIQUE,
        product_name TEXT NOT NULL,
        short_title TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        category_id TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        origin TEXT NOT NULL DEFAULT '',
        abv TEXT NOT NULL DEFAULT '',
        is_flash_sale INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (category_id) REFERENCES product_category(id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_main_category_status
        ON product_main_info(category_id, status, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_product_main_name
        ON product_main_info(product_name);

      CREATE TABLE IF NOT EXISTS product_spec_price_info (
        id TEXT PRIMARY KEY,
        product_main_info_id TEXT NOT NULL,
        sku_id TEXT NOT NULL UNIQUE,
        spec_name TEXT NOT NULL,
        sale_price_scaled INTEGER NOT NULL DEFAULT 0,
        original_price_scaled INTEGER NOT NULL DEFAULT 0,
        per_order_limit INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_spec_product_status
        ON product_spec_price_info(product_main_info_id, status);

      CREATE TABLE IF NOT EXISTS product_media_info (
        id TEXT PRIMARY KEY,
        product_main_info_id TEXT NOT NULL,
        media_type TEXT NOT NULL,
        media_url TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_media_product_type_sort
        ON product_media_info(product_main_info_id, media_type, sort_order ASC);

      CREATE TABLE IF NOT EXISTS product_text_info (
        id TEXT PRIMARY KEY,
        product_main_info_id TEXT NOT NULL,
        text_type TEXT NOT NULL,
        content TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_text_product_type_sort
        ON product_text_info(product_main_info_id, text_type, sort_order ASC);

      CREATE TABLE IF NOT EXISTS product_parameter_info (
        id TEXT PRIMARY KEY,
        product_main_info_id TEXT NOT NULL,
        param_name TEXT NOT NULL,
        param_value TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_parameter_product_sort
        ON product_parameter_info(product_main_info_id, sort_order ASC);

      CREATE TABLE IF NOT EXISTS store_main_info (
        id TEXT PRIMARY KEY,
        store_name TEXT NOT NULL,
        city TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        business_hours TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_store_main_status_city
        ON store_main_info(status, city);

      CREATE TABLE IF NOT EXISTS store_service_area (
        id TEXT PRIMARY KEY,
        store_main_info_id TEXT NOT NULL,
        is_point_area INTEGER NOT NULL DEFAULT 0,
        service_radius REAL NOT NULL DEFAULT 5,
        point_order INTEGER NOT NULL DEFAULT 0,
        lat REAL,
        lng REAL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (store_main_info_id) REFERENCES store_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_store_service_area_store_order
        ON store_service_area(store_main_info_id, point_order ASC);

      CREATE TABLE IF NOT EXISTS store_product_inventory (
        id TEXT PRIMARY KEY,
        store_main_info_id TEXT NOT NULL,
        product_main_info_id TEXT NOT NULL,
        product_spec_price_info_id TEXT NOT NULL,
        stock_qty INTEGER NOT NULL DEFAULT 0,
        reserved_qty INTEGER NOT NULL DEFAULT 0,
        inventory_status TEXT NOT NULL DEFAULT 'OFF',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(store_main_info_id, product_spec_price_info_id),
        FOREIGN KEY (store_main_info_id) REFERENCES store_main_info(id),
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id),
        FOREIGN KEY (product_spec_price_info_id) REFERENCES product_spec_price_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_store_inventory_store_status
        ON store_product_inventory(store_main_info_id, inventory_status);
      CREATE INDEX IF NOT EXISTS idx_store_inventory_product_spec
        ON store_product_inventory(product_main_info_id, product_spec_price_info_id);

      CREATE TABLE IF NOT EXISTS admin_account (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        role TEXT NOT NULL,
        display_name TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_admin_account_role_status
        ON admin_account(role, status);

      CREATE TABLE IF NOT EXISTS admin_account_store (
        id TEXT PRIMARY KEY,
        admin_account_id TEXT NOT NULL,
        store_main_info_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE(admin_account_id, store_main_info_id),
        FOREIGN KEY (admin_account_id) REFERENCES admin_account(id),
        FOREIGN KEY (store_main_info_id) REFERENCES store_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_admin_account_store_store
        ON admin_account_store(store_main_info_id);

      CREATE TABLE IF NOT EXISTS admin_session (
        token TEXT PRIMARY KEY,
        admin_account_id TEXT NOT NULL,
        role TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (admin_account_id) REFERENCES admin_account(id)
      );
      CREATE INDEX IF NOT EXISTS idx_admin_session_account_expires
        ON admin_session(admin_account_id, expires_at);

      CREATE TABLE IF NOT EXISTS user_main_info (
        openid TEXT PRIMARY KEY,
        unionid TEXT NOT NULL DEFAULT '',
        session_key TEXT NOT NULL DEFAULT '',
        nickname TEXT NOT NULL DEFAULT '',
        avatar_url TEXT NOT NULL DEFAULT '',
        last_login_at INTEGER NOT NULL DEFAULT 0,
        auth_provider TEXT NOT NULL DEFAULT 'wechat_miniprogram',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_user_main_info_updated_at
        ON user_main_info(updated_at DESC);


      CREATE TABLE IF NOT EXISTS user_addresses (
        address_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        receiver_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        city TEXT NOT NULL,
        detail TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_user_addresses_user_default
        ON user_addresses(user_id, is_default DESC, updated_at DESC);

      CREATE TABLE IF NOT EXISTS home_banner_info (
        banner_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        link_type TEXT NOT NULL DEFAULT 'NONE',
        link_value TEXT NOT NULL DEFAULT '',
        merchant_code TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_home_banner_info_status_sort
        ON home_banner_info(status, sort_order ASC);

      CREATE TABLE IF NOT EXISTS order_status_dict (
        status_code INTEGER PRIMARY KEY,
        status_name TEXT NOT NULL,
        status_desc TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      INSERT OR IGNORE INTO order_status_dict (status_code, status_name, status_desc, sort_order) VALUES
        (10, 'PENDING_PAYMENT', 'Waiting for payment', 10),
        (20, 'PAID', 'Paid and waiting for fulfillment', 20),
        (30, 'FULFILLING', 'Fulfilling', 30),
        (40, 'COMPLETED', 'Completed', 40),
        (90, 'CANCELLED', 'Cancelled', 90);

      CREATE TABLE IF NOT EXISTS order_main_info (
        id TEXT PRIMARY KEY,
        order_no TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        store_main_info_id TEXT NOT NULL DEFAULT '',
        receiver_name TEXT NOT NULL,
        receiver_phone TEXT NOT NULL,
        receiver_address TEXT NOT NULL,
        receiver_lat REAL,
        receiver_lng REAL,
        order_status INTEGER NOT NULL,
        total_amount_scaled INTEGER NOT NULL DEFAULT 0,
        discount_amount_scaled INTEGER NOT NULL DEFAULT 0,
        payable_amount_scaled INTEGER NOT NULL DEFAULT 0,
        goods_amount_scaled INTEGER NOT NULL DEFAULT 0,
        delivery_fee_scaled INTEGER NOT NULL DEFAULT 0,
        original_total_amount_scaled INTEGER NOT NULL DEFAULT 0,
        pay_expire_at INTEGER,
        paid_at INTEGER,
        fulfilling_at INTEGER,
        completed_at INTEGER,
        cancelled_at INTEGER,
        cancel_reason TEXT NOT NULL DEFAULT '',
        dispatch_status TEXT NOT NULL DEFAULT 'NONE',
        dispatch_queued_at INTEGER,
        dispatch_accepted_at INTEGER,
        dispatch_reassigned_at INTEGER,
        dispatch_reassign_reason TEXT NOT NULL DEFAULT '',
        rider_id TEXT NOT NULL DEFAULT '',
        rider_name TEXT NOT NULL DEFAULT '',
        delivery_stage TEXT NOT NULL DEFAULT 'NONE',
        picking_at INTEGER,
        delivering_at INTEGER,
        delivered_at INTEGER,
        rider_last_location_json TEXT NOT NULL DEFAULT 'null',
        rider_track_json TEXT NOT NULL DEFAULT '[]',
        parent_trade_no TEXT NOT NULL DEFAULT '',
        split_index INTEGER NOT NULL DEFAULT 0,
        member_level TEXT NOT NULL DEFAULT 'BRONZE',
        dispatch_priority INTEGER NOT NULL DEFAULT 0,
        dispatch_priority_reason TEXT NOT NULL DEFAULT '',
        member_reward_issued INTEGER NOT NULL DEFAULT 0,
        member_reward_issued_at INTEGER,
        member_reward_points INTEGER NOT NULL DEFAULT 0,
        member_reward_user_id TEXT NOT NULL DEFAULT '',
        reservation_token TEXT NOT NULL DEFAULT '',
        stock_deduct_policy TEXT NOT NULL DEFAULT '',
        stock_deducted INTEGER NOT NULL DEFAULT 0,
        stock_deducted_at INTEGER,
        coupon_json TEXT NOT NULL DEFAULT 'null',
        channel_code TEXT NOT NULL DEFAULT 'DIRECT',
        eta_minutes INTEGER,
        base_eta_minutes INTEGER,
        capacity_status TEXT NOT NULL DEFAULT '',
        capacity_tip TEXT NOT NULL DEFAULT '',
        active_order_count INTEGER NOT NULL DEFAULT 0,
        gift_items_json TEXT NOT NULL DEFAULT '[]',
        add_on_options_json TEXT NOT NULL DEFAULT '[]',
        pricing_tags_json TEXT NOT NULL DEFAULT '[]',
        route_provider TEXT NOT NULL DEFAULT '',
        route_distance_km REAL,
        linear_distance_km REAL,
        risk_score REAL NOT NULL DEFAULT 0,
        risk_tags_json TEXT NOT NULL DEFAULT '[]',
        risk_review_required INTEGER NOT NULL DEFAULT 0,
        real_name_verified INTEGER NOT NULL DEFAULT 0,
        device_fingerprint TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (order_status) REFERENCES order_status_dict(status_code)
      );
      CREATE INDEX IF NOT EXISTS idx_order_main_store_status_created
        ON order_main_info(store_main_info_id, order_status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_order_main_user_created
        ON order_main_info(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS order_item_info (
        id TEXT PRIMARY KEY,
        order_main_info_id TEXT NOT NULL,
        product_main_info_id TEXT NOT NULL,
        product_spec_price_info_id TEXT NOT NULL,
        sku_id_snapshot TEXT NOT NULL,
        product_name_snapshot TEXT NOT NULL,
        spec_name_snapshot TEXT NOT NULL,
        unit_price_scaled_snapshot INTEGER NOT NULL DEFAULT 0,
        original_unit_price_scaled_snapshot INTEGER NOT NULL DEFAULT 0,
        actual_unit_paid_amount_scaled INTEGER NOT NULL DEFAULT 0,
        qty INTEGER NOT NULL,
        line_amount_scaled INTEGER NOT NULL DEFAULT 0,
        original_line_amount_scaled INTEGER NOT NULL DEFAULT 0,
        actual_line_paid_amount_scaled INTEGER NOT NULL DEFAULT 0,
        merchant_code_snapshot TEXT NOT NULL DEFAULT '',
        abv_snapshot TEXT NOT NULL DEFAULT '',
        image_snapshot TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        FOREIGN KEY (order_main_info_id) REFERENCES order_main_info(id),
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id),
        FOREIGN KEY (product_spec_price_info_id) REFERENCES product_spec_price_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_order_item_order
        ON order_item_info(order_main_info_id);
      CREATE INDEX IF NOT EXISTS idx_order_item_product_spec
        ON order_item_info(product_spec_price_info_id);

      CREATE TABLE IF NOT EXISTS order_payment_info (
        id TEXT PRIMARY KEY,
        order_main_info_id TEXT NOT NULL,
        payment_no TEXT NOT NULL UNIQUE,
        transaction_id TEXT NOT NULL DEFAULT '',
        payment_status TEXT NOT NULL,
        paid_amount_scaled INTEGER NOT NULL DEFAULT 0,
        paid_at INTEGER,
        callback_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (order_main_info_id) REFERENCES order_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_order_payment_order
        ON order_payment_info(order_main_info_id);
      CREATE INDEX IF NOT EXISTS idx_order_payment_transaction
        ON order_payment_info(transaction_id);

      CREATE TABLE IF NOT EXISTS order_inventory_reservation (
        id TEXT PRIMARY KEY,
        reservation_token TEXT NOT NULL,
        order_main_info_id TEXT,
        store_main_info_id TEXT NOT NULL,
        product_main_info_id TEXT NOT NULL,
        product_spec_price_info_id TEXT NOT NULL,
        sku_id_snapshot TEXT NOT NULL,
        product_name_snapshot TEXT NOT NULL DEFAULT '',
        unit_price_scaled_snapshot INTEGER NOT NULL DEFAULT 0,
        actual_unit_paid_amount_scaled INTEGER NOT NULL DEFAULT 0,
        line_amount_scaled INTEGER NOT NULL DEFAULT 0,
        actual_line_paid_amount_scaled INTEGER NOT NULL DEFAULT 0,
        reserved_qty INTEGER NOT NULL,
        reservation_status TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        selected_address_text TEXT NOT NULL DEFAULT '',
        receiver_lat REAL,
        receiver_lng REAL,
        goods_amount_scaled INTEGER NOT NULL DEFAULT 0,
        delivery_fee_scaled INTEGER NOT NULL DEFAULT 0,
        original_total_amount_scaled INTEGER NOT NULL DEFAULT 0,
        discount_amount_scaled INTEGER NOT NULL DEFAULT 0,
        total_amount_scaled INTEGER NOT NULL DEFAULT 0,
        payable_amount_scaled INTEGER NOT NULL DEFAULT 0,
        coupon_json TEXT NOT NULL DEFAULT 'null',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (order_main_info_id) REFERENCES order_main_info(id),
        FOREIGN KEY (store_main_info_id) REFERENCES store_main_info(id),
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id),
        FOREIGN KEY (product_spec_price_info_id) REFERENCES product_spec_price_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_order_reservation_token_status
        ON order_inventory_reservation(reservation_token, reservation_status);
      CREATE INDEX IF NOT EXISTS idx_order_reservation_expires
        ON order_inventory_reservation(reservation_status, expires_at);

      CREATE TABLE IF NOT EXISTS after_sale_main_info (
        id TEXT PRIMARY KEY,
        after_sale_no TEXT NOT NULL UNIQUE,
        order_main_info_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        after_sale_type TEXT NOT NULL,
        after_sale_status TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        requested_amount_scaled INTEGER NOT NULL DEFAULT 0,
        approved_amount_scaled INTEGER NOT NULL DEFAULT 0,
        refund_status TEXT NOT NULL DEFAULT 'NONE',
        reverse_status TEXT NOT NULL DEFAULT 'NONE',
        resend_status TEXT NOT NULL DEFAULT 'NONE',
        logistics_no TEXT NOT NULL DEFAULT '',
        reverse_waybill_no TEXT NOT NULL DEFAULT '',
        refund_done_at INTEGER,
        reverse_picked_at INTEGER,
        reverse_received_at INTEGER,
        reverse_restocked_at INTEGER,
        resend_shipped_at INTEGER,
        resend_delivered_at INTEGER,
        review_remark TEXT NOT NULL DEFAULT '',
        review_evidence_images_json TEXT NOT NULL DEFAULT '[]',
        complete_remark TEXT NOT NULL DEFAULT '',
        reviewer TEXT NOT NULL DEFAULT '',
        operator TEXT NOT NULL DEFAULT '',
        remind_count INTEGER NOT NULL DEFAULT 0,
        last_reminded_at INTEGER,
        logs_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (order_main_info_id) REFERENCES order_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_after_sale_main_order_created
        ON after_sale_main_info(order_main_info_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_after_sale_main_status_updated
        ON after_sale_main_info(after_sale_status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS after_sale_item_info (
        id TEXT PRIMARY KEY,
        after_sale_main_info_id TEXT NOT NULL,
        order_item_info_id TEXT NOT NULL,
        product_main_info_id TEXT NOT NULL,
        product_spec_price_info_id TEXT NOT NULL,
        sku_id_snapshot TEXT NOT NULL,
        product_name_snapshot TEXT NOT NULL,
        spec_name_snapshot TEXT NOT NULL,
        qty INTEGER NOT NULL,
        refund_amount_scaled INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (after_sale_main_info_id) REFERENCES after_sale_main_info(id),
        FOREIGN KEY (order_item_info_id) REFERENCES order_item_info(id),
        FOREIGN KEY (product_main_info_id) REFERENCES product_main_info(id),
        FOREIGN KEY (product_spec_price_info_id) REFERENCES product_spec_price_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_after_sale_item_after_sale
        ON after_sale_item_info(after_sale_main_info_id);

      CREATE TABLE IF NOT EXISTS refund_info (
        id TEXT PRIMARY KEY,
        after_sale_main_info_id TEXT NOT NULL,
        order_main_info_id TEXT NOT NULL,
        refund_no TEXT NOT NULL UNIQUE,
        third_refund_no TEXT NOT NULL DEFAULT '',
        refund_status TEXT NOT NULL,
        refund_amount_scaled INTEGER NOT NULL DEFAULT 0,
        requested_at INTEGER NOT NULL,
        done_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (after_sale_main_info_id) REFERENCES after_sale_main_info(id),
        FOREIGN KEY (order_main_info_id) REFERENCES order_main_info(id)
      );
      CREATE INDEX IF NOT EXISTS idx_refund_info_after_sale
        ON refund_info(after_sale_main_info_id);
      CREATE INDEX IF NOT EXISTS idx_refund_info_order
        ON refund_info(order_main_info_id);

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
