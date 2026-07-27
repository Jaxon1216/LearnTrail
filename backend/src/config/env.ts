import "dotenv/config";
import { z } from "zod";

// zod是运行时校验库 本质对象
const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"]) // NODE_ENV 的neum
    .default("development"),  // 默认值
  PORT: z.coerce.number().int().positive().default(3000), // 转数字，整数，大于0，默认值
  DATABASE_URL: z
    .string()
    .url()
    .default(
      "postgresql://learntrail:learntrail@localhost:5432/learntrail?schema=public"
    ),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  JWT_SECRET: z.string().min(16).default("dev-only-change-before-production"), // 至少16位
  COOKIE_NAME: z.string().min(1).default("learntrail_session")
});

export const env = envSchema.parse(process.env);
// 如果校验成功，返回“校验后 + 转换后”的干净数据
// 大概是
// {
//   NODE_ENV: "development",
//   PORT: 3000,              // 这里被转换成数字
//   DATABASE_URL: "postgresql://learntrail:learntrail@localhost:5432/learntrail?schema=public",
//   REDIS_URL: "redis://localhost:6379",
//   JWT_SECRET: "dev-only-change-before-production",
//   COOKIE_NAME: "learntrail_session"
// }
