// V2 重构 M7.1：permission 域抽出
// 来源：backend/src/permission-policy.js 整体搬迁（441 行，3 export，业务行为零变化）
// Doc 偏离：plan §3.2 设想"拆功能/菜单/数据范围 3 个 service"，但仅 3 个 export
// 三拆每文件 1 export 过度抽象 —— 直搬单文件保留 internal 内聚。

import { createHash } from "node:crypto";
import { createPermissionPolicyRepository } from "../../repositories/permission-policy-repository.js";

const POLICY_STATE_KEY = "permissionPolicyConfig";
const POLICY_ENTRY_KEY = "config";
const policyRepository = createPermissionPolicyRepository();
const ROLES = ["customer", "ops", "warehouse", "merchant", "finance", "admin"];
const PERMISSION_KEYS = [
  "dispatchBoardAccess",
  "dispatchManage",
  "aftersaleReview",
  "aftersaleProgress",
  "aftersaleRefundRequest",
  "refundMockCallback",
  "auditLogsAccess"
];
const MENU_KEYS = [
  "orderList",
  "dispatchBoard",
  "afterSaleConsole",
  "auditLogs",
  "opsDashboard",
  "configCenter"
];
const BUTTON_KEYS = [
  "refreshOrders",
  "openDispatchBoard",
  "openAfterSaleConsole",
  "openAuditLogs",
  "refreshOpsDashboard",
  "updateRiskPolicy",
  "updateMarketingConfig",
  "updatePermissionPolicy"
];

const DEFAULT_ROLE_POLICY = {
  customer: {
    dispatchBoardAccess: false,
    dispatchManage: false,
    aftersaleReview: false,
    aftersaleProgress: false,
    aftersaleRefundRequest: false,
    refundMockCallback: false,
    auditLogsAccess: false
  },
  ops: {
    dispatchBoardAccess: true,
    dispatchManage: true,
    aftersaleReview: true,
    aftersaleProgress: true,
    aftersaleRefundRequest: false,
    refundMockCallback: false,
    auditLogsAccess: true
  },
  warehouse: {
    dispatchBoardAccess: true,
    dispatchManage: true,
    aftersaleReview: false,
    aftersaleProgress: true,
    aftersaleRefundRequest: false,
    refundMockCallback: false,
    auditLogsAccess: false
  },
  merchant: {
    dispatchBoardAccess: true,
    dispatchManage: true,
    aftersaleReview: true,
    aftersaleProgress: true,
    aftersaleRefundRequest: false,
    refundMockCallback: false,
    auditLogsAccess: false
  },
  finance: {
    dispatchBoardAccess: false,
    dispatchManage: false,
    aftersaleReview: false,
    aftersaleProgress: true,
    aftersaleRefundRequest: true,
    refundMockCallback: true,
    auditLogsAccess: true
  },
  admin: {
    dispatchBoardAccess: true,
    dispatchManage: true,
    aftersaleReview: true,
    aftersaleProgress: true,
    aftersaleRefundRequest: true,
    refundMockCallback: true,
    auditLogsAccess: true
  }
};

const DEFAULT_FEATURES = {
  frontendRoleGuard: true,
  dispatchBoardReadonlyMode: true,
  aftersaleActionGuard: true,
  auditLogGuard: true
};

const DEFAULT_ROLE_MENU_POLICY = {
  customer: {
    orderList: true,
    dispatchBoard: false,
    afterSaleConsole: false,
    auditLogs: false,
    opsDashboard: false,
    configCenter: false
  },
  ops: {
    orderList: true,
    dispatchBoard: true,
    afterSaleConsole: true,
    auditLogs: true,
    opsDashboard: true,
    configCenter: true
  },
  warehouse: {
    orderList: true,
    dispatchBoard: true,
    afterSaleConsole: true,
    auditLogs: false,
    opsDashboard: false,
    configCenter: false
  },
  merchant: {
    orderList: true,
    dispatchBoard: true,
    afterSaleConsole: true,
    auditLogs: false,
    opsDashboard: false,
    configCenter: false
  },
  finance: {
    orderList: true,
    dispatchBoard: false,
    afterSaleConsole: true,
    auditLogs: true,
    opsDashboard: true,
    configCenter: false
  },
  admin: {
    orderList: true,
    dispatchBoard: true,
    afterSaleConsole: true,
    auditLogs: true,
    opsDashboard: true,
    configCenter: true
  }
};

