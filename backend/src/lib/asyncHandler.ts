import type { RequestHandler } from "express";

// asyncHandler 用来包装 async 路由处理器。
// 前端类比：类似给每个异步函数自动包一层 try/catch，
// 把 reject 的 Promise 统一转交给错误处理逻辑。
// 常考/重要：Express 4 有个大坑——async handler 里 throw 的错误，
// 框架不会自动捕获，也就不会走到 errorHandler，请求会一直挂起直到超时。
// 必须显式 catch 后调用 next(err)，才能交给统一错误中间件。
// 这个包装器就是把这层样板代码收敛掉，业务里直接 async + throw 即可。

export const asyncHandler =
  (handler: RequestHandler): RequestHandler =>
  (req, res, next) => {
    // Promise.resolve 兜住同步/异步两种返回；一旦 reject 就 next(err) 交给错误中间件。
    Promise.resolve(handler(req, res, next)).catch(next);
  };
