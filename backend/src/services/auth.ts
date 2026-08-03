import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { conflict, notFound, unauthorized } from "../lib/httpError.js";
import { signToken } from "../lib/jwt.js";
import type { LoginInput, RegisterInput } from "../validators/auth.js";

// service 层负责“业务逻辑”，不碰 HTTP（req/res）。
// 前端类比：类似把数据请求和处理逻辑抽到 hooks/utils，组件只负责渲染。
// 真实作用：路由层只做“收参数、调 service、返回响应”，
// 真正的规则（密码怎么存、登录怎么验）都收敛在 service，方便测试和复用。

// bcrypt 的 cost 因子。数字越大越慢越安全，10 是业界常用默认值。
// 常考/重要：bcrypt 会自动生成随机 salt 并拼进 hash 结果里，
// 所以同样的密码每次 hash 出来都不同，无需自己管理 salt。
const BCRYPT_ROUNDS = 10;

// 注册后 / 登录后返回给前端的用户信息。绝不包含 password。
// 前端类比：类似接口返回的 DTO，刻意剔除敏感字段。
export interface SafeUser {
  id: string;
  email: string;
  name: string;
}

// 从数据库的 User 记录里挑出可以安全返回的字段。
function toSafeUser(user: { id: string; email: string; name: string }): SafeUser {
  return { id: user.id, email: user.email, name: user.name };
}

// 注册：hash 密码 -> 建用户 -> 签发 token。
export async function register(
  input: RegisterInput
): Promise<{ user: SafeUser; token: string }> {
  // 先查邮箱是否已注册。email 字段在 schema 里是 @unique。
  const existing = await prisma.user.findUnique({
    where: { email: input.email }
  });
  if (existing) {
    // 邮箱已存在，抛 409 冲突。注意：这里会暴露“邮箱已注册”，
    // 对学习项目可接受；严格场景可改为统一模糊提示防止邮箱枚举。
    throw conflict("该邮箱已被注册", "email_taken");
  }

  // hash 密码。await 因为 bcrypt 是 CPU 密集操作，用异步版本避免阻塞事件循环。
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  // 写库。存的是 hash 而不是明文密码——这是密码安全的底线。
  const user = await prisma.user.create({
    data: {
      email: input.email,
      password: passwordHash,
      name: input.name
    }
  });

  // 注册成功顺带签发 token，实现“注册即登录”，前端不用再跳登录页。
  const token = signToken({ userId: user.id });
  return { user: toSafeUser(user), token };
}

// 登录：查用户 -> 比对密码 -> 签发 token。
// 语法拆解（函数签名逐段看）：
//   export async function login   导出一个异步函数，内部可用 await，返回值自动包成 Promise
//   (input: LoginInput)           参数 input，类型 LoginInput（来自 validators，形如 { email, password }）
//   : Promise<{ user; token }>    返回值类型：async 函数一定是 Promise<...>，<> 里是最终 resolve 出的东西
export async function login(
  input: LoginInput
): Promise<{ user: SafeUser; token: string }> {
  const user = await prisma.user.findUnique({
    where: { email: input.email }
  });

  // 产品决策：本项目是小圈子自习室，选“重体验”而非“防枚举”。
  // 已知取舍：区分“未注册/密码错”会暴露邮箱是否注册过（枚举风险），
  // 但对小圈子可接受。公开大站要防枚举时，应把下面两个分支统一成一句模糊提示。
  // 邮箱查不到 -> 明确提示未注册，引导用户去注册。
  if (!user) {
    throw notFound("该邮箱未注册，请先注册", "email_not_registered");
  }

  // bcrypt.compare 会从存储的 hash 里解析出 salt，重新 hash 明文再比对，返回布尔值。
  const passwordOk = await bcrypt.compare(input.password, user.password);
  // 邮箱存在但密码不对 -> 提示“邮箱或密码错误”，不单独暴露是密码错。
  if (!passwordOk) {
    throw unauthorized("邮箱或密码错误", "invalid_credentials");
  }

  const token = signToken({ userId: user.id });
  return { user: toSafeUser(user), token };
}

// 按 id 查当前登录用户，供 GET /api/me 使用。
export async function getUserById(userId: string): Promise<SafeUser | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user ? toSafeUser(user) : null;
}
