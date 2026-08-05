import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// goals 测试：真实读写数据库。用两个测试用户验证归属校验。
const app = createApp();
const emailA = "m3-goals-a@example.com";
const emailB = "m3-goals-b@example.com";
const password = "secret123";

// 注册并返回登录 Cookie，供后续请求携带。
async function registerAndCookie(email: string, name: string): Promise<string[]> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ email, password, name });
  // supertest 里 set-cookie 运行时是 string[]，但类型定义较宽，这里断言收窄。
  return res.headers["set-cookie"] as unknown as string[];
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
}

let cookieA: string[];
let cookieB: string[];

beforeAll(async () => {
  await cleanup();
  cookieA = await registerAndCookie(emailA, "用户A");
  cookieB = await registerAndCookie(emailB, "用户B");
});
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M3 宏观目标", () => {
  it("增查改删全链路", async () => {
    // 新增
    const created = await request(app)
      .post("/api/goals")
      .set("Cookie", cookieA)
      .send({ title: "六级 600" });
    expect(created.status).toBe(201);
    const goalId = created.body.goal.id;

    // 查询
    const listed = await request(app).get("/api/goals").set("Cookie", cookieA);
    expect(listed.status).toBe(200);
    expect(listed.body.goals.some((g: { id: string }) => g.id === goalId)).toBe(true);

    // 更新
    const updated = await request(app)
      .put(`/api/goals/${goalId}`)
      .set("Cookie", cookieA)
      .send({ title: "六级 620" });
    expect(updated.status).toBe(200);
    expect(updated.body.goal.title).toBe("六级 620");

    // 删除
    const deleted = await request(app)
      .delete(`/api/goals/${goalId}`)
      .set("Cookie", cookieA);
    expect(deleted.status).toBe(200);
  });

  it("第 6 个目标返回 409 goal_limit_exceeded", async () => {
    // 先清掉 A 的目标，保证从 0 开始。
    const list = await request(app).get("/api/goals").set("Cookie", cookieA);
    for (const g of list.body.goals) {
      await request(app).delete(`/api/goals/${g.id}`).set("Cookie", cookieA);
    }
    // 建满 5 个
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post("/api/goals")
        .set("Cookie", cookieA)
        .send({ title: `目标${i}` });
    }
    // 第 6 个应被拒
    const sixth = await request(app)
      .post("/api/goals")
      .set("Cookie", cookieA)
      .send({ title: "第六个" });
    expect(sixth.status).toBe(409);
    expect(sixth.body.code).toBe("goal_limit_exceeded");
  });

  it("reorder 后顺序正确", async () => {
    const list = await request(app).get("/api/goals").set("Cookie", cookieA);
    const ids = list.body.goals.map((g: { id: string }) => g.id);
    const reversed = [...ids].reverse();

    const res = await request(app)
      .put("/api/goals/reorder")
      .set("Cookie", cookieA)
      .send({ orderedIds: reversed });
    expect(res.status).toBe(200);
    const newIds = res.body.goals.map((g: { id: string }) => g.id);
    expect(newIds).toEqual(reversed);
  });

  it("reorder 传入非本人 id 返回 400 reorder_mismatch", async () => {
    const res = await request(app)
      .put("/api/goals/reorder")
      .set("Cookie", cookieA)
      .send({ orderedIds: ["clzzzzzzzzzzzzzzzzzzzzzzz"] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("reorder_mismatch");
  });

  it("改别人的目标返回 403", async () => {
    // 用 B 建一个目标
    const created = await request(app)
      .post("/api/goals")
      .set("Cookie", cookieB)
      .send({ title: "B的目标" });
    const bGoalId = created.body.goal.id;

    // A 尝试改 B 的目标
    const res = await request(app)
      .put(`/api/goals/${bGoalId}`)
      .set("Cookie", cookieA)
      .send({ title: "被A篡改" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("goal_forbidden");
  });

  it("未登录返回 401", async () => {
    const res = await request(app).get("/api/goals");
    expect(res.status).toBe(401);
  });
});
