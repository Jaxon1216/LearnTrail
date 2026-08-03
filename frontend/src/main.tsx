import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthContext.js";
import "./styles.css";

// 找到 index.html 里的 #root，把 React 应用挂进去。
ReactDOM.createRoot(document.getElementById("root")!).render(
  // StrictMode 只在开发期帮助发现副作用问题，不会额外渲染到真实 DOM 结构里。
  <React.StrictMode>
    {/* AuthProvider 包在最外层，让全应用都能用 useAuth 读登录态。 */}
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);
