import {
  getActorContext,
  getOpsConfigCenter,
  getOpsDashboardOverview,
  getPermissionPolicy,
  previewOrderStateMachineConfig,
  updateOrderStateMachineConfig,
  updateOpsConfigCenterNewUserGift,
  updateOpsConfigCenterPermissionPolicy,
  updateOpsConfigCenterRiskPolicy
} from "../../utils/api";
import {
  ROLE_BUTTON_PERMISSIONS,
  ROLE_DATA_SCOPE,
  ROLE_MENU_PERMISSIONS,
  applyPermissionSnapshot,
  resolveRoleButtonPermissions,
  resolveRoleDataScope,
  resolveRoleMenuPermissions
} from "../../utils/permission";

const WINDOW_DAY_OPTIONS = [
  { label: "近1天", value: 1 },
  { label: "近3天", value: 3 },
  { label: "近7天", value: 7 },
  { label: "近14天", value: 14 },
  { label: "近30天", value: 30 }
];
const ROLE_OPTIONS = [
  { label: "用户(customer)", value: "customer" },
  { label: "运营(ops)", value: "ops" },
  { label: "店铺履约(warehouse)", value: "warehouse" },
  { label: "财务(finance)", value: "finance" },
  { label: "管理员(admin)", value: "admin" }
];
const MENU_ITEM_DEFS = [
  { key: "orderList", label: "订单列表" },
  { key: "dispatchBoard", label: "履约看板" },
  { key: "afterSaleConsole", label: "售后控制台" },
  { key: "auditLogs", label: "审计日志" },
  { key: "opsDashboard", label: "运营看板" },
  { key: "configCenter", label: "配置中心" }
];
const BUTTON_ITEM_DEFS = [
  { key: "refreshOrders", label: "刷新订单" },
  { key: "openDispatchBoard", label: "进入履约看板" },
  { key: "openAfterSaleConsole", label: "进入售后控制台" },
  { key: "openAuditLogs", label: "进入审计日志" },
  { key: "refreshOpsDashboard", label: "刷新运营看板" },
  { key: "updateRiskPolicy", label: "修改风控配置" },
  { key: "updateMarketingConfig", label: "修改营销配置" },
  { key: "updatePermissionPolicy", label: "修改权限策略" }
];
const DATA_SCOPE_TYPE_OPTIONS = [
  { label: "全部数据(ALL)", value: "ALL" },
  { label: "店铺域(WAREHOUSE)", value: "WAREHOUSE" },
  { label: "城市域(CITY)", value: "CITY" },
  { label: "本人数据(SELF)", value: "SELF" }
];
const ROLE_VALUES = ROLE_OPTIONS.map((item) => item.value);

function toPercentText(value) {
  const num = Number(value || 0);
  return `${(num * 100).toFixed(2)}%`;
}

function toCurrencyText(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function cloneDeep(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_err) {
    return {};
  }
}

function ensureRolePolicyMap(baseMap = {}, fallbackMap = {}) {
  const output = {};
  for (const role of ROLE_VALUES) {
    output[role] = {
      ...(fallbackMap[role] || {}),
      ...(baseMap[role] || {})
    };
  }
  return output;
}

