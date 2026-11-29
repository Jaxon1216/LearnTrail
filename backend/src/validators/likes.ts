import { z } from "zod";

// 点赞 / 参考路线的路径参数校验。两者都只需要一个路线 id（cuid）。
export const routeIdParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法")
});
