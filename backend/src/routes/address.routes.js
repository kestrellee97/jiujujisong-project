// V2 重构 M2 Round C + M4.4：实迁 address 域路由（6 条 / 共 6 条）
// M2 Round C 实迁了 5 条；M4.4 补上 /api/address/check（M2 时依赖 buildDispatchDecision
// 暂留 server.js，M4.1 抽 services/warehouse/warehouse.service.js 后解除阻塞）

import { Router } from "express";
import { reverseGeocode } from "../utils/geocoder.js";
import { parseLatLng } from "../utils/lbs.js";
import {
  deleteUserAddress,
  listUserAddresses,
  setDefaultUserAddress,
  upsertUserAddress
} from "../services/address/address.service.js";
import { resolveActor } from "../middlewares/auth.js";
import { buildDispatchDecision } from "../services/warehouse/warehouse.service.js";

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


router.post("/api/address/check", async (req, res) => {
  const position = parseLatLng(req.body);
  if (!position) {
    return res.status(400).json({ code: "INVALID_LBS", message: "lat/lng 参数无效" });
  }

  const decision = await buildDispatchDecision(position.lat, position.lng);
  return res.json(decision);
});

export default router;
