export const ROLE_PERMISSIONS = {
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
      ...(merged[normalizedRole] || ROLE_PERMISSIONS.customer),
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
      ...(merged[normalizedRole] || ROLE_MENU_PERMISSIONS.customer),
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
      ...(merged[normalizedRole] || ROLE_BUTTON_PERMISSIONS.customer),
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
      merged[normalizedRole] || ROLE_DATA_SCOPE.customer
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

export function resolveRolePermissions(role = "customer") {
  const normalizedRole = String(role || "customer").trim().toLowerCase();
  return runtimePolicy[normalizedRole] || runtimePolicy.customer || ROLE_PERMISSIONS.customer;
}

export function resolveRoleMenuPermissions(role = "customer") {
  const normalizedRole = String(role || "customer").trim().toLowerCase();
  return (
    runtimeMenuPolicy[normalizedRole] ||
    runtimeMenuPolicy.customer ||
    ROLE_MENU_PERMISSIONS.customer
  );
}

export function resolveRoleButtonPermissions(role = "customer") {
  const normalizedRole = String(role || "customer").trim().toLowerCase();
  return (
    runtimeButtonPolicy[normalizedRole] ||
    runtimeButtonPolicy.customer ||
    ROLE_BUTTON_PERMISSIONS.customer
  );
}

export function resolveRoleDataScope(role = "customer") {
  const normalizedRole = String(role || "customer").trim().toLowerCase();
  return runtimeDataScopePolicy[normalizedRole] || runtimeDataScopePolicy.customer || ROLE_DATA_SCOPE.customer;
}
