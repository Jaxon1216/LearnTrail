import { Activity, BookOpenCheck, Route, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";

type HealthState =
  | { status: "checking" }
  | { status: "online"; service: string }
  | { status: "offline" };

const routes = [
  { name: "后端全栈", progress: 28, category: "backend" },
  { name: "英语输入输出", progress: 46, category: "english" },
  { name: "前端工程复盘", progress: 70, category: "frontend" }
];

const goals = ["暑期项目上线", "后端链路打通", "每周 5 次学习记录"];

export function App() {
  // health 用来展示前端是否能连通后端 API。
  const [health, setHealth] = useState<HealthState>({ status: "checking" });

  useEffect(() => {
    // 防止组件卸载后异步请求回来还继续 setState。
    let active = true;

    // 开发期这个 /api/health 会被 Vite 代理到 http://localhost:3000/api/health。
    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("health check failed");
        }
        return response.json() as Promise<{ service: string }>;
      })
      .then((data) => {
        if (active) {
          setHealth({ status: "online", service: data.service });
        }
      })
      .catch(() => {
        if (active) {
          setHealth({ status: "offline" });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-paper text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-black/10 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-medium text-meadow">LearnTrail</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-normal sm:text-4xl">
              我的学习路线
            </h1>
          </div>
          <HealthBadge health={health} />
        </header>

        <section className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
          <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">路线进度</h2>
                <p className="mt-1 text-sm text-black/60">
                  先把个人路线和节点闭环跑通，再扩展自习室互动。
                </p>
              </div>
              <Route className="h-6 w-6 text-meadow" aria-hidden="true" />
            </div>

            <div className="mt-5 space-y-4">
              {routes.map((item) => (
                <article key={item.name} className="rounded-md bg-paper/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-medium">{item.name}</h3>
                      <p className="text-sm text-black/55">{item.category}</p>
                    </div>
                    <span className="text-sm font-semibold">{item.progress}%</span>
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-black/10">
                    <div
                      className="h-2 rounded-full bg-meadow"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                </article>
              ))}
            </div>
          </div>

          <aside className="grid gap-4">
            <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="h-5 w-5 text-clay" aria-hidden="true" />
                <h2 className="text-lg font-semibold">宏观目标</h2>
              </div>
              <ul className="mt-4 space-y-3">
                {goals.map((goal) => (
                  <li
                    key={goal}
                    className="rounded-md border border-black/10 px-3 py-2 text-sm"
                  >
                    {goal}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <UsersRound className="h-5 w-5 text-meadow" aria-hidden="true" />
                <h2 className="text-lg font-semibold">自习室</h2>
              </div>
              <p className="mt-3 text-sm leading-6 text-black/60">
                MVP 会从用户列表和他人空间只读视图开始，让朋友之间可以互看路线完成率。
              </p>
            </section>
          </aside>
        </section>
      </div>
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