const DEFAULT_ROLE_BUTTON_POLICY = {
  customer: {
    refreshOrders: true,
    openDispatchBoard: false,
    openAfterSaleConsole: false,
    openAuditLogs: false,
    refreshOpsDashboard: false,
    updateRiskPolicy: false,
    updateMarketingConfig: false,
    updatePermissionPolicy: false
  },
  ops: {
    refreshOrders: true,
    openDispatchBoard: true,
    openAfterSaleConsole: true,
    openAuditLogs: true,
    refreshOpsDashboard: true,
    updateRiskPolicy: true,
    updateMarketingConfig: true,
    updatePermissionPolicy: false
  },
  warehouse: {
    refreshOrders: true,
    openDispatchBoard: true,
    openAfterSaleConsole: true,
    openAuditLogs: false,
    refreshOpsDashboard: false,
    updateRiskPolicy: false,
    updateMarketingConfig: false,
    updatePermissionPolicy: false
  },
  merchant: {
    refreshOrders: true,
    openDispatchBoard: true,
    openAfterSaleConsole: true,
    openAuditLogs: false,
    refreshOpsDashboard: false,
    updateRiskPolicy: false,
    updateMarketingConfig: false,
    updatePermissionPolicy: false
  },
  finance: {
    refreshOrders: true,
    openDispatchBoard: false,
    openAfterSaleConsole: true,
    openAuditLogs: true,
    refreshOpsDashboard: true,
    updateRiskPolicy: false,
    updateMarketingConfig: false,
    updatePermissionPolicy: false
  },
  admin: {
    refreshOrders: true,
    openDispatchBoard: true,
    openAfterSaleConsole: true,
    openAuditLogs: true,
    refreshOpsDashboard: true,
    updateRiskPolicy: true,
    updateMarketingConfig: true,
    updatePermissionPolicy: true
  }
};

const DEFAULT_ROLE_DATA_SCOPE_POLICY = {
  customer: {
    scopeType: "SELF",
    warehouseIds: [],
    cityCodes: []
  },
  ops: {
    scopeType: "ALL",
    warehouseIds: [],
    cityCodes: []
  },
  warehouse: {
    scopeType: "WAREHOUSE",
    warehouseIds: [],
    cityCodes: []
  },
  merchant: {
    scopeType: "WAREHOUSE",
    warehouseIds: [],
    cityCodes: []
  },
  finance: {
    scopeType: "ALL",
    warehouseIds: [],
    cityCodes: []
  },
  admin: {
    scopeType: "ALL",
    warehouseIds: [],
    cityCodes: []
  }
};

const DEFAULT_CONFIG = {
  version: String(process.env.PERMISSION_POLICY_VERSION || "2026-04-22.v3"),
  effectiveAt: String(process.env.PERMISSION_POLICY_EFFECTIVE_AT || new Date().toISOString()),
  policy: DEFAULT_ROLE_POLICY,
  menuPolicy: DEFAULT_ROLE_MENU_POLICY,
  buttonPolicy: DEFAULT_ROLE_BUTTON_POLICY,
  dataScopePolicy: DEFAULT_ROLE_DATA_SCOPE_POLICY,
  features: DEFAULT_FEATURES,
  rolloutPercent: Math.max(
    0,
    Math.min(100, Number(process.env.PERMISSION_HINTS_V2_ROLLOUT || 100))
  ),
  updatedAt: Date.now()
};

