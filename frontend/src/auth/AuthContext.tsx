import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import * as api from "../lib/api.js";
import type { User } from "../lib/api.js";

// 登录态管理。React 部分你熟，这里注释重点解释“为什么要有恢复登录态这一步”。
//
// 后端 token 存在 HttpOnly Cookie 里，前端 JS 读不到它（这是安全设计）。
// 所以前端刷新页面后，无法靠读 Cookie 判断“我登录了没”。
// 解决办法：启动时调一次 GET /api/me——带着 Cookie 问后端“我是谁”。
//   - 返回 user  => 已登录，恢复登录态
//   - 返回 401   => 未登录
// 这就是 HttpOnly Cookie 方案里“前端不碰 token，登录态以后端为准”的典型做法。

interface AuthContextValue {
  user: User | null;
  // loading 用来区分“正在问后端”和“确认未登录”，避免首屏闪现登录按钮。
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // 首次挂载时恢复登录态。
  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        // 401 或网络错误都当作未登录，不用报错打扰用户。
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.login({ email, password });
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (email: string, password: string, name: string) => {
      const data = await api.register({ email, password, name });
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  // useMemo 避免每次渲染都造一个新对象，减少下游无谓 re-render。
  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// 自定义 hook，组件里 useAuth() 就能拿到登录态和操作方法。
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth 必须在 AuthProvider 内部使用");
  }
  return ctx;
}
