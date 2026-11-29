
import { badRequest } from "../lib/httpError.js";
import {
  assertNodeInRoute,
  assertRouteExists,
  assertRouteOwner
} from "../lib/ownership.js";
import { prisma } from "../lib/prisma.js";
import type {
  CreateNodeInput,
  CreateRouteInput,
  UpdateNodeInput,
  UpdateRouteInput
} from "../validators/routes.js";

// 路线 + 节点 service，M3 最核心的一块。复用 goals 的模式：
// 归属校验（assertRouteOwner）+ 排序（orderedIds + 事务）+ 完成率计算。

// ========== 完成率 ==========

// 纯函数：按完成节点数算完成率，精确两位小数。
// total=0 特判返回 0，避免除零。返回 number（不是字符串）。
export function computeCompletionRate(total: number, completed: number): number {
  if (total === 0) return 0;
  return Math.round((completed / total) * 10000) / 100;
}

// ========== 路线 CRUD ==========

// 我的路线列表，每条带完成率。
export async function listRoutes(userId: string) {
  const routes = await prisma.route.findMany({
    where: { userId },
    orderBy: { orderIndex: "asc" }
  });

  if (routes.length === 0) return [];

  // 常考/重要：避免 N+1——不对每条路线单独查节点，
  // 用一次 groupBy 聚合出“每条路线、按 completed 分组的节点数”。
  // schema 里的 @@index([routeId, completed]) 正好支撑这个查询。
  const routeIds = routes.map((r) => r.id);
  const grouped = await prisma.routeNode.groupBy({
    by: ["routeId", "completed"],
    where: { routeId: { in: routeIds } },
    _count: { _all: true }
  });

  // 在内存里把聚合结果汇总成每条路线的 total / completed。
  const stat = new Map<string, { total: number; completed: number }>();
  for (const g of grouped) {
    const cur = stat.get(g.routeId) ?? { total: 0, completed: 0 };
    cur.total += g._count._all;
    if (g.completed) cur.completed += g._count._all;
    stat.set(g.routeId, cur);
  }

  return routes.map((r) => {
    const s = stat.get(r.id) ?? { total: 0, completed: 0 };
    return {
      ...r,
      totalNodes: s.total,
      completedNodes: s.completed,
      completionRate: computeCompletionRate(s.total, s.completed)
    };
  });
}

// 路线详情：含节点列表（按 orderIndex 排序）+ 完成率。
// 读接口“人人可看”，只校验路线存在，不校验归属（为 M4 他人空间留口子）。
export async function getRouteDetail(routeId: string) {
  await assertRouteExists(routeId);
  const route = await prisma.route.findUnique({
    where: { id: routeId },
    include: {
      // 节点按顺序返回；每个节点带上挂在它上面的推荐资源（按 orderIndex）。
      nodes: {
        orderBy: { orderIndex: "asc" },
        include: { resources: { orderBy: { orderIndex: "asc" } } }
      }
    }
  });
  // assertRouteExists 已保证存在，这里 route 一定不为 null，做个类型收窄。
  if (!route) throw badRequest();

  const total = route.nodes.length;
  const completed = route.nodes.filter((n) => n.completed).length;
  return {
    ...route,
    totalNodes: total,
    completedNodes: completed,
    completionRate: computeCompletionRate(total, completed)
  };
}

export async function createRoute(userId: string, input: CreateRouteInput) {
  const last = await prisma.route.findFirst({
    where: { userId },
    orderBy: { orderIndex: "desc" }
  });
  const nextOrderIndex = last ? last.orderIndex + 1 : 0;

  return prisma.route.create({
    data: {
      userId,
      name: input.name,
      category: input.category,
      orderIndex: nextOrderIndex
    }
  });
}

export async function updateRoute(
  userId: string,
  routeId: string,
  input: UpdateRouteInput
) {
  await assertRouteOwner(userId, routeId);
  return prisma.route.update({
    where: { id: routeId },
    data: { name: input.name, category: input.category }
  });
}

export async function deleteRoute(userId: string, routeId: string) {
  await assertRouteOwner(userId, routeId);
  // schema 里 RouteNode 对 Route 是 onDelete: Cascade，删路线会级联删掉它的节点。
  await prisma.route.delete({ where: { id: routeId } });
}

export async function reorderRoutes(userId: string, orderedIds: string[]) {
  const routes = await prisma.route.findMany({
    where: { userId },
    select: { id: true }
  });
  const ownedIds = new Set(routes.map((r) => r.id));
  const incoming = new Set(orderedIds);

  const sameSize =
    ownedIds.size === incoming.size && orderedIds.length === incoming.size;
  const allOwned = orderedIds.every((id) => ownedIds.has(id));
  if (!sameSize || !allOwned) {
    throw badRequest("排序列表与现有路线不一致", "reorder_mismatch");
  }

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.route.update({ where: { id }, data: { orderIndex: index } })
    )
  );
  return listRoutes(userId);
}

// ========== 节点 CRUD ==========

// 所有节点写操作都要先校验父路线归属。

export async function createNode(
  userId: string,
  routeId: string,
  input: CreateNodeInput
) {
  await assertRouteOwner(userId, routeId);
  const last = await prisma.routeNode.findFirst({
    where: { routeId },
    orderBy: { orderIndex: "desc" }
  });
  const nextOrderIndex = last ? last.orderIndex + 1 : 0;

  return prisma.routeNode.create({
    data: {
      routeId,
      title: input.title,
      tag: input.tag,
      deadline: input.deadline ?? null,
      orderIndex: nextOrderIndex
    }
  });
}

export async function updateNode(
  userId: string,
  routeId: string,
  nodeId: string,
  input: UpdateNodeInput
) {
  await assertRouteOwner(userId, routeId);
  await assertNodeInRoute(nodeId, routeId);
  return prisma.routeNode.update({
    where: { id: nodeId },
    data: {
      // 只更新前端传了的字段（undefined 会被 Prisma 忽略，不会清空原值）。
      title: input.title,
      tag: input.tag,
      deadline: input.deadline,
      completed: input.completed
    }
  });
}

// 切换/设置完成状态。
export async function setNodeComplete(
  userId: string,
  routeId: string,
  nodeId: string,
  completed: boolean
) {
  await assertRouteOwner(userId, routeId);
  await assertNodeInRoute(nodeId, routeId);
  return prisma.routeNode.update({
    where: { id: nodeId },
    data: { completed }
  });
}

export async function deleteNode(
  userId: string,
  routeId: string,
  nodeId: string
) {
  await assertRouteOwner(userId, routeId);
  await assertNodeInRoute(nodeId, routeId);
  await prisma.routeNode.delete({ where: { id: nodeId } });
}

export async function reorderNodes(
  userId: string,
  routeId: string,
  orderedIds: string[]
) {
  await assertRouteOwner(userId, routeId);
  const nodes = await prisma.routeNode.findMany({
    where: { routeId },
    select: { id: true }
  });
  const ownedIds = new Set(nodes.map((n) => n.id));
  const incoming = new Set(orderedIds);

  const sameSize =
    ownedIds.size === incoming.size && orderedIds.length === incoming.size;
  const allOwned = orderedIds.every((id) => ownedIds.has(id));
  if (!sameSize || !allOwned) {
    throw badRequest("排序列表与现有节点不一致", "reorder_mismatch");
  }

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.routeNode.update({ where: { id }, data: { orderIndex: index } })
    )
  );
  return prisma.routeNode.findMany({
    where: { routeId },
    orderBy: { orderIndex: "asc" }
  });
}
