import { z } from "zod";

// 自习室 / 他人空间相关校验。目前只有“看某个用户空间”需要校验路径上的用户 id。
// id 是 cuid（见 schema 里 User.id 的 @default(cuid())），用 z.string().cuid() 卡住格式，
// 不合法直接 400，省得拿一个明显非法的 id 去查库。
export const userIdParamSchema = z.object({
  id: z.string().cuid("用户 id 不合法")
});
