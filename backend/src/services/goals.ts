import { badRequest, conflict } from "../lib/httpError.js";
import { assertGoalOwner } from "../lib/ownership.js";
import { prisma } from "../lib/prisma.js";
import type { CreateGoalInput, UpdateGoalInput } from "../validators/goals.js";

// 宏观目标 service。这是本里程碑第一个“完整套路”的模块：
// 归属校验 + 业务约束（每人最多 5 个）+ 排序，routes/nodes 会复用同样的模式。

// 业务约束：每人最多 5 个宏观目标。常量提到顶部，语义清晰。
const MAX_GOALS = 5;

// 列出我的目标，按自定义顺序（orderIndex）升序。
export async function listGoals(userId: string) {
  return prisma.macroGoal.findMany({
    where: { userId },
    orderBy: { orderIndex: "asc" }
  });
}

// 新增目标：先校验数量上限，再放到当前列表末尾。
export async function createGoal(userId: string, input: CreateGoalInput) {
  // 常考/重要：数量约束在“写入口”校验。
  const count = await prisma.macroGoal.count({ where: { userId } });
  if (count >= MAX_GOALS) {
    throw conflict(`宏观目标最多 ${MAX_GOALS} 个`, "goal_limit_exceeded");
  }

  // 取当前最大 orderIndex，新目标排在最后（+1）。列表空时从 0 开始。
  const last = await prisma.macroGoal.findFirst({
    where: { userId },
    orderBy: { orderIndex: "desc" }
  });
  const nextOrderIndex = last ? last.orderIndex + 1 : 0;

  return prisma.macroGoal.create({
    data: { userId, title: input.title, orderIndex: nextOrderIndex }
  });
}

// 更新目标：先归属校验，再改。
export async function updateGoal(
  userId: string,
  goalId: string,
  input: UpdateGoalInput
) {
  await assertGoalOwner(userId, goalId);
  return prisma.macroGoal.update({
    where: { id: goalId },
    data: { title: input.title }
  });
}

// 删除目标：先归属校验，再删。
export async function deleteGoal(userId: string, goalId: string) {
  await assertGoalOwner(userId, goalId);
  await prisma.macroGoal.delete({ where: { id: goalId } });
}

// 排序：把 orderedIds 按下标重写成 orderIndex。
export async function reorderGoals(userId: string, orderedIds: string[]) {
  // 取出该用户当前全部目标 id，用来做一致性校验。
  const goals = await prisma.macroGoal.findMany({
    where: { userId },
    select: { id: true }
  });
  const ownedIds = new Set(goals.map((g) => g.id));
  const incoming = new Set(orderedIds);

  // 常考/重要：一致性校验同时挡住三种非法情况——
  // 漏传、多传、以及传入了不属于自己的 id（顺带完成了归属校验）。
  const sameSize = ownedIds.size === incoming.size && orderedIds.length === incoming.size;
  const allOwned = orderedIds.every((id) => ownedIds.has(id));
  if (!sameSize || !allOwned) {
    throw badRequest("排序列表与现有目标不一致", "reorder_mismatch");
  }

  // 用事务批量更新：要么全成功要么全回滚，避免中途失败导致顺序错乱。
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.macroGoal.update({ where: { id }, data: { orderIndex: index } })
    )
  );

  return listGoals(userId);
}
