# C端订单提交页优惠券校验与使用流程

## 1. 新增接口

`POST /api/customer/v2/order/coupons/validate`

用于订单提交页扫描当前用户全部优惠券，并按当前订单商品、门店、金额、地址计算可用/不可用。

## 2. 请求 DTO

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| items | array | 当前提交页商品列表 |
| items[].skuId | string | SKU ID |
| items[].qty | number | 购买数量 |
| lat | number | 收货纬度 |
| lng | number | 收货经度 |
| selectedAddressText | string | 收货地址文本 |

## 3. 响应 DTO

| 字段名 | 字段类型 | 中文含义 |
| --- | --- | --- |
| availableCoupons | array | 当前订单可用优惠券 |
| unavailableCoupons | array | 当前订单不可用优惠券 |
| bestCoupon | object/null | 按优惠金额排序后的最佳可用券 |
| summary | object | 未选择优惠券前的订单金额摘要 |
| availableCoupons[].userCouponId | string | 用户优惠券 ID |
| availableCoupons[].couponId | string | 优惠券 ID |
| availableCoupons[].couponCode | string | 优惠券编码 |
| availableCoupons[].couponType | string | 优惠券类型，ORDER/PRODUCT/STORE |
| availableCoupons[].discountAmount | number | 本订单可抵扣金额 |
| unavailableCoupons[].unavailableReason | string | 不可用原因 |

## 4. 用户使用优惠券创建订单

| 步骤 | 接口 | 说明 |
| --- | --- | --- |
| 1 | `/api/customer/v2/order/coupons/validate` | 提交页扫描用户全部优惠券，返回可用/不可用 |
| 2 | `/api/customer/v2/order/reserve` | 前端提交 `couponIds` 或 `orderCouponIds`，后端重新校验并锁券 |
| 3 | `/api/customer/v2/order/create` | 前端只提交 `reservationToken`，优惠券信息来自预约快照 |
| 4 | 支付回调 | 支付成功后把 LOCKED 用户券核销为 USED |
| 5 | 取消/超时 | 未支付取消或超时，把 LOCKED 用户券释放回 CLAIMED |

## 5. reserve 示例

```json
{
  "items": [
    {"skuId": "sku_001", "qty": 2}
  ],
  "couponIds": ["NEW8"],
  "lat": 30.0,
  "lng": 120.0,
  "selectedAddressText": "..."
}
```

后端会重新计算价格，不信任前端传入的优惠金额。
