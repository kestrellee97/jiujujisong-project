import {
  applyAfterSale,
  cancelOrder,
  createOrder,
  getActorContext,
  getCatalog,
  getDispatchBoard,
  getHealthStatus,
  getOpsDashboardOverview,
  getOpsMetricsSummary,
  getOrderDetail,
  getPermissionPolicy,
  listAfterSaleTickets,
  matchWarehouse,
  payOrder,
  previewOrder,
  reserveOrder,
  setActorContext
} from "../../utils/api";

const QA_POSITION = {
  lat: 31.2304,
  lng: 121.4737
};
const QA_ADDRESS_TEXT = "验收中心自动地址";
const CUSTOMER_ACTOR = {
  role: "customer",
  operator: "qa_center_customer"
};
const OPS_ACTOR = {
  role: "ops",
  operator: "qa_center_ops"
};

function formatDateTime(ts) {
  if (!Number.isFinite(Number(ts)) || Number(ts) <= 0) {
    return "";
  }
  const d = new Date(Number(ts));
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  const h = `${d.getHours()}`.padStart(2, "0");
  const min = `${d.getMinutes()}`.padStart(2, "0");
  const sec = `${d.getSeconds()}`.padStart(2, "0");
  return `${y}-${m}-${day} ${h}:${min}:${sec}`;
}

function toFixedPrice(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) {
    return "0.00";
  }
  return n.toFixed(2);
}

function formatError(err, fallback = "未知错误") {
  if (!err) {
    return fallback;
  }
  if (typeof err === "string") {
    return err;
  }
  return String(err.message || err.code || fallback);
}

function createInitialArtifacts() {
  return {
    warehouseId: "",
    warehouseName: "",
    skuId: "",
    cancelledOrderId: "",
    paidOrderId: "",
    afterSaleId: "",
    previewTotalAmount: 0,
    opsGmv: 0,
    opsRequestTotal: 0,
    dispatchBoardOrderCount: 0
  };
}

