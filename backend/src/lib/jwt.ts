import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { unauthorized } from "./httpError.js";

// 这个文件封装 JWT 的“签发”和“校验”。
// 前端类比：JWT 就像一张带防伪签名的门票，服务端用 JWT_SECRET 当印章。
// 用户登录成功发一张票，之后每次请求带上票，服务端验一下印章真不真、过没过期。
// 真实作用：无状态鉴权——服务端不用在数据库/Redis 里存 session，
// 靠密钥验证签名就能确认“这张票是我发的、没被篡改”。

// payload 是我们要塞进 token 的最小信息。只放 userId，不放敏感数据（token 内容是可解码的，只是不可篡改）。
export interface JwtPayload {
  userId: string;
}

// token 有效期。7 天是学习项目的合理默认值，配合 HttpOnly Cookie 使用。
const TOKEN_TTL = "7d";

// 签发：把 userId 用密钥签名成一段字符串 token。
export function signToken(payload: JwtPayload): string {
  // expiresIn 让 jwt 自动写入过期时间戳(exp)，校验时会自动判断是否过期。
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: TOKEN_TTL });
}

// 校验：验证签名和有效期，通过则取出 payload，否则抛 401。
export function verifyToken(token: string): JwtPayload {
  try {
    // verify 会同时校验签名是否被篡改、是否已过期，任一不通过都会 throw。
    const decoded = jwt.verify(token, env.JWT_SECRET);
    // decoded 可能是 string 或对象；正常签发的一定是对象且带 userId。
    if (typeof decoded === "object" && decoded !== null && "userId" in decoded) {
      return { userId: (decoded as JwtPayload).userId };
    }
    throw unauthorized();
  } catch {
    // 签名错误、过期、格式非法都统一当作“登录态失效”。
    throw unauthorized();
  }
}
