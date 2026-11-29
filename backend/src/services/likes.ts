import { Prisma } from "@prisma/client";
import { badRequest, conflict } from "../lib/httpError.js";
import { assertRouteExists } from "../lib/ownership.js";
import { prisma } from "../lib/prisma.js";
import { bumpHotScore } from "./hotRank.js";

// 点赞 service（改造版）。产品调整后：所有路线都能被别人点赞；有点赞就进全局排行榜。
// “参考路线”（收藏别人路线）功能已移除。
//
// 学习点：反向归属校验。M2–M4 的规则都是“只能改自己的”（assertRouteOwner）；
// 点赞恰恰相反——只能给“别人的”路线点赞。所以这里校验“是不是我的、若是则拒绝”。

// 点赞：不能给自己点赞；靠唯一约束防重复；DB 冗余计数与 Redis 热门榜双写。
export async function likeRoute(userId: string, routeId: string) {
  const route = await assertRouteExists(routeId);

  // 反向归属校验：给自己的路线点赞没意义，直接拒绝。
  if (route.userId === userId) {
    throw badRequest("不能给自己的路线点赞", "cannot_like_own");
  }

  try {
    // $transaction：建点赞记录 + 路线冗余计数 +1，要么全成功要么全回滚。
    await prisma.$transaction([
      prisma.like.create({ data: { userId, routeId } }),
      prisma.route.update({
        where: { id: routeId },
        data: { likeCount: { increment: 1 } }
      })
    ]);
  } catch (err) {
    // 靠 schema 的 @@unique([userId, routeId])：重复点赞触发唯一约束冲突（Prisma P2002）。
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw conflict("已经点过赞了", "already_liked");
    }
    throw err;
  }

  // 双写：DB 计数改完，再把 Redis 全局热门榜该路线的热度 +1。
  // 放事务外：Redis 不在 Postgres 事务范围内；即便失败，定时 recomputeHot 会兜底修正。
  await bumpHotScore(routeId, 1);

  return { liked: true };
}

// 取消点赞：幂等（没点过也不报错）；只有真的删掉了才做计数与热度 -1。
export async function unlikeRoute(userId: string, routeId: string) {
  await assertRouteExists(routeId);

  // deleteMany 删 0 条也不抛错，天然幂等。用返回的 count 判断“是否真的删掉了”。
  const deleted = await prisma.like.deleteMany({ where: { userId, routeId } });

  if (deleted.count > 0) {
    await prisma.route.update({
      where: { id: routeId },
      data: { likeCount: { decrement: 1 } }
    });
    await bumpHotScore(routeId, -1);
  }

  return { liked: false };
}
