import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// M6 评论测试。A 建路线，A/B 互相评论、回复，验证一级回复限制与删除归属。

const app = createApp();
const emailA = "m6-a@example.com";
const emailB = "m6-b@example.com";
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
  cookieA = await registerAndCookie(emailA, "评论A");
  cookieB = await registerAndCookie(emailB, "评论B");
  const route = await request(app)
    .post("/api/routes")
    .set("Cookie", cookieA)
    .send({ name: "评论区路线", category: "backend" });
  routeId = route.body.route.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M6 评论系统", () => {
  it("发评论 + 一级回复，组装成两层树", async () => {
    const top = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "这条路线不错" });
    expect(top.status).toBe(201);
    const topId = top.body.comment.id;

    const reply = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieA)
      .send({ content: "谢谢！", parentId: topId });
    expect(reply.status).toBe(201);

    const list = await request(app)
      .get(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieA);
    expect(list.status).toBe(200);
    const topNode = list.body.comments.find(
      (c: { id: string }) => c.id === topId
    );
    expect(topNode).toBeTruthy();
    expect(topNode.replies.length).toBe(1);
    expect(topNode.replies[0].content).toBe("谢谢！");
    // A 是回复作者，isMine 应为 true
    expect(topNode.replies[0].isMine).toBe(true);
  });

  it("回复的回复被拒（只支持一级）", async () => {
    const top = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "顶层2" });
    const reply = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieA)
      .send({ content: "一级回复", parentId: top.body.comment.id });

    const deep = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "二级回复", parentId: reply.body.comment.id });
    expect(deep.status).toBe(400);
    expect(deep.body.code).toBe("reply_too_deep");
  });

  it("删别人的评论 403，删自己的成功", async () => {
    const c = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "B的评论" });
    const cid = c.body.comment.id;

    const forbidden = await request(app)
      .delete(`/api/routes/${routeId}/comments/${cid}`)
      .set("Cookie", cookieA);
    expect(forbidden.status).toBe(403);

    const ok = await request(app)
      .delete(`/api/routes/${routeId}/comments/${cid}`)
      .set("Cookie", cookieB);
    expect(ok.status).toBe(200);
  });

  it("删顶层评论级联删掉它的回复", async () => {
    const top = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "将被删除的顶层" });
    const topId = top.body.comment.id;
    const reply = await request(app)
      .post(`/api/routes/${routeId}/comments`)
      .set("Cookie", cookieB)
      .send({ content: "跟着被删的回复", parentId: topId });
    const replyId = reply.body.comment.id;

    await request(app)
      .delete(`/api/routes/${routeId}/comments/${topId}`)
      .set("Cookie", cookieB);

    // 回复应随父评论一起被级联删除。
    const stillThere = await prisma.comment.findUnique({
      where: { id: replyId }
    });
    expect(stillThere).toBeNull();
  });
});