function parseCsvList(value = "") {
  return Array.from(
    new Set(
      String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function normalizeScopeType(value, fallback = "ALL") {
  const normalized = String(value || fallback || "ALL")
    .trim()
    .toUpperCase();
  return ["ALL", "WAREHOUSE", "CITY", "SELF"].includes(normalized) ? normalized : "ALL";
}

function normalizeDataScopeItem(value = {}, fallback = {}) {
  return {
    scopeType: normalizeScopeType(value.scopeType, fallback.scopeType || "ALL"),
    warehouseIds: parseCsvList(
      Array.isArray(value.warehouseIds)
        ? value.warehouseIds.join(",")
        : Array.isArray(fallback.warehouseIds)
          ? fallback.warehouseIds.join(",")
          : ""
    ),
    cityCodes: parseCsvList(
      Array.isArray(value.cityCodes)
        ? value.cityCodes.join(",")
        : Array.isArray(fallback.cityCodes)
          ? fallback.cityCodes.join(",")
          : ""
    )
  };
}

function ensureRoleDataScopeMap(baseMap = {}, fallbackMap = {}) {
  const output = {};
  for (const role of ROLE_VALUES) {
    output[role] = normalizeDataScopeItem(baseMap[role] || {}, fallbackMap[role] || {});
  }
  return output;
}

function normalizeListForCompare(value = []) {
  return parseCsvList(Array.isArray(value) ? value.join(",") : "").sort((a, b) =>
    a.localeCompare(b)
  );
}

function formatScopeDiffLine(role, before, after) {
  const beforeScope = normalizeDataScopeItem(before || {}, {});
  const afterScope = normalizeDataScopeItem(after || {}, {});
  const beforeWarehouse = normalizeListForCompare(beforeScope.warehouseIds).join(",");
  const afterWarehouse = normalizeListForCompare(afterScope.warehouseIds).join(",");
  const beforeCity = normalizeListForCompare(beforeScope.cityCodes).join(",");
  const afterCity = normalizeListForCompare(afterScope.cityCodes).join(",");
  return `${role} 数据域 ${beforeScope.scopeType}[${beforeWarehouse || "-"}|${beforeCity || "-"}] -> ${afterScope.scopeType}[${afterWarehouse || "-"}|${afterCity || "-"}]`;
}

function buildPermissionDiffSummary({ baseline = {}, current = {}, nextRolloutPercent }) {
  const baseMenu = ensureRolePolicyMap(baseline.menuPolicy || {}, ROLE_MENU_PERMISSIONS);
  const nextMenu = ensureRolePolicyMap(current.menuPolicy || {}, ROLE_MENU_PERMISSIONS);
  const baseButton = ensureRolePolicyMap(baseline.buttonPolicy || {}, ROLE_BUTTON_PERMISSIONS);
  const nextButton = ensureRolePolicyMap(current.buttonPolicy || {}, ROLE_BUTTON_PERMISSIONS);
  const baseScope = ensureRoleDataScopeMap(baseline.dataScopePolicy || {}, ROLE_DATA_SCOPE);
  const nextScope = ensureRoleDataScopeMap(current.dataScopePolicy || {}, ROLE_DATA_SCOPE);
  const lines = [];
  let menuChanged = 0;
  let buttonChanged = 0;
  let scopeChanged = 0;
  const changedRoleSet = new Set();
  for (const role of ROLE_VALUES) {
    for (const item of MENU_ITEM_DEFS) {
      const before = Boolean(baseMenu[role]?.[item.key]);
      const after = Boolean(nextMenu[role]?.[item.key]);
      if (before !== after) {
        menuChanged += 1;
        changedRoleSet.add(role);
        lines.push(`${role} 菜单 ${item.key}: ${before ? "ON" : "OFF"} -> ${after ? "ON" : "OFF"}`);
      }
    }
    for (const item of BUTTON_ITEM_DEFS) {
      const before = Boolean(baseButton[role]?.[item.key]);
      const after = Boolean(nextButton[role]?.[item.key]);
      if (before !== after) {
        buttonChanged += 1;
        changedRoleSet.add(role);
        lines.push(`${role} 按钮 ${item.key}: ${before ? "ON" : "OFF"} -> ${after ? "ON" : "OFF"}`);
      }
    }
    const beforeScope = normalizeDataScopeItem(baseScope[role] || {}, ROLE_DATA_SCOPE[role] || {});
    const afterScope = normalizeDataScopeItem(nextScope[role] || {}, ROLE_DATA_SCOPE[role] || {});
    const sameScopeType = beforeScope.scopeType === afterScope.scopeType;
    const sameWarehouse =
      normalizeListForCompare(beforeScope.warehouseIds).join(",") ===
      normalizeListForCompare(afterScope.warehouseIds).join(",");
    const sameCity =
      normalizeListForCompare(beforeScope.cityCodes).join(",") ===
      normalizeListForCompare(afterScope.cityCodes).join(",");
    if (!sameScopeType || !sameWarehouse || !sameCity) {
      scopeChanged += 1;
      changedRoleSet.add(role);
      lines.push(formatScopeDiffLine(role, beforeScope, afterScope));
    }
  }
  const baselineRollout = Number(baseline.rolloutPercent || 0);
  const rolloutChanged = Number.isFinite(nextRolloutPercent)
    ? Number(nextRolloutPercent) !== baselineRollout
    : false;
  if (rolloutChanged) {
    lines.unshift(`灰度比例: ${baselineRollout}% -> ${Number(nextRolloutPercent)}%`);
  }
  return {
    hasChanges: rolloutChanged || menuChanged > 0 || buttonChanged > 0 || scopeChanged > 0,
    changedRoles: changedRoleSet.size,
    menuChanged,
    buttonChanged,
    scopeChanged,
    rolloutChanged,
    lines
  };
}

function normalizeStateToken(value = "") {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function parseStateListInput(value = "") {
  return Array.from(
    new Set(
      String(value || "")
        .replace(/\n/g, ",")
        .split(",")
        .map((item) => normalizeStateToken(item))
        .filter(Boolean)
    )
  );
}

function parseTransitionLine(line = "") {
  const normalizedLine = String(line || "")
    .trim()
    .replace(/=>/g, ",")
    .replace(/->/g, ",")
    .replace(/\|/g, ",");
  if (!normalizedLine) {
    return null;
  }
  const parts = normalizedLine
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (parts.length < 3) {
    return { ok: false, message: `格式错误：${line}` };
  }
  const [fromRaw, eventRaw, toRaw] = parts;
  const from = normalizeStateToken(fromRaw);
  const event = normalizeStateToken(eventRaw);
  const to = normalizeStateToken(toRaw);
  if (!from || !event || !to) {
    return { ok: false, message: `格式错误：${line}` };
  }
  return { ok: true, item: { from, event, to } };
}

function parseTransitionInput(value = "") {
  const lines = String(value || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const output = [];
  for (const line of lines) {
    const parsed = parseTransitionLine(line);
    if (!parsed) {
      continue;
    }
    if (!parsed.ok) {
      return parsed;
    }
    output.push(parsed.item);
  }
  return { ok: true, items: output };
}

function buildOrderStateMachineDraft({
  statesInput = "",
  transitionsInput = "",
  baseVersion = ""
} = {}) {
  const states = parseStateListInput(statesInput);
  if (states.length === 0) {
    return { ok: false, message: "请至少填写一个订单状态（states）" };
  }
  const parsedTransitions = parseTransitionInput(transitionsInput);
  if (!parsedTransitions.ok) {
    return { ok: false, message: parsedTransitions.message || "状态流转格式错误" };
  }
  const stateSet = new Set(states);
  const transitions = [];
  const duplicateKeys = new Set();
  const routeKeys = new Set();
  for (const item of parsedTransitions.items || []) {
    if (!stateSet.has(item.from) || !stateSet.has(item.to)) {
      return {
        ok: false,
        message: `流转引用了未声明状态：${item.from} --${item.event}--> ${item.to}`
      };
    }
    const routeKey = `${item.from}|${item.event}`;
    const dupKey = `${routeKey}|${item.to}`;
    if (routeKeys.has(routeKey) && !duplicateKeys.has(dupKey)) {
      return {
        ok: false,
        message: `同一 from + event 只能有一个 to：${item.from} + ${item.event}`
      };
    }
    routeKeys.add(routeKey);
    if (duplicateKeys.has(dupKey)) {
      continue;
    }
    duplicateKeys.add(dupKey);
    transitions.push(item);
  }
  if (transitions.length === 0) {
    return { ok: false, message: "请至少填写一条状态流转（transitions）" };
  }
  const previewRows = states.map((state) => {
    const outgoing = transitions
      .filter((item) => item.from === state)
      .map((item) => `${item.event} -> ${item.to}`);
    return {
      state,
      outgoingText: outgoing.length > 0 ? outgoing.join(" / ") : "无"
    };
  });
  return {
    ok: true,
    config: {
      version: String(baseVersion || `ops-${Date.now()}`),
      states,
      transitions
    },
    previewRows
  };
}

function formatStateMachineInput(config = {}) {
  const states = Array.isArray(config.states) ? config.states : [];
  const transitions = Array.isArray(config.transitions) ? config.transitions : [];
  const statesInput = states.map((item) => normalizeStateToken(item)).filter(Boolean).join(",");
  const transitionsInput = transitions
    .map((item) => {
      const from = normalizeStateToken(item?.from);
      const event = normalizeStateToken(item?.event);
      const to = normalizeStateToken(item?.to);
      return from && event && to ? `${from},${event},${to}` : "";
    })
    .filter(Boolean)
    .join("\n");
  return { statesInput, transitionsInput };
}

function showModalConfirm({ title, content, confirmText = "确认" }) {
  return new Promise((resolve) => {
    wx.showModal({
      title,
      content,
      confirmText,
      cancelText: "取消",
      success: (res) => resolve(Boolean(res?.confirm)),
      fail: () => resolve(false)
    });
  });
}

Page({
  data: {
    loadingDashboard: false,
    loadingConfig: false,
    role: "customer",
    operator: "",
    canViewOpsDashboard: false,
    canViewConfigCenter: false,
    canViewOrderStateMachine: false,
    canRefreshOpsDashboard: false,
    canUpdateRiskPolicy: false,
    canUpdateMarketingConfig: false,
    canUpdatePermissionPolicy: false,
    canUpdateOrderStateMachine: false,
    dataScopeType: "ALL",
    dataScopeWarehouseIds: [],
    dataScopeCityCodes: [],
    windowDayOptions: WINDOW_DAY_OPTIONS,
    windowDayIndex: 2,
    roleOptions: ROLE_OPTIONS,
    menuItemDefs: MENU_ITEM_DEFS,
    buttonItemDefs: BUTTON_ITEM_DEFS,
    dataScopeTypeOptions: DATA_SCOPE_TYPE_OPTIONS,
    permissionRoleIndex: 0,
    permissionMenuEntries: [],
    permissionButtonEntries: [],
    permissionScopeTypeIndex: 0,
    permissionScopeWarehouseIdsInput: "",
    permissionScopeCityCodesInput: "",
    permissionDiffSummary: null,
    permissionDraft: {
      menuPolicy: {},
      buttonPolicy: {},
      dataScopePolicy: {}
    },
    orderStateMachineConfig: null,
    orderStateMachineStatesInput: "",
    orderStateMachineTransitionsInput: "",
    orderStateMachinePreviewRows: [],
    orderStateMachineError: "",
    overviewSummary: null,
    overviewTrend: [],
    platformMetrics: null,
    dashboardScope: null,
    configCenter: null,
    rolloutPercentInput: "",
    error: ""
  },

  onLoad() {
    this.bootstrap();
  },

  onShow() {
    this.bootstrap();
  },

  async bootstrap() {
    this.setData({ error: "" });
    await this.syncPermissionPolicy();
    this.loadActorPermissionState();
    const jobs = [];
    if (this.data.canViewOpsDashboard) {
      jobs.push(this.fetchDashboardOverview());
    }
    if (this.data.canViewConfigCenter) {
      jobs.push(this.fetchConfigCenter());
    }
    if (jobs.length === 0) {
      this.setData({
        error: "当前角色无运营后台权限（需 ops/finance/admin）"
      });
      return;
    }
    await Promise.all(jobs);
  },

  async syncPermissionPolicy() {
    try {
      const snapshot = await getPermissionPolicy();
      applyPermissionSnapshot(snapshot || {});
    } catch (_err) {
      // fallback to local permission defaults
    }
  },

  loadActorPermissionState() {
    const actor = getActorContext();
    const role = String(actor.role || "customer");
    const menuPerm = resolveRoleMenuPermissions(role);
    const buttonPerm = resolveRoleButtonPermissions(role);
    const dataScope = resolveRoleDataScope(role);
    this.setData({
      role,
      operator: String(actor.operator || ""),
      canViewOpsDashboard: Boolean(menuPerm.opsDashboard),
      canViewConfigCenter: Boolean(menuPerm.configCenter),
      canViewOrderStateMachine: Boolean(menuPerm.configCenter),
      canRefreshOpsDashboard: Boolean(buttonPerm.refreshOpsDashboard),
      canUpdateRiskPolicy: Boolean(buttonPerm.updateRiskPolicy),
      canUpdateMarketingConfig: Boolean(buttonPerm.updateMarketingConfig),
      canUpdatePermissionPolicy: Boolean(buttonPerm.updatePermissionPolicy),
      canUpdateOrderStateMachine: role === "admin",
      dataScopeType: String(dataScope.scopeType || "ALL"),
      dataScopeWarehouseIds: Array.isArray(dataScope.warehouseIds) ? dataScope.warehouseIds : [],
      dataScopeCityCodes: Array.isArray(dataScope.cityCodes) ? dataScope.cityCodes : []
    });
  },

  onChangeWindowDays(event) {
    const index = Number(event.detail.value || 0);
    this.setData({ windowDayIndex: index });
    this.fetchDashboardOverview();
  },

  async fetchDashboardOverview() {
    if (!this.data.canViewOpsDashboard) {
      return;
    }
    const selected = this.data.windowDayOptions[this.data.windowDayIndex] || this.data.windowDayOptions[2];
    this.setData({ loadingDashboard: true, error: "" });
    try {
      const res = await getOpsDashboardOverview({
        windowDays: selected.value
      });
      const summary = res.business?.summary || {};
      this.setData({
        overviewSummary: {
          ...summary,
          gmvText: toCurrencyText(summary.gmv),
          avgOrderAmountText: toCurrencyText(summary.avgOrderAmount),
          conversionRateText: toPercentText(summary.conversionRate),
          cancelRateText: toPercentText(summary.cancelRate),
          onTimeFulfillmentRateText: toPercentText(summary.onTimeFulfillmentRate),
          refundRateText: toPercentText(summary.refundRate),
          complaintRateText: toPercentText(summary.complaintRate)
        },
        overviewTrend: Array.isArray(res.business?.trend) ? res.business.trend : [],
        platformMetrics: res.platform?.httpMetrics || null,
        dashboardScope: res.dataScope || null
      });
    } catch (err) {
      this.setData({ error: err.message || "加载运营看板失败" });
    } finally {
      this.setData({ loadingDashboard: false });
    }
  },

  async fetchConfigCenter() {
    if (!this.data.canViewConfigCenter) {
      return;
    }
    this.setData({ loadingConfig: true, error: "" });
    try {
      const res = await getOpsConfigCenter();
      const rolloutPercent = Number(
        res.permission?.fullConfig?.rolloutPercent ?? res.permission?.rolloutPercent ?? 0
      );
      this.setData({
        configCenter: res,
        rolloutPercentInput: String(rolloutPercent)
      });
      this.initPermissionEditor(res);
      this.initOrderStateMachineEditor(res.orderStateMachine || {});
    } catch (err) {
      this.setData({ error: err.message || "加载配置中心失败" });
    } finally {
      this.setData({ loadingConfig: false });
    }
  },

  initOrderStateMachineEditor(config = {}) {
    const inputs = formatStateMachineInput(config);
    const draft = buildOrderStateMachineDraft({
      statesInput: inputs.statesInput,
      transitionsInput: inputs.transitionsInput,
      baseVersion: String(config.version || "")
    });
    this.setData({
      orderStateMachineConfig: config,
      orderStateMachineStatesInput: inputs.statesInput,
      orderStateMachineTransitionsInput: inputs.transitionsInput,
      orderStateMachinePreviewRows: draft.ok ? draft.previewRows : [],
      orderStateMachineError: draft.ok ? "" : draft.message || "状态机配置解析失败"
    });
  },

  refreshOrderStateMachinePreview() {
    const draft = buildOrderStateMachineDraft({
      statesInput: this.data.orderStateMachineStatesInput,
      transitionsInput: this.data.orderStateMachineTransitionsInput,
      baseVersion: String(this.data.orderStateMachineConfig?.version || "")
    });
    this.setData({
      orderStateMachinePreviewRows: draft.ok ? draft.previewRows : [],
      orderStateMachineError: draft.ok ? "" : draft.message || "状态机配置解析失败"
    });
    return draft;
  },

  onInputOrderStateMachineStates(event) {
    this.setData(
      {
        orderStateMachineStatesInput: String(event.detail.value || "")
      },
      () => this.refreshOrderStateMachinePreview()
    );
  },

  onInputOrderStateMachineTransitions(event) {
    this.setData(
      {
        orderStateMachineTransitionsInput: String(event.detail.value || "")
      },
      () => this.refreshOrderStateMachinePreview()
    );
  },

  onInputRolloutPercent(event) {
    this.setData({
      rolloutPercentInput: String(event.detail.value || "")
    });
    this.refreshPermissionDiffSummary();
  },

  getCurrentPermissionRole() {
    const index = Number(this.data.permissionRoleIndex || 0);
    const roleItem = this.data.roleOptions[index] || this.data.roleOptions[0];
    return String(roleItem?.value || "customer");
  },

  initPermissionEditor(configCenter = {}) {
    const fullConfig = configCenter.permission?.fullConfig || {};
    const actorRole = String(configCenter.actor?.role || this.data.role || "customer");
    const defaultRoleForView = this.data.canUpdatePermissionPolicy
      ? this.getCurrentPermissionRole()
      : actorRole;
    const permissionRoleIndex = Math.max(
      0,
      this.data.roleOptions.findIndex((item) => item.value === defaultRoleForView)
    );
    const permissionDraft = {
      menuPolicy: ensureRolePolicyMap(fullConfig.menuPolicy || {}, ROLE_MENU_PERMISSIONS),
      buttonPolicy: ensureRolePolicyMap(fullConfig.buttonPolicy || {}, ROLE_BUTTON_PERMISSIONS),
      dataScopePolicy: ensureRoleDataScopeMap(fullConfig.dataScopePolicy || {}, ROLE_DATA_SCOPE)
    };
    if (!configCenter.permission?.fullConfig && ROLE_VALUES.includes(actorRole)) {
      permissionDraft.menuPolicy[actorRole] = {
        ...(permissionDraft.menuPolicy[actorRole] || {}),
        ...(configCenter.permission?.currentMenu || {})
      };
      permissionDraft.buttonPolicy[actorRole] = {
        ...(permissionDraft.buttonPolicy[actorRole] || {}),
        ...(configCenter.permission?.currentButtons || {})
      };
      permissionDraft.dataScopePolicy[actorRole] = normalizeDataScopeItem(
        configCenter.permission?.currentDataScope || {},
        permissionDraft.dataScopePolicy[actorRole] || ROLE_DATA_SCOPE[actorRole] || ROLE_DATA_SCOPE.customer
      );
    }
    this.permissionBaseline = {
      rolloutPercent: Number(configCenter.permission?.fullConfig?.rolloutPercent ?? 0),
      menuPolicy: ensureRolePolicyMap(permissionDraft.menuPolicy, ROLE_MENU_PERMISSIONS),
      buttonPolicy: ensureRolePolicyMap(permissionDraft.buttonPolicy, ROLE_BUTTON_PERMISSIONS),
      dataScopePolicy: ensureRoleDataScopeMap(permissionDraft.dataScopePolicy, ROLE_DATA_SCOPE)
    };
    this.setData(
      {
        permissionRoleIndex,
        permissionDraft
      },
      () => this.syncPermissionEditorRoleView()
    );
  },

  refreshPermissionDiffSummary() {
    if (!this.data.canUpdatePermissionPolicy) {
      this.setData({ permissionDiffSummary: null });
      return null;
    }
    const rolloutPercent = Number(this.data.rolloutPercentInput || 0);
    const summary = buildPermissionDiffSummary({
      baseline: this.permissionBaseline || {},
      current: this.data.permissionDraft || {},
      nextRolloutPercent: rolloutPercent
    });
    this.setData({
      permissionDiffSummary: {
        ...summary,
        previewText: summary.lines.slice(0, 5).join("\n")
      }
    });
    return summary;
  },

  syncPermissionEditorRoleView() {
    const role = this.getCurrentPermissionRole();
    const menuPolicy = ensureRolePolicyMap(this.data.permissionDraft?.menuPolicy || {}, ROLE_MENU_PERMISSIONS);
    const buttonPolicy = ensureRolePolicyMap(
      this.data.permissionDraft?.buttonPolicy || {},
      ROLE_BUTTON_PERMISSIONS
    );
    const dataScopePolicy = ensureRoleDataScopeMap(
      this.data.permissionDraft?.dataScopePolicy || {},
      ROLE_DATA_SCOPE
    );
    const currentMenu = menuPolicy[role] || {};
    const currentButtons = buttonPolicy[role] || {};
    const currentScope = dataScopePolicy[role] || ROLE_DATA_SCOPE.customer;
    const permissionScopeTypeIndex = Math.max(
      0,
      this.data.dataScopeTypeOptions.findIndex(
        (item) => item.value === normalizeScopeType(currentScope.scopeType, "ALL")
      )
    );
    this.setData({
      permissionMenuEntries: this.data.menuItemDefs.map((item) => ({
        key: item.key,
        label: item.label,
        enabled: Boolean(currentMenu[item.key])
      })),
      permissionButtonEntries: this.data.buttonItemDefs.map((item) => ({
        key: item.key,
        label: item.label,
        enabled: Boolean(currentButtons[item.key])
      })),
      permissionScopeTypeIndex,
      permissionScopeWarehouseIdsInput: Array.isArray(currentScope.warehouseIds)
        ? currentScope.warehouseIds.join(",")
        : "",
      permissionScopeCityCodesInput: Array.isArray(currentScope.cityCodes) ? currentScope.cityCodes.join(",") : ""
    });
    this.refreshPermissionDiffSummary();
  },

  onChangePermissionRole(event) {
    const index = Number(event.detail.value || 0);
    this.setData({ permissionRoleIndex: index }, () => this.syncPermissionEditorRoleView());
  },

  onTogglePermissionMenu(event) {
    if (!this.data.canUpdatePermissionPolicy) {
      return;
    }
    const key = String(event.currentTarget.dataset.key || "");
    if (!key) {
      return;
    }
    const role = this.getCurrentPermissionRole();
    const enabled = Boolean(event.detail.value);
    const nextDraft = cloneDeep(this.data.permissionDraft || {});
    nextDraft.menuPolicy = ensureRolePolicyMap(nextDraft.menuPolicy || {}, ROLE_MENU_PERMISSIONS);
    nextDraft.menuPolicy[role] = {
      ...(nextDraft.menuPolicy[role] || {}),
      [key]: enabled
    };
    this.setData({ permissionDraft: nextDraft }, () => this.syncPermissionEditorRoleView());
  },

  onTogglePermissionButton(event) {
    if (!this.data.canUpdatePermissionPolicy) {
      return;
    }
    const key = String(event.currentTarget.dataset.key || "");
    if (!key) {
      return;
    }
    const role = this.getCurrentPermissionRole();
    const enabled = Boolean(event.detail.value);
    const nextDraft = cloneDeep(this.data.permissionDraft || {});
    nextDraft.buttonPolicy = ensureRolePolicyMap(nextDraft.buttonPolicy || {}, ROLE_BUTTON_PERMISSIONS);
    nextDraft.buttonPolicy[role] = {
      ...(nextDraft.buttonPolicy[role] || {}),
      [key]: enabled
    };
    this.setData({ permissionDraft: nextDraft }, () => this.syncPermissionEditorRoleView());
  },

  onChangePermissionScopeType(event) {
    if (!this.data.canUpdatePermissionPolicy) {
      return;
    }
    const index = Number(event.detail.value || 0);
    const role = this.getCurrentPermissionRole();
    const scopeType = this.data.dataScopeTypeOptions[index]?.value || "ALL";
    const nextDraft = cloneDeep(this.data.permissionDraft || {});
    nextDraft.dataScopePolicy = ensureRoleDataScopeMap(nextDraft.dataScopePolicy || {}, ROLE_DATA_SCOPE);
    nextDraft.dataScopePolicy[role] = normalizeDataScopeItem(
      {
        ...(nextDraft.dataScopePolicy[role] || {}),
        scopeType
      },
      ROLE_DATA_SCOPE[role] || ROLE_DATA_SCOPE.customer
    );
    this.setData({
      permissionScopeTypeIndex: index,
      permissionDraft: nextDraft
    });
  },

  onInputPermissionWarehouseIds(event) {
    const value = String(event.detail.value || "");
    if (!this.data.canUpdatePermissionPolicy) {
      this.setData({ permissionScopeWarehouseIdsInput: value });
      return;
    }
    const role = this.getCurrentPermissionRole();
    const nextDraft = cloneDeep(this.data.permissionDraft || {});
    nextDraft.dataScopePolicy = ensureRoleDataScopeMap(nextDraft.dataScopePolicy || {}, ROLE_DATA_SCOPE);
    nextDraft.dataScopePolicy[role] = normalizeDataScopeItem(
      {
        ...(nextDraft.dataScopePolicy[role] || {}),
        warehouseIds: parseCsvList(value)
      },
      ROLE_DATA_SCOPE[role] || ROLE_DATA_SCOPE.customer
    );
    this.setData({
      permissionScopeWarehouseIdsInput: value,
      permissionDraft: nextDraft
    });
  },

  onInputPermissionCityCodes(event) {
    const value = String(event.detail.value || "");
    if (!this.data.canUpdatePermissionPolicy) {
      this.setData({ permissionScopeCityCodesInput: value });
      return;
    }
    const role = this.getCurrentPermissionRole();
    const nextDraft = cloneDeep(this.data.permissionDraft || {});
    nextDraft.dataScopePolicy = ensureRoleDataScopeMap(nextDraft.dataScopePolicy || {}, ROLE_DATA_SCOPE);
    nextDraft.dataScopePolicy[role] = normalizeDataScopeItem(
      {
        ...(nextDraft.dataScopePolicy[role] || {}),
        cityCodes: parseCsvList(value)
      },
      ROLE_DATA_SCOPE[role] || ROLE_DATA_SCOPE.customer
    );
    this.setData({
      permissionScopeCityCodesInput: value,
      permissionDraft: nextDraft
    });
  },

  async onTapRefreshAll() {
    await this.bootstrap();
  },

  async onTapSaveOrderStateMachine() {
    if (!this.data.canUpdateOrderStateMachine) {
      wx.showToast({ title: "仅管理员可修改状态机", icon: "none" });
      return;
    }
    const draft = this.refreshOrderStateMachinePreview();
    if (!draft.ok) {
      wx.showToast({ title: draft.message || "状态机配置无效", icon: "none" });
      return;
    }
    const current = this.data.orderStateMachineConfig || {};
    const currentStatesText = Array.isArray(current.states) ? current.states.join(",") : "";
    const nextStatesText = draft.config.states.join(",");
    const changed =
      currentStatesText !== nextStatesText ||
      JSON.stringify(current.transitions || []) !== JSON.stringify(draft.config.transitions || []);
    if (!changed) {
      wx.showToast({ title: "未检测到状态机变更", icon: "none" });
      return;
    }
    const confirmText = `状态 ${draft.config.states.length} 个，流转 ${draft.config.transitions.length} 条`;
    let previewText = "";
    try {
      const preview = await previewOrderStateMachineConfig(draft.config);
      const impactAfter = preview?.impactAfter || {};
      const diff = preview?.diff || {};
      const warnings = Array.isArray(impactAfter.warnings) ? impactAfter.warnings : [];
      const diffLines = Array.isArray(diff.lines) ? diff.lines.slice(0, 3) : [];
      previewText = [
        `风险级别：${impactAfter.riskLevel || "-"}`,
        `状态外订单：${Number(impactAfter.outOfStateCount || 0)}，进行中无出边：${Number(impactAfter.activeNoOutgoingCount || 0)}`,
        `关键流转缺失：${Array.isArray(impactAfter.missingCriticalTransitions) ? impactAfter.missingCriticalTransitions.length : 0}`,
        ...(warnings.length > 0 ? [`告警：${warnings.join("；")}`] : []),
        ...(diffLines.length > 0 ? [`Diff：${diffLines.join("；")}`] : [])
      ]
        .filter(Boolean)
        .join("\n");
    } catch (err) {
      previewText = `预演失败：${err?.message || "未知错误"}`;
    }
    const confirmed = await showModalConfirm({
      title: "确认更新订单状态机",
      content: `${confirmText}\n版本：${draft.config.version}\n${previewText}`,
      confirmText: "确认保存"
    });
    if (!confirmed) {
      return;
    }
    try {
      await updateOrderStateMachineConfig(draft.config);
      wx.showToast({ title: "状态机已更新", icon: "success" });
      await this.fetchConfigCenter();
    } catch (err) {
      wx.showToast({ title: err.message || "更新状态机失败", icon: "none" });
    }
  },

  async onTapToggleRiskRealname() {
    if (!this.data.canUpdateRiskPolicy) {
      wx.showToast({ title: "当前角色无风控配置权限", icon: "none" });
      return;
    }
    const current = Boolean(this.data.configCenter?.risk?.policy?.requireRealName);
    try {
      await updateOpsConfigCenterRiskPolicy({
        requireRealName: !current
      });
      wx.showToast({ title: current ? "已关闭实名校验" : "已开启实名校验", icon: "success" });
      await this.fetchConfigCenter();
      await this.fetchDashboardOverview();
    } catch (err) {
      wx.showToast({ title: err.message || "更新失败", icon: "none" });
    }
  },

  async onTapToggleNewUserGift() {
    if (!this.data.canUpdateMarketingConfig) {
      wx.showToast({ title: "当前角色无营销配置权限", icon: "none" });
      return;
    }
    const enabled = Boolean(this.data.configCenter?.marketing?.newUserGift?.enabled);
    try {
      await updateOpsConfigCenterNewUserGift({
        enabled: !enabled
      });
      wx.showToast({ title: enabled ? "已关闭新人礼" : "已开启新人礼", icon: "success" });
      await this.fetchConfigCenter();
    } catch (err) {
      wx.showToast({ title: err.message || "更新失败", icon: "none" });
    }
  },

  async onTapSaveRolloutPercent() {
    if (!this.data.canUpdatePermissionPolicy) {
      wx.showToast({ title: "当前角色无权限策略配置权限", icon: "none" });
      return;
    }
    const value = Number(this.data.rolloutPercentInput);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      wx.showToast({ title: "请输入 0-100 的灰度比例", icon: "none" });
      return;
    }
    try {
      await updateOpsConfigCenterPermissionPolicy({
        rolloutPercent: value
      });
      wx.showToast({ title: "灰度比例已更新", icon: "success" });
      await this.syncPermissionPolicy();
      this.loadActorPermissionState();
      await this.fetchConfigCenter();
    } catch (err) {
      wx.showToast({ title: err.message || "更新失败", icon: "none" });
    }
  },

  async onTapSavePermissionPolicyDetail() {
    if (!this.data.canUpdatePermissionPolicy) {
      wx.showToast({ title: "当前角色无权限策略配置权限", icon: "none" });
      return;
    }
    const rolloutPercent = Number(this.data.rolloutPercentInput);
    if (!Number.isFinite(rolloutPercent) || rolloutPercent < 0 || rolloutPercent > 100) {
      wx.showToast({ title: "请输入 0-100 的灰度比例", icon: "none" });
      return;
    }
    const diffSummary = this.refreshPermissionDiffSummary();
    if (!diffSummary || !diffSummary.hasChanges) {
      wx.showToast({ title: "未检测到权限策略变更", icon: "none" });
      return;
    }
    const previewLines = diffSummary.lines.slice(0, 12);
    const previewText = previewLines.join("\n");
    const suffix =
      diffSummary.lines.length > previewLines.length
        ? `\n... 还有 ${diffSummary.lines.length - previewLines.length} 项变更`
        : "";
    const confirmed = await showModalConfirm({
      title: "确认更新权限策略",
      content: `角色:${diffSummary.changedRoles} 菜单:${diffSummary.menuChanged} 按钮:${diffSummary.buttonChanged} 数据域:${diffSummary.scopeChanged}\n${previewText}${suffix}`,
      confirmText: "确认保存"
    });
    if (!confirmed) {
      return;
    }
    try {
      await updateOpsConfigCenterPermissionPolicy({
        rolloutPercent,
        menuPolicy: this.data.permissionDraft?.menuPolicy || {},
        buttonPolicy: this.data.permissionDraft?.buttonPolicy || {},
        dataScopePolicy: this.data.permissionDraft?.dataScopePolicy || {}
      });
      wx.showToast({ title: "权限策略已更新", icon: "success" });
      await this.syncPermissionPolicy();
      this.loadActorPermissionState();
      await this.fetchConfigCenter();
    } catch (err) {
      wx.showToast({ title: err.message || "更新失败", icon: "none" });
    }
  },

  async onTapPreviewPermissionDiff() {
    if (!this.data.canUpdatePermissionPolicy) {
      return;
    }
    const diffSummary = this.refreshPermissionDiffSummary();
    if (!diffSummary || !diffSummary.hasChanges) {
      wx.showToast({ title: "当前没有待保存变更", icon: "none" });
      return;
    }
    const previewLines = diffSummary.lines.slice(0, 20);
    const previewText = previewLines.join("\n");
    const suffix =
      diffSummary.lines.length > previewLines.length
        ? `\n... 还有 ${diffSummary.lines.length - previewLines.length} 项变更`
        : "";
    await showModalConfirm({
      title: "权限策略变更预览",
      content: `角色:${diffSummary.changedRoles} 菜单:${diffSummary.menuChanged} 按钮:${diffSummary.buttonChanged} 数据域:${diffSummary.scopeChanged}\n${previewText}${suffix}`,
      confirmText: "知道了"
    });
  },

  onTapOpenOrderStateMachineAlerts() {
    if (!this.data.canViewOrderStateMachine) {
      wx.showToast({ title: "当前角色无权限", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/order-state-alerts/index"
    });
  }
});
