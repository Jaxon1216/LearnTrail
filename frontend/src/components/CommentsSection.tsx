import { MessageSquare, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type CommentNode } from "../lib/api.js";

// 评论区（M6）。挂在他人空间展开的路线详情底部。
// 支持：发顶层评论、对顶层评论一级回复、删除自己的评论。

export function CommentsSection({ routeId }: { routeId: string }) {
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [text, setText] = useState("");
  // 正在回复哪条顶层评论（null = 没在回复，发的是顶层评论）。
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const { comments } = await api.listComments(routeId);
      setComments(comments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载评论失败");
    }
  }, [routeId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function submitTop() {
    const content = text.trim();
    if (!content) return;
    setError(null);
    try {
      await api.createComment(routeId, content);
      setText("");
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "发送失败");
    }
  }

  async function submitReply(parentId: string) {
    const content = replyText.trim();
    if (!content) return;
    setError(null);
    try {
      await api.createComment(routeId, content, parentId);
      setReplyText("");
      setReplyTo(null);
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "回复失败");
    }
  }

  async function remove(commentId: string) {
    try {
      await api.deleteComment(routeId, commentId);
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "删除失败");
    }
  }

  return (
    <div className="mt-3 border-t border-black/10 pt-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-black/50">
        <MessageSquare className="h-3.5 w-3.5" />
        评论
      </div>

      <ul className="mt-2 space-y-2">
        {comments.map((c) => (
          <li key={c.id} className="text-sm">
            <CommentRow comment={c} onDelete={remove} onReply={() => setReplyTo(c.id)} />

            {/* 一级回复列表：pl-4 + 左边框做缩进层次 */}
            {c.replies.length > 0 && (
              <ul className="mt-1.5 space-y-1.5 border-l border-black/10 pl-4">
                {c.replies.map((r) => (
                  <li key={r.id}>
                    <CommentRow comment={r} onDelete={remove} />
                  </li>
                ))}
              </ul>
            )}

            {/* 回复输入框：只在点了“回复”这条顶层评论时出现 */}
            {replyTo === c.id && (
              <div className="mt-1.5 flex gap-2 pl-4">
                <input
                  autoFocus
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitReply(c.id)}
                  maxLength={500}
                  placeholder={`回复 ${c.authorName}`}
                  className="flex-1 rounded-md border border-black/15 px-2 py-1 text-xs outline-none focus:border-meadow"
                />
                <button
                  type="button"
                  onClick={() => submitReply(c.id)}
                  className="rounded-md bg-meadow px-2 py-1 text-xs text-white transition hover:opacity-90"
                >
                  回复
                </button>
              </div>
            )}
          </li>
        ))}
        {comments.length === 0 && (
          <li className="text-xs text-black/40">还没有评论，来说两句</li>
        )}
      </ul>

      {/* 发顶层评论 */}
      <div className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submitTop()}
          maxLength={500}
          placeholder="写下你的评论"
          className="flex-1 rounded-md border border-black/15 px-2 py-1 text-xs outline-none focus:border-meadow"
        />
        <button
          type="button"
          onClick={submitTop}
          className="inline-flex items-center gap-1 rounded-md bg-meadow px-2 py-1 text-xs text-white transition hover:opacity-90"
        >
          <Send className="h-3.5 w-3.5" />
          发送
        </button>
      </div>

      {error && <p className="mt-1.5 text-xs text-clay">{error}</p>}
    </div>
  );
}

// 单条评论行：作者名 + 内容 + （可选）回复/删除按钮。
function CommentRow({
  comment,
  onDelete,
  onReply
}: {
  comment: CommentNode;
  onDelete: (id: string) => void;
  onReply?: () => void;
}) {
  return (
    <div className="group flex items-start gap-2">
      <div className="flex-1">
        <span className="font-medium text-black/70">{comment.authorName}</span>
        <span className="ml-2 text-black/70">{comment.content}</span>
      </div>
      {/* onReply 只在顶层评论传入，回复不再可被回复（一级限制在 UI 也体现） */}
      {onReply && (
        <button
          type="button"
          onClick={onReply}
          className="text-xs text-black/35 opacity-0 transition group-hover:opacity-100 hover:text-meadow"
        >
          回复
        </button>
      )}
      {comment.isMine && (
        <button
          type="button"
          onClick={() => onDelete(comment.id)}
          className="text-black/25 opacity-0 transition group-hover:opacity-100 hover:text-clay"
          aria-label="删除评论"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
