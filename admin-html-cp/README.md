# 酒局急送 admin-html

`admin-html` 是从 `admin-miniprogram` 管理端能力复制出来的浏览器管理台。

当前阶段不拆分后端，不创建 `admin-backend`；本应用直接调用现有 `backend` 的管理接口，并与 C 端、管理端小程序共用同一个数据库。

## 功能范围

- 店铺维护：原数据库表仍为 `warehouses`，页面对外统一显示为“店铺”。
- 店铺商品与库存维护：原 `warehouse_catalog_items`。
- 商品详情维护：主图、首页展示图、轮播图、详情图、卖点、参数。
- 商品分类、首页 Banner、后台账号维护。
- 订单接单与配送推进。
- 售后单查看与处理。
- 图片上传：复用现有 `/api/admin/uploads/image`。

## 启动

先启动现有后端：

```bash
cd backend
npm run dev
```

再启动 HTML 管理台：

```bash
cd admin-html
npm run dev
```

默认访问：

```text
http://127.0.0.1:3200
```

登录页可以配置后端地址，默认是：

```text
http://127.0.0.1:3100
```

## 后续拆分预留

如果后续决定拆分 `admin-backend`，可以把 `admin-html/src/api.js` 中的 `DEFAULT_BASE_URL` 或登录页后端地址切换到新的 BFF 服务；页面和字段配置不需要大改。
