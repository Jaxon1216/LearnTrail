import { z } from "zod";

// 宏观目标的校验规则。

// 新增/更新目标：只有一个 title。
export const createGoalSchema = z.object({
  title: z.string().trim().min(1, "目标不能为空").max(30, "目标最多 30 个字符")
});

export const updateGoalSchema = createGoalSchema;

// 排序：前端把“当前用户全部目标”按新顺序的 id 数组传回。
// 后端按数组下标重写 orderIndex，天然避免顺序空洞或重复。
export const reorderGoalsSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1, "排序列表不能为空")
});

// 路径参数校验：goalId 必须是合法 cuid。
export const goalIdParamSchema = z.object({
  goalId: z.string().cuid("目标 id 不合法")
});

export type CreateGoalInput = z.infer<typeof createGoalSchema>;
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;
export type ReorderGoalsInput = z.infer<typeof reorderGoalsSchema>;
