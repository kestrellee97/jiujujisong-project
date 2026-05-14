import { getStateDb, loadStateEntries } from "./state-store.js";
import { createMapStoreRepository } from "./map-store-repository.js";

function now() {
  return Date.now();
}

export function createRiskControlRepository() {
  const db = getStateDb();
  const repository = createMapStoreRepository({
    db,
    loadLegacyEntries: loadStateEntries,
    stores: [
      {
        name: "riskPolicyConfig",
        table: "risk_policy_config",
        keyColumn: "config_key",
        legacyKey: "riskPolicyConfig",
        insertSql: `
          INSERT INTO risk_policy_config (config_key, updated_at, payload_json)
          VALUES (?, ?, ?)
        `,
        toRow: (configKey, config) => [
          String(configKey || ""),
          Number(config?.updatedAt || now()),
          JSON.stringify(config || {})
        ]
      },
      {
        name: "userRiskLabels",
        table: "risk_user_labels",
        keyColumn: "user_id",
        legacyKey: "riskUserLabels",
        insertSql: `
          INSERT INTO risk_user_labels (user_id, label, updated_at, payload_json)
          VALUES (?, ?, ?, ?)
        `,
        toRow: (userId, profile) => [
          String(userId || ""),
          String(profile?.label || "NONE"),
          Number(profile?.updatedAt || now()),
          JSON.stringify(profile || {})
        ]
      },
      {
        name: "deviceRiskProfiles",
        table: "risk_device_profiles",
        keyColumn: "device_fingerprint",
        legacyKey: "riskDeviceProfiles",
        insertSql: `
          INSERT INTO risk_device_profiles (device_fingerprint, score, label, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (fingerprint, profile) => [
          String(fingerprint || ""),
          Math.max(0, Math.trunc(Number(profile?.score || 0))),
          String(profile?.label || "NONE"),
          Number(profile?.updatedAt || now()),
          JSON.stringify(profile || {})
        ]
      },
      {
        name: "cityCompliancePolicies",
        table: "risk_city_compliance_policies",
        keyColumn: "city",
        legacyKey: "cityCompliancePolicies",
        insertSql: `
          INSERT INTO risk_city_compliance_policies (city, enabled, allow_sale, updated_at, payload_json)
          VALUES (?, ?, ?, ?, ?)
        `,
        toRow: (city, policy) => [
          String(city || ""),
          policy?.enabled ? 1 : 0,
          policy?.allowSale ? 1 : 0,
          Number(policy?.updatedAt || now()),
          JSON.stringify(policy || {})
        ]
      },
      {
        name: "riskEvaluationLogs",
        table: "risk_evaluation_logs",
        keyColumn: "log_id",
        legacyKey: "riskEvaluationLogs",
        insertSql: `
          INSERT INTO risk_evaluation_logs (log_id, allowed, code, user_id, city, created_at, payload_json)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        toRow: (logId, log) => [
          String(logId || ""),
          log?.allowed ? 1 : 0,
          String(log?.code || ""),
          String(log?.userId || ""),
          String(log?.city || ""),
          Number(log?.createdAt || now()),
          JSON.stringify(log || {})
        ]
      }
    ]
  });
  return {
    riskPolicyConfig: repository.maps.riskPolicyConfig,
    userRiskLabels: repository.maps.userRiskLabels,
    deviceRiskProfiles: repository.maps.deviceRiskProfiles,
    cityCompliancePolicies: repository.maps.cityCompliancePolicies,
    riskEvaluationLogs: repository.maps.riskEvaluationLogs,
    persist: repository.persist
  };
}
