import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/error.js";
import { authRouter } from "./routes/auth.js";
import { goalsRouter } from "./routes/goals.js";
import { healthRouter } from "./routes/health.js";
import { hotRouter } from "./routes/hot.js";
import { likesRouter } from "./routes/likes.js";
import { meRouter } from "./routes/me.js";
import { pvRouter } from "./routes/pv.js";
import { routesRouter } from "./routes/routes.js";
import { usersRouter } from "./routes/users.js";

export function createApp() {
  // Express app 是后端请求处理管线的实例；中间件和路由都会按注册顺序挂到它上面。
  const app = express();

  // helmet 安全中间件：会给响应加常见安全 HTTP 头，降低 XSS、点击劫持等浏览器侧风险。
  app.use(helmet());
  app.use(
    cors({
      // 开发期允许浏览器把其他 origin 的请求发给 API；origin: true 会回显请求来源，不等于生产环境无限放开。
      origin: true,
      // 允许跨域请求携带 Cookie 等凭证；前端 fetch 还需要配 credentials: "include"。
      credentials: true
    })
  );
  // 解析 application/json 请求体，让路由里可以通过 req.body 读取前端提交的 JSON。
  app.use(express.json());
  // 解析 Cookie 请求头，后续 HttpOnly Cookie 登录态会从 req.cookies 里读取。
  app.use(cookieParser());
  // 给每个 HTTP 请求打结构化日志，方便排查接口耗时、状态码和错误。
  app.use(pinoHttp({ logger }));

  // get 只匹配 GET /api；_req 暂时不用，res 负责把 JSON 响应返回给客户端。
  app.get("/api", (_req, res) => {
    res.json({ name: "LearnTrail API" });
  });
  // use 可以挂中间件，也可以把一组子路由挂到固定前缀；这里最终匹配 GET /api/health。
  app.use("/api/health", healthRouter);
  // 鉴权相关：注册 / 登录 / 登出。
  app.use("/api/auth", authRouter);
  // 当前登录用户信息，路由内部用 requireAuth 守卫。
  app.use("/api/me", meRouter);
  // 宏观目标 CRUD + 排序。
  app.use("/api/goals", goalsRouter);
  // 学习路线 + 节点 CRUD + 排序 + 完成率。
  app.use("/api/routes", routesRouter);
  // 自习室：用户列表 + 查看他人空间（只读互看）。
  app.use("/api/users", usersRouter);
  // 点赞：/routes/:id/like。
  // 挂在 /api 下；因 routesRouter 没有 /:id/like 这类子路径，请求会穿过它落到这里。
  app.use("/api", likesRouter);
  // PV 埋点：匿名可打，入队后立即返回，落库交给 worker。
  app.use("/api/pv", pvRouter);
  // 热门分类榜：读 Redis ZSET。
  app.use("/api/hot", hotRouter);

  // 兜底 404 要放在所有正常路由之后；前面都没匹配到，才说明接口不存在。
  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });

  // 常考/重要：错误处理中间件必须放在所有路由“之后”注册，
  // 这样前面任意路由 throw / next(err) 的错误才会冒泡到这里统一处理。
  app.use(errorHandler);

  return app;
}
