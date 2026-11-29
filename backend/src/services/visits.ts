import { VisitTargetType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { enqueuePv, type PvJobData } from "../queues/pvQueue.js";

// 访问统计 service（M8 落库 + M10 看板）。
// 注意分工：
//   recordVisit  —— 只入队（供路由调用，不阻塞请求）。
//   persistVisit —— 真正写库（供 worker 消费时调用；测试也直接测它，不用起 worker）。

// 入队一次 PV。路由拿到请求后调它，立刻返回，不等落库。
export async function recordVisit(data: PvJobData): Promise<void> {
  await enqueuePv(data);
}

// 真正落库：写一条 Visit；若是路线访问，顺带把 Route.viewCount +1。
// 抽成独立函数是为了“可测试性”——测试直接调它验证落库逻辑，无需依赖 worker/队列端到端。
export async function persistVisit(data: PvJobData): Promise<void> {
  await prisma.visit.create({
    data: {
      targetType: data.targetType,
      targetId: data.targetId ?? null,
      visitorId: data.visitorId ?? null,
      ip: data.ip ?? null
    }
  });

  // 路线访问：更新冗余计数 viewCount，供列表/详情直接读，不用每次 count。
  if (data.targetType === VisitTargetType.route && data.targetId) {
    // 用 updateMany 而非 update：路线可能在打点后被删除，updateMany 匹配 0 条不会抛错，
    // 天然容错“目标已不存在”，避免 worker 为一条无效 PV 反复重试。
    await prisma.route.updateMany({
      where: { id: data.targetId },
      data: { viewCount: { increment: 1 } }
    });
  }
}

// M10：我的看板数据——我所有路线的总访问量、总点赞数、路线数，以及粗略 UV。
export async function getMyDashboard(userId: string) {
  // 我的所有路线（只取聚合需要的字段）。
  const routes = await prisma.route.findMany({
    where: { userId },
    select: { id: true, viewCount: true, likeCount: true }
  });

  const routeIds = routes.map((r) => r.id);
  const totalViews = routes.reduce((s, r) => s + r.viewCount, 0);
  const totalLikes = routes.reduce((s, r) => s + r.likeCount, 0);

  // 粗略 UV：我的路线被多少个“不同访客”看过。
  // 用 groupBy(visitorId) 去重计数——distinct 的经典实现；匿名访客 visitorId 为 null 会被算作一组，
  // 属于粗略统计可接受（PRD 明确 UV 是粗略增强）。
  let uv = 0;
  if (routeIds.length > 0) {
    const grouped = await prisma.visit.groupBy({
      by: ["visitorId"],
      where: {
        targetType: VisitTargetType.route,
        targetId: { in: routeIds }
      }
    });
    uv = grouped.length;
  }

  return {
    routeCount: routes.length,
    totalViews,
    totalLikes,
    uv
  };
}
