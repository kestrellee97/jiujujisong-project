# 新 service 层拆分方案

## 1. 目标

本方案用于把当前后端整理成清晰的三层结构：

- route 层：收参、参数校验、鉴权、调用 service、返回 HTTP
- service 层：业务编排、DTO 组装、事务控制、规则计算
- repository 层：只负责 SQL 和表读写

目标不是“把文件拆碎”，而是让每一层职责稳定，便于数据库重构后平滑替换。

---

## 2. 当前问题

当前代码已有部分 service 化，但仍存在这些问题：

### 2.1 service 层混入 schema/seed 职责

例如当前一些 service 文件仍包含：

- `CREATE TABLE`
- `ALTER TABLE`
- 默认 seed

这类职责应全部收回 `bootstrap/schema.js` 与 `bootstrap/seeds.js`。

### 2.2 service 层直接兼容旧前端结构

例如商品详情里直接存 `payload_json`，再由 service 解出完整对象。  
这会导致：

- 数据库结构无法收敛
- service 难以演进
- admin 与 C 端共用数据时容易重复映射

### 2.3 一个 service 同时做“查询 + 规则 + DTO + 回写”

例如下单链路经常在同一处同时完成：

- 查库存
- 匹配店铺
- 算价格
- 建订单
- 拼前端 DTO

这不是不能做，而是要按子 service 分工。

---

## 3. 推荐目录结构

建议保留现有 `routes / services / repositories` 主目录，但 service 再按业务域细分。

```text
backend/src/
  routes/
    auth.routes.js
    address.routes.js
    shop.routes.js
    catalog.routes.js
    order.routes.js
    dispatch.routes.js
    member.routes.js
    aftersale.routes.js
    admin.routes.js

  services/
    auth/
      auth-login.service.js
      auth-profile.service.js

    user/
      user-profile.service.js
      user-address.service.js

    product/
      product-query.service.js
      product-admin.service.js
      product-media.service.js
      category-admin.service.js
      banner-admin.service.js

    store/
      store-query.service.js
      store-admin.service.js
      store-service-area.service.js
      store-inventory.service.js

    order/
      order-pricing.service.js
      order-preview.service.js
      order-reservation.service.js
      order-create.service.js
      order-query.service.js
      order-status.service.js
      order-presenter.service.js

    dispatch/
      dispatch-match.service.js
      dispatch-board.service.js
      dispatch-assign.service.js
      dispatch-route.service.js

    payment/
      payment-create.service.js
      payment-callback.service.js
      refund-request.service.js

    member/
      member-profile.service.js
      member-benefit.service.js
      member-points.service.js

    coupon/
      coupon-query.service.js
      coupon-claim.service.js
      coupon-apply.service.js

    aftersale/
      aftersale-apply.service.js
      aftersale-query.service.js
      aftersale-review.service.js
      aftersale-progress.service.js
      aftersale-refund.service.js
      aftersale-presenter.service.js
```

---

## 4. route 层职责定义

route 层统一只做 6 件事：

1. 解析 path/query/body
2. 参数格式校验
3. 鉴权与角色校验
4. 调用 service
5. 将 service 结果映射成 HTTP status
6. 返回 JSON

### route 层不应再做的事

- 拼业务 DTO
- 写 SQL
- 建表
- 手动组库存/商品/售后复杂对象
- 写死页面展示文案

---

## 5. repository 层职责定义

repository 层统一只做：

- 单表 CRUD
- 必要的多表 join 查询
- 分页查询
- 事务内的基础读写

### repository 层不应再做的事

- 计算价格
- 判断配送可达
- 推导订单状态机
- 拼前端专用 DTO
- 混入中文业务文案

---

## 6. 按领域拆 service

## 6.1 Auth 域

### `auth-login.service.js`

职责：

- `wx.login code -> openid`
- 用户自动注册/登录
- 记录最近登录时间
- 返回登录态 DTO

输入：

- `code`
- `nickName`
- `avatarUrl`

输出 DTO：

- `LoginResultDTO`

```ts
type LoginResultDTO = {
  ok: true;
  user: {
    userId: string;
    openid: string;
    nickName: string;
    avatarUrl: string;
  };
  actor: {
    role: "customer";
    operator: string;
  };
};
```

---

## 6.2 User / Address 域

### `user-address.service.js`

职责：

- 地址 CRUD
- 默认地址切换
- 地址 DTO 输出

核心方法建议：

- `listUserAddresses(userId)`
- `createUserAddress(input)`
- `updateUserAddress(addressId, input)`
- `deleteUserAddress(addressId, userId)`
- `setDefaultAddress(addressId, userId)`

### `address-check` 不放这里

地址是否可配送，不只是地址问题，还涉及店铺与库存。  
这块建议放到：

- `dispatch-match.service.js`
- `order-preview.service.js`

---

## 6.3 Product 域

### `product-query.service.js`

职责：

- 首页商品查询
- 点单页商品查询
- 商品详情查询