const CHECKS = [
  {
    id: "health",
    label: "服务健康检查",
    run: async () => {
      const health = await getHealthStatus();
      if (!health?.ok) {
        throw new Error("health 返回异常");
      }
      return {
        message: `服务正常（${String(health.service || "backend")}）`
      };
    }
  },
  {
    id: "permission",
    label: "权限策略快照",
    run: async ({ runWithActor }) => {
      const snapshot = await runWithActor(CUSTOMER_ACTOR, () => getPermissionPolicy());
      if (!snapshot?.ok || !snapshot?.version || !snapshot?.current) {
        throw new Error("权限快照结构不完整");
      }
      return {
        message: `策略版本 ${String(snapshot.version)}`
      };
    }
  },
  {
    id: "lbs_match",
    label: "LBS 仓匹配",
    run: async ({ runWithActor }) => {
      const matched = await runWithActor(CUSTOMER_ACTOR, () =>
        matchWarehouse(QA_POSITION.lat, QA_POSITION.lng)
      );
      if (!matched?.serviceable || !matched?.warehouse?.id) {
        throw new Error(matched?.message || "未匹配到可履约仓");
      }
      const wh = matched.warehouse;
      return {
        message: `${String(wh.name || wh.id)}，约 ${Number(wh.distanceKm || 0).toFixed(2)}km / ETA ${
          Number(wh.etaMinutes || 0) || "-"
        } 分钟`,
        artifacts: {
          warehouseId: String(wh.id || ""),
          warehouseName: String(wh.name || "")
        }
      };
    }
  },
  {
    id: "catalog",
    label: "店铺商品可售校验",
    run: async ({ artifacts, runWithActor }) => {
      const warehouseId = String(artifacts.warehouseId || "");
      if (!warehouseId) {
        throw new Error("缺少 warehouseId");
      }
      const catalog = await runWithActor(CUSTOMER_ACTOR, () => getCatalog(warehouseId));
      const items = Array.isArray(catalog?.items) ? catalog.items : [];
      const sku = items.find((item) => Number(item?.availableStock || 0) > 0);
      if (!sku?.skuId) {
        throw new Error("未找到可售库存 SKU");
      }
      return {
        message: `在售 ${items.length} 个 SKU，验收 SKU=${String(sku.skuId)}`,
        artifacts: {
          skuId: String(sku.skuId)
        }
      };
    }
  },
  {
    id: "preview",
    label: "下单预检计价",
    run: async ({ artifacts, runWithActor }) => {
      const warehouseId = String(artifacts.warehouseId || "");
      const skuId = String(artifacts.skuId || "");
      if (!warehouseId || !skuId) {
        throw new Error("缺少 warehouseId 或 skuId");
      }
      const preview = await runWithActor(CUSTOMER_ACTOR, () =>
        previewOrder({
          warehouseId,
          lat: QA_POSITION.lat,
          lng: QA_POSITION.lng,
          userAgeConfirmed: true,
          selectedAddressText: QA_ADDRESS_TEXT,
          items: [{ skuId, qty: 1 }]
        })
      );
      if (!preview?.summary) {
        throw new Error("preview summary 缺失");
      }
      const total = Number(preview.summary.totalAmount || 0);
      return {
        message: `预检通过，实付 ¥${toFixedPrice(total)}${
          preview.warehouseSwitched ? "（已自动切仓）" : ""
        }`,
        artifacts: {
          previewTotalAmount: total
        }
      };
    }
  },
  {
    id: "cancel_flow",
    label: "取消单链路",
    run: async ({ artifacts, runWithActor }) => {
      const warehouseId = String(artifacts.warehouseId || "");
      const skuId = String(artifacts.skuId || "");
      if (!warehouseId || !skuId) {
        throw new Error("缺少 warehouseId 或 skuId");
      }
      const reserved = await runWithActor(CUSTOMER_ACTOR, () =>
        reserveOrder({
          warehouseId,
          lat: QA_POSITION.lat,
          lng: QA_POSITION.lng,
          userAgeConfirmed: true,
          selectedAddressText: QA_ADDRESS_TEXT,
          items: [{ skuId, qty: 1 }]
        })
      );
      const token = String(reserved?.reservation?.token || "");
      if (!token) {
        throw new Error("reservation token 缺失");
      }
      const created = await runWithActor(CUSTOMER_ACTOR, () =>
        createOrder({
          reservationToken: token
        })
      );
      const orderId = String(created?.order?.orderId || "");
      if (!orderId) {
        throw new Error("创建取消单失败");
      }
      await runWithActor(CUSTOMER_ACTOR, () => cancelOrder(orderId, "QA_CENTER_CANCELLED"));
      const detail = await runWithActor(CUSTOMER_ACTOR, () => getOrderDetail(orderId));
      if (String(detail?.order?.status || "") !== "CANCELLED") {
        throw new Error("取消后订单状态异常");
      }
      return {
        message: `取消单校验通过（${orderId}）`,
        artifacts: {
          cancelledOrderId: orderId
        }
      };
    }
  },
  {
    id: "pay_flow",
    label: "支付链路",
    run: async ({ artifacts, runWithActor }) => {
      const warehouseId = String(artifacts.warehouseId || "");
      const skuId = String(artifacts.skuId || "");
      if (!warehouseId || !skuId) {
        throw new Error("缺少 warehouseId 或 skuId");
      }
      const reserved = await runWithActor(CUSTOMER_ACTOR, () =>
        reserveOrder({
          warehouseId,
          lat: QA_POSITION.lat,
          lng: QA_POSITION.lng,
          userAgeConfirmed: true,
          selectedAddressText: QA_ADDRESS_TEXT,
          items: [{ skuId, qty: 1 }]
        })
      );
      const token = String(reserved?.reservation?.token || "");
      if (!token) {
        throw new Error("reservation token 缺失");
      }
      const created = await runWithActor(CUSTOMER_ACTOR, () =>
        createOrder({
          reservationToken: token
        })
      );
      const orderId = String(created?.order?.orderId || "");
      if (!orderId) {
        throw new Error("创建支付单失败");
      }
      await runWithActor(CUSTOMER_ACTOR, () => payOrder(orderId));
      const detail = await runWithActor(CUSTOMER_ACTOR, () => getOrderDetail(orderId));
      if (String(detail?.order?.status || "") !== "PAID") {
        throw new Error("支付后订单状态异常");
      }
      return {
        message: `支付单校验通过（${orderId}）`,
        artifacts: {
          paidOrderId: orderId
        }
      };
    }
  },
  {
    id: "aftersale",
    label: "售后工单链路",
    run: async ({ artifacts, runWithActor }) => {
      const orderId = String(artifacts.paidOrderId || "");
      if (!orderId) {
        throw new Error("缺少 paidOrderId");
      }
      const applied = await runWithActor(CUSTOMER_ACTOR, () =>
        applyAfterSale({
          orderId,
          type: "TICKET",
          reason: "QA_CENTER_TICKET",
          description: "验收中心自动工单"
        })
      );
      const afterSaleId = String(applied?.ticket?.afterSaleId || "");
      if (!afterSaleId) {
        throw new Error("售后申请失败");
      }
      const listed = await runWithActor(CUSTOMER_ACTOR, () =>
        listAfterSaleTickets({
          orderId,
          limit: 20
        })
      );
      const found = Array.isArray(listed?.tickets)
        ? listed.tickets.some((item) => item?.afterSaleId === afterSaleId)
        : false;
      if (!found) {
        throw new Error("售后列表未找到工单");
      }
      return {
        message: `售后工单已创建（${afterSaleId}）`,
        artifacts: {
          afterSaleId
        }
      };
    }
  },
  {
    id: "ops_dashboard",
    label: "运营看板校验",
    run: async ({ runWithActor }) => {
      const dashboard = await runWithActor(OPS_ACTOR, () =>
        getOpsDashboardOverview({
          windowDays: 7,
          windowMinutes: 5
        })
      );
      const gmv = Number(dashboard?.business?.summary?.gmv || 0);
      if (!dashboard?.ok || !dashboard?.business?.summary) {
        throw new Error("运营看板 summary 缺失");
      }
      return {
        message: `看板可用，7天GMV ¥${toFixedPrice(gmv)}`,
        artifacts: {
          opsGmv: gmv
        }
      };
    }
  },
  {
    id: "ops_metrics",
    label: "生产监控摘要校验",
    run: async ({ runWithActor }) => {
      const metrics = await runWithActor(OPS_ACTOR, () =>
        getOpsMetricsSummary({
          windowMinutes: 5
        })
      );
      const total = Number(metrics?.summary?.total || 0);
      if (!metrics?.ok || !metrics?.summary) {
        throw new Error("监控摘要缺失");
      }
      return {
        message: `近5分钟请求数 ${total}`,
        artifacts: {
          opsRequestTotal: total
        }
      };
    }
  },
  {
    id: "dispatch_board",
    label: "履约看板校验",
    run: async ({ runWithActor }) => {
      const board = await runWithActor(OPS_ACTOR, () => getDispatchBoard());
      const count = Array.isArray(board?.orders) ? board.orders.length : -1;
      if (!board?.ok || !Array.isArray(board?.orders)) {
        throw new Error("履约看板结构异常");
      }
      return {
        message: `看板可用，当前在途订单 ${count}`,
        artifacts: {
          dispatchBoardOrderCount: count
        }
      };
    }
  }
];

