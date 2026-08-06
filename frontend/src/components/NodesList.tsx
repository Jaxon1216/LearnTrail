import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type RouteDetail, type RouteNodeTag } from "../lib/api.js";

// 节点列表：展示某条路线的节点，支持新增 / 勾选完成 / 删除。
// route 是路线详情（含 nodes）；任何变更后调 onChanged 让父组件重拉详情（完成率会跟着更新）。

export function NodesList({
  route,
  onChanged
}: {
  route: RouteDetail;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState<RouteNodeTag>("study");
  const [error, setError] = useState<string | null>(null);

  async function handleAdd() {
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await api.createNode(route.id, { title: trimmed, tag });
      setTitle("");
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "添加失败");
    }
  }

  async function handleToggle(nodeId: string, completed: boolean) {
    try {
      // 传“取反后的值”，切换完成状态。成功后重拉，完成率随之刷新。
      await api.setNodeComplete(route.id, nodeId, !completed);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "更新失败");
    }
  }

  async function handleDelete(nodeId: string) {
    try {
      await api.deleteNode(route.id, nodeId);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "删除失败");
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <ul className="space-y-2">
        {route.nodes.map((node) => (
          <li
            key={node.id}
            className="group flex items-center gap-3 rounded-md border border-black/10 px-3 py-2 text-sm"
          >
            {/* 勾选框切换完成状态；完成的节点文字加删除线变灰。 */}
            <input
              type="checkbox"
              checked={node.completed}
              onChange={() => handleToggle(node.id, node.completed)}
              className="h-4 w-4 accent-meadow"
            />
            <span
              className={
                node.completed ? "flex-1 text-black/35 line-through" : "flex-1"
              }
            >
              {node.title}
            </span>
            <span className="rounded bg-paper px-1.5 py-0.5 text-xs text-black/45">
              {node.tag === "study" ? "学习" : "项目"}
            </span>
            <button
              type="button"
              onClick={() => handleDelete(node.id)}
              className="text-black/25 opacity-0 transition group-hover:opacity-100 hover:text-clay"
              aria-label="删除节点"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
        {route.nodes.length === 0 && (
          <li className="rounded-md bg-paper/70 px-3 py-2 text-sm text-black/40">
            还没有节点，添加第一个学习任务吧
          </li>
        )}
      </ul>

      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          maxLength={50}
          placeholder="新节点标题"
          className="flex-1 rounded-md border border-black/15 px-3 py-1.5 text-sm outline-none focus:border-meadow"
        />
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value as RouteNodeTag)}
          className="rounded-md border border-black/15 px-2 py-1.5 text-sm outline-none focus:border-meadow"
        >
          <option value="study">学习</option>
          <option value="project">项目</option>
        </select>
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-1 rounded-md bg-meadow px-3 py-1.5 text-sm text-white transition hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {error && <p className="text-sm text-clay">{error}</p>}
    </div>
  );
}
