import { PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";

// PrismaClient 是连接数据库的客户端；每次 new 都会新建一个连接池。
// 前端类比：就像 axios.create() 出来的实例，全项目共用一个即可，不要到处 new。
// 真实作用：开发环境用 tsx watch 热重载时，模块可能被反复执行，
// 如果每次都 new PrismaClient，连接池会不断累积，最终把数据库连接数打满。
// 这里用全局变量缓存单例来避免这个坑。

// globalThis 是跨模块共享的全局对象；给它加一个可选字段来存缓存的实例。
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// 已经有缓存就复用，没有才新建。生产环境每个进程只会执行一次，无所谓热重载。
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // 开发期打印 warn/error 级别日志，方便看到慢查询和报错；生产只留 error。
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });

// 非生产环境把实例挂回全局，供下次热重载复用。
if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
