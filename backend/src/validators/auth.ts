import { z } from "zod";

// 这里用 zod 定义注册/登录请求体的“形状”和校验规则。
// 前端类比：类似表单校验 schema（如 react-hook-form + yup），
// 但这是后端的最后一道防线——前端校验可以被绕过，后端必须自己再校验一遍。
// 真实作用：请求进业务逻辑前先过 schema，非法数据直接被 zod 拦下，
// 抛出的 ZodError 会被统一错误中间件转成 400，业务代码只处理干净数据。

// 注册请求体：邮箱、密码、昵称。
export const registerSchema = z.object({
  // 邮箱必须是合法格式，trim 去掉首尾空格，toLowerCase 统一小写避免大小写重复注册。
  email: z.string().trim().toLowerCase().email("邮箱格式不正确"),
  // 密码长度 6-64；太短不安全，太长没必要（bcrypt 有 72 字节上限）。
  password: z
    .string()
    .min(6, "密码至少 6 位")
    .max(64, "密码最多 64 位"),
  // 昵称 1-20 字，trim 后不能为空。
  name: z.string().trim().min(1, "昵称不能为空").max(20, "昵称最多 20 个字符")
});

// 登录请求体：只要邮箱和密码。密码这里不校验长度规则，避免泄露“密码规则”信息，
// 登录失败一律返回统一的“邮箱或密码错误”。
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("邮箱格式不正确"),
  password: z.string().min(1, "密码不能为空")
});

// z.infer 从 schema 反推出 TS 类型，做到“校验规则和类型定义只写一份”。
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
