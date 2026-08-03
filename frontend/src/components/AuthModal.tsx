import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext.js";
import { ApiError } from "../lib/api.js";

// 登录/注册弹窗。React 表单你熟，注释重点在“和后端约定对齐的地方”。

type Mode = "login" | "register";

export function AuthModal({ onClose }: { onClose: () => void }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  // error 直接展示后端返回的 message，前端不用自己拼错误文案。
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    // 前端做一层轻校验，规则和后端 validators/auth.ts 对齐（密码≥6、昵称1-20）。
    // 后端仍会再校验一遍——前端校验只是体验优化，不能替代后端校验。
    if (password.length < 6) {
      setError("密码至少 6 位");
      return;
    }
    if (mode === "register" && name.trim().length === 0) {
      setError("昵称不能为空");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      // 成功后关闭弹窗，登录态已由 Context 更新。
      onClose();
    } catch (err) {
      // 后端错误（如“邮箱或密码错误”“该邮箱已被注册”）是 ApiError，直接取 message 展示。
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("网络异常，请稍后重试");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    // 遮罩层：点击空白处关闭。
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      {/* stopPropagation 防止点击卡片本身冒泡到遮罩导致误关。 */}
      <div
        className="w-full max-w-sm rounded-lg bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {mode === "login" ? "登录" : "注册"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-black/40 hover:text-black/70"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm text-black/60">邮箱</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
              placeholder="you@example.com"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="mb-1 block text-sm text-black/60">昵称</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
                placeholder="你的昵称"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm text-black/60">密码</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
              placeholder="至少 6 位"
            />
          </div>

          {error && <p className="text-sm text-clay">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-meadow py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "提交中…" : mode === "login" ? "登录" : "注册"}
          </button>
        </form>

        <div className="mt-4 text-center text-sm text-black/55">
          {mode === "login" ? "还没有账号？" : "已有账号？"}
          <button
            type="button"
            onClick={() => {
              // 切换模式时清空错误，避免旧错误残留。
              setMode(mode === "login" ? "register" : "login");
              setError(null);
            }}
            className="ml-1 font-medium text-meadow hover:underline"
          >
            {mode === "login" ? "去注册" : "去登录"}
          </button>
        </div>
      </div>
    </div>
  );
}
