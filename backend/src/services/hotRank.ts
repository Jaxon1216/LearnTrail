import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { computeCompletionRate } from "./routes.js";

// 全局热门排行榜 service（改造版）。产品调整后不再按分类分桶，改为单一全局榜，按点赞数降序。
//
// 结论：一个全局 ZSET（有序集合），member=routeId，score=点赞数，天然按分数排序，取 TopN 极快。
// 前端类比：就像把一个数组 sort 后 slice(0, N) 取前 N，只不过 Redis 帮你时刻保持有序，
//   插入/更新一个元素是 O(logN)，取 TopN 是 O(logN + N)，不用每次全量重排。
// 后端作用：排行榜是典型“写多读多、要求实时有序”的场景，用 ZSET 比每次 SQL ORDER BY LIMIT 更省库更快。

// 全局榜只有一个 key。
const HOT_KEY = "hot:all";

// 热度增量：点赞 +1、取消 -1。
// 真实作用：M5 点赞/取消时调用，实现“DB 冗余计数 likeCount”与“Redis 排行榜 score”双写。
export async function bumpHotScore(routeId: string, delta: number): Promise<void> {
  // zincrby(key, 增量, member)。ioredis 参数顺序是 (key, increment, member)。
  await redis.zincrby(HOT_KEY, delta, routeId);
}

// 取全局热门榜 TopN。
export async function getHotRoutes(limit = 20) {
  // ZREVRANGE 从高分到低分取区间；WITHSCORES 连同分数一起返回。
  // 返回是扁平数组：[member1, score1, member2, score2, ...]，下面两两拆开。
  const flat = await redis.zrevrange(HOT_KEY, 0, limit - 1, "WITHSCORES");
  if (flat.length === 0) return [];

  const ranked: { routeId: string; score: number }[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    ranked.push({ routeId: flat[i], score: Number(flat[i + 1]) });
  }

  // 回 DB 一次性把这些路线详情查出来（防 N+1：一次 in 查询）。
  const routeIds = ranked.map((r) => r.routeId);
  const routes = await prisma.route.findMany({
    where: { id: { in: routeIds } },
    include: {
      user: { select: { id: true, name: true } },
      nodes: { select: { completed: true } }
    }
  });
  const byId = new Map(routes.map((r) => [r.id, r]));

  // 按 ZSET 名次顺序重排（DB in 查询不保证顺序），补完成率、作者。
  return ranked
    .map(({ routeId, score }, index) => {
      const r = byId.get(routeId);
      // 极端情况：Redis 里有、DB 已删。跳过，避免脏数据。
      if (!r) return null;
      const total = r.nodes.length;
      const completed = r.nodes.filter((n) => n.completed).length;
      return {
        rank: index + 1,
        id: r.id,
        name: r.name,
        likeCount: r.likeCount,
        hotScore: score,
        authorId: r.user.id,
        authorName: r.user.name,
        completionRate: computeCompletionRate(total, completed)
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

// 兜底重算：从 DB 真实数据重建全局 ZSET。
// 真实作用：双写可能因进程重启/漏写与 DB 不一致；定时全量重建是缓存系统常见的最终一致保底。
//   热度公式简化为 score = likeCount；PRD 提到可叠加“近期 PV + 时间衰减”，此处留扩展点。
export async function recomputeHot(): Promise<void> {
  // 拉出所有有点赞的路线（likeCount > 0 才有上榜意义）。
  const routes = await prisma.route.findMany({
    where: { likeCount: { gt: 0 } },
    select: { id: true, likeCount: true }
  });

  const pipeline = redis.pipeline(); // pipeline 把多条命令打包一次发出，省往返。
  pipeline.del(HOT_KEY); // 先清空旧榜，避免残留已归零/已删的成员。
  for (const r of routes) {
    pipeline.zadd(HOT_KEY, r.likeCount, r.id);
  }
  await pipeline.exec();
}
