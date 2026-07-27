import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // 接入 React 插件，支持 JSX、React Refresh 等开发体验。
  plugins: [react()],
  server: {
    // 前端开发服务器端口，浏览器默认访问 http://localhost:5173。
    port: 5173,
    proxy: {
      // 开发期把 /api 请求代理到后端，前端代码就可以直接 fetch("/api/xxx")。
      "/api": "http://localhost:3000"
    }
  }
});
