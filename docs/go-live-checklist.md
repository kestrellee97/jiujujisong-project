# 酒局急送上线前检查清单（关系型正式版）

更新时间：2026-05-08

## 1. 配置检查

0. 先按 `docs/env-template.md` 选择对应环境模板（staging/production）
1. 关闭历史兼容读取：`MALL_ENABLE_LEGACY_STATE_FALLBACK=false`
2. 核对数据库路径与挂载目录（云托管容器可写）：
   - `MALL_DB_PATH`（如使用）
   - `MALL_BOOTSTRAP_SEED_PROFILE`（建议 `staging`/`production`）
3. 核对微信开放接口安全配置：
   - `WECHAT_OPEN_API_AES_KEY_ID`
   - `WECHAT_OPEN_API_AES_KEY`
   - `WECHAT_OPEN_API_RSA_KEY_ID`
   - `WECHAT_OPEN_API_RSA_PUBLIC_KEY_PEM`
4. 核对支付/退款模式：
   - 预发布可 `WECHAT_REFUND_MODE=MOCK`
   - 生产切真实退款需完整商户证书配置

## 2. 后端发布前自测

1. `npm --prefix backend run contract`
2. `npm --prefix backend run smoke`
3. `npm --prefix backend run regression`
4. `MALL_ENABLE_LEGACY_STATE_FALLBACK=false` 重新执行以上三项

## 3. 云托管发布后核验

1. 访问 `/health`
2. 确认返回：
   - `"ok": true`
   - `"wechatOpenApiSecurity.ready": true`
3. 小程序端验证主链路：
   - LBS 匹配仓库
   - 下单预检/创建/支付
   - 取消订单后库存释放
   - 售后申请、审核、退款回调

## 4. 运营后台核验

1. `配置中心` 可读写：
   - 风控策略
   - 新人礼配置
   - 权限策略
2. 看板可读：
   - `GMV`
   - 请求量
   - 履约面板
   - 售后/退款报表

## 5. 回滚与兜底

1. 保留上一个稳定镜像版本号
2. 发布后若出现异常：
   - 优先回滚服务版本
   - 保留数据库文件用于排查
3. 禁止手工改表结构；结构调整统一走 `backend/src/migrations.js`
