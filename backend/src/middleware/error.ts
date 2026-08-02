import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../lib/httpError.js";
import { logger } from "../lib/logger.js";

// errorHandler 是 Express 的“错误处理中间件”。
// 前端类比：类似 axios 的响应拦截器统一处理错误，或者 React 的 ErrorBoundary。
// 真实作用：Express 里凡是有 4 个参数 (err, req, res, next) 的中间件，
// 就会被当成错误处理器；任何路由里 throw 的错误、或 next(err) 传进来的错误，
// 都会流到这里集中处理，避免每个接口各写一套错误响应格式。

// 常考/重要：错误中间件必须有 4 个参数，少一个 Express 就不认它是错误处理器。
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // 第一类：zod 校验失败。把每个字段的错误路径和信息整理成数组返回，方便前端定位。
  if (err instanceof ZodError) {
    return res.status(400).json({
      code: "validation_error",
      message: "请求参数校验失败",
      details: err.issues.map((issue) => ({
        // path 是出错字段的路径，如 ["email"]，join 成 "email" 更直观。
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  // 第二类：我们主动 throw 的业务错误，直接用它携带的 status/code/message。
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      code: err.code,
      message: err.message
    });
  }

  // 第三类：兜底的未知错误。这类才是真正的“服务端 bug”，需要打日志排查。
  // 注意：不要把原始错误信息直接返回给前端，避免泄露内部实现细节。
  logger.error({ err, path: req.path, method: req.method }, "未处理的服务端错误");
  return res.status(500).json({
    code: "internal_error",
    message: "服务器内部错误"
  });
};
