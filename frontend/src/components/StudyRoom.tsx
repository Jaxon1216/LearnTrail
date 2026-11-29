import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type StudyRoomItem } from "../lib/api.js";
import { UserSpaceModal } from "./UserSpaceModal.js";

// 自习室（M4）：列出所有用户 + 各自总体完成率，点某人打开他的空间（只读围观）。
// 产品意图：靠“被看见”的轻压力互相监督。

export function StudyRoom({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<StudyRoomItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // 当前正在查看的用户 id（null = 没打开弹窗）。
  const [viewingId, setViewingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .listUsers()
      .then((data) => active && setUsers(data.users))
      .catch(
        (err) =>
          active && setError(err instanceof ApiError ? err.message : "加载失败")
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-meadow" aria-hidden="true" />
        <h2 className="text-lg font-semibold">自习室</h2>
        <span className="ml-auto text-xs text-black/40">{users.length} 人</span>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-black/40">加载中…</p>
      ) : (
        // 用户卡片网格：默认单列，sm≥640 两列，lg≥1024 三列
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => setViewingId(u.id)}
              // text-left 让卡片内文字左对齐（button 默认居中）| hover:border-meadow 悬停高亮边框
              className="rounded-md border border-black/10 bg-paper/60 p-4 text-left transition hover:border-meadow"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium">{u.name}</span>
                {/* 标记“我自己”，避免围观自己时困惑 */}
                {u.id === currentUserId && (
                  <span className="rounded bg-meadow/15 px-1.5 py-0.5 text-xs text-meadow">
                    我
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-black/45">
                {u.routeCount} 条路线 · {u.completedNodes}/{u.totalNodes} 节点完成
              </p>
              {/* 总体完成率进度条 */}
              <div className="mt-3 flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-black/10">
                  <div
                    className="h-1.5 rounded-full bg-meadow transition-all"
                    style={{ width: `${u.completionRate}%` }}
                  />
                </div>
                <span className="text-xs font-semibold">
                  {u.completionRate}%
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-sm text-clay">{error}</p>}

      {/* 点某人后弹出他的空间（只读） */}
      {viewingId && (
        <UserSpaceModal
          userId={viewingId}
          currentUserId={currentUserId}
          onClose={() => setViewingId(null)}
        />
      )}
    </div>
  );
}
