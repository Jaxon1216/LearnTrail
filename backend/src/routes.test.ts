import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();
const emailA = "m3-routes-a@example.com";
const emailB = "m3-routes-b@example.com";
const password = "secret123";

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
  cookieA = await registerAndCookie(emailA, "路线A");
  cookieB = await registerAndCookie(emailB, "路线B");
});
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M3 学习路线与节点", () => {
  it("路线增查改删 + 非法分类 400", async () => {
    const created = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "后端全栈", category: "backend" });
    expect(created.status).toBe(201);
    const routeId = created.body.route.id;

    // 非法分类
    const bad = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "错误分类", category: "not-a-category" });
    expect(bad.status).toBe(400);

    // 更新
    const updated = await request(app)
      .put(`/api/routes/${routeId}`)
      .set("Cookie", cookieA)
      .send({ name: "后端进阶", category: "backend" });
    expect(updated.status).toBe(200);
    expect(updated.body.route.name).toBe("后端进阶");

    // 删除
    const deleted = await request(app)
      .delete(`/api/routes/${routeId}`)
      .set("Cookie", cookieA);
    expect(deleted.status).toBe(200);
  });

  it("节点增改删 + 完成状态切换 + 完成率精度", async () => {
    // 建路线
    const route = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "完成率测试", category: "frontend" });
    const routeId = route.body.route.id;

    // 加 3 个节点
    const nodeIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const n = await request(app)
        .post(`/api/routes/${routeId}/nodes`)
        .set("Cookie", cookieA)
        .send({ title: `节点${i}`, tag: "study" });
      expect(n.status).toBe(201);
      nodeIds.push(n.body.node.id);
    }

    // 完成 1 个 -> 完成率应为 33.33
    const patched = await request(app)
      .patch(`/api/routes/${routeId}/nodes/${nodeIds[0]}/complete`)
      .set("Cookie", cookieA)
      .send({ completed: true });
    expect(patched.status).toBe(200);
    expect(patched.body.node.completed).toBe(true);

    const detail = await request(app)
      .get(`/api/routes/${routeId}`)
      .set("Cookie", cookieA);
    expect(detail.status).toBe(200);
    expect(detail.body.route.totalNodes).toBe(3);
    expect(detail.body.route.completedNodes).toBe(1);
    expect(detail.body.route.completionRate).toBe(33.33);

    // 更新节点标题
    const upd = await request(app)
      .put(`/api/routes/${routeId}/nodes/${nodeIds[1]}`)
      .set("Cookie", cookieA)
      .send({ title: "改过的节点" });
    expect(upd.status).toBe(200);
    expect(upd.body.node.title).toBe("改过的节点");

    // 删节点
    const del = await request(app)
      .delete(`/api/routes/${routeId}/nodes/${nodeIds[2]}`)
      .set("Cookie", cookieA);
    expect(del.status).toBe(200);
  });

  it("列表接口返回每条路线的完成率", async () => {
    const list = await request(app).get("/api/routes").set("Cookie", cookieA);
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body.routes)).toBe(true);
    // 每条都应带 completionRate 字段
    for (const r of list.body.routes) {
      expect(typeof r.completionRate).toBe("number");
    }
  });

  it("节点 reorder 后顺序正确", async () => {
    const route = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "排序测试", category: "other" });
    const routeId = route.body.route.id;

    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const n = await request(app)
        .post(`/api/routes/${routeId}/nodes`)
        .set("Cookie", cookieA)
        .send({ title: `n${i}`, tag: "project" });
      ids.push(n.body.node.id);
    }
    const reversed = [...ids].reverse();
    const res = await request(app)
      .put(`/api/routes/${routeId}/nodes/reorder`)
      .set("Cookie", cookieA)
      .send({ orderedIds: reversed });
    expect(res.status).toBe(200);
    expect(res.body.nodes.map((n: { id: string }) => n.id)).toEqual(reversed);
  });

  it("给别人的路线加节点返回 403", async () => {
    const route = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "A的私有路线", category: "backend" });
    const routeId = route.body.route.id;

    const res = await request(app)
      .post(`/api/routes/${routeId}/nodes`)
      .set("Cookie", cookieB)
      .send({ title: "B想插入", tag: "study" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("route_forbidden");
  });

  it("路线详情人人可看（B 能看 A 的路线）", async () => {
    const route = await request(app)
      .post("/api/routes")
      .set("Cookie", cookieA)
      .send({ name: "公开可看", category: "english" });
    const routeId = route.body.route.id;

    const res = await request(app)
      .get(`/api/routes/${routeId}`)
      .set("Cookie", cookieB);
    expect(res.status).toBe(200);
    expect(res.body.route.name).toBe("公开可看");
  });
});
