import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { unauthorized } from "../lib/httpError.js";
import { verifyToken } from "../lib/jwt.js";

// requireAuth 是“登录守卫”中间件。
// 前端类比：类似前端路由守卫（beforeEach 里判断有没有登录再放行）。
// 真实作用：挂在需要登录的接口前面，从 Cookie 里取 token、验签，
// 通过就把 userId 挂到 req 上供后续 handler 使用，否则直接 401 拦截。

// 常考/重要：给 Express 的 Request 类型“打补丁”，增加一个 userId 字段。
// 因为 req 上默认没有 userId，直接赋值 TS 会报错，用 declare 扩展全局类型解决。
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  // 从 Cookie 里取 token。cookie-parser 中间件已经把 Cookie 解析进 req.cookies。
  const token = req.cookies?.[env.COOKIE_NAME] as string | undefined;
  if (!token) {
    // 没有 token 直接判定未登录。next(err) 把错误交给统一错误中间件返回 401。
    return next(unauthorized());
  }

  // 验签+验过期。失败会 throw HttpError(401)，用 try/catch 转成 next(err)。
  try {
    const { userId } = verifyToken(token);
    // 把用户身份挂到 req 上，后续 handler 用 req.userId 就知道“谁在请求”。
    req.userId = userId;
    next();
  } catch (err) {
    next(err);
  }
};