function cloneJson(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_err) {
    return {};
  }
}

function normalizeRolePolicy(inputPolicy = {}) {
  const output = {};
  for (const role of ROLES) {
    const rawRole = inputPolicy[role] || {};
    const merged = {};
    for (const key of PERMISSION_KEYS) {
      merged[key] = Boolean(
        rawRole[key] !== undefined ? rawRole[key] : DEFAULT_ROLE_POLICY[role][key]
      );
    }
    output[role] = merged;
  }
  return output;
}

function normalizeRoleMenuPolicy(inputPolicy = {}) {
  const output = {};
  for (const role of ROLES) {
    const rawRole = inputPolicy[role] || {};
    const merged = {};
    for (const key of MENU_KEYS) {
      merged[key] = Boolean(
        rawRole[key] !== undefined ? rawRole[key] : DEFAULT_ROLE_MENU_POLICY[role][key]
      );
    }
    output[role] = merged;
  }
  return output;
}

function normalizeRoleButtonPolicy(inputPolicy = {}) {
  const output = {};
  for (const role of ROLES) {
    const rawRole = inputPolicy[role] || {};
    const merged = {};
    for (const key of BUTTON_KEYS) {
      merged[key] = Boolean(
        rawRole[key] !== undefined ? rawRole[key] : DEFAULT_ROLE_BUTTON_POLICY[role][key]
      );
    }
    output[role] = merged;
  }
  return output;
}

function normalizeDataScopeItem(raw = {}, fallback = {}) {
  const scopeTypeRaw = String(raw.scopeType || fallback.scopeType || "ALL")
    .trim()
    .toUpperCase();
  const scopeType = ["ALL", "WAREHOUSE", "CITY", "SELF"].includes(scopeTypeRaw)
    ? scopeTypeRaw
    : "ALL";
  const normalizeArray = (value, fallbackValue = []) => {
    const source = Array.isArray(value) ? value : fallbackValue;
    return Array.from(
      new Set(
        source
          .map((item) => String(item || "").trim())
          .filter(Boolean)
      )
    );
  };
  return {
    scopeType,
    warehouseIds: normalizeArray(raw.warehouseIds, fallback.warehouseIds || []),
    cityCodes: normalizeArray(raw.cityCodes, fallback.cityCodes || [])
  };
}

function normalizeRoleDataScopePolicy(inputPolicy = {}) {
  const output = {};
  for (const role of ROLES) {
    output[role] = normalizeDataScopeItem(inputPolicy[role] || {}, DEFAULT_ROLE_DATA_SCOPE_POLICY[role]);
  }
  return output;
}

function normalizeFeatures(inputFeatures = {}) {
  const base = { ...DEFAULT_FEATURES };
  if (inputFeatures && typeof inputFeatures === "object") {
    for (const [key, value] of Object.entries(inputFeatures)) {
      base[String(key)] = Boolean(value);
    }
  }
  return base;
}

function normalizeConfig(raw = {}) {
  return {
    version: String(raw.version || DEFAULT_CONFIG.version),
    effectiveAt: String(raw.effectiveAt || DEFAULT_CONFIG.effectiveAt),
    policy: normalizeRolePolicy(raw.policy || DEFAULT_ROLE_POLICY),
    menuPolicy: normalizeRoleMenuPolicy(raw.menuPolicy || DEFAULT_ROLE_MENU_POLICY),
    buttonPolicy: normalizeRoleButtonPolicy(raw.buttonPolicy || DEFAULT_ROLE_BUTTON_POLICY),
    dataScopePolicy: normalizeRoleDataScopePolicy(raw.dataScopePolicy || DEFAULT_ROLE_DATA_SCOPE_POLICY),
    features: normalizeFeatures(raw.features || DEFAULT_FEATURES),
    rolloutPercent: Math.max(0, Math.min(100, Number(raw.rolloutPercent || DEFAULT_CONFIG.rolloutPercent))),
    updatedAt: Number(raw.updatedAt || Date.now())
  };
}

