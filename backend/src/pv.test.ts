import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { getMyDashboard, persistVisit } from "./services/visits.js";

// M8/M10 测试。PV 队列端到端需要 worker，这里改为：
//   - 测 POST /api/pv 入队返回 ok（不校验落库，落库是 worker 的活）；
//   - 直接测 persistVisit 落库逻辑（含 route viewCount +1）；
//   - 测 getMyDashboard 聚合。

const app = createApp();
const emailA = "m8-a@example.com";
const password = "secret123";

async function registerAndCookie(email: string, name: string): Promise<string[]> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ email, password, name });
  return res.headers["set-cookie"] as unknown as string[];
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { in: [emailA] } } });
}

let cookieA: string[];
let userAId: string;
let routeId: string;

beforeAll(async () => {
  await cleanup();
  cookieA = await registerAndCookie(emailA, "监控A");
  const me = await request(app).get("/api/me").set("Cookie", cookieA);
  userAId = me.body.user.id;
  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "被访问的路线", category: "backend" });
  routeId = route.body.route.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M8 PV 埋点 + M10 看板", () => {
  it("POST /api/pv 匿名可打，返回 ok", async () => {
    const res = await request(app)
      .post("/api/pv")
      .send({ targetType: "route", targetId: routeId });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("persistVisit 落库并把 route.viewCount +1", async () => {
    const before = await prisma.route.findUnique({ where: { id: routeId } });
    await persistVisit({
      targetType: "route",
      targetId: routeId,
      visitorId: "visitor-1",
      ip: "127.0.0.1"
    });
    const after = await prisma.route.findUnique({ where: { id: routeId } });
    expect(after!.viewCount).toBe(before!.viewCount + 1);

    const visit = await prisma.visit.findFirst({
      where: { targetType: "route", targetId: routeId, visitorId: "visitor-1" }
    });
    expect(visit).toBeTruthy();
  });

  it("getMyDashboard 聚合总访问量与 UV", async () => {
    // 再造两个不同访客的访问，UV 应体现去重。
    await persistVisit({ targetType: "route", targetId: routeId, visitorId: "visitor-2" });
    await persistVisit({ targetType: "route", targetId: routeId, visitorId: "visitor-2" });

    const dash = await getMyDashboard(userAId);
    expect(dash.routeCount).toBe(1);
    expect(dash.totalViews).toBeGreaterThanOrEqual(1);
    // visitor-1、visitor-2 两个不同访客 -> UV >= 2
    expect(dash.uv).toBeGreaterThanOrEqual(2);
  });
});
