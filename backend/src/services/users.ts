import { notFound } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import { listGoals } from "./goals.js";
import { computeCompletionRate, listRoutes } from "./routes.js";

// 自习室 / 他人空间 service（M4）。
// 权限规则延续 M3 的“人人可看，只能改自己的”：这里全是只读接口，任何登录用户都能看别人。
// 隐私处理：对外展示时刻意剔除登录用 email（那是账号凭证，不该公开），
// 只暴露用户自己主动填写的公开信息（姓名、简介、联系方式等）。

// 对外公开的用户资料（不含登录 email、不含 password）。
export interface PublicUser {
  id: string;
  name: string;
  education: string | null;
  bio: string | null;
  contactType: string | null;
  contactValue: string | null;
  createdAt: Date;
}

// 自习室列表项：公开资料 + 总体学习统计（路线数、节点数、总完成率）。
export interface StudyRoomItem extends PublicUser {
  routeCount: number;
  totalNodes: number;
  completedNodes: number;
  completionRate: number;
}

// 自习室列表：所有用户 + 每个人的“总体完成率”（跨所有路线的节点汇总）。
//
// 常考/重要：这里最容易踩 N+1——若对每个用户单独查一次他的节点完成情况，
// 用户越多往返数据库次数越多。改用“固定 3 次查询 + 内存聚合”：
//   1) 查全部用户的公开资料；
//   2) 查全部路线的 id 和归属 userId（用来把节点归到人头上）；
//   3) 用一次 groupBy 聚合“每条路线、按 completed 分组的节点数”。
// 之后全部在内存里拼装，往返次数与用户/路线数量无关。
export async function listStudyRoom(): Promise<StudyRoomItem[]> {
  // 1) 全部用户公开资料。注意 select 没有 email / password。
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      education: true,
      bio: true,
      contactType: true,
      contactValue: true,
      createdAt: true
    },
    orderBy: { createdAt: "asc" }
  });

  if (users.length === 0) return [];

  // 2) 全部路线的 id + 归属 userId。RouteNode 表里没有 userId，
  //    要靠这层 routeId -> userId 的映射，才能把节点完成情况汇总到“人”。
  const routes = await prisma.route.findMany({
    select: { id: true, userId: true }
  });
  const routeOwner = new Map<string, string>(); // routeId -> userId
  const routeCountByUser = new Map<string, number>(); // userId -> 路线数
  for (const r of routes) {
    routeOwner.set(r.id, r.userId);
    routeCountByUser.set(r.userId, (routeCountByUser.get(r.userId) ?? 0) + 1);
  }

  // 3) 一次 groupBy 拿到“每条路线 × completed”的节点数（复用 @@index([routeId, completed])）。
  const grouped =
    routes.length === 0
      ? []
      : await prisma.routeNode.groupBy({
          by: ["routeId", "completed"],
          where: { routeId: { in: routes.map((r) => r.id) } },
          _count: { _all: true }
        });

  // 把节点数按“路线归属的用户”累加到每个人头上。
  const nodeStatByUser = new Map<string, { total: number; completed: number }>();
  for (const g of grouped) {
    const userId = routeOwner.get(g.routeId);
    if (!userId) continue; // 理论不会发生（路线一定有主人），防御性跳过。
    const cur = nodeStatByUser.get(userId) ?? { total: 0, completed: 0 };
    cur.total += g._count._all;
    if (g.completed) cur.completed += g._count._all;
    nodeStatByUser.set(userId, cur);
  }

  // 内存拼装：每个用户合并公开资料 + 统计。没有路线/节点的用户各项记 0。
  return users.map((u) => {
    const stat = nodeStatByUser.get(u.id) ?? { total: 0, completed: 0 };
    return {
      ...u,
      routeCount: routeCountByUser.get(u.id) ?? 0,
      totalNodes: stat.total,
      completedNodes: stat.completed,
      completionRate: computeCompletionRate(stat.total, stat.completed)
    };
  });
}

// 他人空间：某个用户的公开资料 + 宏观目标 + 路线（含各自完成率）。
// 只读，任何登录用户都能看。查不到用户 -> 404。
// 复用 M3 已有的 listGoals / listRoutes，避免重复实现（它们只按 userId 过滤，天然支持看别人）。
// viewerId 是“正在看的人”（当前登录用户），用来标记每条路线“我点过赞没”，供前端渲染点赞按钮选中态。
// 注：推荐资源现在挂在节点上，随路线详情（getRouteDetail）一起返回，这里不再单独聚合。
export async function getUserSpace(userId: string, viewerId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      education: true,
      bio: true,
      contactType: true,
      contactValue: true,
      createdAt: true
    }
  });
  if (!user) {
    throw notFound("用户不存在", "user_not_found");
  }

  // 并发拉目标和路线：两者互不依赖，用 Promise.all 少一个往返等待。
  const [goals, routes] = await Promise.all([
    listGoals(userId),
    listRoutes(userId)
  ]);

  // 标记 viewer 对这些路线的点赞态。
  // 防 N+1：不在循环里逐条查，而是用一次 in 查询把 viewer 的点赞记录一次捞回，再内存标记。
  const routeIds = routes.map((r) => r.id);
  const myLikes =
    routeIds.length === 0
      ? []
      : await prisma.like.findMany({
          where: { userId: viewerId, routeId: { in: routeIds } },
          select: { routeId: true }
        });
  const likedSet = new Set(myLikes.map((l) => l.routeId));

  const routesWithFlags = routes.map((r) => ({
    ...r,
    likedByMe: likedSet.has(r.id)
  }));

  return { user, goals, routes: routesWithFlags };
}
