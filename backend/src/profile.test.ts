import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();
const email = "m3-profile@example.com";
const password = "secret123";

async function cleanup() {
  await prisma.user.deleteMany({ where: { email } });
}

let cookie: string[];

beforeAll(async () => {
  await cleanup();
  const res = await request(app)
    .post("/api/auth/register")
    .send({ email, password, name: "资料用户" });
  cookie = res.headers["set-cookie"] as unknown as string[];
});
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("M3 个人信息卡", () => {
  it("更新成功且返回体不含 password", async () => {
    const res = await request(app)
      .put("/api/me/profile")
      .set("Cookie", cookie)
      .send({
        name: "新昵称",
        education: "本科",
        bio: "前端转全栈",
        contactType: "github",
        contactValue: "github.com/demo"
      });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe("新昵称");
    expect(res.body.user.contactType).toBe("github");
    expect(res.body.user.password).toBeUndefined();
  });

  it("非法 contactType 返回 400", async () => {
    const res = await request(app)
      .put("/api/me/profile")
      .set("Cookie", cookie)
      .send({ name: "x", contactType: "weibo", contactValue: "abc" });
    expect(res.status).toBe(400);
  });

  it("联系方式只填类型不填值返回 400", async () => {
    const res = await request(app)
      .put("/api/me/profile")
      .set("Cookie", cookie)
      .send({ name: "x", contactType: "wx" });
    expect(res.status).toBe(400);
  });

  it("未登录返回 401", async () => {
    const res = await request(app)
      .put("/api/me/profile")
      .send({ name: "x" });
    expect(res.status).toBe(401);
  });
});
