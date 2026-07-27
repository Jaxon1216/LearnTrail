import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  // pino 默认把日志写到 stdout；本地开发时就是终端，线上通常由 Docker/进程平台采集。
  logger.info({ port: env.PORT }, "LearnTrail API listening");
});

function shutdown(signal: NodeJS.Signals) {
  logger.info({ signal }, "Shutting down API server");
  server.close(() => {
    // 停止接收新请求，已有连接处理完后再退出进程。
    process.exit(0);
  });
}

// 这里 Node 进程订阅 SIGINT/SIGTERM；当系统发布这些退出信号时，就执行 shutdown。
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
