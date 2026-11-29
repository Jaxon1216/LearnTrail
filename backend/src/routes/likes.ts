import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import { likeRoute, unlikeRoute } from "../services/likes.js";
import { routeIdParamSchema } from "../validators/likes.js";

// 点赞路由（改造版）。挂在 /api 下：POST/DELETE /api/routes/:id/like。
// “参考路线”功能已移除。
export const likesRouter = Router();

// 注意：本 router 挂在 /api 前缀，会前缀匹配所有 /api/* 请求。
// 因此不能用 likesRouter.use(requireAuth) 做全局守卫（会误拦 /api/pv 等），改为每路由单独挂。

function currentUserId(req: { userId?: string }): string {
  if (!req.userId) {
    throw unauthorized();
  }
  return req.userId;
}

// POST /api/routes/:id/like 点赞
likesRouter.post(
  "/routes/:id/like",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const result = await likeRoute(currentUserId(req), id);
    res.json(result);
  })
);

// DELETE /api/routes/:id/like 取消点赞
likesRouter.delete(
  "/routes/:id/like",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const result = await unlikeRoute(currentUserId(req), id);
    res.json(result);
  })
);
