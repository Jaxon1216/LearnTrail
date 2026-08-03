import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

// 这组测试真实读写数据库（需要 docker compose 起了 PostgreSQL）。
// 用固定测试邮箱，跑之前和跑之后都清理，保证可重复执行。
const app = createApp();
const testEmail = "m2-auth-test@example.com";
const testPassword = "secret123";

async function cleanup() {
  // deleteMany 不存在也不报错，适合做幂等清理。
  await prisma.user.deleteMany({ where: { email: testEmail } });
}

beforeAll(cleanup);
afterAll(async () => {
  await cleanup();
  // 测试结束断开连接，否则 vitest 进程可能挂着不退出。
  await prisma.$disconnect();
});

describe("M2 用户系统", () => {
  it("注册成功后返回用户信息并种下登录 Cookie", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: testEmail, password: testPassword, name: "测试用户" });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: testEmail, name: "测试用户" });
    // 返回体绝不能包含 password。
    expect(res.body.user.password).toBeUndefined();
    // 应该种下 HttpOnly 登录 Cookie。
    const setCookie = res.headers["set-cookie"];
    expect(setCookie?.[0]).toContain("learntrail_session=");
    expect(setCookie?.[0]).toContain("HttpOnly");
  });

  it("重复邮箱注册返回 409", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: testEmail, password: testPassword, name: "重复" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("email_taken");
  });

  it("非法参数注册返回 400 校验错误", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "not-an-email", password: "123", name: "" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("validation_error");
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it("登录成功并能用 Cookie 访问 /api/me", async () => {
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: testEmail, password: testPassword });
    expect(loginRes.status).toBe(200);

    // 从登录响应里取出 Cookie，带到后续请求，模拟浏览器行为。
    const cookie = loginRes.headers["set-cookie"];
    const meRes = await request(app).get("/api/me").set("Cookie", cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(testEmail);
  });

  it("密码错误登录返回 401 且提示邮箱或密码错误", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: testEmail, password: "wrong-password" });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("invalid_credentials");
  });

  it("未注册邮箱登录返回 404 且提示未注册", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "not-registered@example.com", password: "whatever123" });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("email_not_registered");
  });

  it("未带 Cookie 访问 /api/me 返回 401", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("unauthorized");
  });

  it("登出后清除 Cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    // 清除 Cookie 通常表现为把过期时间设成过去，或值置空。
    const setCookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(setCookie).toContain("learntrail_session=");
  });
});
