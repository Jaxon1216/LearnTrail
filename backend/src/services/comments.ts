import { badRequest, forbidden, notFound } from "../lib/httpError.js";
import { assertRouteExists } from "../lib/ownership.js";
import { prisma } from "../lib/prisma.js";

// 评论 service（M6）。规则：路线人人可评（评论别人的路线是常态），只能删自己的评论。
// 只支持“一级回复”——评论可以回复评论，但回复不能再被回复（不做无限嵌套）。

// 前端要用的评论形状：作者名 + 是不是我发的（决定要不要显示删除按钮）+ 子回复列表。
export interface CommentNode {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
  isMine: boolean;
  replies: CommentNode[];
}

// 列出某路线的评论，组装成“顶层评论 + 各自回复”两层树。
export async function listComments(routeId: string, viewerId: string) {
  await assertRouteExists(routeId);

  // 防 N+1：一次把该路线所有评论（含作者名）查出来，再在内存里组装成树，
  // 不要“先查顶层评论，再对每条查回复”那样多次往返。
  const rows = await prisma.comment.findMany({
    where: { routeId },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, name: true } } }
  });

  // 先把每条评论映射成节点，顺带标记 isMine。
  const toNode = (row: (typeof rows)[number]): CommentNode => ({
    id: row.id,
    content: row.content,
    authorId: row.userId,
    authorName: row.user.name,
    createdAt: row.createdAt,
    isMine: row.userId === viewerId,
    replies: []
  });

  const nodeById = new Map<string, CommentNode>();
  const topLevel: CommentNode[] = [];

  // 第一遍：建节点。
  for (const row of rows) {
    nodeById.set(row.id, toNode(row));
  }
  // 第二遍：挂树。有 parentId 的挂到父节点的 replies，否则是顶层。
  for (const row of rows) {
    const node = nodeById.get(row.id)!;
    if (row.parentId) {
      const parent = nodeById.get(row.parentId);
      // 父可能已被删（理论上级联会一起删，这里防御性判断），找不到就当顶层。
      if (parent) parent.replies.push(node);
      else topLevel.push(node);
    } else {
      topLevel.push(node);
    }
  }

  return topLevel;
}

// 发评论 / 回复。parentId 存在时校验：父评论要属于同一路线，且父本身不能是回复（只允许一级）。
export async function createComment(
  userId: string,
  routeId: string,
  content: string,
  parentId?: string
) {
  await assertRouteExists(routeId);

  if (parentId) {
    const parent = await prisma.comment.findUnique({ where: { id: parentId } });
    if (!parent || parent.routeId !== routeId) {
      throw notFound("父评论不存在", "parent_comment_not_found");
    }
    // 只允许一级回复：父评论本身必须是顶层（parentId 为 null）。
    if (parent.parentId) {
      throw badRequest("只支持一级回复", "reply_too_deep");
    }
  }

  return prisma.comment.create({
    data: { userId, routeId, content, parentId: parentId ?? null }
  });
}

// 删评论：只能删自己的。删顶层评论时其回复靠 schema 的 onDelete: Cascade 一起删。
export async function deleteComment(userId: string, commentId: string) {
  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment) {
    throw notFound("评论不存在", "comment_not_found");
  }
  // 正向归属校验：只能删自己发的评论。
  if (comment.userId !== userId) {
    throw forbidden("无权删除该评论", "comment_forbidden");
  }
  await prisma.comment.delete({ where: { id: commentId } });
}