方法建议：

- `listHomeProducts(context)`
- `listCatalogProducts(context)`
- `getProductDetail(skuId, context)`

### `product-admin.service.js`

职责：

- 全局商品 CRUD
- 商品规格 CRUD
- 商品详情素材 CRUD

### `category-admin.service.js`

职责：

- 分类 CRUD

### `banner-admin.service.js`

职责：

- Banner CRUD

---

## 6.4 Store 域

### `store-query.service.js`

职责：

- 店铺列表查询
- 单店查询
- 店铺展示信息查询

### `store-admin.service.js`

职责：

- 店铺 CRUD

### `store-service-area.service.js`

职责：

- 店铺配送范围维护
- 多边形与半径转换
- 点位排序校验

### `store-inventory.service.js`

职责：

- 店铺库存 CRUD
- 店铺上/下架
- 库存增减
- 预占库存变更

注意：  
这里不维护商品名、价格、详情。

---

## 6.5 Order 域

这是整个系统最需要拆清楚的域。

### `order-pricing.service.js`

职责：

- 根据商品规格与数量计算金额
- 计算原价、到手价、优惠金额
- 后续支持优惠券和满减

方法建议：

- `quoteOrderItems(input)`
- `buildOrderSummary(pricedItems, discountContext)`

### `order-preview.service.js`

职责：

- 根据收货地址匹配店铺
- 校验库存
- 必要时自动调整数量
- 给出预览结果

方法建议：

- `previewOrder(input)`
- `previewOrderAddressChange(input)`

### `order-reservation.service.js`

职责：

- 创建库存预占
- 释放库存预占
- 预占过期处理

### `order-create.service.js`

职责：

- 根据 reservation token 创建订单
- 写入订单主表
- 写入订单明细
- 写入支付单

### `order-query.service.js`

职责：

- 订单列表
- 订单详情
- 订单筛选

### `order-status.service.js`

职责：

- 支付成功
- 取消订单
- 开始履约
- 完成订单
- 写入状态流转日志

### `order-presenter.service.js`

职责：

- 组装 `OrderListItemDTO`
- 组装 `OrderDetailDTO`
- 不做业务状态变更

---

## 6.6 Dispatch 域

### `dispatch-match.service.js`

职责：

- 根据坐标匹配可服务店铺
- 处理半径/多边形判断
- 返回最近可履约店铺

### `dispatch-board.service.js`

职责：

- 待接单列表
- 待配送列表
- 我的配送单列表

### `dispatch-assign.service.js`

职责：

- 接单
- 改派
- 更新配送阶段

说明：

当前业务里“骑手 = 登录后台账号”，因此这里直接绑定 `admin_account.id` 即可。

### `dispatch-route.service.js`

职责：

- 查询订单配送轨迹
- 记录当前位置
- 给 admin 小程序返回路线数据

---

## 6.7 Payment 域

### `payment-create.service.js`

职责：

- 创建支付单
- 生成微信支付请求参数

### `payment-callback.service.js`

职责：

- 微信支付回调落账
- 更新支付状态
- 触发订单支付成功状态流转

### `refund-request.service.js`

职责：

- 发起微信退款
- 更新退款记录

---

## 6.8 Member / Coupon 域

### `member-profile.service.js`

职责：

- 查询会员等级、积分、订单统计

### `member-points.service.js`

职责：

- 订单完成发积分
- 人工调整积分
- 查询积分流水

### `coupon-query.service.js`

职责：

- 我的优惠券
- 优惠券列表

### `coupon-claim.service.js`

职责：

- 领券

### `coupon-apply.service.js`

职责：

- 下单时校验并应用优惠券
- 订单取消时释放占用

---

## 6.9 Aftersale 域

### `aftersale-apply.service.js`

职责：

- 校验订单是否允许售后
- 计算最大可售后数量
- 根据行实付金额计算申请退款金额
- 创建售后单

### `aftersale-query.service.js`

职责：

- 售后列表
- 售后详情
- 售后进度详情

### `aftersale-review.service.js`

职责：

- 审核售后
- 写审核结果

### `aftersale-progress.service.js`

职责：

- 推进售后节点
- 记录催单
- 记录进度日志

### `aftersale-refund.service.js`

职责：

- 生成退款请求
- 跟踪退款结果

### `aftersale-presenter.service.js`

职责：

- 组装售后列表 DTO
- 组装售后详情 DTO
- 组装进度时间轴 DTO

---

## 7. 推荐 DTO 边界

## 7.1 Product DTO

### `ProductCardDTO`

```ts
type ProductCardDTO = {
  productId: string;
  skuId: string;
  name: string;
  shortTitle: string;
  subtitle: string;
  categoryId: string;
  categoryText: string;
  homeImage: string;
  salePrice: number;
  originalPrice: number;
  isFlashSale: boolean;
  stock?: number;
  inventoryStatus?: "ON" | "OFF";
};
```

### `ProductDetailDTO`

