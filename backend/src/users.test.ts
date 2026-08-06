import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// M4 自习室互看的接口测试。沿用 routes.test.ts 的套路：
// 注册两个用户拿各自 Cookie，A 建路线+节点造数据，再验证“互看”和权限边界。

const app = createApp();
const emailA = "m4-users-a@example.com";
const emailB = "m4-users-b@example.com";
const password = "secret123";

async function registerAndCookie(email: string, name: string): Promise<string[]> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ email, password, name });
  // supertest 运行时 set-cookie 是 string[]，类型定义偏宽，这里断言收窄。
  return res.headers["set-cookie"] as unknown as string[];
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
}

let cookieA: string[];
let cookieB: string[];
let userAId: string;

beforeAll(async () => {
  await cleanup();
  cookieA = await registerAndCookie(emailA, "自习室A");
  cookieB = await registerAndCookie(emailB, "自习室B");

  // 取 A 的 userId，后面用来访问 A 的空间。
  const me = await request(app).get("/api/me").set("Cookie", cookieA);
  userAId = me.body.user.id;

  // A 造点数据：一条路线 + 两个节点，完成一个 -> 总体完成率 50。
  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "后端全栈", category: "backend" });
  const routeId = route.body.route.id;
  const n1 = await request(app)
    .post(`/api/routes/${routeId}/nodes`)
    .set("Cookie", cookieA)
    .send({ title: "节点1", tag: "study" });
  await request(app)
    .post(`/api/routes/${routeId}/nodes`)
    .set("Cookie", cookieA)
    .send({ title: "节点2", tag: "study" });
  await request(app)
    .patch(`/api/routes/${routeId}/nodes/${n1.body.node.id}/complete`)
    .set("Cookie", cookieA)
    .send({ completed: true });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M4 自习室互看", () => {
  it("未登录访问自习室返回 401", async () => {
    const res = await request(app).get("/api/users");
    expect(res.status).toBe(401);
  });

  it("自习室列表包含用户且带总体完成率，不暴露 email", async () => {
    const res = await request(app).get("/api/users").set("Cookie", cookieB);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);

    const a = res.body.users.find((u: { id: string }) => u.id === userAId);
    expect(a).toBeTruthy();
    // A 有 2 个节点、完成 1 个 -> 50%
    expect(a.totalNodes).toBe(2);
    expect(a.completedNodes).toBe(1);
    expect(a.completionRate).toBe(50);
    expect(a.routeCount).toBe(1);
    // 隐私：对外列表不应带 email / password
    expect(a.email).toBeUndefined();
    expect(a.password).toBeUndefined();
  });

  it("B 能看 A 的空间（目标 + 路线），但拿不到 email", async () => {
    const res = await request(app)
      .get(`/api/users/${userAId}`)
      .set("Cookie", cookieB);
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe("自习室A");
    expect(res.body.user.email).toBeUndefined();
    expect(Array.isArray(res.body.routes)).toBe(true);
    expect(res.body.routes[0].completionRate).toBe(50);
  });

  it("查看不存在的用户返回 404", async () => {
    // 一个格式合法（cuid 形状）但不存在的 id。
    const res = await request(app)
      .get("/api/users/clzzzzzzzzzzzzzzzzzzzzzzz")
      .set("Cookie", cookieB);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("user_not_found");
  });

  it("非法 id 返回 400", async () => {
    const res = await request(app)
      .get("/api/users/not-a-cuid")
      .set("Cookie", cookieB);
    expect(res.status).toBe(400);
  });
});