function loadStoredConfig() {
  const stored = policyRepository.loadConfig({
    entryKey: POLICY_ENTRY_KEY,
    legacyStateKey: POLICY_STATE_KEY
  });
  return normalizeConfig(stored || DEFAULT_CONFIG);
}

let permissionConfig = loadStoredConfig();
persistConfig();

function persistConfig() {
  policyRepository.saveConfig({
    entryKey: POLICY_ENTRY_KEY,
    updatedAt: Number(permissionConfig?.updatedAt || Date.now()),
    config: permissionConfig
  });
}

export function getPermissionPolicyAdminView() {
  return cloneJson(permissionConfig);
}

function computeStableRolloutPercent(seed) {
  const hash = createHash("sha256")
    .update(String(seed || "default"))
    .digest("hex")
    .slice(0, 8);
  const intValue = Number.parseInt(hash, 16);
  if (!Number.isFinite(intValue)) {
    return 100;
  }
  return intValue % 100;
}

export function resolvePermissionSnapshot({ role = "customer", operator = "anonymous" } = {}) {
  const normalizedRole = ROLES.includes(String(role || "").toLowerCase())
    ? String(role).toLowerCase()
    : "customer";
  const normalizedOperator = String(operator || "anonymous").toLowerCase();
  const current = permissionConfig.policy[normalizedRole] || permissionConfig.policy.customer;
  const currentMenu =
    permissionConfig.menuPolicy[normalizedRole] || permissionConfig.menuPolicy.customer;
  const currentButtons =
    permissionConfig.buttonPolicy[normalizedRole] || permissionConfig.buttonPolicy.customer;
  const currentDataScope =
    permissionConfig.dataScopePolicy[normalizedRole] || permissionConfig.dataScopePolicy.customer;
  const bucket = computeStableRolloutPercent(`${normalizedRole}:${normalizedOperator}`);
  const experiments = {
    permissionHintsV2: bucket < Number(permissionConfig.rolloutPercent || 0)
  };
  return {
    version: permissionConfig.version,
    effectiveAt: permissionConfig.effectiveAt,
    role: normalizedRole,
    current,
    currentMenu,
    currentButtons,
    currentDataScope,
    policy: permissionConfig.policy,
    menuPolicy: permissionConfig.menuPolicy,
    buttonPolicy: permissionConfig.buttonPolicy,
    dataScopePolicy: permissionConfig.dataScopePolicy,
    features: permissionConfig.features,
    experiments,
    cohort: {
      name: "permission_hints_v2",
      rolloutPercent: Number(permissionConfig.rolloutPercent || 0),
      bucket
    }
  };
}

export function updatePermissionPolicyConfig(input = {}) {
  const next = normalizeConfig({
    ...permissionConfig,
    ...input,
    policy:
      input.policy && typeof input.policy === "object"
        ? { ...permissionConfig.policy, ...input.policy }
        : permissionConfig.policy,
    menuPolicy:
      input.menuPolicy && typeof input.menuPolicy === "object"
        ? { ...permissionConfig.menuPolicy, ...input.menuPolicy }
        : permissionConfig.menuPolicy,
    buttonPolicy:
      input.buttonPolicy && typeof input.buttonPolicy === "object"
        ? { ...permissionConfig.buttonPolicy, ...input.buttonPolicy }
        : permissionConfig.buttonPolicy,
    dataScopePolicy:
      input.dataScopePolicy && typeof input.dataScopePolicy === "object"
        ? { ...permissionConfig.dataScopePolicy, ...input.dataScopePolicy }
        : permissionConfig.dataScopePolicy,
    features:
      input.features && typeof input.features === "object"
        ? { ...permissionConfig.features, ...input.features }
        : permissionConfig.features,
    updatedAt: Date.now()
  });
  permissionConfig = next;
  persistConfig();
  return getPermissionPolicyAdminView();
}
