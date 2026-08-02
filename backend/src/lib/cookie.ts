import type { CookieOptions, Response } from "express";
import { env } from "../config/env.js";

// 这个文件统一管理登录态 Cookie 的“写入”和“清除”。
// 前端类比：以前前端可能把 token 存 localStorage，再手动加到请求头。
// 现在改成 HttpOnly Cookie：token 存在浏览器 Cookie 里，但 JS 读不到，
// 每次同源请求浏览器自动带上。前端完全不碰 token，更安全。
// 真实作用：把 token 写进 HttpOnly Cookie，防 XSS 偷 token；
// 服务端从 Cookie 读身份，实现无感登录态。

// Cookie 选项集中一处定义，保证“写入”和“清除”用的是同一套 path/domain，否则清不掉。
function cookieOptions(): CookieOptions {
  return {
    // 常考/重要：httpOnly 让浏览器 JS（document.cookie）读不到这个 Cookie，
    // 即使页面被 XSS 注入脚本，也偷不走 token。
    httpOnly: true,
    // secure=true 时 Cookie 只在 HTTPS 下发送。开发是 http，所以只在生产开启，
    // 否则本地 http 根本收不到 Cookie。
    secure: env.NODE_ENV === "production",
    // SameSite=Lax：同站请求带 Cookie，跨站（如别的网站发起的请求）大多不带，
    // 能挡掉大部分 CSRF，同时不影响正常的同源前后端。
    sameSite: "lax",
    // Cookie 作用于整站路径，任意接口都能带上。
    path: "/",
    // maxAge 单位毫秒，7 天，和 JWT 有效期保持一致。
    maxAge: 7 * 24 * 60 * 60 * 1000
  };
}

// 登录/注册成功后写入登录态 Cookie。
export function setAuthCookie(res: Response, token: string): void {
  res.cookie(env.COOKIE_NAME, token, cookieOptions());
}

// 登出时清除 Cookie。clearCookie 的选项要和写入时一致才能命中同一个 Cookie。
export function clearAuthCookie(res: Response): void {
  // clearCookie 不需要 maxAge，但 path/httpOnly/sameSite/secure 要对上。
  const { maxAge: _maxAge, ...options } = cookieOptions();
  res.clearCookie(env.COOKIE_NAME, options);
}
