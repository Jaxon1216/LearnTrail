import { BookOpenCheck, Plus, X } from "lucide-react";
import { useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type Goal } from "../lib/api.js";

// 宏观目标卡片。数据由父组件传入，增删后调用 onChanged 让父组件重新拉取。
// 你是前端，这里的交互写法你熟；重点在“调后端 + 展示后端错误”。

const MAX_GOALS = 5;

export function GoalsCard({
  goals,
  onChanged
}: {
  goals: Goal[];
  onChanged: () => void;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const reachedLimit = goals.length >= MAX_GOALS;

  async function handleAdd() {
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    setSubmitting(true);
    try {
      await api.createGoal(trimmed);
      setTitle("");
      onChanged();
    } catch (err) {
      // 后端“最多 5 个”的 409 会在这里被 catch，直接展示后端 message。
      setError(err instanceof ApiError ? err.message : "操作失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteGoal(id);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "删除失败");
    }
  }

  // 卡片容器套路（全项目通用）：rounded-lg 圆角 | border border-black/10 淡边框
  // | bg-white 白底 | p-5 内边距 20px | shadow-sm 轻投影
  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <BookOpenCheck className="h-5 w-5 text-clay" aria-hidden="true" />
        <h2 className="text-lg font-semibold">宏观目标</h2>
        {/* ml-auto 把这个元素推到最右（左侧留白自动撑开），常用来做“标题在左、计数在右” */}
        <span className="ml-auto text-xs text-black/40">
          {goals.length}/{MAX_GOALS}
        </span>
      </div>

      {/* space-y-2 给直接子元素之间加 8px 竖向间距（比手动每个都写 mt 方便） */}
      <ul className="mt-4 space-y-2">
        {goals.map((goal) => (
          // group：把这个 li 标记为“组”。配合子元素的 group-hover: 实现“鼠标悬停在整行时，行内某元素才变化”
          // 等价于 Less 的 .row:hover .btn { ... }
          <li
            key={goal.id}
            className="group flex items-center gap-2 rounded-md border border-black/10 px-3 py-2 text-sm"
          >
            {/* flex-1 占满剩余空间，把右边的删除按钮挤到最右 */}
            <span className="flex-1">{goal.title}</span>
            {/* 删除按钮：opacity-0 平时隐藏 → group-hover:opacity-100 悬停整行时才浮现 | hover:text-clay 自身再悬停变红 */}
            <button
              type="button"
              onClick={() => handleDelete(goal.id)}
              className="text-black/30 opacity-0 transition group-hover:opacity-100 hover:text-clay"
              aria-label="删除目标"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {goals.length === 0 && (
          <li className="rounded-md bg-paper/70 px-3 py-2 text-sm text-black/40">
            还没有目标，添加一个长期目标吧
          </li>
        )}
      </ul>

      {/* 达到上限就隐藏输入框，避免用户白填被后端拒。 */}
      {!reachedLimit && (
        <div className="mt-3 flex gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            maxLength={30}
            placeholder="例如：暑期大厂 offer"
            className="flex-1 rounded-md border border-black/15 px-3 py-1.5 text-sm outline-none focus:border-meadow"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={submitting}
            className="flex items-center gap-1 rounded-md bg-meadow px-3 py-1.5 text-sm text-white transition hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            添加
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
    </section>
  );
}
