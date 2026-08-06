import { Activity, UserCog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./auth/AuthContext.js";
import { AuthModal } from "./components/AuthModal.js";
import { GoalsCard } from "./components/GoalsCard.js";
import { ProfileModal } from "./components/ProfileModal.js";
import { RoutesPanel } from "./components/RoutesPanel.js";
import * as api from "./lib/api.js";
import type { Goal, RouteListItem } from "./lib/api.js";

type HealthState =
  | { status: "checking" }
  | { status: "online"; service: string }
  | { status: "offline" };

export function App() {
  const { user, loading } = useAuth();
  const [health, setHealth] = useState<HealthState>({ status: "checking" });
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // 我的真实数据：目标 + 路线（含完成率）。
  const [goals, setGoals] = useState<Goal[]>([]);
  const [routes, setRoutes] = useState<RouteListItem[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error("health check failed");
        return response.json() as Promise<{ service: string }>;
      })
      .then((data) => active && setHealth({ status: "online", service: data.service }))
      .catch(() => active && setHealth({ status: "offline" }));
    return () => {
      active = false;
    };
  }, []);

  // 拉取“我的目标 + 路线”。登录后调用；子组件增删改后也调它刷新。
  const reload = useCallback(async () => {
    if (!user) return;
    const [g, r] = await Promise.all([api.listGoals(), api.listRoutes()]);
    setGoals(g.goals);
    setRoutes(r.routes);
  }, [user]);

  // 登录态就绪后加载数据；登出后清空。
  useEffect(() => {
    if (user) {
      void reload();
    } else {
      setGoals([]);
      setRoutes([]);
    }
  }, [user, reload]);

  return (
    <main className="min-h-screen bg-paper text-ink">
      {/* 页面主容器：
          mx-auto 水平居中 | w-full 占满宽 | max-w-6xl 最大宽度约 1152px（超过就留白不再拉伸）
          flex flex-col 纵向排列 | gap-6 子元素间距 24px | px-4 py-6 左右内边距 16px 上下 24px
          sm:px-6 lg:px-8 屏幕越大左右内边距越大（响应式：sm≥640px 用 24px，lg≥1024px 用 32px） */}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* 顶栏：默认竖排（手机），md≥768px 起横排且底对齐、两端分散
            border-b + border-black/10 底部一条 10% 黑的浅分隔线 | pb-5 底部内边距 20px */}
        <header className="flex flex-col gap-4 border-b border-black/10 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-medium text-meadow">LearnTrail</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-normal sm:text-4xl">
              我的学习路线
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-black/10 bg-white px-3 py-2 text-sm shadow-sm hover:border-meadow"
              >
                <UserCog className="h-4 w-4 text-meadow" />
                编辑资料
              </button>
            )}
            <UserArea onOpenAuth={() => setAuthOpen(true)} />
            <HealthBadge health={health} />
          </div>
        </header>

        {/* 未登录：引导登录。登录中：占位。已登录：真实数据面板。 */}
        {loading ? (
          <p className="py-20 text-center text-black/40">加载中…</p>
        ) : !user ? (
          <div className="rounded-lg border border-dashed border-black/15 bg-white py-20 text-center">
            <p className="text-black/60">登录后开始管理你的学习路线</p>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              // 主按钮样式：bg-meadow 绿底 white 白字 | px-5 py-2 内边距 | rounded-md 圆角 6px
              // text-sm font-medium 小号中等粗字 | transition 过渡动画 | hover:opacity-90 悬停变淡（等于 Less 的 &:hover{opacity:.9}）
              className="mt-4 rounded-md bg-meadow px-5 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              登录 / 注册
            </button>
          </div>
        ) : (
          // 主内容区：默认单列（手机竖排），md≥768px 起两栏
          // grid-cols-[1.6fr_1fr] 自定义两列宽度比 = 左栏(路线) : 右栏(目标) = 1.6 : 1
          <section className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
            <RoutesPanel routes={routes} onChanged={reload} />
            <aside className="grid content-start gap-4">
              <GoalsCard goals={goals} onChanged={reload} />
            </aside>
          </section>
        )}
      </div>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      {profileOpen && user && (
        <ProfileModal
          initialName={user.name}
          onClose={() => setProfileOpen(false)}
          onSaved={reload}
        />
      )}
    </main>
  );
}

function HealthBadge({ health }: { health: HealthState }) {
  const label =
    health.status === "online"
      ? `${health.service} online`
      : health.status === "offline"
        ? "API offline"
        : "Checking API";

  return (
    <div className="inline-flex w-fit items-center gap-2 rounded-md border border-black/10 bg-white px-3 py-2 text-sm shadow-sm">
      <Activity
        className={
          health.status === "online"
            ? "h-4 w-4 text-meadow"
            : health.status === "offline"
              ? "h-4 w-4 text-clay"
              : "h-4 w-4 text-black/45"
        }
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}

function UserArea({ onOpenAuth }: { onOpenAuth: () => void }) {
  const { user, loading, logout } = useAuth();

  if (loading) {
    return <span className="text-sm text-black/40">…</span>;
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={onOpenAuth}
        className="rounded-md bg-meadow px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
      >
        登录 / 注册
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-3 rounded-md border border-black/10 bg-white px-3 py-2 text-sm shadow-sm">
      <span className="font-medium">{user.name}</span>
      <button
        type="button"
        onClick={() => void logout()}
        className="text-black/45 hover:text-clay"
      >
        登出
      </button>
    </div>
  );
}
