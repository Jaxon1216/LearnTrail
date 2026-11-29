import { Flame, Heart } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type HotRoute } from "../lib/api.js";
import { UserSpaceModal } from "./UserSpaceModal.js";

// 全局热门排行榜（改造版）。按点赞数降序展示 TopN，点某条打开作者空间。

export function HotBoard({ currentUserId }: { currentUserId: string }) {
  const [routes, setRoutes] = useState<HotRoute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const { routes } = await api.getHotRoutes();
      setRoutes(routes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Flame className="h-5 w-5 text-clay" aria-hidden="true" />
        <h2 className="text-lg font-semibold">热门榜</h2>
        <span className="ml-auto text-xs text-black/40">按点赞数排序</span>
      </div>

      <ol className="mt-4 space-y-2">
        {routes.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => setViewingId(r.authorId)}
              className="flex w-full items-center gap-3 rounded-md border border-black/10 bg-paper/60 p-3 text-left transition hover:border-meadow"
            >
              {/* 名次徽标：前三名用暖色强调 */}
              <span
                className={
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                  (r.rank <= 3
                    ? "bg-clay text-white"
                    : "bg-black/10 text-black/50")
                }
              >
                {r.rank}
              </span>
              <div className="flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-xs text-black/45">
                  {r.authorName} · {r.completionRate}%
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm text-clay">
                <Heart className="h-4 w-4 fill-current" />
                {r.likeCount}
              </span>
            </button>
          </li>
        ))}
        {routes.length === 0 && (
          <li className="rounded-md bg-paper/70 px-3 py-3 text-sm text-black/40">
            还没有被点赞的路线，去自习室点赞别人的路线吧
          </li>
        )}
      </ol>

      {error && <p className="mt-3 text-sm text-clay">{error}</p>}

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
