import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { getUserSpace, listStudyRoom } from "../services/users.js";
import { requireAuth } from "../middleware/auth.js";
import { userIdParamSchema } from "../validators/users.js";

// 自习室路由（M4）：用户列表 + 查看他人空间，全是只读接口。
export const usersRouter = Router();

// 自习室需要登录才能进（未登录看不到别人）。整组挂一次 requireAuth。
usersRouter.use(requireAuth);

// GET /api/users 自习室：所有用户 + 各自总体完成率
usersRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const users = await listStudyRoom();
    res.json({ users });
  })
);

// GET /api/users/:id 查看某个用户的空间（公开资料 + 目标 + 路线）
usersRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = userIdParamSchema.parse(req.params);
    // requireAuth 已注入 req.userId，即“正在围观的人”，传给 service 标记点赞/参考态。
    const viewerId = req.userId;
    if (!viewerId) {
      throw unauthorized();
    }
    const space = await getUserSpace(id, viewerId);
    res.json(space);
  })
);
