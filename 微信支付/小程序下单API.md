>更新时间：2025.03.31

JSAPI支付场景(微信内置浏览器打开的网页)或小程序支付场景，服务商需调用该接口在微信支付下单，生成用于调起支付的预支付交易会话标识(prepay\_id)。




## 接口说明

支持商户：【普通服务商】

请求方式：【POST】 `/v3/pay/partner/transactions/jsapi`

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考 [签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#%E8%AF%B7%E6%B1%82%E6%8E%A5%E5%8F%A3%E5%90%8E%E7%AB%AF%E7%AD%BE%E5%90%8D) 生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
| Content-Type | string | true | 请设置为 `application/json` |
### Body 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_appid | string(32) | true | 【服务商APPID】是服务商在微信[开放平台](https://open.weixin.qq.com/)（移动应用）或[公众平台](https://mp.weixin.qq.com/)（公众号/小程序）上申请的一个唯一标识。需确保该sp\_appid与sp\_mchid有绑定关系，具体请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md)。 |
| sp_mchid | string(32) | true | 【服务商商户号】是由微信支付系统生成并分配给每个服务商的唯一标识符，具体请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md)。 |
| sub_appid | string(32) | false | 【子商户APPID】是子商户在微信[开放平台](https://open.weixin.qq.com/)（移动应用）或[公众平台](https://mp.weixin.qq.com/)（公众号/小程序）上申请的一个唯一标识。需确保该sub\_appid与sub\_mchid有绑定关系，具体请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md)。 |
| sub_mchid | string(32) | true | 【子商户号】由服务商为子商户进件后获取，具体请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md)。 |
| description | string(127) | true | 【商品描述】商品信息描述，用户微信账单的商品字段中可见(可参考[JSAPI支付示例说明](https://pay.weixin.qq.com/doc/v3/partner/4012069852.md#2%E3%80%81JSAPI%E6%94%AF%E4%BB%98%E6%A8%A1%E5%BC%8F%E4%BB%8B%E7%BB%8D)-账单示意图)，服务商需传递能真实代表商品信息的描述，不能超过127个字符。 |
| out_trade_no | string(32) | true | 【商户订单号】服务商系统内部订单号，要求6-32个字符内，只能是数字、大小写字母\_-&#124;\* 且在同一个服务商商户号下唯一。 |
| time_expire | string(64) | false | 【支付结束时间】<br>1、定义：支付结束时间是指用户能够完成该笔订单支付的最后时限，并非订单关闭的时间。超过此时间后，用户将无法对该笔订单进行支付。如商户需在超时后关闭订单，请调用[关闭订单API](https://pay.weixin.qq.com/doc/v3/partner/4012739019.md)接口。<br>2、格式要求：支付结束时间需遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。<br>3、若未指定支付结束时间，系统默认以下单时间为起始点计算时效；超过 7 天未支付的订单，无法再支付。<br>4、注意事项：<br><ul><li>若当前实际时间已超过订单设置的支付结束时间（time\_expire），建议先使用关单接口关闭订单，再使用新的商户订单号重新下单，生成全新订单供用户支付。</li><li>支付结束时间不能早于下单时间后1分钟，若设置的支付结束时间早于该时间，系统将自动调整为下单时间后1分钟作为支付结束时间。</li><li>传递的支付结束时间需在下单时间的15天以内，如超过15天，微信支付会自动将该时间调整为下单时间后的第15天。</li></ul> |
| attach | string(128) | false | 【商户数据包】服务商在创建订单时可传入自定义数据包，该数据对用户不可见，用于存储订单相关的服务商自定义信息，其总长度限制在128字符以内。支付成功后[查询订单API](https://pay.weixin.qq.com/doc/v3/partner/4012739008.md)和[支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4012085146.md)均会将此字段返回给服务商，并且该字段还会体现在交易账单。 |
| notify_url | string(255) | true | 【商户回调地址】服务商接收 [支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4012085146.md) 的地址，需按照 [notify\_url填写注意事项](https://pay.weixin.qq.com/doc/v3/partner/4012082570.md) 规范填写。 |
| goods_tag | string(32) | false | 【订单优惠标记】[代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md)在创建时可以配置多个订单优惠标记，标记的内容由创券商户自定义设置。详细参考：[创建代金券批次API](https://pay.weixin.qq.com/doc/v3/partner/4012534537.md)。<br>如果代金券有配置订单优惠标记，则必须在该参数传任意一个配置的订单优惠标记才能使用券。<br>如果代金券没有配置订单优惠标记，则可以不传该参数。<br>示例：<br>如有两个活动，活动A设置了两个优惠标记：WXG1、WXG2；活动B设置了两个优惠标记：WXG1、WXG3；<br>下单时优惠标记传WXG2，则订单参与活动A的优惠；<br>下单时优惠标记传WXG3，则订单参与活动B的优惠；<br>下单时优惠标记传共同的WXG1，则订单参与活动A、B两个活动的优惠； |
| settle_info | object | false | 【结算信息】 结算信息 |
| settle_info.profit_sharing | boolean | false | 【分账标识】订单的分账标识在下单时设置，传入 `true` 表示在订单支付成功后可进行分账操作。以下是详细说明：<br><ul><li>需要分账（传入 `true`）：<br>订单收款成功后，资金将被冻结并转入子商户基本账户的不可用余额。服务商可通过[请求分账API](https://pay.weixin.qq.com/doc/v3/partner/4012690683.md)，将收款资金分配给服务商或其他商户及用户。完成分账操作后，可通过接口 [解冻剩余资金](https://pay.weixin.qq.com/doc/v3/partner/4012466860.md)，或在支付成功30天后自动解冻。</li><li>不需要分账（传入 `false` 或不传，默认为 `false`）：<br>订单收款成功后，资金不会被冻结，而是直接转入子商户基本账户的可用余额。</li></ul> |
| support_fapiao | boolean | false | 【电子发票入口开放标识】 传入true时，支付成功消息和支付详情页将出现开票入口。需要在微信支付服务商平台或微信公众平台开通电子发票功能，传此字段才可生效。 详细参考：[电子发票介绍](https://pay.weixin.qq.com/doc/v3/partner/4015792553.md)<br>true：是<br>false：否 |
| amount | object | true | 【订单金额】订单金额信息 |
| amount.total | integer | true | 【总金额】 订单总金额，单位为分，整型，必须大于0。<br>示例：1元应填写 100 |
| amount.currency | string(16) | false | 【货币类型】符合ISO 4217标准的三位字母代码，固定传：CNY，代表人民币。 |
| payer | object | true | 【支付者信息】支付者信息 |
| payer.sp_openid | string(128) | false | 【用户服务商标识】用户在服务商sp\_appid下的唯一标识，sp\_openid和sub\_openid二选一必填，获取方式详见[参数说明](https://pay.weixin.qq.com/doc/v3/partner/4012081935.md)。 |
| payer.sub_openid | string(128) | false | 【用户子商户标识】用户在子商户sub\_appid下的唯一标识，sp\_openid和sub\_openid二选一必填，获取方式详见[参数说明](https://pay.weixin.qq.com/doc/v3/partner/4012081935.md)。 |
| detail | object | false | 【商品详情】 商品详情描述，该结构去除多余空格换行压缩后，总长度不能超过6144字节。 |
| detail.cost_price | integer | false | 【订单原价】<br>1、商户侧一张小票订单可能被分多次支付，订单原价用于记录整张小票的交易金额。<br>2、当订单原价与支付金额不相等，则不享受优惠。<br>3、该字段主要用于防止同一张小票分多次支付，以享受多次优惠的情况，正常支付订单不必上传此参数。 |
| detail.invoice_id | string(32) | false | 【商品小票ID】 商家小票ID |
| detail.goods_detail | array[object] | false | 【单品列表】 订单商品明细列表，至少传入1条 |
| detail.goods_detail.merchant_goods_id | string(32) | true | 【商户侧商品编码】 由半角的大小写字母、数字、中划线、下划线中的一种或几种组成。 |
| detail.goods_detail.wechatpay_goods_id | string(32) | false | 【微信支付商品编码】 微信支付定义的统一商品编码（没有可不传） |
| detail.goods_detail.goods_name | string(256) | false | 【商品名称】 商品的实际名称 |
| detail.goods_detail.quantity | integer | true | 【商品数量】 用户购买的数量 |
| detail.goods_detail.unit_price | integer | true | 【商品单价】整型，单位为：分。如果商户有优惠，需传输商户优惠后的单价(例如：用户对一笔100元的订单使用了商场发的纸质优惠券100-50，则活动商品的单价应为原单价-50) |
| scene_info | object | false | 【场景信息】 场景信息 |
| scene_info.payer_client_ip | string(45) | true | 【用户终端IP】 用户的客户端IP，支持IPv4和IPv6两种格式的IP地址。获取方式详见 [获取用户ip指引](https://pay.weixin.qq.com/doc/v3/partner/4018675960.md) |
| scene_info.device_id | string(32) | false | 【商户端设备号】 商户端设备号（门店号或收银设备ID）。 |
| scene_info.store_info | object | false | 【商户门店信息】 商户门店信息 |
| scene_info.store_info.id | string(32) | true | 【门店编号】商户侧门店编号，总长度不超过32字符，由商户自定义。 |
| scene_info.store_info.name | string(256) | false | 【门店名称】 商户侧门店名称，由商户自定义。 |
| scene_info.store_info.area_code | string(32) | false | 【地区编码】 地区编码，详细请见 [省市区编号对照表](https://pay.weixin.qq.com/doc/v3/partner/4012082815.md)。 |
| scene_info.store_info.address | string(512) | false | 【详细地址】 详细的商户门店地址，由商户自定义。 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| prepay_id | string(64) | true | 【预支付交易会话标识】预支付交易会话标识，JSAPI或小程序调起支付时需要使用的参数，有效期为2小时，失效后需要重新请求该接口以获取新的prepay\_id。 |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012082324.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | APPID\_MCHID\_NOT\_MATCH | AppID和mch\_id不匹配 | 请确认AppID和mch\_id是否匹配，查询指引参考：[查询商户号绑定的APPID](https://pay.weixin.qq.com/doc/v3/partner/4013335081.md) |
| 400 | INVALID\_REQUEST | 无效请求 | 请根据接口返回的详细信息检查 |
| 400 | MCH\_NOT\_EXISTS | 商户号不存在 | 请检查商户号是否正确，商户号获取方式请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 400 | PARAM\_ERROR | 参数错误 | 请根据接口返回的错误描述检查参数，参数需按API文档字段填写说明填写 |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md) |
| 403 | NO\_AUTH | 商户无权限 | 请商户前往商户平台申请此接口相关权限，参考：[开发接入准备](https://pay.weixin.qq.com/doc/v3/partner/4012069853.md) |
| 403 | OUT\_TRADE\_NO\_USED | 商户订单号重复 | 请核实商户订单号是否重复提交 |
| 429 | FREQUENCY\_LIMITED | 频率超限 | 请求频率超限，请降低请求接口频率 |
| 500 | SYSTEM\_ERROR | 系统错误 | 系统异常，请用相同参数重新调用 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012759974-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012759974-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012759974-go.md)


应答示例

> 200 OK

```
{
  "prepay_id" : "wx201410272009395522657a690389285100"
}

```




>更新时间：2025.02.26

服务商通过[JSAPI/小程序下单](https://pay.weixin.qq.com/doc/v3/partner/4012759974.md)接口获取到发起支付的必要参数 `prepay_id`，然后使用小程序提供的[requestPayment](https://developers.weixin.qq.com/miniprogram/dev/api/payment/wx.requestPayment.html)方法调起微信支付收银台。

注意

若为交易类小程序，需要满足公众平台的《[交易类小程序运营规范](https://developers.weixin.qq.com/miniprogram/product/jiaoyilei/yunyingguifan.html)》，按照规范接入[订单发货管理功能](https://developers.weixin.qq.com/miniprogram/product/jiaoyilei/fahuoguanligongneng.html)，若不满足，可能被公众平台限制使用小程序进行支付的权限，无法在正式环境下调起小程序支付。



## 接口说明

支持商户：【普通服务商】

## 字段说明

### 调用wx.requestPayment(OBJECT)发起微信支付

接口名称： wx.requestPayment，详见[小程序API文档](https://developers.weixin.qq.com/miniprogram/dev/api/payment/wx.requestPayment.html)

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| timeStamp | string(32) | true | 【时间戳】标准北京时间，时区为东八区，自1970年1月1日 0点0分0秒以来的秒数。<br>注意：部分系统取到的值为毫秒级，商户需要转换成秒(10位数字)。 |
| nonceStr | string(32) | true | 【随机字符串】不长于32位。该值建议使用随机数算法生成。 |
| package | string(128) | true | 【预支付交易会话标识】[JSAPI/小程序下单](https://pay.weixin.qq.com/doc/v3/partner/4012759974.md)接口返回的 `prepay_id` 参数值，提交格式如： `prepay_id=***` |
| signType | string(32) | true | 【签名类型】默认为RSA，仅支持RSA。 |
| paySign | string(512) | true | 【签名值】使用字段 `appid`、 `timeStamp`、 `nonceStr`、 `package` 计算得出的签名值，详细参考：[小程序调起支付签名](https://pay.weixin.qq.com/doc/v3/partner/4012365869.md)<br>注意：此处签名需使用实际调起支付小程序 `appid`，且为[JSAPI/小程序下单](https://pay.weixin.qq.com/doc/v3/partner/4012759974.md)时传入的 `sp_appid` 或 `sub_appid` 之一，微信支付会校验下单与调起支付所使用的 `appid` 的一致性。<br> |

请求示例

```
wx.requestPayment
(
  {
    "timeStamp": "1414561699",
    "nonceStr": "5K8264ILTKCH16CQ2502SI8ZNMTM67VS",
    "package": "prepay_id=wx201410272009395522657a690389285100",
    "signType": "RSA",
    "paySign": "oR9d8PuhnIc+YZ8cBHFCwfgpaK9gd7vaRvkYD7rthRAZ\/X+QBhcCYL21N7cHCTUxbQ+EAt6Uy+lwSN22f5YZvI45MLko8Pfso0jm46v5hqcVwrk6uddkGuT+Cdvu4WBqDzaDjnNa5UK3GfE1Wfl2gHxIIY5lLdUgWFts17D4WuolLLkiFZV+JSHMvH7eaLdT9N5GBovBwu5yYKUR7skR8Fu+LozcSqQixnlEZUfyE55feLOQTUYzLmR9pNtPbPsu6WVhbNHMS3Ss2+AehHvz+n64GDmXxbX++IOBvm2olHu3PsOUGRwhudhVf7UcGcunXt8cqNjKNqZLhLw4jq\/xDg==",
    "success":function(res){},
    "fail":function(res){},
    "complete":function(res){}
  }
)
```

### 回调结果

用户从微信收银台返回商户小程序时会触发商户调用requestPayment拉起支付时传入的function回调函数，商户可通过回调errMsg参数展示相应支付结果。

注：前端回调并不保证它绝对可靠，不可只依赖前端回调判断订单支付状态，订单状态需以后端[查询订单](https://pay.weixin.qq.com/doc/v3/partner/4012760115.md)和[支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4012085801.md)为准。

| 回调类型 | errMsg | 说明 |
| --- | --- | --- |
| success | requestPayment:ok | 调用支付成功 |
| fail | requestPayment:fail cancel | 用户取消支付 |
| fail | requestPayment:fail (detail message) | 调用支付失败，其中 `detail message` 为后台返回的详细失败原因，如果错误原因为"errno": 102, "errMsg": "requestPayment:fail jsapi has no permission，说明该小程序使用支付功能的权限已被公众平台限制，请前往[公众平台](https://mp.weixin.qq.com)登录后查看相关通知 |


>更新时间：2025.02.20

## 一、回调描述

用户使用普通支付（APP支付/H5支付/JSAPI支付/Native支付/小程序支付）功能，当用户成功支付订单后，微信支付会通过POST的请求方式，向服务商预先设置的回调地址([APP支付](https://pay.weixin.qq.com/doc/v3/partner/4013080231.md)/[H5支付](https://pay.weixin.qq.com/doc/v3/partner/4012738604.md)/[JSAPI支付](https://pay.weixin.qq.com/doc/v3/partner/4012738519.md)/[Native支付](https://pay.weixin.qq.com/doc/v3/partner/4012738659.md)/[小程序支付](https://pay.weixin.qq.com/doc/v3/partner/4012759974.md)下单接口传入的notify\_url)发送回调通知，让服务商知晓用户已完成支付。

注意： 服务商侧对微信支付回调IP有防火墙策略限制的，需要对微信回调IP段开通白名单，否则会导致收不到回调(微信支付回调被服务商防火墙拦截)，详情参考[回调处理逻辑注意事项](https://pay.weixin.qq.com/doc/v3/partner/4012082570.md)。

## 二、回调处理步骤

### 1、服务商接收回调通知报文

微信支付会通过POST的方式向回调地址发送回调报文，回调通知的请求主体中会包含JSON格式的通知参数，具体的通知参数列表如下：

通知参数

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| id | string(36) | true | 【通知ID】回调通知的唯一编号。 |
| create_time | string(32) | true | 【通知创建时间】<br>1、定义：本次回调通知创建的时间。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| event_type | string(32) | true | 【通知的类型】微信支付回调通知的类型。<br>支付成功通知的类型为TRANSACTION.SUCCESS。 |
| resource_type | string(32) | true | 【通知数据类型】通知的资源数据类型，固定为encrypt-resource。 |
| resource | object | true | 【通知数据】通知资源数据。 |
| resource.algorithm | string(32) | true | 【加密算法类型】回调数据密文的加密算法类型，目前为AEAD\_AES\_256\_GCM，开发者需要使用同样类型的数据进行解密。 |
| resource.ciphertext | string(1,1048576) | true | 【数据密文】Base64编码后的回调数据密文，服务商需Base64解码并使用[APIV3密钥](https://kf.qq.com/faq/180830E36vyQ180830AZFZvu.html)解密，具体参考[如何解密证书和回调报文](https://pay.weixin.qq.com/doc/v3/partner/4012082320.md)。 |
| resource.associated_data | string(16) | false | 【附加数据】参与解密的附加数据，该字段可能为空。 |
| resource.original_type | string(16) | true | 【原始回调类型】加密前的对象类型，为transaction。 |
| resource.nonce | string(16) | true | 【随机串】参与解密的随机串。 |
| summary | string(64) | true | 【回调摘要】微信支付对回调内容的摘要备注。 |

支付成功结果通知

```
{
    "id": "EV-2018022511223320873",
    "create_time": "2015-05-20T13:29:35+08:00",
    "resource_type": "encrypt-resource",
    "event_type": "TRANSACTION.SUCCESS",
    "summary": "支付成功",
    "resource": {
        "original_type": "transaction",
        "algorithm": "AEAD_AES_256_GCM",
        "ciphertext": "",
        "associated_data": "",
        "nonce": ""
    }
}
```

### 2、回调验签与应答

服务商接收到回调通知报文后，需在5秒内完成对报文的验签，并应答回调通知。

#### 2.1、对回调通知进行验签

回调报文的HTTP请求头中会包含报文的签名信息，用于后续验签，具体如下：

| 参数 | 描述 |
| --- | --- |
| Wechatpay-Serial | 验签的[微信支付平台证书](https://pay.weixin.qq.com/doc/v3/partner/4012073044.md)序列号/[微信支付公钥](https://pay.weixin.qq.com/doc/v3/partner/4012925323.md)ID |
| Wechatpay-Signature | 验签的签名值 |
| Wechatpay-Timestamp | 验签的时间戳 |
| Wechatpay-Nonce | 验签的随机字符串 |

验签需使用请求头中的【Wechatpay-Timestamp】、【Wechatpay-Nonce】以及请求主体中JSON格式的通知参数构建出验签串，然后使用【Wechatpay-Serial】对应的[微信支付平台证书](https://pay.weixin.qq.com/doc/v3/partner/4012073044.md)/[微信支付公钥](https://pay.weixin.qq.com/doc/v3/partner/4012925323.md)对验签串和【Wechatpay-Signature】进行验签，确保接收的回调内容是来自微信支付。

商户可通过HTTP头"Wechatpay-Serial"中的证书序列号判断选择对应的证书验签，微信支付公钥的序列号固定采用"PUB\_KEY\_ID\_数字串"格式（例如：PUB\_KEY\_ID\_3000000001），若请求头中的序列号不符合该格式，则应使用平台证书进行验签。

详细验签步骤请参考：[如何验证签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#2.-%E4%BB%80%E4%B9%88%E6%97%B6%E5%80%99%E9%9C%80%E8%A6%81%E9%AA%8C%E7%AD%BE%EF%BC%9F%E5%A6%82%E4%BD%95%E9%AA%8C%E7%AD%BE%EF%BC%9F)

微信支付会在极少数通知回调中返回以“WECHATPAY/SIGNTEST/”开头的错误【Wechatpay-Signature】，以检测商户系统是否正确验证签名。服务商请参考：[如何应对签名探测流量](https://pay.weixin.qq.com/doc/v3/partner/4013059017.md#%EF%BC%881%EF%BC%89%E8%AF%B7%E5%90%88%E7%90%86%E5%BA%94%E5%AF%B9%E7%AD%BE%E5%90%8D%E6%8E%A2%E6%B5%8B%E6%B5%81%E9%87%8F)进行处理。

签名探测流量HTTP头中的Wechatpay-Signature示例：

```
WECHATPAY/SIGNTEST/c0k+ZP6cSbveFpn0U5Bhq1Evz0A0rmmhGyuFXGqAtrlspDr3wrmaeauXJT6YYD4OmnDi767TImhRdV9hdmU0T5ZVfkOB/zka3mYthkxJ9V6UMoI
4QLGogSG1mnYjZGa6zGy1+8WInqosp0+6eBJuul55xwf3oEIpNMxAl4NL0QHr5nLfB0b0PZQSU9rZneOtDjdNtDCGEtcwV6H1eTdLpFrw2wCtiWJDw6tQwR1IfGVtdE4FK
JQvYmOT7udgR6XfLdvzwbJsifpxvuG9q23OQF1i4PndT7AP8ykhKUEZayTrYGWdobrljFh2nu9Ng7divjg==
```

#### 2.2、对回调通知进行应答

如何正确的对回调通知应答：

1. 接收到通知后，立即进行验签，服务商验签后，根据验签结果对回调进行应答：

   验签通过：服务商需告知微信支付接收回调成功，HTTP应答状态码需返回200或204，无需返回应答报文。

   验签不通过：服务商需告知微信支付接收回调失败，HTTP应答状态码需返回5XX或4XX，同时需返回应答报文。

2. 应答后再处理后面的业务逻辑（如更新订单状态），推荐异步处理，避免因业务处理耗时过长导致对回调通知应答超时；


| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| code | string(32) | false | 【返回状态码】服务商验签不通过时返回FAIL，代表回调接收失败。 |
| message | string(256) | false | 【返回信息】返回信息，回调接收失败原因。 |

应答成功示例

> 200或204

```
"无应答包体"
```

应答失败示例

> 5XX或4XX

```
{
    "code": "FAIL",
    "message": "失败"
}
```

#### 2.3、微信支付回调处理机制说明

商户系统不能仅依赖回调通知获取结果，需结合查询接口使用，避免遗漏或延迟问题。

微信支付接收到商户的应答后，会根据应答结果做对应的逻辑处理：

若商户应答回调接收成功，微信支付将不再重复发送该回调通知。若因网络或其他原因，商户收到了重复的回调通知，请做好重入设计并持续应答200

若服务商应答回调接收失败，或超时(5s)未应答时，微信支付会按照（15s/15s/30s/3m/10m/20m/30m/30m/30m/60m/3h/3h/3h/6h/6h）的频次重复发送回调通知，直至微信支付接收到服务商应答成功，或达到最大发送次数（15次）

### 3、对回调通知内容进行解密

为了保证业务信息的安全性，微信支付将业务信息进行了AES-256-GCM加密，并通过参数resource将加密信息回调给服务商，服务商需要进行解密后才能获取到业务信息。

解密步骤如下：

1. 获取服务商平台上设置的APIv3密钥，设置APIv3密钥可参考文档：[APIv3密钥设置方法](https://kf.qq.com/faq/180830E36vyQ180830AZFZvu.html)；

2. 通过回调通知参数resource.algorithm确认加密算法（目前仅支持AEAD\_AES\_256\_GCM，算法的接口细节，请参考：[rfc5116](https://datatracker.ietf.org/doc/html/rfc5116)）。

3. 使用APIv3密钥与回调通知参数resource.nonce和resource.associated\_data，对数据密文resource.ciphertext进行解密，最终可得到JSON格式的业务信息。


解密示例代码可参考文档：[如何解密回调报文](https://pay.weixin.qq.com/doc/v3/partner/4012082320.md)

注意

- 使用Java进行回调解密，取JSON串内的参数值时，只需取引号内的内容进行解密。例："nonce":"123"，只需取值123，不用取加上引号的"123"。


resource中ciphertext解密后字段

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
| sp_appid | string(32) | true | 【服务商APPID】服务商下单时传入的服务商sp\_appid。 |
| sub_appid | string(32) | false | 【子商户APPID】服务商下单时传入的子商户sub\_appid，若下单未传该参数，则不会返回。 |
| out_trade_no | string(32) | true | 【商户订单号】服务商下单时传入的服务商系统内部订单号。 |
| transaction_id | string(32) | true | 【微信支付订单号】微信支付侧订单的唯一标识。 |
| trade_type | string(16) | true | 【交易类型】 返回当前订单的交易类型，枚举值：<br><ul><li>JSAPI：公众号支付、小程序支付</li><li>NATIVE：Native支付</li><li>APP：APP支付</li><li>MICROPAY：付款码支付</li><li>MWEB：H5支付</li><li>FACEPAY：刷脸支付</li></ul> |
| trade_state | string(32) | true | 【交易状态】 返回订单当前交易状态。详细业务流转状态处理请参考开发指引-订单状态流转图。枚举值：<br><ul><li>SUCCESS：支付成功</li><li>REFUND：转入退款</li><li>NOTPAY：未支付</li><li>CLOSED：已关闭</li><li>REVOKED：已撤销（仅付款码支付会返回）</li><li>USERPAYING：用户支付中（仅付款码支付会返回）</li><li>PAYERROR：支付失败（仅付款码支付会返回）</li></ul> |
| trade_state_desc | string(256) | true | 【交易状态描述】对交易状态的详细说明。 |
| bank_type | string(32) | true | 【银行类型】 用户支付方式，订单支付成功后返回，<br>1、使用银行卡支付，例如工商银行借记卡，该字段返回 `ICBC_DEBIT`，更多银行类型请参考《 [银行类型对照表](https://pay.weixin.qq.com/doc/v3/partner/4012082814.md)》。<br>2、使用非银行卡支付，例如余额/零钱通等，该字段统一返回 `OTHERS`。 |
| attach | string(128) | false | 【商户数据包】服务商下单时传入的自定义数据包，用户不可见，长度不超过128字符，若下单传入该参数，则订单支付成功后此接口和[查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080235.md)接口以及[交易账单](https://pay.weixin.qq.com/doc/v3/partner/4013080242.md)中会原样返回；若下单未传该参数，则不会返回。 |
| success_time | string(64) | true | 【支付完成时间】<br>1、定义：用户完成订单支付的时间。该参数在订单支付成功后返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式：yyyy-MM-DDTHH:mm:ss+TIMEZONE。yyyy-MM-DD 表示年月日；T 字符用于分隔日期和时间部分；HH:mm:ss 表示具体的时分秒；TIMEZONE 表示时区（例如，+08:00 对应东八区时间，即北京时间）。<br>示例：2015-05-20T13:29:35+08:00 表示北京时间2015年5月20日13点29分35秒。 |
| payer | object | true | 【支付者信息】 支付者信息。 |
| payer.sp_openid | string(128) | true | 【用户服务商标识】用户在服务商sp\_appid下唯一标识。 |
| payer.sub_openid | string(128) | false | 【用户子商户标识】 用户在子商户sub\_appid下唯一标识，若下单未传sub\_appid参数，则不会返回。 |
| amount | object | true | 【订单金额】 订单金额信息。 |
| amount.total | integer | true | 【总金额】订单总金额，单位为分，整型。 |
| amount.payer_total | integer | true | 【用户支付金额】用户实际支付金额，整型，单位为分，用户支付金额=总金额-[代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md)金额。 |
| amount.currency | string(16) | true | 【货币类型】固定返回：CNY，代表人民币。 |
| amount.payer_currency | string(16) | true | 【用户支付币种】 固定返回：CNY，代表人民币。 |
| scene_info | object | false | 【场景信息】下单时传入的支付场景描述，若下单传入该参数，则原样返回；若下单未传该参数，则不会返回。 |
| scene_info.device_id | string(32) | true | 【商户端设备号】商户下单时传入的商户端设备号（门店号或收银设备ID）。 |
| promotion_detail | array[object] | false | 【优惠功能】[代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md)信息，当订单有使用代金券时，该字段将返回所使用的代金券信息。 |
| promotion_detail.coupon_id | string(32) | true | 【券ID】 代金券id，微信为代金券分配的唯一标识，创券商户调用[发放指定批次的代金券](https://pay.weixin.qq.com/doc/v3/partner/4012463807.md)时返回的代金券ID coupon\_id。 |
| promotion_detail.name | string(32) | true | 【优惠名称】 优惠名称，创券商户[创建代金券批次](https://pay.weixin.qq.com/doc/v3/partner/4012534537.md)时传入的批次名称stock\_name。 |
| promotion_detail.scope | string(32) | false | 【优惠范围】优惠活动中代金券的适用范围，分为两种类型：<br>1、GLOBAL：全场代金券-以订单整体可优惠的金额为优惠门槛的代金券；<br>2、SINGLE：单品优惠-以订单中具体某个单品的总金额为优惠门槛的代金券 |
| promotion_detail.type | string(32) | false | 【优惠类型】代金券资金类型，优惠活动中代金券的结算资金类型，分为两种类型：<br>1、CASH：预充值-带有结算资金的代金券，会随订单结算给订单收款商户；<br>2、NOCASH：免充值-不带有结算资金的代金券，无资金结算给订单收款商户。 |
| promotion_detail.amount | integer | true | 【优惠券面额】代金券优惠的金额。 |
| promotion_detail.stock_id | string(32) | false | 【活动ID】单张代金券所对应的批次号。 |
| promotion_detail.wechatpay_contribute | integer | false | 【微信出资】 代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“微信出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.merchant_contribute | integer | false | 【商户出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“商户出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.other_contribute | integer | false | 【其他出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“其他出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.currency | string(16) | false | 【优惠币种】 代金券金额所对应的货币种类：固定返回：CNY，代表人民币。 |
| promotion_detail.goods_detail | array[object] | false | 【单品列表】单品列表。scope为SINGLE（单品优惠）时返回该参数 |
| promotion_detail.goods_detail.goods_id | string(32) | true | 【商品编码】 商品编码。 |
| promotion_detail.goods_detail.quantity | integer | true | 【商品数量】 商品数量。 |
| promotion_detail.goods_detail.unit_price | integer | true | 【商品单价】 商品单价，单位为分。 |
| promotion_detail.goods_detail.discount_amount | integer | true | 【商品优惠金额】 商品优惠金额。 |
| promotion_detail.goods_detail.goods_remark | string(128) | false | 【商品备注】商品备注。创券商户在商户平台/服务商平台创建单品券时，若设置了商品备注则会返回。 |

对resource中ciphertext对象进行解密后，得到的资源对象示例

```
{
  "sp_appid" : "wx8888888888888888",
  "sp_mchid" : "1230000109",
  "sub_appid" : "wxd678efh567hg6999",
  "sub_mchid" : "1900000109",
  "out_trade_no" : "1217752501201407033233368018",
  "transaction_id" : "1217752501201407033233368018",
  "trade_type" : "JSAPI",
  "trade_state" : "SUCCESS",
  "trade_state_desc" : "支付成功",
  "bank_type" : "CMC",
  "attach" : "自定义数据",
  "success_time" : "2018-06-08T10:34:56+08:00",
  "payer" : {
    "sp_openid" : "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o\t",
    "sub_openid" : "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o\t"
  },
  "amount" : {
    "total" : 100,
    "payer_total" : 100,
    "currency" : "CNY",
    "payer_currency" : "CNY"
  },
  "scene_info" : {
    "device_id" : "013467007045764"
  },
  "promotion_detail" : [
    {
      "coupon_id" : "109519",
      "name" : "单品惠-6",
      "scope" : "GLOBAL",
      "type" : "CASH",
      "amount" : 100,
      "stock_id" : "931386",
      "wechatpay_contribute" : 0,
      "merchant_contribute" : 0,
      "other_contribute" : 0,
      "currency" : "CNY",
      "goods_detail" : [
        {
          "goods_id" : "M1006",
          "quantity" : 1,
          "unit_price" : 100,
          "discount_amount" : 1,
          "goods_remark" : "商品备注信息"
        }
      ]
    }
  ]
}
```


>更新时间：2025.01.16

未支付状态的订单，可在无需支付时调用此接口关闭订单。常见关单情况包括：

- 用户在服务商系统提交取消订单请求，服务商需执行关单操作。

- 订单超时未支付（超出服务商系统设定的可支付时间或下单时的time\_expire支付截止时间），服务商需进行关单处理。





## 接口说明

支持商户：【普通服务商】【平台商户】

请求方式：【POST】/v3/pay/partner/transactions/out-trade-no/{out\_trade\_no}/close

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
| Content-Type | string | true | 请设置为 `application/json` |
### Path 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| out_trade_no | string(32) | true | 【商户订单号】 服务商下单时传入的服务商系统内部订单号。 |
### Body 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
## 应答参数

204 No Content

无应答包体
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 无效请求 | 请根据接口返回的详细信息检查 |
| 400 | MCH\_NOT\_EXISTS | 商户号不存在 | 请检查商户号是否正确，商户号获取方式请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3) |
| 403 | RULE\_LIMIT | 业务规则限制 | 因业务规则限制请求频率，请查看接口返回的详细信息 |
| 403 | TRADE\_ERROR | 交易错误 | 因业务原因交易失败，请查看接口返回的详细信息 |
| 429 | FREQUENCY\_LIMITED | 频率超限 | 请降低请求接口频率 |
| 500 | SYSTEM\_ERROR | 系统错误 | 系统异常，请用相同参数重新调用 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760108-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760108-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760108-go.md)


应答示例

> 204 No Content

```
'无应答包体'

```


>更新时间：2025.01.16

订单支付成功后，服务商可通过微信交易订单号或使用[商户订单号查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080235.md)；若订单未支付，则只能使用[商户订单号查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080235.md)。




## 接口说明

支持商户：【普通服务商】【平台商户】

请求方式：【GET】 `/v3/pay/partner/transactions/id/{transaction_id}`

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
### Path 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| transaction_id | string(32) | true | 【微信支付订单号】 微信支付侧订单的唯一标识，订单支付成功后， [支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4013080237.md) 和 [商户订单号查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080235.md) 会返回该参数。 |
### Query 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_appid | string(32) | true | 【服务商APPID】服务商下单时传入的服务商sp\_appid。 |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_appid | string(32) | false | 【子商户APPID】服务商下单时传入的子商户sub\_appid，若下单未传该参数，则不会返回。 |
| sub_mchid | string(32) | true | 【子商户号】服务商下单时传入的子商户号sub\_mchid。 |
| out_trade_no | string(32) | true | 【商户订单号】服务商下单时传入的服务商系统内部订单号。 |
| transaction_id | string(32) | true | 【微信支付订单号】微信支付侧订单的唯一标识。 |
| trade_type | string(16) | true | 【交易类型】 返回当前订单的交易类型，枚举值：<br><ul><li>JSAPI：公众号支付、小程序支付</li><li>NATIVE：Native支付</li><li>APP：APP支付</li><li>MICROPAY：付款码支付</li><li>MWEB：H5支付</li><li>FACEPAY：刷脸支付</li></ul> |
| trade_state | string(32) | true | 【交易状态】 返回订单当前交易状态。详细业务流转状态处理请参考开发指引-订单状态流转图。枚举值：<br><ul><li>SUCCESS：支付成功</li><li>REFUND：转入退款</li><li>NOTPAY：未支付</li><li>CLOSED：已关闭</li><li>REVOKED：已撤销（仅付款码支付会返回）</li><li>USERPAYING：用户支付中（仅付款码支付会返回）</li><li>PAYERROR：支付失败（仅付款码支付会返回）</li></ul> |
| trade_state_desc | string(256) | true | 【交易状态描述】对交易状态的详细说明。 |
| bank_type | string(32) | false | 【银行类型】 用户支付方式，订单支付成功后返回，<br>1、使用银行卡支付，例如工商银行借记卡，该字段返回 `ICBC_DEBIT`，更多银行类型请参考《 [银行类型对照表](https://pay.weixin.qq.com/doc/v3/partner/4012082814.md)》。<br>2、使用非银行卡支付，例如余额/零钱通等，该字段统一返回 `OTHERS`。 |
| attach | string(128) | false | 【商户数据包】服务商下单时传入的自定义数据包，用户不可见，长度不超过128字符，若下单传入该参数，则订单支付成功后此接口和 [支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4013080237.md) 以及 [交易账单](https://pay.weixin.qq.com/doc/v3/partner/4013080242.md) 中会原样返回；若下单未传该参数，则不会返回。 |
| success_time | string(64) | false | 【支付完成时间】<br>1、定义：用户完成订单支付的时间。该参数在订单支付成功后返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式：yyyy-MM-DDTHH:mm:ss+TIMEZONE。yyyy-MM-DD 表示年月日；T 字符用于分隔日期和时间部分；HH:mm:ss 表示具体的时分秒；TIMEZONE 表示时区（例如，+08:00 对应东八区时间，即北京时间）。<br>示例：2015-05-20T13:29:35+08:00 表示北京时间2015年5月20日13点29分35秒。 |
| payer | object | false | 【支付者信息】 支付者信息。 |
| payer.sp_openid | string(128) | false | 【用户服务商标识】用户在服务商sp\_appid下唯一标识。 |
| payer.sub_openid | string(128) | false | 【用户子商户标识】 用户在子商户sub\_appid下唯一标识，若下单未传sub\_appid参数，则不会返回。 |
| amount | object | false | 【订单金额】 订单金额信息。 |
| amount.total | integer | false | 【总金额】订单总金额，单位为分，整型。 |
| amount.payer_total | integer | false | 【用户支付金额】用户实际支付金额，整型，单位为分，用户支付金额=总金额-[代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md)金额。 |
| amount.currency | string(16) | false | 【货币类型】固定返回：CNY，代表人民币。 |
| amount.payer_currency | string(16) | false | 【用户支付币种】 固定返回：CNY，代表人民币。 |
| scene_info | object | false | 【场景信息】下单时传入的支付场景描述，若下单传入该参数，则原样返回；若下单未传该参数，则不会返回。 |
| scene_info.device_id | string(32) | true | 【商户端设备号】商户下单时传入的商户端设备号（门店号或收银设备ID）。 |
| promotion_detail | array[object] | false | 【优惠功能】 [代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md) 信息，当订单有使用代金券时，该字段将返回所使用的代金券信息。 |
| promotion_detail.coupon_id | string(32) | true | 【券ID】 代金券id，微信为代金券分配的唯一标识，创券商户调用[发放指定批次的代金券](https://pay.weixin.qq.com/doc/v3/partner/4012463807.md)时返回的代金券ID coupon\_id。 |
| promotion_detail.name | string(64) | true | 【优惠名称】 优惠名称，创券商户[创建代金券批次](https://pay.weixin.qq.com/doc/v3/partner/4012534537.md)时传入的批次名称stock\_name。 |
| promotion_detail.scope | string(32) | false | 【优惠范围】优惠活动中代金券的适用范围，分为两种类型：<br>1、GLOBAL：全场代金券-以订单整体可优惠的金额为优惠门槛的代金券；<br>2、SINGLE：单品优惠-以订单中具体某个单品的总金额为优惠门槛的代金券 |
| promotion_detail.type | string(32) | false | 【优惠类型】代金券资金类型，优惠活动中代金券的结算资金类型，分为两种类型：<br>1、CASH：预充值-带有结算资金的代金券，会随订单结算给订单收款商户；<br>2、NOCASH：免充值-不带有结算资金的代金券，无资金结算给订单收款商户。 |
| promotion_detail.amount | integer | true | 【优惠券面额】代金券优惠的金额。 |
| promotion_detail.stock_id | string(32) | false | 【活动ID】单张代金券所对应的批次号。 |
| promotion_detail.wechatpay_contribute | integer | false | 【微信出资】 代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“微信出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.merchant_contribute | integer | false | 【商户出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“商户出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.other_contribute | integer | false | 【其他出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“其他出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.currency | string(16) | false | 【优惠币种】 代金券金额所对应的货币种类：固定返回：CNY，人民币。 |
| promotion_detail.goods_detail | array[object] | false | 【单品列表】单品列表。scope为SINGLE（单品优惠）时返回该参数 |
| promotion_detail.goods_detail.goods_id | string(32) | true | 【商品编码】 商品编码。 |
| promotion_detail.goods_detail.quantity | integer | true | 【商品数量】 商品数量。 |
| promotion_detail.goods_detail.unit_price | integer | true | 【商品单价】 商品单价，单位为分。 |
| promotion_detail.goods_detail.discount_amount | integer | true | 【商品优惠金额】 商品优惠金额。 |
| promotion_detail.goods_detail.goods_remark | string(128) | false | 【商品备注】商品备注。创券商户在商户平台创建单品券时，若设置了商品备注则会返回。 |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅[接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅[签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 无效请求 | 请根据接口返回的详细信息检查 |
| 400 | MCH\_NOT\_EXISTS | 商户号不存在 | 请检查商户号是否正确，商户号获取方式请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3) |
| 403 | RULE\_LIMIT | 业务规则限制 | 因业务规则限制请求频率，请查看接口返回的详细信息 |
| 403 | TRADE\_ERROR | 交易错误 | 因业务原因交易失败，请查看接口返回的详细信息 |
| 404 | ORDER\_NOT\_EXIST | 订单不存在 | 请检查传入的微信支付订单号是否正确 |
| 429 | FREQUENCY\_LIMITED | 频率超限 | 请降低请求接口频率 |
| 500 | SYSTEM\_ERROR | 系统错误 | 系统异常，请用相同参数重新调用 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012738973-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012738973-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012738973-go.md)


应答示例

> 200 OK

```
{
  "sp_appid" : "wx8888888888888888",
  "sp_mchid" : "1230000109",
  "sub_appid" : "wxd678efh567hg6999",
  "sub_mchid" : "1900000109",
  "out_trade_no" : "1217752501201407033233368018",
  "transaction_id" : "1217752501201407033233368018",
  "trade_type" : "MICROPAY",
  "trade_state" : "SUCCESS",
  "trade_state_desc" : "支付成功",
  "bank_type" : "CMC",
  "attach" : "自定义数据",
  "success_time" : "2018-06-08T10:34:56+08:00",
  "payer" : {
    "sp_openid" : "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o",
    "sub_openid" : "example_sub_openid"
  },
  "amount" : {
    "total" : 100,
    "payer_total" : 100,
    "currency" : "CNY",
    "payer_currency" : "CNY"
  },
  "scene_info" : {
    "device_id" : "013467007045764"
  },
  "promotion_detail" : [
    {
      "coupon_id" : "109519",
      "name" : "单品惠-6",
      "scope" : "GLOBAL",
      "type" : "CASH",
      "amount" : 100,
      "stock_id" : "931386",
      "wechatpay_contribute" : 0,
      "merchant_contribute" : 0,
      "other_contribute" : 0,
      "currency" : "CNY",
      "goods_detail" : [
        {
          "goods_id" : "M1006",
          "quantity" : 1,
          "unit_price" : 100,
          "discount_amount" : 1,
          "goods_remark" : "商品备注信息"
        }
      ]
    }
  ]
}

```


>更新时间：2025.01.16

订单支付成功后，商户可使用[微信订单号查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080234.md)或商户订单号查询订单；若订单未支付，则只能使用商户订单号查询订单。




## 接口说明

支持商户：【普通服务商】【平台商户】

请求方式：【GET】 `/v3/pay/partner/transactions/out-trade-no/{out_trade_no}`

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
### Path 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| out_trade_no | string(32) | true | 【商户订单号】服务商下单时传入的服务商系统内部订单号。 |
### Query 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_appid | string(32) | true | 【服务商APPID】服务商下单时传入的服务商sp\_appid。 |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_appid | string(32) | false | 【子商户APPID】服务商下单时传入的子商户sub\_appid，若下单未传该参数，则不会返回。 |
| sub_mchid | string(32) | true | 【子商户号】服务商下单时传入的子商户号sub\_mchid。 |
| out_trade_no | string(32) | true | 【商户订单号】服务商下单时传入的服务商系统内部订单号。 |
| transaction_id | string(32) | false | 【微信支付订单号】微信支付侧订单的唯一标识，订单支付成功后返回。 |
| trade_type | string(16) | false | 【交易类型】返回当前订单的交易类型，枚举值：<br><ul><li>JSAPI：公众号支付、小程序支付</li><li>NATIVE：Native支付</li><li>APP：APP支付</li><li>MICROPAY：付款码支付</li><li>MWEB：H5支付</li><li>FACEPAY：刷脸支付</li></ul> |
| trade_state | string(32) | true | 【交易状态】交易状态，详细业务流转状态处理请参考开发指引-订单状态流转图。枚举值：<br><ul><li>SUCCESS：支付成功</li><li>REFUND：转入退款</li><li>NOTPAY：未支付</li><li>CLOSED：已关闭</li><li>REVOKED：已撤销（仅付款码支付会返回）</li><li>USERPAYING：用户支付中（仅付款码支付会返回）</li><li>PAYERROR：支付失败（仅付款码支付会返回）</li></ul> |
| trade_state_desc | string(256) | true | 【交易状态描述】对交易状态的详细说明。 |
| bank_type | string(32) | false | 【银行类型】 用户支付方式，订单支付成功后返回，<br>1、使用银行卡支付，例如工商银行借记卡，该字段返回 `ICBC_DEBIT`，更多银行类型请参考《 [银行类型对照表](https://pay.weixin.qq.com/doc/v3/partner/4012082814.md)》。<br>2、使用非银行卡支付，例如余额/零钱通等，该字段统一返回 `OTHERS`。 |
| attach | string(128) | false | 【商户数据包】服务商下单时传入的自定义数据包，用户不可见，长度不超过128字符，若下单传入该参数，则订单支付成功后此接口和 [支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4013080237.md) 以及[交易账单](https://pay.weixin.qq.com/doc/v3/partner/4013080242.md)中会原样返回；若下单未传该参数，则不会返回。 |
| success_time | string(64) | false | 【支付完成时间】<br>1、定义：用户完成订单支付的时间。该参数在订单支付成功后返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| payer | object | false | 【支付者信息】订单的支付者信息，订单支付成功后返回。 |
| payer.sp_openid | string(128) | false | 【用户服务商标识】用户在服务商sp\_appid下唯一标识。 |
| payer.sub_openid | string(128) | false | 【用户子商户标识】用户在子商户sub\_appid下唯一标识，若下单未传sub\_appid参数，则不会返回。 |
| amount | object | false | 【订单金额】 订单金额信息。 |
| amount.total | integer | false | 【总金额】订单总金额，单位为分，整型。 |
| amount.payer_total | integer | false | 【用户支付金额】用户实际支付金额，订单支付成功后返回，整型，单位为分，用户支付金额=总金额-[代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md)金额。 |
| amount.currency | string(16) | false | 【货币类型】固定返回：CNY，代表人民币。 |
| amount.payer_currency | string(16) | false | 【用户支付币种】订单支付成功后固定返回：CNY，代表人民币。 |
| scene_info | object | false | 【场景信息】下单时传入的支付场景描述，若下单传入该参数，则原样返回；若下单未传该参数，则不会返回。 |
| scene_info.device_id | string(32) | true | 【商户端设备号】商户下单时传入的商户端设备号（门店号或收银设备ID）。 |
| promotion_detail | array[object] | false | 【优惠功能】 [代金券](https://pay.weixin.qq.com/doc/v3/partner/4012087800.md) 信息，当订单支付时，有使用代金券时，该字段将返回所使用的代金券信息。 |
| promotion_detail.coupon_id | string(32) | true | 【券ID】 代金券id，微信为代金券分配的唯一标识，创券商户调用[发放指定批次的代金券](https://pay.weixin.qq.com/doc/v3/partner/4012463807.md)时返回的代金券ID coupon\_id。 |
| promotion_detail.name | string(64) | true | 【优惠名称】 优惠名称，创券商户[创建代金券批次](https://pay.weixin.qq.com/doc/v3/partner/4012534537.md)时传入的批次名称stock\_name。 |
| promotion_detail.scope | string(32) | false | 【优惠范围】优惠活动中代金券的适用范围，分为两种类型：<br>1、GLOBAL：全场代金券-以订单整体可优惠的金额为优惠门槛的代金券；<br>2、SINGLE：单品优惠-以订单中具体某个单品的总金额为优惠门槛的代金券 |
| promotion_detail.type | string(32) | false | 【优惠类型】代金券资金类型，优惠活动中代金券的结算资金类型，分为两种类型：<br>1、CASH：预充值-带有结算资金的代金券，会随订单结算给订单收款商户；<br>2、NOCASH：免充值-不带有结算资金的代金券，无资金结算给订单收款商户。 |
| promotion_detail.amount | integer | true | 【优惠券面额】代金券优惠的金额。 |
| promotion_detail.stock_id | string(32) | false | 【活动ID】单张代金券所对应的批次号。 |
| promotion_detail.wechatpay_contribute | integer | false | 【微信出资】 代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“微信出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.merchant_contribute | integer | false | 【商户出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“商户出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.other_contribute | integer | false | 【其他出资】代金券有三种出资类型：微信出资、商户出资和其他出资。本参数将返回选择“其他出资类型”时的优惠券面额。<br>1、创建代金券后默认为商户出资类型。如需使用其他两种类型，请与相关行业运营进行沟通。<br>2、在 wechatpay\_contribute、merchant\_contribute 和 other\_contribute 这三个字段中，仅有一个字段会返回出资金额。具体返回哪个字段取决于代金券批次的配置。 |
| promotion_detail.currency | string(16) | false | 【优惠币种】 代金券金额所对应的货币种类：固定返回：CNY，人民币。 |
| promotion_detail.goods_detail | array[object] | false | 【单品列表】单品列表。scope为SINGLE（单品优惠）时返回该参数 |
| promotion_detail.goods_detail.goods_id | string(32) | true | 【商品编码】 商品编码。 |
| promotion_detail.goods_detail.quantity | integer | true | 【商品数量】 商品数量。 |
| promotion_detail.goods_detail.unit_price | integer | true | 【商品单价】 商品单价，单位为分。 |
| promotion_detail.goods_detail.discount_amount | integer | true | 【商品优惠金额】 商品优惠金额。 |
| promotion_detail.goods_detail.goods_remark | string(128) | false | 【商品备注】商品备注。创券商户在商户平台创建单品券时，若设置了商品备注则会返回。 |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 无效请求 | 请根据接口返回的详细信息检查 |
| 400 | MCH\_NOT\_EXISTS | 商户号不存在 | 请检查商户号是否正确，商户号获取方式请参考：[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3) |
| 403 | RULE\_LIMIT | 业务规则限制 | 因业务规则限制请求频率，请查看接口返回的详细信息 |
| 403 | TRADE\_ERROR | 交易错误 | 因业务原因交易失败，请查看接口返回的详细信息 |
| 404 | ORDER\_NOT\_EXIST | 订单不存在 | 请检查商户订单号是否下单成功 |
| 429 | FREQUENCY\_LIMITED | 频率超限 | 请降低请求接口频率 |
| 500 | SYSTEM\_ERROR | 系统错误 | 系统异常，请用相同参数重新调用 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760115-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760115-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760115-go.md)


应答示例

> 200 OK

```
{
  "sp_appid" : "wx8888888888888888",
  "sp_mchid" : "1230000109",
  "sub_appid" : "wxd678efh567hg6999",
  "sub_mchid" : "1900000109",
  "out_trade_no" : "1217752501201407033233368018",
  "transaction_id" : "1217752501201407033233368018",
  "trade_type" : "MICROPAY",
  "trade_state" : "SUCCESS",
  "trade_state_desc" : "支付成功",
  "bank_type" : "CMC",
  "attach" : "自定义数据",
  "success_time" : "2018-06-08T10:34:56+08:00",
  "payer" : {
    "sp_openid" : "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o",
    "sub_openid" : "example_sub_openid"
  },
  "amount" : {
    "total" : 100,
    "payer_total" : 100,
    "currency" : "CNY",
    "payer_currency" : "CNY"
  },
  "scene_info" : {
    "device_id" : "013467007045764"
  },
  "promotion_detail" : [
    {
      "coupon_id" : "109519",
      "name" : "单品惠-6",
      "scope" : "GLOBAL",
      "type" : "CASH",
      "amount" : 100,
      "stock_id" : "931386",
      "wechatpay_contribute" : 0,
      "merchant_contribute" : 0,
      "other_contribute" : 0,
      "currency" : "CNY",
      "goods_detail" : [
        {
          "goods_id" : "M1006",
          "quantity" : 1,
          "unit_price" : 100,
          "discount_amount" : 1,
          "goods_remark" : "商品备注信息"
        }
      ]
    }
  ]
}

```


>更新时间：2025.01.16

在交易完成后的一年内（以支付成功时间为起点+365天计算），若因用户或子商户（也叫特约商户）方面导致需进行订单退款，服务商可通过此接口将支付金额的全部或部分原路退还至用户。详细介绍参考：[订单退款-产品介绍](https://pay.weixin.qq.com/doc/v3/partner/4013080622.md)。

注意：

1、一笔订单最多支持50次部分退款（若需多次部分退款，请更换商户退款单号并间隔1分钟后再次调用）。

2、在申请退款失败后进行重试时，请务必使用原商户退款单号，以避免因重复退款而导致的资金损失。

3、同一服务商商户号下，此接口调用成功的频率限制为150QPS，而调用失败报错时的频率限制为6QPS。

4、申请退款接口返回成功仅表示退款单已受理成功，具体的退款结果需依据[退款结果通知](https://pay.weixin.qq.com/doc/v3/partner/4013080628.md)及[查询退款](https://pay.weixin.qq.com/doc/v3/partner/4013080626.md)的返回信息为准。

5、若一个月前的订单申请退款时返回报错“频率限制，1个月之前的订单请降低申请频率再重试”，请调整退款时间，再使用原参数进行重试。




## 接口说明

支持商户：【普通服务商】

请求方式：【POST】/v3/refund/domestic/refunds

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
| Content-Type | string | true | 请设置为 `application/json` |
### Body 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sub_mchid | string(32) | true | 【子商户号】服务商下单时传入的子商户号sub\_mchid。 |
| transaction_id | string(32) | false | 【微信支付订单号】微信支付侧订单的唯一标识，订单支付成功后，[查询订单](https://pay.weixin.qq.com/doc/v3/partner/4013080235.md)和[支付成功回调通知](https://pay.weixin.qq.com/doc/v3/partner/4013080237.md)会返回该参数。<br>transaction\_id和out\_trade\_no必须二选一进行传参。 |
| out_trade_no | string(32) | false | 【商户订单号】 服务商下单时传入的服务商系统内部订单号。<br>transaction\_id和out\_trade\_no必须二选一进行传参。 |
| out_refund_no | string(64) | true | 【商户退款单号】 服务商系统内部的退款单号，服务商系统内部唯一，只能是数字、大小写字母\_-&#124;\*@ ，同一商户退款单号多次请求只退一笔。不可超过64个字节数。 |
| reason | string(80) | false | 【退款原因】 若商户传入，会在下发给用户的退款消息中体现退款原因，不可超过80个字节长度。<br>注意：若订单退款金额≤1元，且属于部分退款，则不会在退款消息中体现退款原因。参考 [退款通知UI示意图](https://pay.weixin.qq.com/doc/v3/partner/4013080622.md#1%E3%80%81%E4%BA%A7%E5%93%81%E6%A6%82%E8%BF%B0) |
| notify_url | string(256) | false | 【退款结果回调url】异步接收微信支付退款结果通知的回调地址，需按照 [notify\_url填写注意事项](https://pay.weixin.qq.com/doc/v3/partner/4012082570.md) 规范填写。 如果参数中传了notify\_url，则服务商平台上配置的回调地址（服务商平台-交易中心-退款管理-退款配置）将不会生效，优先回调当前传的这个地址。 |
| funds_account | string | false | 【退款资金来源】 若传递此参数则使用对应的资金账户退款。<br>可选取值：<br><ul><li>`AVAILABLE`: 仅对旧资金流商户适用(请参考 [旧资金流介绍](https://kf.qq.com/faq/161223N7fi2E161223EvY3Ir.html) 区分)，传此枚举指定从可用余额账户出资，否则默认使用未结算资金退款。</li><li>`UNSETTLED`: 仅对出行预付押金退款适用，指定从未结算资金出资。</li></ul> |
| amount | object | true | 【金额信息】订单金额信息 |
| amount.refund | integer | true | 【退款金额】 退款金额，币种的最小单位，只能为整数，不能超过原订单支付金额。 |
| amount.from | array[object] | false | 【退款出资账户及金额】退款需从指定账户出资时，可传递该参数以指定出资金额（币种最小单位，仅限整数）。<br>多账户出资退款需满足：1、未开通退款支出分离功能；2、订单为待分账或分账中的分账订单。<br>传递参数需确保：1、基本账户可用与不可用余额之和等于退款金额；2、账户类型不重复。不符条件将返回错误。 |
| amount.from.account | string(32) | true | 【出资账户类型】 下面枚举值多选一。<br>枚举值：<br>AVAILABLE : 基本账户-可用余额<br>UNAVAILABLE : 基本账户-不可用余额 |
| amount.from.amount | integer | true | 【出资金额】对应账户出资金额 |
| amount.total | integer | true | 【原订单金额】 原支付交易的订单总金额，币种的最小单位，只能为整数 |
| amount.currency | string(16) | true | 【退款币种】符合ISO 4217标准的三位字母代码，固定传：CNY，代表人民币。 |
| goods_detail | array[GoodsDetail] | false | 【退款商品】请填写需要指定退款的商品信息，所指定的商品信息需要与下单时传入的单品列表 `goods_detail` 中的对应商品信息一致 ，如无需按照指定商品退款，本字段不填。 |
| goods_detail.merchant_goods_id | string(32) | true | 【商户侧商品编码】订单下单时传入的商户侧商品编码。 |
| goods_detail.wechatpay_goods_id | string(32) | false | 【微信侧商品编码】订单下单时传入的微信侧商品编码（没有可不传） |
| goods_detail.goods_name | string(256) | false | 【商品名称】订单下单时传入的商品名称。 |
| goods_detail.unit_price | integer | true | 【商品单价】订单下单时传入的商品单价。 |
| goods_detail.refund_amount | integer | true | 【商品退款金额】 商品退款金额，单位为分 |
| goods_detail.refund_quantity | integer | true | 【商品退货数量】 对应商品的退货数量<br> |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| refund_id | string(32) | true | 【微信支付退款单号】申请退款受理成功时，该笔退款单在微信支付侧生成的唯一标识。 |
| out_refund_no | string(64) | true | 【商户退款单号】 服务商申请退款时传的服务商系统内部退款单号。 |
| transaction_id | string(32) | true | 【微信支付订单号】微信支付侧订单的唯一标识。 |
| out_trade_no | string(32) | true | 【商户订单号】 服务商下单时传入的服务商系统内部订单号。 |
| channel | string | true | 【退款渠道】 订单退款渠道<br>以下枚举：<br><ul><li>`ORIGINAL`: 原路退款</li><li>`BALANCE`: 退回到余额</li><li>`OTHER_BALANCE`: 原账户异常退到其他余额账户</li><li>`OTHER_BANKCARD`: 原银行卡异常退到其他银行卡(发起异常退款成功后返回)</li></ul> |
| user_received_account | string(64) | true | 【退款入账账户】 取当前退款单的退款入账方，有以下几种情况：<br>1）退回银行卡：{银行名称}{卡类型}<br>2）退回支付用户零钱:支付用户零钱<br>3）退还商户:商户基本账户商户结算银行账户<br>4）退回支付用户零钱通:支付用户零钱通<br>5）退回支付用户银行电子账户:支付用户银行电子账户<br>6）退回支付用户零花钱:支付用户零花钱<br>7）退回用户经营账户:用户经营账户<br>8）退回支付用户来华零钱包:支付用户来华零钱包<br>9）退回企业支付商户:企业支付商户<br>10）退回支付用户小金罐:支付用户小金罐<br>11）退回支付用户分付:支付用户分付<br>12）退回微银通:{银行名称}微银通 |
| success_time | string(64) | false | 【退款成功时间】<br>1、定义：退款成功的时间，该字段在退款状态status为SUCCESS（退款成功）时返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| create_time | string(64) | true | 【退款创建时间】<br>1、定义：提交退款申请成功，微信受理退款申请单的时间。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| status | string | true | 【退款状态】退款单的退款处理状态。<br><ul><li>`SUCCESS`: 退款成功</li><li>`CLOSED`: 退款关闭</li><li>`PROCESSING`: 退款处理中</li><li>`ABNORMAL`: 退款异常，退款到银行发现用户的卡作废或者冻结了，导致原路退款银行卡失败，可前往[服务商平台](https://pay.weixin.qq.com/index.php/partner/public/home)-交易中心，手动处理此笔退款，可参考： [退款异常的处理](https://kf.qq.com/faq/140225MveaUz150107mAVz6F.html)，或者通过 [发起异常退款](https://pay.weixin.qq.com/doc/v3/partner/4013080627.md) 接口进行处理。<br>注：状态流转说明请参考 [状态流转图](https://pay.weixin.qq.com/doc/v3/partner/4013080623.md#3%E3%80%81%E9%80%80%E6%AC%BE%E5%8D%95%E7%8A%B6%E6%80%81%E6%B5%81%E8%BD%AC%E5%9B%BE)</li></ul> |
| funds_account | string | true | 【资金账户】 退款所使用资金对应的资金账户类型<br><ul><li>`UNSETTLED`: 未结算资金</li><li>`AVAILABLE`: 可用余额</li><li>`UNAVAILABLE`: 不可用余额</li><li>`OPERATION`: 运营账户</li><li>`BASIC`: 基本账户（含可用余额和不可用余额）</li><li>`ECNY_BASIC`: 数字人民币基本账户</li></ul> |
| amount | object | true | 【金额信息】订单退款金额信息 |
| amount.total | integer | true | 【订单金额】 订单总金额，单位为分 |
| amount.refund | integer | true | 【退款金额】退款金额，单位为分，只能为整数，可以做部分退款，不能超过原订单支付金额。 |
| amount.from | array[object] | false | 【退款出资账户及金额】 退款出资的账户类型及金额信息，若此接口请求时未传该参数，则不会返回。 |
| amount.from.account | string | true | 【出资账户类型】下面枚举值多选一。<br>枚举值：<br>AVAILABLE : 可用余额<br>UNAVAILABLE : 不可用余额 |
| amount.from.amount | integer | true | 【出资金额】 对应账户出资金额，单位为分 |
| amount.payer_total | integer | true | 【用户实际支付金额】用户现金支付金额，整型，单位为分，例如10元订单用户使用了2元全场代金券，则该金额为用户实际支付的8元。 |
| amount.payer_refund | integer | true | 【用户退款金额】指用户实际收到的现金退款金额，数据类型为整型，单位为分。例如在一个10元的订单中，用户使用了2元的全场代金券，若商户申请退款5元，则用户将收到4元的现金退款(即该字段所示金额)和1元的代金券退款。<br>注：部分退款用户无法继续使用代金券，只有在订单全额退款且代金券未过期的情况下，且全场券属于银行立减金用户才能继续使用代金券。<br>详情参考 [含优惠退款说明](https://docs.qq.com/doc/DT2NWT3h1ZUpKbXph)。 |
| amount.settlement_refund | integer | true | 【应结退款金额】 去掉免充值代金券退款金额后的退款金额，整型，单位为分，例如10元订单用户使用了2元全场代金券(一张免充值1元 + 一张预充值1元)，商户申请退款5元，则该金额为 退款金额5元 - 0.5元免充值代金券退款金额 = 4.5元。 |
| amount.settlement_total | integer | true | 【应结订单金额】去除免充值代金券金额后的订单金额，整型，单位为分，例如10元订单用户使用了2元全场代金券(一张免充值1元 + 一张预充值1元)，则该金额为 订单金额10元 - 免充值代金券金额1元 = 9元。 |
| amount.discount_refund | integer | true | 【优惠退款金额】申请退款后用户收到的代金券退款金额，整型，单位为分，例如10元订单用户使用了2元全场代金券，商户申请退款5元，用户收到的是4元现金 + 1元代金券退款金额(该字段) 。 |
| amount.currency | string(16) | true | 【退款币种】 固定返回：CNY，代表人民币。 |
| amount.refund_fee | integer | false | 【手续费退款金额】订单退款时退还的手续费金额，整型，单位为分，例如一笔100元的订单收了0.6元手续费，商户申请退款50元，该金额为等比退还的0.3元手续费。 |
| promotion_detail | array[object] | false | 【优惠退款详情】 订单各个代金券的退款详情，订单使用了代金券且代金券发生退款时返回。 |
| promotion_detail.promotion_id | string(32) | true | 【券ID】代金券id，单张代金券的编号 |
| promotion_detail.scope | string | true | 【优惠范围】优惠活动中代金券的适用范围，分为两种类型：<br>GLOBAL：全场代金券-以订单整体可优惠的金额为优惠门槛的代金券；<br>SINGLE：单品优惠-以订单中具体某个单品的总金额为优惠门槛的代金券 |
| promotion_detail.type | string | true | 【优惠类型】代金券资金类型，优惠活动中代金券的结算资金类型，分为两种类型：<br>CASH：预充值-带有结算资金的代金券，会随订单结算给订单收款商户；<br>NOCASH：免充值-不带有结算资金的代金券，无资金结算给订单收款商户。 |
| promotion_detail.amount | integer | true | 【优惠券面额】 代金券优惠的金额 |
| promotion_detail.refund_amount | integer | true | 【优惠退款金额】 代金券退款的金额 |
| promotion_detail.goods_detail | array[object] | false | 【退款商品】 指定商品退款时传的退款商品信息。 |
| promotion_detail.goods_detail.merchant_goods_id | string(32) | true | 【商户侧商品编码】 申请退款的商户侧商品编码。 |
| promotion_detail.goods_detail.wechatpay_goods_id | string(32) | false | 【微信侧商品编码】 申请退款的微信侧商品编码。（申请退款时没传则不返回） |
| promotion_detail.goods_detail.goods_name | string(256) | false | 【商品名称】 申请退款的商品名称。（申请退款时没传则不返回） |
| promotion_detail.goods_detail.unit_price | integer | true | 【商品单价】申请退款的商品单价。 |
| promotion_detail.goods_detail.refund_amount | integer | true | 【商品退款金额】申请退款的商品退款金额。 |
| promotion_detail.goods_detail.refund_quantity | integer | true | 【商品退货数量】申请退款的商品退货数量。 |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 请求参数符合参数格式，但不符合业务规则 | 此状态代表退款申请失败，商户可根据具体的错误提示做相应的处理。 |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3) |
| 403 | NOT\_ENOUGH | 余额不足 | 此状态代表退款申请失败，商户账户余额不足。 |
| 403 | USER\_ACCOUNT\_ABNORMAL | 退款请求失败 | 此状态代表退款申请失败，商户可自行处理退款。 |
| 404 | MCH\_NOT\_EXISTS | MCHID不存在 | 请检查商户号是否正确，商户号获取方式请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 404 | RESOURCE\_NOT\_EXISTS | 订单号不存在 | 请检查你的订单号是否正确且是否已支付，未支付的订单不能发起退款 |
| 429 | FREQUENCY\_LIMITED | 频率限制 | 该笔退款为受理中，请调用查单接口确认或降低频率原单重试，重试请勿更换单号 |
| 500 | SYSTEM\_ERROR | 系统超时 | 请不要更换商户退款单号，请使用相同参数再次调用API。 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760121-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760121-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760121-go.md)


应答示例

> 200 OK

```
{
  "refund_id" : "50000000382019052709732678859",
  "out_refund_no" : "1217752501201407033233368018",
  "transaction_id" : "1217752501201407033233368018",
  "out_trade_no" : "1217752501201407033233368018",
  "channel" : "ORIGINAL",
  "user_received_account" : "招商银行信用卡",
  "success_time" : "2020-12-01T16:18:12+08:00",
  "create_time" : "2020-12-01T16:18:12+08:00",
  "status" : "SUCCESS",
  "funds_account" : "UNSETTLED",
  "amount" : {
    "total" : 100,
    "refund" : 100,
    "from" : [
      {
        "account" : "AVAILABLE",
        "amount" : 444
      }
    ],
    "payer_total" : 90,
    "payer_refund" : 90,
    "settlement_refund" : 100,
    "settlement_total" : 100,
    "discount_refund" : 10,
    "currency" : "CNY",
    "refund_fee" : 100,
    "advance" : 888
  },
  "promotion_detail" : [
    {
      "promotion_id" : "109519",
      "scope" : "SINGLE",
      "type" : "DISCOUNT",
      "amount" : 5,
      "refund_amount" : 100,
      "goods_detail" : [
        {
          "merchant_goods_id" : "1217752501201407033233368018",
          "wechatpay_goods_id" : "1001",
          "goods_name" : "iPhone6s 16G",
          "unit_price" : 528800,
          "refund_amount" : 528800,
          "refund_quantity" : 1
        }
      ]
    }
  ]
}

```


>更新时间：2025.01.16

提交退款申请后，推荐每间隔1分钟调用该接口查询一次退款状态，若超过5分钟仍是退款处理中状态，建议开始逐步衰减查询频率(比如之后间隔5分钟、10分钟、20分钟、30分钟……查询一次)。

1. 退款有一定延时，零钱支付的订单退款一般5分钟内到账，银行卡支付的订单退款一般1-3个工作日到账。

2. 同一服务商商户号查询退款频率限制为300qps，如返回FREQUENCY\_LIMITED频率限制报错可间隔1分钟再重试查询。





## 接口说明

支持商户：【普通服务商】

请求方式：【GET】/v3/refund/domestic/refunds/{out\_refund\_no}

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
### Path 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| out_refund_no | string(64) | true | 【商户退款单号】 服务商[申请退款](https://pay.weixin.qq.com/doc/v3/partner/4013080625.md)时传入的商户系统内部退款单号。 |
### Query 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| refund_id | string(32) | true | 【微信支付退款单号】申请退款受理成功时，该笔退款单在微信支付侧生成的唯一标识。 |
| out_refund_no | string(64) | true | 【商户退款单号】 服务商[申请退款](https://pay.weixin.qq.com/doc/v3/partner/4013080625.md)时传入的商户系统内部退款单号。 |
| transaction_id | string(32) | true | 【微信支付订单号】微信支付侧订单的唯一标识。 |
| out_trade_no | string(32) | true | 【商户订单号】 服务商下单时传入的服务商系统内部订单号。 |
| channel | string | true | 【退款渠道】 订单退款渠道<br>以下枚举：<br><ul><li>`ORIGINAL`: 原路退款</li><li>`BALANCE`: 退回到余额</li><li>`OTHER_BALANCE`: 原账户异常退到其他余额账户</li><li>`OTHER_BANKCARD`: 原银行卡异常退到其他银行卡(发起异常退款成功后返回)</li></ul> |
| user_received_account | string(64) | true | 【退款入账账户】 取当前退款单的退款入账方，有以下几种情况：<br>1）退回银行卡：{银行名称}{卡类型}<br>2）退回支付用户零钱:支付用户零钱<br>3）退还商户:商户基本账户商户结算银行账户<br>4）退回支付用户零钱通:支付用户零钱通<br>5）退回支付用户银行电子账户:支付用户银行电子账户<br>6）退回支付用户零花钱:支付用户零花钱<br>7）退回用户经营账户:用户经营账户<br>8）退回支付用户来华零钱包:支付用户来华零钱包<br>9）退回企业支付商户:企业支付商户<br>10）退回支付用户小金罐:支付用户小金罐<br>11）退回支付用户分付:支付用户分付<br>12）退回微银通:{银行名称}微银通 |
| success_time | string(64) | false | 【退款成功时间】<br>1、定义：退款成功的时间，该字段在退款状态status为SUCCESS（退款成功）时返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| create_time | string(64) | true | 【退款创建时间】<br>1、定义：提交退款申请成功，微信受理退款申请单的时间。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| status | string | true | 【退款状态】退款单的退款处理状态。<br><ul><li>`SUCCESS`: 退款成功</li><li>`CLOSED`: 退款关闭</li><li>`PROCESSING`: 退款处理中</li><li>`ABNORMAL`: 退款异常，退款到银行发现用户的卡作废或者冻结了，导致原路退款银行卡失败，可前往[服务商平台](https://pay.weixin.qq.com/index.php/partner/public/home)-交易中心，手动处理此笔退款，可参考： [退款异常的处理](https://kf.qq.com/faq/140225MveaUz150107mAVz6F.html)，或者通过 [发起异常退款](https://pay.weixin.qq.com/doc/v3/partner/4013080627.md) 接口进行处理。<br>注：状态流转说明请参考 [状态流转图](https://pay.weixin.qq.com/doc/v3/partner/4013080623.md#3%E3%80%81%E9%80%80%E6%AC%BE%E5%8D%95%E7%8A%B6%E6%80%81%E6%B5%81%E8%BD%AC%E5%9B%BE)</li></ul> |
| funds_account | string | true | 【资金账户】 退款所使用资金对应的资金账户类型<br><ul><li>`UNSETTLED`: 未结算资金</li><li>`AVAILABLE`: 可用余额</li><li>`UNAVAILABLE`: 不可用余额</li><li>`OPERATION`: 运营账户</li><li>`BASIC`: 基本账户（含可用余额和不可用余额）</li><li>`ECNY_BASIC`: 数字人民币基本账户</li></ul> |
| amount | object | true | 【金额信息】订单退款金额信息 |
| amount.total | integer | true | 【订单金额】 订单总金额，单位为分 |
| amount.refund | integer | true | 【退款金额】退款金额，单位为分，只能为整数，可以做部分退款，不能超过原订单支付金额。 |
| amount.from | array[object] | false | 【退款出资账户及金额】 退款出资的账户类型及金额信息，若此接口请求时未传该参数，则不会返回。 |
| amount.from.account | string | true | 【出资账户类型】下面枚举值多选一。<br>枚举值：<br>AVAILABLE : 可用余额<br>UNAVAILABLE : 不可用余额 |
| amount.from.amount | integer | true | 【出资金额】 对应账户出资金额，单位为分 |
| amount.payer_total | integer | true | 【用户实际支付金额】用户现金支付金额，整型，单位为分，例如10元订单用户使用了2元全场代金券，则该金额为用户实际支付的8元。 |
| amount.payer_refund | integer | true | 【用户退款金额】指用户实际收到的现金退款金额，数据类型为整型，单位为分。例如在一个10元的订单中，用户使用了2元的全场代金券，若商户申请退款5元，则用户将收到4元的现金退款(即该字段所示金额)和1元的代金券退款。<br>注：部分退款用户无法继续使用代金券，只有在订单全额退款且代金券未过期的情况下，且全场券属于银行立减金用户才能继续使用代金券。<br>详情参考 [含优惠退款说明](https://docs.qq.com/doc/DT2NWT3h1ZUpKbXph)。 |
| amount.settlement_refund | integer | true | 【应结退款金额】 去掉免充值代金券退款金额后的退款金额，整型，单位为分，例如10元订单用户使用了2元全场代金券(一张免充值1元 + 一张预充值1元)，商户申请退款5元，则该金额为 退款金额5元 - 0.5元免充值代金券退款金额 = 4.5元。 |
| amount.settlement_total | integer | true | 【应结订单金额】去除免充值代金券金额后的订单金额，整型，单位为分，例如10元订单用户使用了2元全场代金券(一张免充值1元 + 一张预充值1元)，则该金额为 订单金额10元 - 免充值代金券金额1元 = 9元。 |
| amount.discount_refund | integer | true | 【优惠退款金额】申请退款后用户收到的代金券退款金额，整型，单位为分，例如10元订单用户使用了2元全场代金券，商户申请退款5元，用户收到的是4元现金 + 1元代金券退款金额(该字段) 。 |
| amount.currency | string(16) | true | 【退款币种】 固定返回：CNY，代表人民币。 |
| amount.refund_fee | integer | false | 【手续费退款金额】订单退款时退还的手续费金额，整型，单位为分，例如一笔100元的订单收了0.6元手续费，商户申请退款50元，该金额为等比退还的0.3元手续费。 |
| promotion_detail | array[object] | false | 【优惠退款详情】 订单各个代金券的退款详情，订单使用了代金券且代金券发生退款时返回。 |
| promotion_detail.promotion_id | string(32) | true | 【券ID】代金券id，单张代金券的编号 |
| promotion_detail.scope | string | true | 【优惠范围】优惠活动中代金券的适用范围，分为两种类型：<br>GLOBAL：全场代金券-以订单整体可优惠的金额为优惠门槛的代金券；<br>SINGLE：单品优惠-以订单中具体某个单品 |
| promotion_detail.type | string | true | 【优惠类型】代金券资金类型，优惠活动中代金券的结算资金类型，分为两种类型：<br>CASH：预充值-带有结算资金的代金券，会随订单结算给订单收款商户；<br>NOCASH：免充值-不带有结算资金的代金券，无资金结算给订单收款商户。 |
| promotion_detail.amount | integer | true | 【优惠券面额】 代金券优惠的金额 |
| promotion_detail.refund_amount | integer | true | 【优惠退款金额】 代金券退款的金额 |
| promotion_detail.goods_detail | array[object] | false | 【退款商品】 指定商品退款时传的退款商品信息。 |
| promotion_detail.goods_detail.merchant_goods_id | string(32) | true | 【商户侧商品编码】 申请退款的商户侧商品编码。 |
| promotion_detail.goods_detail.wechatpay_goods_id | string(32) | false | 【微信侧商品编码】 申请退款的微信侧商品编码。（申请退款时没传则不返回） |
| promotion_detail.goods_detail.goods_name | string(256) | false | 【商品名称】 申请退款的商品名称。（申请退款时没传则不返回） |
| promotion_detail.goods_detail.unit_price | integer | true | 【商品单价】申请退款的商品单价。 |
| promotion_detail.goods_detail.refund_amount | integer | true | 【商品退款金额】申请退款的商品退款金额。 |
| promotion_detail.goods_detail.refund_quantity | integer | true | 【商品退货数量】申请退款的商品退货数量。 |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 401 | SIGN\_ERROR | 签名错误 | 请检查签名参数和方法是否都符合签名算法要求，参考：[如何生成签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3) |
| 404 | MCH\_NOT\_EXISTS | MCHID不存在 | 请检查商户号是否正确，商户号获取方式请参考[服务商模式开发必要参数说明](https://pay.weixin.qq.com/doc/v3/partner/4013080340.md) |
| 404 | RESOURCE\_NOT\_EXISTS | 退款单不存在 | 请检查商户退款单号是否有误以及订单状态是否正确，如：未支付 |
| 500 | SYSTEM\_ERROR | 系统超时 | 请不要更换商户退款单号，请使用相同参数再次调用API。 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760128-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760128-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760128-go.md)


应答示例

> 200 OK

```
{
  "refund_id" : "50000000382019052709732678859",
  "out_refund_no" : "1217752501201407033233368018",
  "transaction_id" : "1217752501201407033233368018",
  "out_trade_no" : "1217752501201407033233368018",
  "channel" : "ORIGINAL",
  "user_received_account" : "招商银行信用卡",
  "success_time" : "2020-12-01T16:18:12+08:00",
  "create_time" : "2020-12-01T16:18:12+08:00",
  "status" : "SUCCESS",
  "funds_account" : "UNSETTLED",
  "amount" : {
    "total" : 100,
    "refund" : 100,
    "from" : [
      {
        "account" : "AVAILABLE",
        "amount" : 444
      }
    ],
    "payer_total" : 90,
    "payer_refund" : 90,
    "settlement_refund" : 100,
    "settlement_total" : 100,
    "discount_refund" : 10,
    "currency" : "CNY",
    "refund_fee" : 100,
    "advance" : 888
  },
  "promotion_detail" : [
    {
      "promotion_id" : "109519",
      "scope" : "SINGLE",
      "type" : "DISCOUNT",
      "amount" : 5,
      "refund_amount" : 100,
      "goods_detail" : [
        {
          "merchant_goods_id" : "1217752501201407033233368018",
          "wechatpay_goods_id" : "1001",
          "goods_name" : "iPhone6s 16G",
          "unit_price" : 528800,
          "refund_amount" : 528800,
          "refund_quantity" : 1
        }
      ]
    }
  ],
  "refund_account" : "REFUND_SOURCE_SUB_MERCHANT"
}

```


>更新时间：2025.02.20

## 一、回调描述

用户支付完成后，服务商可根据需求发起退款。当退款单状态发生变更时（变更为退款成功/退款关闭/退款异常），微信支付会通过POST的请求方式，向服务商预先设置的退款回调地址([申请退款](https://pay.weixin.qq.com/doc/v3/partner/4013080625.md)传入的notfiy\_url)发送回调通知，让服务商知晓退款单的处理结果。

注意： 服务商侧对微信支付回调IP有防火墙策略限制的，需要对微信回调IP段开通白名单，详情参考[回调处理逻辑注意事项](https://pay.weixin.qq.com/doc/v3/partner/4012082570.md)。

## 二、回调处理步骤

### 1、服务商接收回调通知报文

微信支付会通过POST的方式向回调地址发送回调报文，回调通知的请求主体中会包含JSON格式的通知参数，具体的通知参数列表如下：

通知参数

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| id | string(36) | true | 【通知ID】回调通知的唯一编号。 |
| create_time | string(32) | true | 【通知创建时间】<br>1、定义：本次回调通知创建的时间。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| event_type | string(32) | true | 【通知的类型】退款回调通知的类型。<br>REFUND.SUCCESS：退款成功通知<br>REFUND.ABNORMAL：退款异常通知<br>REFUND.CLOSED：退款关闭通知 |
| summary | string(16) | true | 【回调摘要】微信支付对回调内容的摘要备注。 |
| resource_type | string(32) | true | 【通知数据类型】通知的资源数据类型，退款成功通知为encrypt-resource |
| resource | object | true | 【通知数据】通知资源数据 |
| resource.algorithm | string(32) | true | 【加密算法类型】<br>回调数据密文的加密算法类型，目前为AEAD\_AES\_256\_GCM，开发者需要使用同样类型的数据进行解密。 |
| resource.original_type | string(32) | true | 【原始回调类型】<br>加密前的对象类型，为refund。 |
| resource.ciphertext | string(1048576) | true | 【数据密文】<br>Base64编码后的回调数据密文，服务商需Base64解码并使用[APIV3密钥](https://kf.qq.com/faq/180830E36vyQ180830AZFZvu.html)解密，参考[如何解密证书和回调报文](https://pay.weixin.qq.com/doc/v3/partner/4012082320.md)。 |
| resource.associated_data | string(16) | false | 【附加数据】<br>参与解密的附加数据，该值可能为空。 |
| resource.nonce | string(32) | true | 【随机串】<br>参与解密的随机串。 |

退款通知

```
{
    "id":"EV-2018022511223320873",
    "create_time":"2018-06-08T10:34:56+08:00",
    "resource_type":"encrypt-resource",
    "event_type":"REFUND.SUCCESS",
  	"summary":"退款成功",
    "resource" : {
        "algorithm":"AEAD_AES_256_GCM",
        "original_type": "refund",
        "ciphertext": "...",
        "nonce": "...",
        "associated_data": ""
    }
}
```

### 2、回调验签与应答

服务商接收到回调通知报文后，需在5秒内完成对报文的验签，并应答回调通知。

#### 2.1、对回调通知进行验签

回调报文的HTTP请求头中会包含报文的签名信息，用于后续验签，具体如下：

| 参数 | 描述 |
| --- | --- |
| Wechatpay-Serial | 验签的[微信支付平台证书](https://pay.weixin.qq.com/doc/v3/partner/4012073044.md)序列号/[微信支付公钥](https://pay.weixin.qq.com/doc/v3/partner/4012925323.md)ID |
| Wechatpay-Signature | 验签的签名值 |
| Wechatpay-Timestamp | 验签的时间戳 |
| Wechatpay-Nonce | 验签的随机字符串 |

验签需使用请求头中的【Wechatpay-Timestamp】、【Wechatpay-Nonce】以及请求主体中JSON格式的通知参数构建出验签串，然后使用【Wechatpay-Serial】对应的[微信支付平台证书](https://pay.weixin.qq.com/doc/v3/partner/4012073044.md)/[微信支付公钥](https://pay.weixin.qq.com/doc/v3/partner/4012925323.md)对验签串和【Wechatpay-Signature】进行验签，确保接收的回调内容是来自微信支付。

商户可通过HTTP头"Wechatpay-Serial"中的证书序列号判断选择对应的证书验签，微信支付公钥的序列号固定采用"PUB\_KEY\_ID\_数字串"格式（例如：PUB\_KEY\_ID\_3000000001），若请求头中的序列号不符合该格式，则应使用平台证书进行验签。

详细验签步骤请参考：[如何验证签名](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#2.-%E4%BB%80%E4%B9%88%E6%97%B6%E5%80%99%E9%9C%80%E8%A6%81%E9%AA%8C%E7%AD%BE%EF%BC%9F%E5%A6%82%E4%BD%95%E9%AA%8C%E7%AD%BE%EF%BC%9F)

微信支付会在极少数通知回调中返回以“WECHATPAY/SIGNTEST/”开头的错误【Wechatpay-Signature】，以检测商户系统是否正确验证签名。服务商请参考：[如何应对签名探测流量](https://pay.weixin.qq.com/doc/v3/partner/4013059017.md#%EF%BC%881%EF%BC%89%E8%AF%B7%E5%90%88%E7%90%86%E5%BA%94%E5%AF%B9%E7%AD%BE%E5%90%8D%E6%8E%A2%E6%B5%8B%E6%B5%81%E9%87%8F)进行处理。

签名探测流量HTTP头中的Wechatpay-Signature示例：

```
WECHATPAY/SIGNTEST/c0k+ZP6cSbveFpn0U5Bhq1Evz0A0rmmhGyuFXGqAtrlspDr3wrmaeauXJT6YYD4OmnDi767TImhRdV9hdmU0T5ZVfkOB/zka3mYthkxJ9V6UMoI
4QLGogSG1mnYjZGa6zGy1+8WInqosp0+6eBJuul55xwf3oEIpNMxAl4NL0QHr5nLfB0b0PZQSU9rZneOtDjdNtDCGEtcwV6H1eTdLpFrw2wCtiWJDw6tQwR1IfGVtdE4FK
JQvYmOT7udgR6XfLdvzwbJsifpxvuG9q23OQF1i4PndT7AP8ykhKUEZayTrYGWdobrljFh2nu9Ng7divjg==
```

#### 2.2、对回调通知进行应答

如何正确的对回调通知应答：

1. 接收到通知后，立即进行验签，服务商验签后，根据验签结果对回调进行应答：

   验签通过：服务商需告知微信支付接收回调成功，HTTP应答状态码需返回200或204，无需返回应答报文。

   验签不通过：服务商需告知微信支付接收回调失败，HTTP应答状态码需返回5XX或4XX，同时需返回应答报文。

2. 应答后再处理后面的业务逻辑（如更新订单状态），推荐异步处理，避免因业务处理耗时过长导致对回调通知应答超时；


| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| code | string(32) | false | 【返回状态码】服务商验签不通过时返回FAIL，代表回调接收失败。 |
| message | string(256) | false | 【返回信息】返回信息，回调接收失败原因。 |

应答成功示例

> 200或204

```
"无应答包体"
```

应答失败示例

> 5XX或4XX

```
{
    "code": "FAIL",
    "message": "失败"
}
```

#### 2.3、微信支付回调处理机制说明

商户系统不能仅依赖回调通知获取结果，需结合查询接口使用，避免遗漏或延迟问题。

微信支付接收到商户的应答后，会根据应答结果做对应的逻辑处理：

若商户应答回调接收成功，微信支付将不再重复发送该回调通知。若因网络或其他原因，商户收到了重复的回调通知，请做好重入设计并持续应答200

若服务商应答回调接收失败，或超时(5s)未应答时，微信支付会按照（15s/15s/30s/3m/10m/20m/30m/30m/30m/60m/3h/3h/3h/6h/6h）的频次重复发送回调通知，直至微信支付接收到服务商应答成功，或达到最大发送次数（15次）

### 3、对回调通知内容进行解密

为了保证业务信息的安全性，微信支付将业务信息进行了AES-256-GCM加密，并通过参数resource将加密信息回调给服务商，服务商需要进行解密后才能获取到业务信息。

解密步骤如下：

1. 获取服务商平台上设置的APIv3密钥，设置APIv3密钥可参考文档：[APIv3密钥设置方法](https://kf.qq.com/faq/180830E36vyQ180830AZFZvu.html)；

2. 通过回调通知参数resource.algorithm确认加密算法（目前仅支持AEAD\_AES\_256\_GCM，算法的接口细节，请参考：[rfc5116](https://datatracker.ietf.org/doc/html/rfc5116)）。

3. 使用APIv3密钥与回调通知参数resource.nonce和resource.associated\_data，对数据密文resource.ciphertext进行解密，最终可得到JSON格式的业务信息。


解密示例代码可参考文档：[如何解密回调报文](https://pay.weixin.qq.com/doc/v3/partner/4012082320.md)

注意

- 使用Java进行回调解密，取JSON串内的参数值时，只需取引号内的内容进行解密。例："nonce":"123"，只需取值123，不用取加上引号的"123"。


resource中ciphertext解密后字段

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| sp_mchid | string(32) | true | 【服务商商户号】服务商下单时传入的服务商商户号sp\_mchid。 |
| sub_mchid | string(32) | true | 【子商户号（也叫特约商户号）】服务商下单时传入的子商户号sub\_mchid。 |
| out_trade_no | string(32) | true | 【商户订单号】服务商下单时传入的服务商系统内部订单号。 |
| transaction_id | string(32) | true | 【微信支付订单号】微信支付侧订单的唯一标识。 |
| out_refund_no | string(64) | true | 【商户退款单号】 服务商申请退款时传的服务商系统内部退款单号。 |
| refund_id | string(32) | true | 【微信支付退款单号】申请退款受理成功时，该笔退款单在微信支付侧生成的唯一标识。 |
| refund_status | string(32) | true | 【退款状态】退款单的退款处理状态。<br><ul><li>`SUCCESS`: 退款成功</li><li>`CLOSED`: 退款关闭</li><li>`PROCESSING`: 退款处理中</li><li>`ABNORMAL`: 退款异常，退款到银行发现用户的卡作废或者冻结了，导致原路退款银行卡失败，可前往[服务商平台](https://pay.weixin.qq.com/index.php/partner/public/home)-交易中心，手动处理此笔退款，可参考： [退款异常的处理](https://kf.qq.com/faq/140225MveaUz150107mAVz6F.html)，或者通过 [发起异常退款](https://pay.weixin.qq.com/doc/v3/partner/4013080627.md) 接口进行处理。<br>注：状态流转说明请参考 [状态流转图](https://pay.weixin.qq.com/doc/v3/partner/4013080623.md#3%E3%80%81%E9%80%80%E6%AC%BE%E5%8D%95%E7%8A%B6%E6%80%81%E6%B5%81%E8%BD%AC%E5%9B%BE)</li></ul> |
| success_time | string(64) | false | 【退款成功时间】<br>1、定义：退款成功的时间，该字段在退款状态status为SUCCESS（退款成功）时返回。<br>2、格式：遵循[rfc3339](https://datatracker.ietf.org/doc/html/rfc3339)标准格式： `yyyy-MM-DDTHH:mm:ss+TIMEZONE`。 `yyyy-MM-DD` 表示年月日； `T` 字符用于分隔日期和时间部分； `HH:mm:ss` 表示具体的时分秒； `TIMEZONE` 表示时区（例如， `+08:00` 对应东八区时间，即北京时间）。<br>示例： `2015-05-20T13:29:35+08:00` 表示北京时间2015年5月20日13点29分35秒。 |
| user_received_account | string(64) | true | 【退款入账账户】 取当前退款单的退款入账方，有以下几种情况：<br>1）退回银行卡：{银行名称}{卡类型}<br>2）退回支付用户零钱:支付用户零钱<br>3）退还商户:商户基本账户商户结算银行账户<br>4）退回支付用户零钱通:支付用户零钱通<br>5）退回支付用户银行电子账户:支付用户银行电子账户<br>6）退回支付用户零花钱:支付用户零花钱<br>7）退回用户经营账户:用户经营账户<br>8）退回支付用户来华零钱包:支付用户来华零钱包<br>9）退回企业支付商户:企业支付商户<br>10）退回支付用户小金罐:支付用户小金罐<br>11）退回支付用户分付:支付用户分付<br>12）退回微银通:{银行名称}微银通 |
| amount | object | true | 【金额信息】订单退款金额信息 |
| amount.total | integer | true | 【订单金额】 订单总金额，单位为分 |
| amount.refund | integer | true | 【退款金额】退款金额，单位为分，只能为整数，可以做部分退款，不能超过原订单支付金额。 |
| amount.payer_total | integer | true | 【用户实际支付金额】用户现金支付金额，整型，单位为分，例如10元订单用户使用了2元全场代金券，则该金额为用户实际支付的8元。 |
| amount.payer_refund | integer | true | 【用户退款金额】指用户实际收到的现金退款金额，数据类型为整型，单位为分。例如在一个10元的订单中，用户使用了2元的全场代金券，若商户申请退款5元，则用户将收到4元的现金退款(即该字段所示金额)和1元的代金券退款。<br>注：部分退款用户无法继续使用代金券，只有在订单全额退款且代金券未过期的情况下，且全场券属于银行立减金用户才能继续使用代金券。<br>详情参考 [含优惠退款说明](https://docs.qq.com/doc/DT2NWT3h1ZUpKbXph)。 |

对resource中ciphertext对象进行解密后，得到的资源对象示例

```
{
    "sp_mchid": "1900000100",
    "sub_mchid": "1900000109",
    "transaction_id": "1008450740201411110005820873",
    "out_trade_no": "20150806125346",
    "refund_id": "50200207182018070300011301001",
    "out_refund_no": "7752501201407033233368018",
    "refund_status": "SUCCESS",
    "success_time": "2018-06-08T10:34:56+08:00",
    "user_received_account": "招商银行信用卡",
    "amount" : {
        "total": 999,
        "refund": 999,
        "payer_total": 999,
        "payer_refund": 999
    }
}

```


>更新时间：2025.01.16

## 下载接口说明

微信支付在每日10点后生成昨日交易账单文件，服务商可通过该接口获取账单下载链接。账单包含交易金额、时间及营销信息，利于订单核对、退款审查及银行到账确认。详细介绍参考：[下载账单-产品介绍](https://pay.weixin.qq.com/doc/v3/partner/4013080592.md)。

注意：

- 仅支付成功的订单包含在账单内。

- 账单金额单位为人民币“元”。

- 此接口仅可下载三个月内的账单。


## 接口说明

支持商户：【普通服务商】【平台商户】

请求方式：【GET】 `/v3/bill/tradebill`

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
### Query 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| bill_date | string(10) | true | 【账单日期】 账单日期，格式yyyy-MM-DD，仅支持三个月内的账单下载申请。 |
| sub_mchid | string(12) | false | 【子商户号（也叫特约商户号）】服务商可通过该参数指定获取某个子商户的账单，不填则返回服务商下所有子商户的全量账单。<br>注：该参数无法用于指定获取小微商户账单，小微商户的账单数据只能通过全量账单获取。 |
| bill_type | string | false | 【账单类型】 账单类型，不填则默认是ALL<br>可选取值：<br><ul><li>`ALL`:  返回当日所有订单信息（不含充值退款订单）</li><li>`SUCCESS`:  返回当日成功支付的订单（不含充值退款订单）</li><li>`REFUND`:  返回当日退款订单（不含充值退款订单）</li></ul> |
| tar_type | string | false | 【压缩类型】 压缩类型，不填则以不压缩的方式返回账单文件流。<br>可选取值：<br>`GZIP`: 下载账单时返回.gzip格式的压缩文件流 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| hash_type | string | true | 【哈希类型】 哈希类型，固定为SHA1。 |
| hash_value | string(1024) | true | 【哈希值】 账单文件的SHA1摘要值，用于服务商侧校验文件的一致性。 |
| download_url | string(2048) | true | 【下载地址】 供下一步请求账单文件的下载地址，该地址5min内有效。参考 [下载账单](https://pay.weixin.qq.com/doc/v3/partner/4013080597.md) |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 参数错误 | 请根据接口返回的错误描述检查参数，参数需按文档要求进行填写 |
| 400 | NO\_STATEMENT\_EXIST | 账单文件不存在 | 请检查当前子商户是否在指定日期有交易或退款发生 |
| 400 | STATEMENT\_CREATING | 账单生成中 | 请先检查当前子商户在指定日期内是否有成功的交易或退款，若有，则在T+1日上午10点后再重新下载 |
| 429 | FREQUENCY\_LIMITED | 请求过于频繁 | 请降低调用频率 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760132-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760132-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760132-go.md)


应答示例

> 200 OK

```
{
  "hash_type" : "SHA1",
  "hash_value" : "79bb0f45fc4c42234a918000b2668d689e2bde04",
  "download_url" : "https://api.mch.weixin.qq.com/v3/bill/downloadurl?token=xxx"
}

```


>更新时间：2025.01.16

微信支付按天提供服务商各账户的资金流水账单文件，服务商可以通过该接口获取账单文件的下载地址。账单文件详细记录了服务商账户资金操作的相关信息，包括业务单号、收支金额及记账时间等，以便服务商进行核对与确认。详细介绍参考：[下载账单-产品介绍](https://pay.weixin.qq.com/doc/v3/partner/4013080592.md)。

注意：

- 资金账单中的数据反映的是服务商微信账户资金变动情况；

- 当日账单将在次日上午9点开始生成，建议服务商在次日上午10点以后获取；

- 资金账单中所有涉及金额的字段均以“元”为单位。

- 以服务商商户号维度频率限制为3QPS。





## 文件格式说明

账单文件主要由明细数据和汇总数据两大部分构成，每部分均包含一行表头以及多行详细数据。

明细数据的每一行都代表一笔具体的资金操作。为防止数据在Excel中被自动转换为科学计数法，每项数据前均添加了字符 `` ` ``。若需汇总计算金额等数据，可以批量移除该字符。

## 接口说明

支持商户：【普通服务商】【平台商户】

请求方式：【GET】 `/v3/bill/fundflowbill`

请求域名：【主域名】https://api.mch.weixin.qq.com 使用该域名将访问就近的接入点

　　　　　【备域名】https://api2.mch.weixin.qq.com 使用该域名将访问异地的接入点，指引[点击查看](https://pay.weixin.qq.com/doc/v3/partner/4012082567.md)

## 请求参数

### Header 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| Authorization | string | true | 请参考[签名认证](https://pay.weixin.qq.com/doc/v3/partner/4012365870.md#1.1-%E8%AF%B7%E6%B1%82%E5%BE%AE%E4%BF%A1%E6%94%AF%E4%BB%98%E6%8E%A5%E5%8F%A3)生成认证信息 |
| Accept | string | true | 请设置为 `application/json` |
### Query 参数
| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| bill_date | string(10) | true | 【账单日期】 账单日期，格式yyyy-MM-DD，仅支持三个月内的账单下载申请。 |
| account_type | string | false | 【资金账户类型】 资金账户类型，不填默认是BASIC<br>可选取值：<br><ul><li>`BASIC`:  基本账户</li><li>`OPERATION`:  运营账户</li><li>`FEES`:  手续费账户</li></ul> |
| tar_type | string | false | 【压缩类型】 压缩类型，不填则以不压缩的方式返回账单文件流。<br>可选取值：<br>`GZIP`: 下载账单时返回.gzip格式的压缩文件流 |
## 应答参数

200 OK

| 参数名 | 类型 | 必填 | 描述 |
| --- |  --- | --- | --- |
| hash_type | string | true | 【哈希类型】 哈希类型，固定为SHA1。 |
| hash_value | string(1024) | true | 【哈希值】 账单文件的SHA1摘要值，用于服务商侧校验文件的一致性。 |
| download_url | string(2048) | true | 【下载地址】 供下一步请求账单文件的下载地址，该地址5min内有效。参考[下载账单](https://pay.weixin.qq.com/doc/v3/partner/4013080597.md) |
## 错误码

### 公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |

### 业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 参数错误 | 请根据接口返回的错误描述检查参数，参数需按文档要求进行填写 |
| 400 | NO\_STATEMENT\_EXIST | 账单文件不存在 | 请检查当前服务商商户号是否在指定日期有资金变动 |
| 400 | STATEMENT\_CREATING | 账单生成中 | 请先检查当前商户号在指定日期内是否有成功的交易或退款，若有，则在T+1日上午10点后再重新下载 |
| 429 | FREQUENCY\_LIMITED | 请求过于频繁 | 请降低调用频率 |

请求示例

- [curl 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760136-curl.md)
- [Java 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760136-java.md)
- [Go 示例](https://pay.weixin.qq.com/doc/v3/partner/4012760136-go.md)


应答示例

> 200 OK

```
{
  "hash_type" : "SHA1",
  "hash_value" : "79bb0f45fc4c42234a918000b2668d689e2bde04",
  "download_url" : "https://api.mch.weixin.qq.com/v3/bill/downloadurl?token=xxx"
}

```


>更新时间：2024.12.23

## 一、下载账单描述

当商户调用[申请所有/单个子商户（也叫特约商户）交易账单](https://pay.weixin.qq.com/doc/v3/partner/4013080595.md)/[申请服务商资金账单](https://pay.weixin.qq.com/doc/v3/partner/4013080596.md)/接口，获取到下载账单链接download\_url后，需按照[V3接口规则生成签名](https://pay.weixin.qq.com/doc/v3/merchant/4012365337.md)，然后请求下载账单链接download\_url获取对应的账单文件。

账单详细字段请参考附录：[交易账单详细说明](https://pay.weixin.qq.com/doc/v3/partner/4013080599.md)、[资金账单详细说明](https://pay.weixin.qq.com/doc/v3/partner/4013080600.md)。

## 二、具体下载步骤

### 1、接口说明

请求方式： 【GET】

请求URL： 调用申请账单接口，返回参数“download\_url”对应的URL

### 2、请求下载账单

以[V3接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012365865.md)生成签名，并对“download\_url”发起请求，获取账单文件，具体示例如下：

申请账单返回参数示例

```
{
	"hash_type": "SHA1",
	"hash_value": "79bb0f45fc4c42234a918000b2668d689e2bde04",
    "download_url": " https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx"
}
```

注意事项：

- 下载账单响应的信息请求头中不包含微信接口响应的签名值，因此需要跳过验签的流程。

- 账单文件的下载地址的有效时间为5min。

- 建议服务商比对实际下载账单文件的哈希值和从接口获取到的哈希值是否一致，以确认下载账单数据的完整性。

- 微信将在次日9点开始生成前一天的对账单，建议服务商在10点后获取。


#### 2.1、示例代码

curl

Java

> GET

```
$ curl https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx
-H 'Authorization: WECHATPAY2-SHA256-RSA2048 mchid="1900000001",nonce_str="593BEC0C930BF1AFEB40B4A08C8FB242",signature="uOVRnA4qG/MNnYzdQxJxxxxxxxxxanN+zU+lTgIcH/84nLBiCwIUFluw==",timestamp="1554208460",serial_no="1DDE55AD98xxxxxxx996DE7B47773A8C"'
```

需配合微信支付工具库 WXPayUtility 使用，请参考 [Java](https://pay.weixin.qq.com/doc/v3/partner/4014985777.md)

```
package com.java.demo;

import com.google.gson.annotations.Expose;
import com.google.gson.annotations.SerializedName;
import com.java.utils.WXPayUtility; // 引用微信支付工具库 参考:https://pay.weixin.qq.com/doc/v3/partner/4014985777
import java.io.IOException;
import java.io.UncheckedIOException;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.PrivateKey;
import java.security.PublicKey;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.ResponseBody;
import okhttp3.Response;
import java.net.URI;
import java.net.URISyntaxException;
import org.apache.commons.codec.digest.DigestUtils;
import java.util.zip.GZIPInputStream;

/**
 * 下载账单
 */
public class DownloadBill {
    private static String METHOD = "GET";

    public static void main(String[] args) {
        // TODO: 请准备商户开发必要参数，参考：https://pay.weixin.qq.com/doc/v3/partner/4013080340
        DownloadBill client = new DownloadBill(
                "19xxxxxxxx", // 商户号，是由微信支付系统生成并分配给每个商户的唯一标识符，商户号获取方式参考 https://pay.weixin.qq.com/doc/v3/partner/4013080340
                "1DDE55AD98Exxxxxxxxxx", // 商户API证书序列号，如何获取请参考 https://pay.weixin.qq.com/doc/v3/partner/4013058924
                "/path/to/apiclient_key.pem", // 商户API证书私钥文件路径，本地文件路径
                "PUB_KEY_ID_xxxxxxxxxxxxx", // 微信支付公钥ID，如何获取请参考 https://pay.weixin.qq.com/doc/v3/partner/4013038589
                "/path/to/wxp_pub.pem" // 微信支付公钥文件路径，本地文件路径
        );

        DownloadBillRequest request = new DownloadBillRequest();
        request.downloadUrl = "https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx";
        request.localFilePath = "downloaded_bill.csv";
        request.expectedHashType = HashType.SHA1;
        request.expectedHashValue = "79bb0f45fc4c42234a918000b2668d689e2bde04";
        request.tarType = TarType.GZIP;
        try {
            client.run(request);

            // TODO: 请求成功，继续业务逻辑
            System.out.println("File downloaded successfully! Local file path: " + request.localFilePath);
        } catch (WXPayUtility.ApiException e) {
            // TODO: 请求失败，根据状态码执行不同的逻辑
            e.printStackTrace();
        }
    }

    public void run(DownloadBillRequest request) {
        Request.Builder reqBuilder = new Request.Builder().url(request.downloadUrl);

        String uri = getPathQueryFromUrl(request.downloadUrl);
        reqBuilder.addHeader("Accept", "application/json");
        reqBuilder.addHeader("Wechatpay-Serial", wechatPayPublicKeyId);
        reqBuilder.addHeader("Authorization",
                WXPayUtility.buildAuthorization(mchid, certificateSerialNo, privateKey, METHOD, uri, null));
        reqBuilder.method(METHOD, null);
        Request httpRequest = reqBuilder.build();

        // 发送HTTP请求
        OkHttpClient client = new OkHttpClient.Builder().build();
        try (Response httpResponse = client.newCall(httpRequest).execute()) {
            if (httpResponse.code() < 200 || httpResponse.code() > 300) {
                String respBody = WXPayUtility.extractBody(httpResponse);
                throw new WXPayUtility.ApiException(httpResponse.code(), respBody, httpResponse.headers());
            }

            // 2XX 成功，流式下载文件
            ResponseBody body = httpResponse.body();
            if (body == null) {
                throw new IOException("Response body is null");
            }
            // 读取流
            try (InputStream inputStream = (request.tarType == DownloadBill.TarType.GZIP)
                    ? new GZIPInputStream(body.byteStream())
                    : body.byteStream();
                    FileOutputStream outputStream = new FileOutputStream(request.localFilePath)) {

                byte[] buffer = new byte[8096];
                int bytesRead;
                while ((bytesRead = inputStream.read(buffer)) != -1) {
                    outputStream.write(buffer, 0, bytesRead);
                }
                outputStream.flush();
            }
            // 下载成功后校验文件SHA1
            if (request.expectedHashType == HashType.SHA1) {
                String sha1 = DigestUtils.sha1Hex(new FileInputStream(request.localFilePath));
                if (!sha1.equals(request.expectedHashValue)) {
                    throw new IOException("SHA1 checksum mismatch");
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Sending request to " + uri + " failed.", e);
        }
    }

    private String getPathQueryFromUrl(String url) {
        try {
            URI uri = new URI(url);
            String path = uri.getRawPath(); // /v3/billdownload/file
            String query = uri.getRawQuery(); // token=xxx&tartype=gzip
            return (query == null || query.isEmpty()) ? path : path + "?" + query;
        } catch (URISyntaxException e) {
            e.printStackTrace();
            return "";
        }
    }

    private final String mchid;
    private final String certificateSerialNo;
    private final PrivateKey privateKey;
    private final String wechatPayPublicKeyId;
    private final PublicKey wechatPayPublicKey;

    public DownloadBill(String mchid, String certificateSerialNo, String privateKeyFilePath,
            String wechatPayPublicKeyId, String wechatPayPublicKeyFilePath) {
        this.mchid = mchid;
        this.certificateSerialNo = certificateSerialNo;
        this.privateKey = WXPayUtility.loadPrivateKeyFromPath(privateKeyFilePath);
        this.wechatPayPublicKeyId = wechatPayPublicKeyId;
        this.wechatPayPublicKey = WXPayUtility.loadPublicKeyFromPath(wechatPayPublicKeyFilePath);
    }

    public enum HashType {
        @SerializedName("SHA1")
        SHA1
    }

    public static class DownloadBillRequest {
        @SerializedName("download_url")
        @Expose(serialize = false)
        public String downloadUrl;

        @SerializedName("local_file_path")
        @Expose(serialize = false)
        public String localFilePath;

        @SerializedName("expected_hash_type")
        @Expose(serialize = false)
        public HashType expectedHashType;

        @SerializedName("expected_hash_value")
        @Expose(serialize = false)
        public String expectedHashValue;

        @SerializedName("tar_type")
        @Expose(serialize = false)
        public TarType tarType;
    }

    public enum TarType {
        @SerializedName("GZIP")
        GZIP
    }
}
```

### 3、常见错误码

#### 3.1、业务错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | INVALID\_REQUEST | 参数错误 | 请按第一步申请账单的API指引，重新获取账单地址后再请求 |
| 403 | NO\_AUTH | 权限异常 | 请检查本次请求的服务商是否与第一步申请账单API的请求服务商一致 |

#### 3.2、公共错误码

| 状态码 | 错误码 | 描述 | 解决方案 |
| --- | --- | --- | --- |
| 400 | PARAM\_ERROR | 参数错误 | 请根据错误提示正确传入参数 |
| 400 | INVALID\_REQUEST | HTTP 请求不符合微信支付 APIv3 接口规则 | 请参阅 [接口规则](https://pay.weixin.qq.com/doc/v3/partner/4012081726.md) |
| 401 | SIGN\_ERROR | 验证不通过 | 请参阅 [签名常见问题](https://pay.weixin.qq.com/doc/v3/partner/4012365875.md) |
| 500 | SYSTEM\_ERROR | 系统异常，请稍后重试 | 请稍后重试 |