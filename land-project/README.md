# 小程序二维码 H5 落地页

用于小红书、微博、抖音等社交平台内置浏览器打开的 H5 页面。页面展示微信小程序二维码，用户可以长按保存二维码，再到微信扫码打开小程序。

## 启动

```bash
npm run dev
```

默认端口是 `3001`：

```text
http://localhost:3001
```

如需改端口：

```bash
PORT=3001 npm run dev
```

Windows PowerShell：

```powershell
$env:PORT=3001; npm run dev
```

服务会监听 `0.0.0.0:3001`，内网穿透工具直接转发本机 `3001` 端口即可。

## 替换二维码

把正式的小程序码图片放到 `public/` 目录，例如：

```text
public/mini-program-qr.png
```

然后修改 `public/app.js`：

```js
qrImage: '/mini-program-qr.png'
```

## 配置直跳小程序

社交平台内置浏览器不能仅凭前端代码直接识别二维码并跳转微信小程序。要实现按钮直跳，需要使用微信官方生成的 URL Link 或 URL Scheme，并确保域名已按微信要求配置。

生成后修改 `public/app.js`：

```js
miniProgramLink: 'https://wxaurl.cn/xxxxxx'
```

未配置时，按钮会提示用户保存二维码并打开微信扫码。
