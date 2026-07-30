import { Router } from "express";
import { requireAdminRole } from "../services/admin/admin-auth.service.js";
import { saveImageUpload } from "../services/storage/image-upload.service.js";

const router = Router();

function buildPublicUrl(req, relativeUrl = "") {
  const base = String(process.env.MALL_ASSET_BASE_URL || "").replace(/\/$/, "");
  if (base) return `${base}${relativeUrl}`;
  return `${req.protocol}://${req.get("host")}${relativeUrl}`;
}

function requireSession(allowedRoles = []) {
  return (req, res, next) => {
    const result = requireAdminRole(req, allowedRoles);
    if (!result.ok) {
      return res.status(result.statusCode).json(result.body);
    }
    return next();
  };
}

router.post("/api/admin/uploads/image", requireSession(["admin", "merchant"]), async (req, res, next) => {
  try {
    const result = await saveImageUpload(req);
    if (!result.ok) {
      const status = result.code === "UPLOAD_TOO_LARGE" ? 413 : 400;
      return res.status(status).json({ code: result.code, message: result.message });
    }
    return res.json({
      ...result,
      relativeUrl: result.url,
      url: buildPublicUrl(req, result.url)
    });
  } catch (err) {
    if (String(err?.message || "") === "UPLOAD_TOO_LARGE") {
      return res.status(413).json({ code: "UPLOAD_TOO_LARGE", message: "图片大小超出限制" });
    }
    return next(err);
  }
});

router.post("/api/uploads/avatar", async (req, res, next) => {
  try {
    const result = await saveImageUpload(req);
    if (!result.ok) {
      const status = result.code === "UPLOAD_TOO_LARGE" ? 413 : 400;
      return res.status(status).json({ code: result.code, message: result.message });
    }
    return res.json({
      ...result,
      relativeUrl: result.url,
      url: buildPublicUrl(req, result.url)
    });
  } catch (err) {
    if (String(err?.message || "") === "UPLOAD_TOO_LARGE") {
      return res.status(413).json({ code: "UPLOAD_TOO_LARGE", message: "图片大小超出限制" });
    }
    return next(err);
  }
});

export default router;
