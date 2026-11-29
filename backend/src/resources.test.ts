import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// 推荐资源测试（改造版：资源挂在节点上）。
// 路径：/api/routes/:id/nodes/:nodeId/resources。

const app = createApp();
const emailA = "m7-a@example.com";
const emailB = "m7-b@example.com";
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
let nodeId: string;

beforeAll(async () => {
  await cleanup();
  cookieA = await registerAndCookie(emailA, "资源A");
  cookieB = await registerAndCookie(emailB, "资源B");

  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "带资源的路线" });
  routeId = route.body.route.id;
  const node = await request(app)
    .post(`/api/routes/${routeId}/nodes`)
    .set("Cookie", cookieA)
    .send({ title: "学 React", tag: "study" });
  nodeId = node.body.node.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const base = () => `/api/routes/${routeId}/nodes/${nodeId}/resources`;

describe("推荐资源（挂节点）", () => {
  it("在节点下增查改删", async () => {
    const created = await request(app)
      .post(base())
      .set("Cookie", cookieA)
      .send({ name: "React 官方文档", value: "https://react.dev", type: "link" });
    expect(created.status).toBe(201);
    const id = created.body.resource.id;
    expect(created.body.resource.nodeId).toBe(nodeId);

    // 通过路线详情读回：资源随节点返回
    const detail = await request(app)
      .get(`/api/routes/${routeId}`)
      .set("Cookie", cookieA);
    const node = detail.body.route.nodes.find(
      (n: { id: string }) => n.id === nodeId
    );
    expect(node.resources.some((r: { id: string }) => r.id === id)).toBe(true);

    const upd = await request(app)
      .put(`${base()}/${id}`)
      .set("Cookie", cookieA)
      .send({ name: "React 文档（改）" });
    expect(upd.status).toBe(200);
    expect(upd.body.resource.name).toBe("React 文档（改）");

    const del = await request(app)
      .delete(`${base()}/${id}`)
      .set("Cookie", cookieA);
    expect(del.status).toBe(200);
  });

  it("非法 type 返回 400", async () => {
    const bad = await request(app)
      .post(base())
      .set("Cookie", cookieA)
      .send({ name: "x", value: "y", type: "not-a-type" });
    expect(bad.status).toBe(400);
  });

  it("给别人路线的节点加资源返回 403", async () => {
    const res = await request(app)
      .post(base())
      .set("Cookie", cookieB)
      .send({ name: "B想插入", value: "v", type: "book" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("route_forbidden");
  });

  it("reorder 后顺序正确", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await request(app)
        .post(base())
        .set("Cookie", cookieA)
        .send({ name: `res${i}`, value: `v${i}`, type: "github" });
      ids.push(r.body.resource.id);
    }
    const reversed = [...ids].reverse();
    const res = await request(app)
      .put(`${base()}/reorder`)
      .set("Cookie", cookieA)
      .send({ orderedIds: reversed });
    expect(res.status).toBe(200);
    const returnedIds = res.body.resources
      .map((r: { id: string }) => r.id)
      .filter((id: string) => ids.includes(id));
    expect(returnedIds).toEqual(reversed);
  });
});
