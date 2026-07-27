import request from "supertest";

// 测试框架
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";



// - describe ：一组测试
// - it ：一个测试用例
// - expect ：断言结果
describe("LearnTrail API", () => {
  it("returns health status", async () => {
    const response = await request(createApp()).get("/api/health");
  // 创建一个 Express app
  //   -> 用 supertest 包起来
  //   -> 模拟发送 GET /api/health
  //   -> 等待接口返回
  //   -> 把结果放到 response
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
      service: "learntrail-api"
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });
});
