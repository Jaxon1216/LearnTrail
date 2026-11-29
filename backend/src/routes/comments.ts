import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createComment,
  deleteComment,
  listComments
} from "../services/comments.js";
import {
  commentParamSchema,
  commentRouteParamSchema,
  createCommentSchema
} from "../validators/comments.js";

// 评论子路由（M6）。挂在 /api/routes/:id/comments 下。
// mergeParams: true 让子路由能读到父级的 :id（照抄 nodes 子路由的做法）。
export const commentsRouter = Router({ mergeParams: true });

commentsRouter.use(requireAuth);

function currentUserId(req: { userId?: string }): string {
  if (!req.userId) {
    throw unauthorized();
  }
  return req.userId;
}

// GET /api/routes/:id/comments 评论列表（人人可看）
commentsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const { id } = commentRouteParamSchema.parse(req.params);
    const comments = await listComments(id, currentUserId(req));
    res.json({ comments });
  })
);

// POST /api/routes/:id/comments 发评论 / 回复
commentsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { id } = commentRouteParamSchema.parse(req.params);
    const { content, parentId } = createCommentSchema.parse(req.body);
    const comment = await createComment(
      currentUserId(req),
      id,
      content,
      parentId
    );
    res.status(201).json({ comment });
  })
);

// DELETE /api/routes/:id/comments/:commentId 删除自己的评论
commentsRouter.delete(
  "/:commentId",
  asyncHandler(async (req, res) => {
    const { commentId } = commentParamSchema.parse(req.params);
    await deleteComment(currentUserId(req), commentId);
    res.json({ ok: true });
  })
);
