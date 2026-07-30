# auth.routes.js V2 接口字段映射

迁移来源：`backend/src/routes/auth.routes.js`

V2 实现：`backend-V2/app/modules/auth/router.py`

说明：C 端只有微信小程序登录一种身份来源，V2 使用单表 `user_main_info` 保存用户主体信息。微信 `session_key` 只在服务端保存，不返回给前端。

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
|---|---|---|---|---|
| `POST /api/auth/wechat-login` | `code` | 不落库，传给微信 `jscode2session` | 不落库，传给微信 `jscode2session` | 登录临时代码 |
| `POST /api/auth/wechat-login` | `nickName` | `user_main_info.nickname` | `user_main_info.nickname` | 用户授权昵称，非空时更新 |
| `POST /api/auth/wechat-login` | `avatarUrl` | `user_main_info.avatar_url` | `user_main_info.avatar_url` | 用户授权头像，非空时更新 |
| `POST /api/auth/wechat-login` | `user.userId` | `user_main_info.openid` | `user_main_info.openid` | openid 即 C 端用户 ID |
| `POST /api/auth/wechat-login` | `user.openid` | `user_main_info.openid` | `user_main_info.openid` | 直接映射 |
| `POST /api/auth/wechat-login` | `user.unionid` | `user_main_info.unionid` | `user_main_info.unionid` | 微信返回时保存 |
| `POST /api/auth/wechat-login` | `session.sessionKey` | `user_main_info.session_key` | `user_main_info.session_key` | 只服务端保存，不返回前端 |
| `POST /api/auth/wechat-login` | `user.lastLoginAt` | `user_main_info.last_login_at` | `user_main_info.last_login_at` | DateTime 转毫秒时间戳返回 |
| `POST /api/auth/wechat-login` | `user.createdAt` | `user_main_info.created_at` | `user_main_info.created_at` | DateTime 转毫秒时间戳返回 |
| `POST /api/auth/wechat-login` | `user.updatedAt` | `user_main_info.updated_at` | `user_main_info.updated_at` | DateTime 转毫秒时间戳返回 |
| `POST /api/auth/wechat-login` | `user.authProvider` | `user_main_info.auth_provider` | `user_main_info.auth_provider` | 固定 `wechat_miniprogram` |
| `POST /api/auth/wechat-login` | `actor.role` | 响应 DTO 组装 | 响应 DTO 组装 | 固定 `customer` |
| `POST /api/auth/wechat-login` | `actor.operator` | `user_main_info.openid` | `user_main_info.openid` | 用于后续请求的用户身份 |
| `POST /api/auth/wechat-login` | `raw.errcode/raw.errmsg` | 微信错误透传 | 微信错误透传 | 调用失败时返回，不落库 |