function buildInitialSteps() {
  return CHECKS.map((item) => ({
    id: item.id,
    label: item.label,
    status: "pending",
    message: "待执行",
    durationMs: 0
  }));
}

function buildInitialSummary() {
  return {
    total: CHECKS.length,
    passed: 0,
    failed: 0,
    durationMs: 0,
    lastRunAt: "",
    lastMode: ""
  };
}

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

Page({
  data: {
    running: false,
    error: "",
    actorRole: "",
    actorOperator: "",
    steps: buildInitialSteps(),
    summary: buildInitialSummary(),
    artifacts: createInitialArtifacts(),
    reportJsonPreview: "",
    reportFilePath: "",
    reportDirectory: ""
  },

  onLoad() {
    this.setData({
      reportDirectory: String(wx?.env?.USER_DATA_PATH || "")
    });
    this.syncActorContext();
  },

  onShow() {
    this.syncActorContext();
  },

  syncActorContext() {
    const actor = getActorContext();
    this.setData({
      actorRole: String(actor.role || "customer"),
      actorOperator: String(actor.operator || "")
    });
  },

  async runWithActor(actor, task) {
    const previous = { ...getActorContext() };
    setActorContext(actor);
    try {
      return await task();
    } finally {
      setActorContext(previous);
    }
  },

  patchStep(steps, index, patch) {
    steps[index] = {
      ...steps[index],
      ...patch
    };
    this.setData({
      steps: clonePlain(steps)
    });
  },

  patchSummaryAndArtifacts(summary, artifacts) {
    this.setData({
      summary: clonePlain(summary),
      artifacts: clonePlain(artifacts)
    });
  },

  computeSummary(steps, runStartedAt, mode) {
    const passed = steps.filter((step) => step.status === "success").length;
    const failed = steps.filter((step) => step.status === "failed").length;
    return {
      total: steps.length,
      passed,
      failed,
      durationMs: Math.max(0, Date.now() - runStartedAt),
      lastRunAt: formatDateTime(Date.now()),
      lastMode: mode === "retry" ? "失败重试" : "全量验收"
    };
  },

  async executeSingleCheck(index, steps, artifacts, options = {}) {
    const check = CHECKS[index];
    const prime = Boolean(options.prime);
    this.patchStep(steps, index, {
      status: "running",
      message: prime ? "前置校验中..." : "执行中...",
      durationMs: 0
    });
    const startedAt = Date.now();
    try {
      const result = await check.run({
        artifacts,
        runWithActor: (actor, task) => this.runWithActor(actor, task)
      });
      if (result?.artifacts && typeof result.artifacts === "object") {
        Object.assign(artifacts, result.artifacts);
      }
      this.patchStep(steps, index, {
        status: "success",
        message: prime ? `前置就绪：${String(result?.message || "通过")}` : String(result?.message || "通过"),
        durationMs: Math.max(0, Date.now() - startedAt)
      });
      return {
        ok: true
      };
    } catch (err) {
      this.patchStep(steps, index, {
        status: "failed",
        message: formatError(err, "执行失败"),
        durationMs: Math.max(0, Date.now() - startedAt)
      });
      return {
        ok: false,
        error: err
      };
    } finally {
      this.setData({
        artifacts: clonePlain(artifacts)
      });
    }
  },

  async executeChecks({ startIndex = 0, mode = "full" } = {}) {
    if (this.data.running) {
      return;
    }

    const runStartedAt = Date.now();
    const steps = mode === "full" ? buildInitialSteps() : clonePlain(this.data.steps || buildInitialSteps());
    const artifacts =
      mode === "full"
        ? createInitialArtifacts()
        : {
            ...createInitialArtifacts(),
            ...(this.data.artifacts || {})
          };
    const normalizedStart = Math.max(0, Math.min(CHECKS.length - 1, Number(startIndex || 0)));

    if (mode !== "full") {
      for (let i = normalizedStart; i < steps.length; i += 1) {
        steps[i] = {
          ...steps[i],
          status: "pending",
          message: "待执行",
          durationMs: 0
        };
      }
    }

    this.setData({
      running: true,
      error: "",
      steps,
      artifacts,
      summary:
        mode === "full"
          ? buildInitialSummary()
          : {
              ...this.data.summary,
              durationMs: 0,
              failed: 0,
              passed: steps.filter((item) => item.status === "success").length
            }
    });

    let blocked = false;
    try {
      if (mode === "retry" && normalizedStart > 0) {
        for (let i = 0; i < normalizedStart; i += 1) {
          const primeOut = await this.executeSingleCheck(i, steps, artifacts, { prime: true });
          if (!primeOut.ok) {
            blocked = true;
            this.setData({
              error: `前置步骤失败：${CHECKS[i].label}`
            });
            break;
          }
        }
      }

      if (!blocked) {
        for (let i = normalizedStart; i < CHECKS.length; i += 1) {
          const out = await this.executeSingleCheck(i, steps, artifacts);
          if (!out.ok) {
            blocked = true;
            this.setData({
              error: `验收中断：${CHECKS[i].label}`
            });
            break;
          }
        }
      }
    } finally {
      const summary = this.computeSummary(steps, runStartedAt, mode);
      this.patchSummaryAndArtifacts(summary, artifacts);
      this.setData({
        running: false
      });
      this.syncActorContext();
    }
  },

  onTapRunChecks() {
    this.executeChecks({
      startIndex: 0,
      mode: "full"
    });
  },

  onTapRetryFailed() {
    if (this.data.running) {
      return;
    }
    const steps = Array.isArray(this.data.steps) ? this.data.steps : [];
    const failedIndex = steps.findIndex((item) => item.status === "failed");
    if (failedIndex < 0) {
      wx.showToast({
        title: "当前没有失败项",
        icon: "none"
      });
      return;
    }
    this.executeChecks({
      startIndex: failedIndex,
      mode: "retry"
    });
  },

  writeFileAsync(filePath, data) {
    return new Promise((resolve, reject) => {
      const fs = wx.getFileSystemManager();
      fs.writeFile({
        filePath,
        data,
        encoding: "utf8",
        success: () => resolve(filePath),
        fail: (err) => reject(err)
      });
    });
  },

  setClipboardAsync(text) {
    return new Promise((resolve, reject) => {
      wx.setClipboardData({
        data: text,
        success: () => resolve(true),
        fail: (err) => reject(err)
      });
    });
  },

  buildReportPayload() {
    return {
      generatedAt: Date.now(),
      generatedAtText: formatDateTime(Date.now()),
      actor: {
        role: this.data.actorRole || "customer",
        operator: this.data.actorOperator || ""
      },
      summary: this.data.summary || buildInitialSummary(),
      artifacts: this.data.artifacts || createInitialArtifacts(),
      steps: this.data.steps || buildInitialSteps()
    };
  },

  async onTapExportReport() {
    if (this.data.running) {
      wx.showToast({
        title: "执行中，稍后导出",
        icon: "none"
      });
      return;
    }
    const report = this.buildReportPayload();
    const reportJson = JSON.stringify(report, null, 2);
    const previewLimit = 6000;
    const preview =
      reportJson.length > previewLimit
        ? `${reportJson.slice(0, previewLimit)}\n...（预览已截断）`
        : reportJson;
    const filePath = `${wx.env.USER_DATA_PATH}/qa-report-${Date.now()}.json`;
    try {
      await this.writeFileAsync(filePath, reportJson);
      await this.setClipboardAsync(reportJson);
      this.setData({
        reportJsonPreview: preview,
        reportFilePath: filePath
      });
      wx.showToast({
        title: "报告已导出并复制",
        icon: "success"
      });
    } catch (err) {
      this.setData({
        reportJsonPreview: preview
      });
      wx.showToast({
        title: formatError(err, "导出失败"),
        icon: "none"
      });
    }
  },

  async onTapCopyReportPath() {
    const path = String(this.data.reportFilePath || this.data.reportDirectory || "").trim();
    if (!path) {
      wx.showToast({
        title: "暂无可复制路径",
        icon: "none"
      });
      return;
    }
    try {
      await this.setClipboardAsync(path);
      wx.showToast({
        title: "路径已复制",
        icon: "success"
      });
    } catch (err) {
      wx.showToast({
        title: formatError(err, "复制失败"),
        icon: "none"
      });
    }
  },

  onTapOpenAuditByPaidOrder() {
    const orderId = String(this.data.artifacts?.paidOrderId || "").trim();
    if (!orderId) {
      wx.showToast({
        title: "暂无支付订单",
        icon: "none"
      });
      return;
    }
    wx.navigateTo({
      url: `/pages/audit-logs/index?targetType=order&targetId=${encodeURIComponent(orderId)}`
    });
  },

  onTapOpenAuditByAfterSale() {
    const afterSaleId = String(this.data.artifacts?.afterSaleId || "").trim();
    if (!afterSaleId) {
      wx.showToast({
        title: "暂无售后工单",
        icon: "none"
      });
      return;
    }
    wx.navigateTo({
      url: `/pages/audit-logs/index?targetType=afterSale&targetId=${encodeURIComponent(afterSaleId)}`
    });
  },

  onTapOpenOrderDetail(event) {
    const orderId = String(event.currentTarget.dataset.orderId || "");
    if (!orderId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/order-detail/index?orderId=${orderId}`
    });
  },

  onTapOpenOrderList() {
    wx.navigateTo({
      url: "/pages/table-list/index?table=orders"
    });
  },

  onTapOpenOpsConsole() {
    wx.navigateTo({
      url: "/pages/ops-console/index"
    });
  },

  onTapBackToHome() {
    wx.switchTab({
      url: "/pages/index/index",
      fail: () => {
        wx.reLaunch({
          url: "/pages/index/index"
        });
      }
    });
  }
});
