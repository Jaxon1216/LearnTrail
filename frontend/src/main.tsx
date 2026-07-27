import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

// 找到 index.html 里的 #root，把 React 应用挂进去。
ReactDOM.createRoot(document.getElementById("root")!).render(
  // StrictMode 只在开发期帮助发现副作用问题，不会额外渲染到真实 DOM 结构里。
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
