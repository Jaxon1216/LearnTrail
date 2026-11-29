import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// M5 点赞 + 参考路线测试。A 建路线，B 来点赞/参考，验证反向归属校验与计数。

const app = createApp();
const emailA = "m5-a@example.com";
const emailB = "m5-b@example.com";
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
  cookieA = await registerAndCookie(emailA, "点赞A");
  cookieB = await registerAndCookie(emailB, "点赞B");

  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "被点赞的路线", category: "backend" });
  routeId = route.body.route.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M5 点赞 + 参考路线", () => {
  it("B 点赞 A 的路线，likeCount +1", async () => {
    const res = await request(app)
      .post(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieB);
    expect(res.status).toBe(200);
    expect(res.body.liked).toBe(true);

    const list = await request(app).get("/api/routes").set("Cookie", cookieA);
    const r = list.body.routes.find((x: { id: string }) => x.id === routeId);
    expect(r.likeCount).toBe(1);
  });

  it("重复点赞返回 409", async () => {
    const res = await request(app)
      .post(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieB);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("already_liked");
  });

  it("给自己的路线点赞返回 400", async () => {
    const res = await request(app)
      .post(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieA);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("cannot_like_own");
  });

  it("取消点赞后 likeCount 归 0，且幂等", async () => {
    const res = await request(app)
      .delete(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieB);
    expect(res.status).toBe(200);

    // 再取消一次也不报错（幂等）。
    const again = await request(app)
      .delete(`/api/routes/${routeId}/like`)
      .set("Cookie", cookieB);
    expect(again.status).toBe(200);

    const list = await request(app).get("/api/routes").set("Cookie", cookieA);
    const r = list.body.routes.find((x: { id: string }) => x.id === routeId);
    expect(r.likeCount).toBe(0);
  });

  it("看他人空间时路线带 likedByMe", async () => {
    // B 先点赞
    await request(app).post(`/api/routes/${routeId}/like`).set("Cookie", cookieB);

    // 取 A 的 userId
    const meA = await request(app).get("/api/me").set("Cookie", cookieA);
    const space = await request(app)
      .get(`/api/users/${meA.body.user.id}`)
      .set("Cookie", cookieB);
    expect(space.status).toBe(200);
    const r = space.body.routes.find((x: { id: string }) => x.id === routeId);
    expect(r.likedByMe).toBe(true);
  });
});
