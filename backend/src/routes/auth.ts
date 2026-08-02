import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { clearAuthCookie, setAuthCookie } from "../lib/cookie.js";
import { login, register } from "../services/auth.js";
import { loginSchema, registerSchema } from "../validators/auth.js";

// 路由层职责：收请求 -> 校验参数 -> 调 service -> 写 Cookie/返回响应。
// 不写业务规则，保持“薄”。前端类比：像 controller 只做接线，逻辑在 service。
export const authRouter = Router();

// POST /api/auth/register 注册
authRouter.post(
  "/register",
  asyncHandler(async (req, res) => {
    // parse 校验请求体；不合法会 throw ZodError，被错误中间件转成 400。
    const input = registerSchema.parse(req.body);
    const { user, token } = await register(input);
    // 注册即登录：把 token 写进 HttpOnly Cookie。
    setAuthCookie(res, token);
    // 201 表示资源已创建；只回传安全用户信息，不回 token（token 在 Cookie 里）。
    res.status(201).json({ user });
  })
);

// POST /api/auth/login 登录
authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const { user, token } = await login(input);
    setAuthCookie(res, token);
    res.json({ user });
  })
);

// POST /api/auth/logout 登出
authRouter.post(
  "/logout",
  // 登出只需清 Cookie，不涉及数据库，不用 async。
  (_req, res) => {
    clearAuthCookie(res);
    res.json({ ok: true });
  }
);
