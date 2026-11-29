import { Redis } from "ioredis";
import { env } from "../config/env.js";

// Redis 客户端单例。
// 前端类比：和 lib/prisma.ts 一模一样的思路——就像 axios.create() 出来的实例全局共用一个，
// 不要每次用到就 new 一个新连接。
// 真实作用：ioredis 每 new 一个就是一条 TCP 长连接；开发期 tsx watch 热重载会反复执行模块，
// 若不缓存，连接会越堆越多最终打满 Redis。所以照抄 Prisma 的 globalThis 缓存套路。

// globalThis 是跨模块共享的全局对象；挂一个可选字段存缓存实例。
const globalForRedis = globalThis as unknown as {
  redis?: Redis;
};

// 已有缓存就复用，否则新建。
export const redis =
  globalForRedis.redis ??
  new Redis(env.REDIS_URL, {
    // 常考/重要：BullMQ 强制要求 maxRetriesPerRequest 设为 null。
    // 原因：BullMQ 内部用阻塞命令（如 BRPOPLPUSH）长时间挂起等待新任务，
    // ioredis 默认的“每条命令最多重试 N 次后报错”会误伤这类正常的长阻塞。
    // 设为 null = 不因为重试上限而中断命令，让 BullMQ 自己管理重连。
    // 这个连接同时被普通缓存操作（ZSET 热门榜）和 BullMQ 复用，所以统一这么配。
    maxRetriesPerRequest: null
  });

// 非生产环境把实例挂回全局，供下次热重载复用。
if (env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}
