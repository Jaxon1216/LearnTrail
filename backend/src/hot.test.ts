import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";
import { getHotRoutes, recomputeHot } from "./services/hotRank.js";

// 全局热门榜测试。需要本地 Redis（Docker learntrail-redis）。
// A 建路线，B 点赞 -> 进入全局榜；取消点赞 -> 热度下降。

const app = createApp();
const emailA = "m9-a@example.com";
const emailB = "m9-b@example.com";
const password = "secret123";

async function registerAndCookie(email: string, name: string): Promise<string[]> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ email, password, name });
  return res.headers["set-cookie"] as unknown as string[];
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
}

let cookieA: string[];
let cookieB: string[];
let routeId: string;

beforeAll(async () => {
  await cleanup();
  cookieA = await registerAndCookie(emailA, "热榜A");
  cookieB = await registerAndCookie(emailB, "热榜B");
  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "热门后端路线" });
  routeId = route.body.route.id;
  // 清一下全局榜，避免历史数据干扰断言。
  await redis.del("hot:all");
});

afterAll(async () => {
  await cleanup();
  // 重算一次，把已删测试路线从榜单剔除，保持 Redis 干净。
  await recomputeHot();
  await prisma.$disconnect();
});

describe("全局热门榜", () => {
  it("点赞后路线进入热门榜，取消后热度下降", async () => {
    await request(app).post(`/api/routes/${routeId}/like`).set("Cookie", cookieB);

    let hot = await getHotRoutes();
    const found = hot.find((r) => r.id === routeId);
    expect(found).toBeTruthy();
    expect(found!.hotScore).toBe(1);

    await request(app)
      .delete(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieB);
    hot = await getHotRoutes();
    const after = hot.find((r) => r.id === routeId);
    expect(after ? after.hotScore : 0).toBeLessThanOrEqual(0);
  });

  it("recomputeHot 从 DB 重建榜单", async () => {
    await request(app).post(`/api/routes/${routeId}/like`).set("Cookie", cookieB);
    await redis.del("hot:all");

    let hot = await getHotRoutes();
    expect(hot.find((r) => r.id === routeId)).toBeUndefined();

    await recomputeHot();
    hot = await getHotRoutes();
    const found = hot.find((r) => r.id === routeId);
    expect(found).toBeTruthy();
    expect(found!.hotScore).toBe(1);
  });

  it("GET /api/hot 返回全局热门列表", async () => {
    const res = await request(app).get("/api/hot").set("Cookie", cookieA);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.routes)).toBe(true);
  });
});
