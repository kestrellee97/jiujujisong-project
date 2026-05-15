// V2 重构 M2 Round C：实迁 address 域路由（5 条 / 共 6 条）
// 来源：原 server.js 4073-4124
// 注：/api/address/check 仍留 server.js（依赖 buildDispatchDecision，M4 dispatch 域抽离时一并迁移）

import { Router } from "express";
import { reverseGeocode } from "../geocoder.js";
import { parseLatLng } from "../lbs.js";
import {
  deleteUserAddress,
  listUserAddresses,
  setDefaultUserAddress,
  upsertUserAddress
} from "../c-end-shop.js";
import { resolveActor } from "../middlewares/auth.js";

const router = Router();

router.post("/api/address/reverse", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const reverse = await reverseGeocode(position.lat, position.lng);
  if (!reverse) {
    return res.status(502).json({ code: "REVERSE_GEOCODE_FAILED", message: "逆地理解析失败" });
  }

  return res.json({ ok: true, ...reverse });
});

router.get("/api/address/list", (req, res) => {
  const actor = resolveActor(req);
  const addresses = listUserAddresses(actor.operator);
  return res.json({
    ok: true,
    count: addresses.length,
    addresses
  });
});

router.post("/api/address/upsert", (req, res) => {
  const actor = resolveActor(req);
  const result = upsertUserAddress(actor.operator, req.body || {});
  if (!result.ok) {
    return res.status(400).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

router.post("/api/address/default", (req, res) => {
  const actor = resolveActor(req);
  const result = setDefaultUserAddress(actor.operator, req.body?.addressId || req.body?.id);
  if (!result.ok) {
    return res.status(404).json({
      code: result.code,
      message: result.message
    });
  }
  return res.json(result);
});

router.post("/api/address/delete", (req, res) => {
  const actor = resolveActor(req);
  return res.json(deleteUserAddress(actor.operator, req.body?.addressId || req.body?.id));
});

export default router;
