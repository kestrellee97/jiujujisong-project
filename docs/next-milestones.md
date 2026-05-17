# 酒局急送下一阶段执行清单（V2 主体完成态）

更新时间：2026-05-17（M10 V2 重构主体收官）

---

## V2 重构主体 ✓ 完成（2026-05-14 → 2026-05-17）

7 个里程碑（M3-M9）+ M10 doc 收口全部完成：

| 里程碑 | 内容 | 主要产物 |
|---|---|---|
| M3 | order / trade / payment 域重构 | server.js 6001 → 2585，25 路由迁出 |
| M4 | dispatch / warehouse 域 | server.js 2585 → 2244，13 路由迁出 |
| M5 | aftersale / refund / finance 域 | server.js 2244 → 2031，aftersale.service 拆 3 子 |
| M6 | marketing / coupon / member 域 | server.js 2031 → 1570，marketing 4 子 + marketing-store |
| M7 | risk / permission / audit / ops 域 | server.js 1570 → 221，30 路由迁出 |
| M8 | 老代码清理 + 终极 slim | server.js 221 → **73 行**，backend/src 根目录 2 文件 |
| M9 | C 端 / admin 物理边界 | 双小程序架构（miniprogram + admin-miniprogram） |
| M10 | docs + openapi 收口 | api-design.md 109 路由全覆盖；openapi v1.1.0 + Error schema |

**V2 战果**：server.js 6001 → 73 行（-98.8%）/ 109 路由 / 19 services 子域 / 17 repositories / 9 utils / ESLint 0 violations 持续 7 个里程碑 / test:all 9/9 全程绿 / C 端 vs admin 物理分离。

详细记录：`docs/refactor/M{3..10}-execution-log.md` + `docs/refactor/M3-M9-deviations.md`（50 项 plan vs 现实 trade-off 汇总）。

---

## V2 后续运营事项（M10 之后渐进推进）

### 文档 / 契约
- **openapi.v1.yaml 全量覆盖**：M10.2 覆盖核心 13 path；剩 96 路由按 PR 渐进补 spec
- **SDK 生成 / Postman 集合导出**：openapi 全量后启动
- **错误码完整登记**：当前 api-design §1.4 列举 7 项；全量 ~30 项散落 service 层，可抽 `backend/src/errors/` 自动反向生成

### 微信开发者工具手动验证（M9 留待）
- admin-miniprogram/project.config.json 填真实 admin appid（当前为 placeholder `touristappid`）
- 加载 admin-miniprogram/ 逐 5 ops 页面验证渲染
- 加载 miniprogram/ 跑 C 端关键路径：index → 选仓 → 浏览 → 下单 → 订单详情 → 申请售后

---

## 里程碑 A（先做，影响联调效率）

1. 小程序开发环境稳定化
   - 固化微信开发者工具版本与基础库版本
   - 输出《开发机网络与代理排查 SOP》
2. 真实数据初始化工具
   - 增加种子导入脚本（仓、商品、库存批次、优惠券）
   - 区分 `dev/staging/prod` 三套 seed
3. 统一错误码与前端提示
   - 前后端统一 `code/message/hint`
   - 常见报错（权限、库存、超距、风控）统一中文提示

## 里程碑 B（核心业务完善）

1. 商品中心增强
   - SPU/SKU 后台编辑页补齐（规格、限购、区域价）
   - 批次库存可视化（效期预警）
2. 交易与履约增强
   - 多仓拆单结果在前台可视化
   - 缺货替代规则可配置（替代 SKU 白名单）
3. 售后完整版
   - 退款/退货/补发工单完整流转状态图
   - 逆向物流节点与质检结果回写

## 里程碑 C（运营与风控）

1. 运营看板增强
   - 仓级/城市级钻取维度
   - 支持按渠道和活动分组
2. 风控策略增强
   - 城市时段策略后台可视化配置
   - 黑白名单批量导入导出
3. 财务核对增强
   - 日结/月结下载
   - 差错工单自动创建与追踪

## 里程碑 D（上线与稳定性）

1. 自动化测试金字塔补齐
   - API contract + regression 常态化进 CI
   - 小程序关键页面冒烟（脚本化）
2. 灰度发布与回滚策略
   - 预发 -> 小流量 -> 全量流程固化
   - 发布失败自动回滚
3. 观测与告警
   - 日志、指标、链路 trace 聚合
   - 告警分级与值班流程

## 本周建议直接开工顺序

1. 里程碑 A-2（真实数据初始化工具）
2. 里程碑 A-3（统一错误码与前端提示）
3. 里程碑 B-1（商品中心增强）
