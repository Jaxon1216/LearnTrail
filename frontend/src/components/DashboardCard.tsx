import { BarChart3, Eye, Heart, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import * as api from "../lib/api.js";
import { ApiError, type Dashboard } from "../lib/api.js";

// 我的运营看板（M10）。展示总访问量 / 总点赞 / 粗略 UV / 路线数。
// 数据来自 GET /api/me/dashboard，其中访问量由 PV 异步落库后聚合而来。

export function DashboardCard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getDashboard()
      .then((d) => active && setData(d))
      .catch(
        (err) =>
          active && setError(err instanceof ApiError ? err.message : "加载失败")
      );
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-meadow" aria-hidden="true" />
        <h2 className="text-lg font-semibold">我的数据</h2>
      </div>

      {data ? (
        // 2×2 指标网格。每个格子一个图标 + 数字 + 说明。
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Metric icon={<Eye className="h-4 w-4" />} value={data.totalViews} label="总访问" />
          <Metric icon={<Users className="h-4 w-4" />} value={data.uv} label="访客数" />
          <Metric icon={<Heart className="h-4 w-4" />} value={data.totalLikes} label="总点赞" />
          <Metric icon={<BarChart3 className="h-4 w-4" />} value={data.routeCount} label="路线数" />
        </div>
      ) : (
        <p className="mt-4 text-sm text-black/40">加载中…</p>
      )}

      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
    </section>
  );
}

function Metric({
  icon,
  value,
  label
}: {
  icon: ReactNode;
  value: number;
  label: string;
}) {
  return (
    <div className="rounded-md bg-paper/60 p-3">
      <div className="flex items-center gap-1.5 text-black/45">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
