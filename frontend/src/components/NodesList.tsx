import { Check, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import * as api from "../lib/api.js";
import {
  ApiError,
  type ResourceType,
  type RouteDetail,
  type RouteNode,
  type RouteNodeTag
} from "../lib/api.js";

// 节点列表：展示某条路线的节点，支持新增 / 勾选完成 / 编辑 / 删除；
// 每个节点下可挂推荐资源（增删）。任何变更后调 onChanged 让父组件重拉详情。

// 资源类型中文名。
const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  github: "GitHub",
  book: "书籍",
  blogger: "博主",
  course: "课程",
  link: "链接"
};

function isUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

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
          <NodeRow
            key={node.id}
            routeId={route.id}
            node={node}
            onToggle={handleToggle}
            onDelete={handleDelete}
            onChanged={onChanged}
            setError={setError}
          />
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

// 单个节点行：勾选完成 + 标题/标签 inline 编辑 + 删除 + 资源区。
function NodeRow({
  routeId,
  node,
  onToggle,
  onDelete,
  onChanged,
  setError
}: {
  routeId: string;
  node: RouteNode;
  onToggle: (nodeId: string, completed: boolean) => void;
  onDelete: (nodeId: string) => void;
  onChanged: () => void;
  setError: (msg: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(node.title);
  const [editTag, setEditTag] = useState<RouteNodeTag>(node.tag);
  // 资源新增输入。
  const [showResForm, setShowResForm] = useState(false);
  const [resName, setResName] = useState("");
  const [resValue, setResValue] = useState("");
  const [resType, setResType] = useState<ResourceType>("link");

  async function saveEdit() {
    const t = editTitle.trim();
    if (!t) return;
    setError(null);
    try {
      await api.updateNode(routeId, node.id, { title: t, tag: editTag });
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败");
    }
  }

  async function addResource() {
    const n = resName.trim();
    const v = resValue.trim();
    if (!n || !v) return;
    setError(null);
    try {
      await api.createNodeResource(routeId, node.id, {
        name: n,
        value: v,
        type: resType
      });
      setResName("");
      setResValue("");
      setShowResForm(false);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "添加资源失败");
    }
  }

  async function removeResource(resourceId: string) {
    setError(null);
    try {
      await api.deleteNodeResource(routeId, node.id, resourceId);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "删除资源失败");
    }
  }

  return (
    <li className="group rounded-md border border-black/10 px-3 py-2 text-sm">
      {editing ? (
        // 编辑态：标题输入 + 标签选择 + 保存/取消
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            maxLength={50}
            className="flex-1 rounded-md border border-black/15 px-2 py-1 text-sm outline-none focus:border-meadow"
          />
          <select
            value={editTag}
            onChange={(e) => setEditTag(e.target.value as RouteNodeTag)}
            className="rounded-md border border-black/15 px-1.5 py-1 text-xs outline-none focus:border-meadow"
          >
            <option value="study">学习</option>
            <option value="project">项目</option>
          </select>
          <button
            type="button"
            onClick={saveEdit}
            className="text-meadow hover:opacity-80"
            aria-label="保存"
          >
            <Check className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setEditTitle(node.title);
              setEditTag(node.tag);
            }}
            className="text-black/30 hover:text-black/60"
            aria-label="取消"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        // 展示态：勾选框 + 标题 + 标签 + 编辑/删除
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={node.completed}
            onChange={() => onToggle(node.id, node.completed)}
            className="h-4 w-4 accent-meadow"
          />
          <span className={node.completed ? "flex-1 text-black/35 line-through" : "flex-1"}>
            {node.title}
          </span>
          <span className="rounded bg-paper px-1.5 py-0.5 text-xs text-black/45">
            {node.tag === "study" ? "学习" : "项目"}
          </span>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-black/25 opacity-0 transition group-hover:opacity-100 hover:text-meadow"
            aria-label="编辑节点"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(node.id)}
            className="text-black/25 opacity-0 transition group-hover:opacity-100 hover:text-clay"
            aria-label="删除节点"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 节点资源区：列出资源 + 增删 */}
      <div className="mt-2 space-y-1 pl-7">
        {(node.resources ?? []).map((r) => (
          <div key={r.id} className="group/res flex items-center gap-2 text-xs">
            <Link2 className="h-3 w-3 text-black/30" />
            <span className="rounded bg-paper px-1 py-0.5 text-black/45">
              {RESOURCE_TYPE_LABELS[r.type]}
            </span>
            {isUrl(r.value) ? (
              <a
                href={r.value}
                target="_blank"
                rel="noreferrer"
                className="text-meadow hover:underline"
              >
                {r.name}
              </a>
            ) : (
              <span className="text-black/60">
                {r.name}
                <span className="ml-1 text-black/35">（{r.value}）</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => removeResource(r.id)}
              className="text-black/20 opacity-0 transition group-hover/res:opacity-100 hover:text-clay"
              aria-label="删除资源"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}

        {showResForm ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={resType}
              onChange={(e) => setResType(e.target.value as ResourceType)}
              className="rounded border border-black/15 px-1 py-0.5 text-xs outline-none focus:border-meadow"
            >
              {Object.entries(RESOURCE_TYPE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
            <input
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              maxLength={50}
              placeholder="显示名"
              className="w-24 rounded border border-black/15 px-1.5 py-0.5 text-xs outline-none focus:border-meadow"
            />
            <input
              value={resValue}
              onChange={(e) => setResValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addResource()}
              maxLength={500}
              placeholder="链接/书名/博主"
              className="w-32 rounded border border-black/15 px-1.5 py-0.5 text-xs outline-none focus:border-meadow"
            />
            <button
              type="button"
              onClick={addResource}
              className="rounded bg-meadow px-1.5 py-0.5 text-xs text-white transition hover:opacity-90"
            >
              加
            </button>
            <button
              type="button"
              onClick={() => setShowResForm(false)}
              className="text-black/30 hover:text-black/60"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowResForm(true)}
            className="inline-flex items-center gap-1 text-xs text-black/35 hover:text-meadow"
          >
            <Plus className="h-3 w-3" />
            加资源
          </button>
        )}
      </div>
    </li>
  );
}
