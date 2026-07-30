# 微信登录接口

## POST /api/auth/wechat-login

小程序端调用 `wx.login()` 获取 `code` 后，将 `code` 发送到后端。后端调用微信 `jscode2session` 换取 `openid`，并创建或更新本地微信用户记录。

头像昵称通过小程序官方能力采集：头像使用 `button open-type="chooseAvatar"`，昵称使用 `input type="nickname"`。`chooseAvatar` 返回的是临时文件路径，C 端会先上传头像文件，再把后端返回的头像 URL 随登录请求一起保存。

## POST /api/uploads/avatar

上传 C 端用户头像图片，返回可保存到用户表的图片 URL。

### Request

`multipart/form-data`

- `file`: jpg/png/webp/gif 图片文件

### Response

```json
{
  "ok": true,
  "key": "images/20260611/uuid.png",
  "relativeUrl": "/uploads/images/20260611/uuid.png",
  "url": "https://example.com/uploads/images/20260611/uuid.png",
  "mime": "image/png",
  "size": 12345
}
```

### Request

```json
{
  "code": "wx.login 返回的 code",
  "nickName": "用户填写的昵称，可选",
  "avatarUrl": "用户头像地址，可选"
}
```

### Response

```json
{
  "ok": true,
  "user": {
    "userId": "openid",
    "openid": "openid",
    "unionid": "",
    "nickName": "",
    "avatarUrl": "",
    "lastLoginAt": 1781160000000,
    "createdAt": 1781160000000,
    "updatedAt": 1781160000000
  },
  "actor": {
    "role": "customer",
    "operator": "openid"
  }
}
```

### Environment

```bash
WECHAT_MINI_APP_ID=wx...
WECHAT_MINI_APP_SECRET=...
```

### Storage

- `wechat_users`: 保存微信用户 openid、unionid、session_key、昵称、头像、登录时间。
- C 端收到 `actor.operator` 后，将后续请求头 `x-operator` 切换为 openid。
- 现有地址、订单、售后、会员等表继续按 `actor.operator` 隔离数据。
