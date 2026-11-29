import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import { getUserById } from "../services/auth.js";
import { updateProfile } from "../services/profile.js";
import { getMyDashboard } from "../services/visits.js";
import { updateProfileSchema } from "../validators/profile.js";

// me 路由用来返回“当前登录用户”的信息，前端刷新页面后靠它恢复登录态。
export const meRouter = Router();

// GET /api/me 获取我的信息（需要登录）
// requireAuth 先跑：没登录直接 401，登录了才进入下面的 handler。
meRouter.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    // req.userId 由 requireAuth 挂上。理论上到这里一定有，做个防御性判断更稳。
    const userId = req.userId;
    if (!userId) {
      throw unauthorized();
    }
    const user = await getUserById(userId);
    if (!user) {
      // token 合法但用户已被删除（如注销账号），也当作登录态失效。
      throw unauthorized();
    }
    res.json({ user });
  })
);

// PUT /api/me/profile 更新个人信息卡（需要登录）
meRouter.put(
  "/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      throw unauthorized();
    }
    // 校验请求体，不合法会 throw ZodError -> 统一错误中间件转 400。
    const input = updateProfileSchema.parse(req.body);
    const user = await updateProfile(userId, input);
    res.json({ user });
  })
);

// GET /api/me/dashboard 我的运营看板（总访问量 / 总点赞 / 粗略 UV）（M10）
meRouter.get(
  "/dashboard",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      throw unauthorized();
    }
    const dashboard = await getMyDashboard(userId);
    res.json(dashboard);
  })
);
