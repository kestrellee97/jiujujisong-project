// V2 重构 M2 Round A：路由聚合入口
// 注册顺序与原 server.js 中 app.get/post 出现顺序一致
// 路由前缀策略：保留绝对路径（router.get("/api/xxx/...")），便于 grep 比对

import healthRouter from "./health.routes.js";
import metaRouter from "./meta.routes.js";
import shopRouter from "./shop.routes.js";
import catalogRouter from "./catalog.routes.js";
import addressRouter from "./address.routes.js";
import cartRouter from "./cart.routes.js";
import tradeRouter from "./trade.routes.js";
import orderRouter from "./order.routes.js";
import aftersaleRouter from "./aftersale.routes.js";
import paymentRouter from "./payment.routes.js";
import memberRouter from "./member.routes.js";
import couponRouter from "./coupon.routes.js";
import marketingRouter from "./marketing.routes.js";
import riskRouter from "./risk.routes.js";
import dispatchRouter from "./dispatch.routes.js";
import financeRouter from "./finance.routes.js";
import auditRouter from "./audit.routes.js";
import opsRouter from "./ops.routes.js";

export function registerRoutes(app) {
  app.use(healthRouter);
  app.use(metaRouter);
  app.use(shopRouter);
  app.use(catalogRouter);
  app.use(addressRouter);
  app.use(cartRouter);
  app.use(tradeRouter);
  app.use(orderRouter);
  app.use(aftersaleRouter);
  app.use(paymentRouter);
  app.use(memberRouter);
  app.use(couponRouter);
  app.use(marketingRouter);
  app.use(riskRouter);
  app.use(dispatchRouter);
  app.use(financeRouter);
  app.use(auditRouter);
  app.use(opsRouter);
}
