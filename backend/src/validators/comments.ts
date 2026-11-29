import { z } from "zod";

// 评论校验规则（M6）。

// 发评论 / 回复：content 必填，parentId 可选（有值表示回复某条顶层评论）。
export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "评论不能为空")
    .max(500, "评论最多 500 个字符"),
  parentId: z.string().cuid().optional()
});

// 父路线 id 的路径参数。
export const commentRouteParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法")
});

// 删除评论：既有父路线 id，又有 commentId。
export const commentParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法"),
  commentId: z.string().cuid("评论 id 不合法")
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
