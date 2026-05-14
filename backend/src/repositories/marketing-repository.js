import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createMarketingRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "fullReductionRules",
        table: "marketing_full_reduction_rules",
        keyColumn: "rule_id",
        legacyKey: "marketingFullReductionRules",
        insertSql: `
          INSERT INTO marketing_full_reduction_rules (
            rule_id, status, city, warehouse_id, start_at, end_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (ruleId, rule) => [
          String(ruleId || ""),
          String(rule?.status || "ACTIVE"),
          String(rule?.city || ""),
          String(rule?.warehouseId || ""),
          Number(rule?.startAt || 0),
          Number(rule?.endAt || 0),
          Number(rule?.updatedAt || now()),
          JSON.stringify(rule || {})
        ]
      },
      {
        name: "abExperiments",
        table: "marketing_ab_experiments",
        keyColumn: "experiment_id",
        legacyKey: "marketingAbExperiments",
        insertSql: `
          INSERT INTO marketing_ab_experiments (
            experiment_id, status, start_at, end_at, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (experimentId, item) => [
          String(experimentId || ""),
          String(item?.status || "ACTIVE"),
          Number(item?.startAt || 0),
          Number(item?.endAt || 0),
          Number(item?.updatedAt || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "abAssignments",
        table: "marketing_ab_assignments",
        keyColumn: "assignment_key",
        legacyKey: "marketingAbAssignments",
        insertSql: `
          INSERT INTO marketing_ab_assignments (
            assignment_key, experiment_id, user_id, variant, assigned_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (assignmentKey, item) => [
          String(assignmentKey || ""),
          String(item?.experimentId || ""),
          String(item?.userId || ""),
          String(item?.variant || ""),
          Number(item?.assignedAt || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "abExperimentStats",
        table: "marketing_ab_stats",
        keyColumn: "stat_key",
        legacyKey: "marketingAbExperimentStats",
        insertSql: `
          INSERT INTO marketing_ab_stats (
            stat_key, day, experiment_id, variant, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (statKey, item) => [
          String(statKey || ""),
          String(item?.day || ""),
          String(item?.experimentId || ""),
          String(item?.variant || ""),
          Number(item?.updatedAt || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "abExposureEventIndex",
        table: "marketing_ab_exposure_events",
        keyColumn: "event_key",
        legacyKey: "marketingAbExposureEventIndex",
        insertSql: `
          INSERT INTO marketing_ab_exposure_events (
            event_key, experiment_id, user_id, variant, ts, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (eventKey, item) => [
          String(eventKey || ""),
          String(item?.experimentId || ""),
          String(item?.userId || ""),
          String(item?.variant || ""),
          Number(item?.ts || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "abConversionEventIndex",
        table: "marketing_ab_conversion_events",
        keyColumn: "event_key",
        legacyKey: "marketingAbConversionEventIndex",
        insertSql: `
          INSERT INTO marketing_ab_conversion_events (
            event_key, experiment_id, user_id, variant, order_id, ts, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (eventKey, item) => [
          String(eventKey || ""),
          String(item?.experimentId || ""),
          String(item?.userId || ""),
          String(item?.variant || ""),
          String(item?.orderId || ""),
          Number(item?.ts || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "channelStats",
        table: "marketing_channel_stats",
        keyColumn: "stat_key",
        legacyKey: "marketingChannelStats",
        insertSql: `
          INSERT INTO marketing_channel_stats (
            stat_key, day, channel_code, updated_at, payload_json
          ) VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (statKey, item) => [
          String(statKey || ""),
          String(item?.day || ""),
          String(item?.channelCode || ""),
          Number(item?.updatedAt || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "channelEventIndex",
        table: "marketing_channel_events",
        keyColumn: "event_key",
        legacyKey: "marketingChannelEventIndex",
        insertSql: `
          INSERT INTO marketing_channel_events (
            event_key, channel_code, event_type, order_id, ts, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        toRow: (eventKey, item) => [
          String(eventKey || ""),
          String(item?.channelCode || ""),
          String(item?.eventType || ""),
          String(item?.orderId || ""),
          Number(item?.ts || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "newUserGiftConfigMap",
        table: "marketing_new_user_gift_config",
        keyColumn: "config_key",
        legacyKey: "marketingNewUserGiftConfig",
        insertSql: `
          INSERT INTO marketing_new_user_gift_config (config_key, updated_at, payload_json)
          VALUES (?, ?, ?)
        `,
        toRow: (configKey, item) => [
          String(configKey || ""),
          Number(item?.updatedAt || now()),
          JSON.stringify(item || {})
        ]
      },
      {
        name: "newUserGiftClaims",
        table: "marketing_new_user_gift_claims",
        keyColumn: "claim_key",
        legacyKey: "marketingNewUserGiftClaims",
        insertSql: `
          INSERT INTO marketing_new_user_gift_claims (
            claim_key, campaign_id, user_id, claimed_at, payload_json
          ) VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (claimKey, item) => [
          String(claimKey || ""),
          String(item?.campaignId || ""),
          String(item?.userId || ""),
          Number(item?.claimedAt || now()),
          JSON.stringify(item || {})
        ]
      }
    ]
  });

  return {
    fullReductionRules: repository.maps.fullReductionRules,
    abExperiments: repository.maps.abExperiments,
    abAssignments: repository.maps.abAssignments,
    abExperimentStats: repository.maps.abExperimentStats,
    abExposureEventIndex: repository.maps.abExposureEventIndex,
    abConversionEventIndex: repository.maps.abConversionEventIndex,
    channelStats: repository.maps.channelStats,
    channelEventIndex: repository.maps.channelEventIndex,
    newUserGiftConfigMap: repository.maps.newUserGiftConfigMap,
    newUserGiftClaims: repository.maps.newUserGiftClaims,
    persist: repository.persist
  };
}
