// admin-miniprogram 版本 —— 后台角色（ops / warehouse / merchant / finance / admin），不含 customer。
// runtime apply*/resolve* shape 与 C 端 miniprogram/utils/permission.js 完全一致，仅角色枚举与 fallback 不同。

export const ROLE_PERMISSIONS = {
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

export const ROLE_MENU_PERMISSIONS = {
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

export const ROLE_BUTTON_PERMISSIONS = {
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

export const ROLE_DATA_SCOPE = {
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

const DEFAULT_ROLE = "ops";

let runtimePolicy = { ...ROLE_PERMISSIONS };
let runtimeMenuPolicy = { ...ROLE_MENU_PERMISSIONS };
let runtimeButtonPolicy = { ...ROLE_BUTTON_PERMISSIONS };
let runtimeDataScopePolicy = { ...ROLE_DATA_SCOPE };
let runtimeMeta = {
  version: "local-default",
  effectiveAt: "",
  features: {},
  experiments: {}
};

export function applyPermissionPolicy(policy = {}) {
  if (!policy || typeof policy !== "object") {
    return runtimePolicy;
  }
  const merged = { ...ROLE_PERMISSIONS };
  for (const [role, permissions] of Object.entries(policy)) {
    const normalizedRole = String(role || "").trim().toLowerCase();
    if (!normalizedRole || typeof permissions !== "object" || permissions === null) {
      continue;
    }
    merged[normalizedRole] = {
      ...(merged[normalizedRole] || ROLE_PERMISSIONS[DEFAULT_ROLE]),
      ...permissions
    };
  }
  runtimePolicy = merged;
  return runtimePolicy;
}

export function applyPermissionMeta(meta = {}) {
  runtimeMeta = {
    ...runtimeMeta,
    version: String(meta.version || runtimeMeta.version || "local-default"),
    effectiveAt: String(meta.effectiveAt || runtimeMeta.effectiveAt || ""),
    features: typeof meta.features === "object" && meta.features ? meta.features : runtimeMeta.features,
    experiments:
      typeof meta.experiments === "object" && meta.experiments
        ? meta.experiments
        : runtimeMeta.experiments
  };
  return runtimeMeta;
}

export function applyPermissionMenuPolicy(policy = {}) {
  if (!policy || typeof policy !== "object") {
    return runtimeMenuPolicy;
  }
  const merged = { ...ROLE_MENU_PERMISSIONS };
  for (const [role, menus] of Object.entries(policy)) {
    const normalizedRole = String(role || "").trim().toLowerCase();
    if (!normalizedRole || typeof menus !== "object" || menus === null) {
      continue;
    }
    merged[normalizedRole] = {
      ...(merged[normalizedRole] || ROLE_MENU_PERMISSIONS[DEFAULT_ROLE]),
      ...menus
    };
  }
  runtimeMenuPolicy = merged;
  return runtimeMenuPolicy;
}

export function applyPermissionButtonPolicy(policy = {}) {
  if (!policy || typeof policy !== "object") {
    return runtimeButtonPolicy;
  }
  const merged = { ...ROLE_BUTTON_PERMISSIONS };
  for (const [role, buttons] of Object.entries(policy)) {
    const normalizedRole = String(role || "").trim().toLowerCase();
    if (!normalizedRole || typeof buttons !== "object" || buttons === null) {
      continue;
    }
    merged[normalizedRole] = {
      ...(merged[normalizedRole] || ROLE_BUTTON_PERMISSIONS[DEFAULT_ROLE]),
      ...buttons
    };
  }
  runtimeButtonPolicy = merged;
  return runtimeButtonPolicy;
}

function normalizeDataScopeItem(raw = {}, fallback = {}) {
  const scopeTypeRaw = String(raw.scopeType || fallback.scopeType || "ALL")
    .trim()
    .toUpperCase();
  const scopeType = ["ALL", "WAREHOUSE", "CITY", "SELF"].includes(scopeTypeRaw)
    ? scopeTypeRaw
    : "ALL";
  const normalizeArray = (value, fallbackValue = []) =>
    Array.from(
      new Set(
        (Array.isArray(value) ? value : fallbackValue)
          .map((item) => String(item || "").trim())
          .filter(Boolean)
      )
    );
  return {
    scopeType,
    warehouseIds: normalizeArray(raw.warehouseIds, fallback.warehouseIds || []),
    cityCodes: normalizeArray(raw.cityCodes, fallback.cityCodes || [])
  };
}

export function applyPermissionDataScopePolicy(policy = {}) {
  if (!policy || typeof policy !== "object") {
    return runtimeDataScopePolicy;
  }
  const merged = { ...ROLE_DATA_SCOPE };
  for (const [role, scope] of Object.entries(policy)) {
    const normalizedRole = String(role || "").trim().toLowerCase();
    if (!normalizedRole || typeof scope !== "object" || scope === null) {
      continue;
    }
    merged[normalizedRole] = normalizeDataScopeItem(
      scope,
      merged[normalizedRole] || ROLE_DATA_SCOPE[DEFAULT_ROLE]
    );
  }
  runtimeDataScopePolicy = merged;
  return runtimeDataScopePolicy;
}

export function applyPermissionSnapshot(snapshot = {}) {
  applyPermissionPolicy(snapshot.policy || {});
  applyPermissionMenuPolicy(snapshot.menuPolicy || {});
  applyPermissionButtonPolicy(snapshot.buttonPolicy || {});
  applyPermissionDataScopePolicy(snapshot.dataScopePolicy || {});
  applyPermissionMeta({
    version: snapshot.version,
    effectiveAt: snapshot.effectiveAt,
    features: snapshot.features,
    experiments: snapshot.experiments
  });
  return {
    policy: runtimePolicy,
    meta: runtimeMeta
  };
}

export function getPermissionMeta() {
  return runtimeMeta;
}

export function resolveRolePermissions(role = DEFAULT_ROLE) {
  const normalizedRole = String(role || DEFAULT_ROLE).trim().toLowerCase();
  return runtimePolicy[normalizedRole] || runtimePolicy[DEFAULT_ROLE] || ROLE_PERMISSIONS[DEFAULT_ROLE];
}

export function resolveRoleMenuPermissions(role = DEFAULT_ROLE) {
  const normalizedRole = String(role || DEFAULT_ROLE).trim().toLowerCase();
  return (
    runtimeMenuPolicy[normalizedRole] ||
    runtimeMenuPolicy[DEFAULT_ROLE] ||
    ROLE_MENU_PERMISSIONS[DEFAULT_ROLE]
  );
}

export function resolveRoleButtonPermissions(role = DEFAULT_ROLE) {
  const normalizedRole = String(role || DEFAULT_ROLE).trim().toLowerCase();
  return (
    runtimeButtonPolicy[normalizedRole] ||
    runtimeButtonPolicy[DEFAULT_ROLE] ||
    ROLE_BUTTON_PERMISSIONS[DEFAULT_ROLE]
  );
}

export function resolveRoleDataScope(role = DEFAULT_ROLE) {
  const normalizedRole = String(role || DEFAULT_ROLE).trim().toLowerCase();
  return (
    runtimeDataScopePolicy[normalizedRole] ||
    runtimeDataScopePolicy[DEFAULT_ROLE] ||
    ROLE_DATA_SCOPE[DEFAULT_ROLE]
  );
}
