import { ChevronDown, ChevronRight, Plus, Route as RouteIcon, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api.js";
import {
  ApiError,
  type RouteCategory,
  type RouteDetail,
  type RouteListItem
} from "../lib/api.js";
import { NodesList } from "./NodesList.js";

// 分类的中文展示名。key 和后端 RouteCategory 枚举一一对应。
const CATEGORY_LABELS: Record<RouteCategory, string> = {
  frontend: "前端",
  backend: "后端",
  english: "英语",
  network: "网络",
  other: "其他"
};

export function RoutesPanel({
  routes,
  onChanged
}: {
  routes: RouteListItem[];
  onChanged: () => void;
}) {
  // 当前展开的路线 id；展开时加载它的详情（含节点）。
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RouteDetail | null>(null);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<RouteCategory>("backend");
  const [error, setError] = useState<string | null>(null);

  // 拉取展开路线的详情。用 useCallback 便于在子组件变更后复用。
  const loadDetail = useCallback(async (routeId: string) => {
    try {
      const { route } = await api.getRoute(routeId);
      setDetail(route);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载详情失败");
    }
  }, []);

  // 展开的路线变化时，加载对应详情。
  useEffect(() => {
    if (expandedId) {
      void loadDetail(expandedId);
    } else {
      setDetail(null);
    }
  }, [expandedId, loadDetail]);

  async function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await api.createRoute({ name: trimmed, category: newCategory });
      setNewName("");
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "创建失败");
    }
  }

  async function handleDelete(routeId: string) {
    try {
      await api.deleteRoute(routeId);
      if (expandedId === routeId) setExpandedId(null);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "删除失败");
    }
  }

  // 节点变更后：重拉该路线详情（更新节点列表）+ 通知父组件重拉列表（更新完成率）。
  function handleNodesChanged() {
    if (expandedId) void loadDetail(expandedId);
    onChanged();
  }

  return (
    <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RouteIcon className="h-5 w-5 text-meadow" aria-hidden="true" />
          <h2 className="text-lg font-semibold">学习路线</h2>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {routes.map((route) => {
          const expanded = expandedId === route.id;
          return (
            <article key={route.id} className="rounded-md bg-paper/70 p-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : route.id)}
                  className="flex flex-1 items-center gap-2 text-left"
                >
                  {expanded ? (
                    <ChevronDown className="h-4 w-4 text-black/40" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-black/40" />
                  )}
                  <div>
                    <h3 className="font-medium">{route.name}</h3>
                    <p className="text-sm text-black/55">
                      {CATEGORY_LABELS[route.category]} · {route.completedNodes}/
                      {route.totalNodes} 完成
                    </p>
                  </div>
                </button>
                <span className="text-sm font-semibold">
                  {route.completionRate}%
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(route.id)}
                  className="text-black/25 hover:text-clay"
                  aria-label="删除路线"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* 完成率进度条 */}
              <div className="mt-3 h-2 rounded-full bg-black/10">
                <div
                  className="h-2 rounded-full bg-meadow transition-all"
                  style={{ width: `${route.completionRate}%` }}
                />
              </div>

              {/* 展开时显示节点列表 */}
              {expanded && detail && detail.id === route.id && (
                <NodesList route={detail} onChanged={handleNodesChanged} />
              )}
            </article>
          );
        })}

        {routes.length === 0 && (
          <p className="rounded-md bg-paper/70 px-3 py-3 text-sm text-black/40">
            还没有路线，创建第一条学习路线吧
          </p>
        )}
      </div>

      {/* 新建路线 */}
      <div className="mt-4 flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          maxLength={30}
          placeholder="新路线名称"
          className="flex-1 rounded-md border border-black/15 px-3 py-1.5 text-sm outline-none focus:border-meadow"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as RouteCategory)}
          className="rounded-md border border-black/15 px-2 py-1.5 text-sm outline-none focus:border-meadow"
        >
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleCreate}
          className="flex items-center gap-1 rounded-md bg-meadow px-3 py-1.5 text-sm text-white transition hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          新建
        </button>
      </div>

      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
    </div>
  );
}
