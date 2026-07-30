import { Router } from "express";
import { loginWechatMiniProgram } from "../services/auth/wechat-user.service.js";

const router = Router();

router.post("/api/auth/wechat-login", async (req, res, next) => {
  try {
    const result = await loginWechatMiniProgram({
      code: req.body?.code,
      nickName: req.body?.nickName,
      avatarUrl: req.body?.avatarUrl
    });
    if (!result.ok) {
      const status = result.code === "WECHAT_LOGIN_NOT_CONFIGURED" ? 500 : 400;
      return res.status(status).json({
        code: result.code,
        message: result.message,
        raw: result.raw
      });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
