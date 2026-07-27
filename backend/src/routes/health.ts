import { Router } from "express";

export const healthRouter = Router();

// 这里的 / 不是最终的根路径相对于它被挂载的位置
healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok", //告诉调用方：API 服务还活着。
    service: "learntrail-api",
    timestamp: new Date().toISOString()
  });
});
