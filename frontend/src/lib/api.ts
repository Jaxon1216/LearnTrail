// 前端请求层：统一封装对后端 /api 的调用。
// 你是前端，这块 fetch 你很熟；这里的注释重点放在“和后端联调时容易踩的点”。

// 后端登录态是 HttpOnly Cookie（见 backend/src/lib/cookie.ts）。
// 常考/重要：浏览器默认的 fetch 不会带 Cookie 到“跨源”请求，也不会保存响应里的 Set-Cookie。
// 必须显式设置 credentials: "include"，浏览器才会：
//   1) 保存后端返回的 Set-Cookie；2) 后续请求自动带上这个 Cookie。
// 后端那边 cors 也配了 credentials: true（backend/src/app.ts）来配合，两边缺一不可。
//
// 开发期请求路径写相对路径 /api/xxx，会被 Vite proxy 转发到 http://localhost:3000（见 vite.config.ts）。
// 生产环境前后端同源（Nginx 反代 /api），所以相对路径两个环境都通用。

// 后端统一错误结构：{ code, message }（见 backend/src/middleware/error.ts）。
// 这里把它包装成一个自定义 Error，方便上层 catch 后直接拿 code/message 展示。
export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// apiFetch 是所有请求的底层封装：拼 JSON、带 Cookie、统一解析错误。
async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    // 关键：带上/保存登录态 Cookie。
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    },
    ...options
  });

  // 有些接口（如 logout）可能返回空体，这里容错解析。
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // 后端错误体形如 { code, message }；万一没有就兜底。
    const code = (data as { code?: string }).code ?? "unknown_error";
    const message = (data as { message?: string }).message ?? "请求失败";
    throw new ApiError(response.status, code, message);
  }

  return data as T;
}

// 后端返回的安全用户结构（见 backend/src/services/auth.ts 的 SafeUser）。
export interface User {
  id: string;
  email: string;
  name: string;
}

// 注册：成功后后端已种下登录 Cookie，直接返回 user。
export function register(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ user: User }> {
  return apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

// 登录：同上，成功后 Cookie 已种下。
export function login(input: {
  email: string;
  password: string;
}): Promise<{ user: User }> {
  return apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

// 登出：后端清除 Cookie。
export function logout(): Promise<{ ok: boolean }> {
  return apiFetch("/api/auth/logout", { method: "POST" });
}

// 获取当前登录用户：靠 Cookie 识别身份。未登录后端会返回 401，apiFetch 会抛 ApiError。
export function getMe(): Promise<{ user: User }> {
  return apiFetch("/api/me");
}