```ts
type ProductDetailDTO = {
  productId: string;
  skuId: string;
  name: string;
  shortTitle: string;
  subtitle: string;
  brand: string;
  origin: string;
  abv: string;
  salePrice: number;
  originalPrice: number;
  isFlashSale: boolean;
  homeImage: string;
  mainImage: string;
  images: string[];
  detailImages: string[];
  sellingPoints: string[];
  serviceTags: string[];
  guarantee: string;
  details: string[];
  parameters: { name: string; value: string }[];
};
```

## 7.2 Order DTO

### `OrderPreviewDTO`

```ts
type OrderPreviewDTO = {
  matchedStore: {
    id: string;
    name: string;
    city: string;
    businessHours: string;
  } | null;
  warehouseSwitched: boolean;
  stockAdjusted: boolean;
  stockAdjustments: Array<{
    skuId: string;
    requestedQty: number;
    availableQty: number;
    adjustedQty: number;
  }>;
  items: Array<{
    skuId: string;
    qty: number;
    salePrice: number;
    originalPrice: number;
    lineAmount: number;
  }>;
  summary: {
    goodsTotalAmount: number;
    discountAmount: number;
    payableAmount: number;
    actualPaidAmount?: number;
    etaMinutes?: number;
  };
};
```

### `OrderDetailDTO`

```ts
type OrderDetailDTO = {
  orderId: string;
  orderNo: string;
  status: string | number;
  store: {
    id: string;
    name: string;
  };
  receiver: {
    name: string;
    phone: string;
    address: string;
    lat?: number;
    lng?: number;
  };
  amounts: {
    totalAmount: number;
    discountAmount: number;
    payableAmount: number;
    actualPaidAmount: number;
  };
  items: Array<{
    orderItemId: string;
    skuId: string;
    name: string;
    specName: string;
    qty: number;
    unitPrice: number;
    actualPaidAmount: number;
  }>;
  statusLogs: Array<{
    status: string | number;
    title: string;
    description?: string;
    createdAt: number;
  }>;
  dispatch?: {
    acceptedBy?: string;
    deliveryStage?: string;
    currentLocation?: { lat: number; lng: number };
    track?: Array<{ lat: number; lng: number; createdAt: number }>;
  };
  afterSaleSummary?: {
    count: number;
    completedQtyByOrderItem: Record<string, number>;
  };
};
```

## 7.3 AfterSale DTO

### `AfterSaleDetailDTO`

```ts
type AfterSaleDetailDTO = {
  afterSaleId: string;
  afterSaleNo: string;
  orderId: string;
  type: string;
  status: string;
  requestedAmount: number;
  approvedAmount: number;
  items: Array<{
    orderItemId: string;
    skuId: string;
    name: string;
    specName: string;
    qty: number;
    refundAmount: number;
  }>;
  progressLogs: Array<{
    nodeCode: string;
    title: string;
    description?: string;
    operator?: string;
    createdAt: number;
  }>;
  remindCount: number;
  lastRemindedAt?: number | null;
};
```

---

## 8. 事务边界建议

## 8.1 下单事务

建议在一个事务里完成：

1. 校验 reservation token
2. 锁定/确认库存预占
3. 创建 `order_main_info`
4. 创建 `order_item_info`
5. 创建 `order_payment_info`
6. 更新预占状态
7. 写 `order_status_log`

## 8.2 取消订单事务

1. 校验订单状态
2. 更新订单状态
3. 回补库存或释放预占
4. 写状态日志

## 8.3 售后申请事务

1. 校验可售后数量
2. 计算退款金额
3. 创建售后主单
4. 创建售后商品行
5. 写售后进度日志

---

## 9. 迁移落地顺序建议

### 第 1 步：先定 DTO，不先改 route

先把：

- 商品卡 DTO
- 商品详情 DTO
- 订单详情 DTO
- 售后详情 DTO

定下来。

### 第 2 步：补齐缺失表

优先补：

- 用户/微信
- 地址
- Banner
- 订单状态日志
- 售后进度日志
- 配送信息

### 第 3 步：写 repository

每个 repository 保持“小而稳”，先只实现当前前端真正在调用的查询与写入。

### 第 4 步：替换 service

先替换：

1. 商品详情
2. 首页
3. 下单预览
4. 订单详情
5. 售后详情

这些都是最依赖新结构的地方。

### 第 5 步：最后替换 route

route 层应是最晚动的一层，因为它应该只换 service 调用，不自己承载迁移复杂度。

---

## 10. 本轮输出结论

这次数据库重构后，service 层最重要的调整，不是“拆得更多”，而是把边界固定下来：

- 商品服务只负责全局商品
- 店铺服务只负责店铺与库存
- 订单服务只负责交易链路
- 售后服务只负责售后链路
- route 不再直接拼 DTO
- repository 不再感知页面展示结构

这样后面不管是 admin 小程序、admin H5，还是 C 端小程序，都会吃同一套稳定的 DTO。
