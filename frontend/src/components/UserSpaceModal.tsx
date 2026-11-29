import {
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Heart,
  Link2,
  Mail,
  X
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { ApiError, type RouteDetail, type UserSpace } from "../lib/api.js";
import { CommentsSection } from "./CommentsSection.js";

// 他人空间弹窗（只读围观）。看别人的信息卡、目标、路线、完成率、节点与节点资源。
// 可以给别人的路线点赞。展开路线时按需拉详情（含节点 + 节点上的资源）。

// 联系方式类型的展示名。
const CONTACT_LABELS: Record<string, string> = {
  wx: "微信",
  qq: "QQ",
  github: "GitHub",
  email: "邮箱"
};

// 资源类型展示名。
const RESOURCE_TYPE_LABELS: Record<string, string> = {
  github: "GitHub",
  book: "书籍",
  blogger: "博主",
  course: "课程",
  link: "链接"
};

export function UserSpaceModal({
  userId,
  currentUserId,
  onClose
}: {
  userId: string;
  currentUserId: string;
  onClose: () => void;
}) {
  const [space, setSpace] = useState<UserSpace | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 当前展开的路线 id + 它的详情（节点）。
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RouteDetail | null>(null);

  // 拉这个用户的空间（信息卡 + 目标 + 路线）。抽成 useCallback，点赞/参考后可复用来刷新。
  const loadSpace = useCallback(async () => {
    try {
      const data = await api.getUserSpace(userId);
      setSpace(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    }
  }, [userId]);

  useEffect(() => {
    void loadSpace();
    // 打开某人空间：打一次 user PV（M8）。失败静默。
    api.recordPv("user", userId);
  }, [loadSpace, userId]);

  // 是否在看自己的空间：自己的路线不能点赞（后端也会拦，这里先禁用按钮提升体验）。
  const isSelf = userId === currentUserId;

  // 点赞 / 取消点赞：切换后重拉空间，likeCount 与按钮态跟着更新。
  async function toggleLike(routeId: string, likedByMe: boolean) {
    setError(null);
    try {
      if (likedByMe) await api.unlikeRoute(routeId);
      else await api.likeRoute(routeId);
      await loadSpace();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败");
    }
  }

  // 展开路线时拉详情（复用 GET /api/routes/:id，人人可看）。
  const loadDetail = useCallback(async (routeId: string) => {
    try {
      const { route } = await api.getRoute(routeId);
      setDetail(route);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载详情失败");
    }
  }, []);

  useEffect(() => {
    if (expandedId) {
      void loadDetail(expandedId);
      // 展开某条路线：打一次 route PV（M8）。
      api.recordPv("route", expandedId);
    } else setDetail(null);
  }, [expandedId, loadDetail]);

  return (
    // 遮罩层：fixed inset-0 铺满视口 | bg-black/40 半透明黑 | z-50 盖在最上层
    // flex items-center justify-center 让弹窗居中 | p-4 防止小屏贴边
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      {/* 弹窗主体：max-w-lg 限宽 | max-h-[85vh] 最高 85% 视口高 | overflow-y-auto 内容超出可滚动
          stopPropagation 阻止点击弹窗内部时冒泡到遮罩导致误关 */}
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-semibold">
            {space ? `${space.user.name} 的空间` : "加载中…"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-black/30 hover:text-black/60"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-clay">{error}</p>}

        {space && (
          <div className="mt-4 space-y-5">
            {/* 信息卡：学历 + 简介 + 联系方式 */}
            <section className="rounded-md bg-paper/70 p-4 text-sm">
              {space.user.education && (
                <p className="flex items-center gap-2 text-black/70">
                  <GraduationCap className="h-4 w-4 text-meadow" />
                  {space.user.education}
                </p>
              )}
              {space.user.bio && (
                <p className="mt-2 text-black/60">{space.user.bio}</p>
              )}
              {space.user.contactType && space.user.contactValue && (
                <p className="mt-2 flex items-center gap-2 text-black/60">
                  <Mail className="h-4 w-4 text-black/40" />
                  {CONTACT_LABELS[space.user.contactType] ??
                    space.user.contactType}
                  ：{space.user.contactValue}
                </p>
              )}
              {!space.user.education &&
                !space.user.bio &&
                !space.user.contactValue && (
                  <p className="text-black/40">这个人还没填写个人信息</p>
                )}
            </section>

            {/* 宏观目标：纯标签展示 */}
            {space.goals.length > 0 && (
              <section>
                <h3 className="text-sm font-medium text-black/50">宏观目标</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {space.goals.map((goal) => (
                    <span
                      key={goal.id}
                      className="rounded-full bg-clay/10 px-3 py-1 text-sm text-clay"
                    >
                      {goal.title}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* 学习路线：只读，可展开看节点 */}
            <section>
              <h3 className="text-sm font-medium text-black/50">学习路线</h3>
              <div className="mt-2 space-y-2">
                {space.routes.map((route) => {
                  const expanded = expandedId === route.id;
                  return (
                    <article
                      key={route.id}
                      className="rounded-md bg-paper/70 p-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expanded ? null : route.id)
                        }
                        className="flex w-full items-center gap-2 text-left"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4 text-black/40" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-black/40" />
                        )}
                        <div className="flex-1">
                          <h4 className="font-medium">{route.name}</h4>
                          <p className="text-xs text-black/50">
                            {route.completedNodes}/{route.totalNodes} 完成
                          </p>
                        </div>
                        <span className="text-sm font-semibold">
                          {route.completionRate}%
                        </span>
                      </button>

                      {/* 完成率进度条 */}
                      <div className="mt-2 h-1.5 rounded-full bg-black/10">
                        <div
                          className="h-1.5 rounded-full bg-meadow transition-all"
                          style={{ width: `${route.completionRate}%` }}
                        />
                      </div>

                      {/* 点赞行。看自己空间时禁用点赞（后端也会拦）。 */}
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => toggleLike(route.id, route.likedByMe)}
                          title={isSelf ? "不能给自己的路线点赞" : ""}
                          className={
                            "inline-flex items-center gap-1 transition disabled:opacity-40 " +
                            (route.likedByMe
                              ? "text-clay"
                              : "text-black/45 hover:text-clay")
                          }
                        >
                          {/* fill-current：已赞时把爱心填成实心（用当前文字色填充） */}
                          <Heart
                            className={
                              route.likedByMe ? "h-4 w-4 fill-current" : "h-4 w-4"
                            }
                          />
                          {route.likeCount}
                        </button>
                      </div>

                      {/* 展开：只读节点列表 + 评论区 */}
                      {expanded && detail && detail.id === route.id && (
                        <>
                          <ul className="mt-3 space-y-2">
                            {detail.nodes.map((node) => (
                              <li key={node.id} className="text-sm">
                                <div className="flex items-center gap-2">
                                  {/* 只读小圆点：完成绿、未完成灰 */}
                                  <span
                                    className={
                                      node.completed
                                        ? "h-2 w-2 rounded-full bg-meadow"
                                        : "h-2 w-2 rounded-full bg-black/20"
                                    }
                                  />
                                  <span
                                    className={
                                      node.completed
                                        ? "text-black/35 line-through"
                                        : ""
                                    }
                                  >
                                    {node.title}
                                  </span>
                                </div>
                                {/* 节点上的推荐资源（只读） */}
                                {(node.resources ?? []).length > 0 && (
                                  <ul className="mt-1 space-y-0.5 pl-4">
                                    {(node.resources ?? []).map((r) => (
                                      <li
                                        key={r.id}
                                        className="flex items-center gap-1.5 text-xs"
                                      >
                                        <Link2 className="h-3 w-3 text-black/30" />
                                        <span className="rounded bg-paper px-1 py-0.5 text-black/45">
                                          {RESOURCE_TYPE_LABELS[r.type] ?? r.type}
                                        </span>
                                        {/^https?:\/\//i.test(r.value) ? (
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
                                            <span className="ml-1 text-black/35">
                                              （{r.value}）
                                            </span>
                                          </span>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </li>
                            ))}
                            {detail.nodes.length === 0 && (
                              <li className="text-sm text-black/40">
                                还没有节点
                              </li>
                            )}
                          </ul>
                          <CommentsSection routeId={route.id} />
                        </>
                      )}
                    </article>
                  );
                })}
                {space.routes.length === 0 && (
                  <p className="rounded-md bg-paper/70 px-3 py-3 text-sm text-black/40">
                    还没有公开的学习路线
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
