import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : "info",
  transport:
    env.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          options: {
            // 终端加颜色
            colorize: true,
            // 时间戳转换
            translateTime: "SYS:standard"
          }
        }
      : undefined
});
