import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createGoal,
  deleteGoal,
  listGoals,
  reorderGoals,
  updateGoal
} from "../services/goals.js";
import {
  createGoalSchema,
  goalIdParamSchema,
  reorderGoalsSchema,
  updateGoalSchema
} from "../validators/goals.js";

export const goalsRouter = Router();

// 整个 goals 都需要登录，直接在路由级挂一次 requireAuth，省得每个接口重复写。
goalsRouter.use(requireAuth);

// 小工具：从 req 取当前用户 id，理论上 requireAuth 后一定有。
function currentUserId(req: { userId?: string }): string {
  if (!req.userId) {
    throw unauthorized();
  }
  return req.userId;
}

// GET /api/goals 我的目标列表
goalsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const goals = await listGoals(currentUserId(req));
    res.json({ goals });
  })
);

// POST /api/goals 新增
goalsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = createGoalSchema.parse(req.body);
    const goal = await createGoal(currentUserId(req), input);
    res.status(201).json({ goal });
  })
);

// PUT /api/goals/reorder 排序
// 常考/重要：/reorder 必须注册在 /:goalId 之前，
// 否则 "reorder" 会被当成 :goalId 匹配，永远进不到这里。
goalsRouter.put(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { orderedIds } = reorderGoalsSchema.parse(req.body);
    const goals = await reorderGoals(currentUserId(req), orderedIds);
    res.json({ goals });
  })
);

// PUT /api/goals/:goalId 更新
goalsRouter.put(
  "/:goalId",
  asyncHandler(async (req, res) => {
    const { goalId } = goalIdParamSchema.parse(req.params);
    const input = updateGoalSchema.parse(req.body);
    const goal = await updateGoal(currentUserId(req), goalId, input);
    res.json({ goal });
  })
);

// DELETE /api/goals/:goalId 删除
goalsRouter.delete(
  "/:goalId",
  asyncHandler(async (req, res) => {
    const { goalId } = goalIdParamSchema.parse(req.params);
    await deleteGoal(currentUserId(req), goalId);
    res.json({ ok: true });
  })
);
