import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { requireAuth } from "../middleware/auth.js";
import { getHotRoutes } from "../services/hotRank.js";

// 全局热门排行榜路由（改造版）。只读：GET /api/hot，按点赞数降序返回 TopN。
export const hotRouter = Router();

hotRouter.use(requireAuth);

// GET /api/hot 全局热门 TopN 路线
hotRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const routes = await getHotRoutes();
    res.json({ routes });
  })
);
