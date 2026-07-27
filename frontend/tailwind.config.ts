import type { Config } from "tailwindcss";
// 管线
// 组件 className
//   -> tailwind.config.ts 决定扫描范围和主题
//   -> styles.css 提供 @tailwind 生成入口
//   -> postcss.config.js 调 tailwindcss 插件展开 CSS
//   -> Vite 处理并注入页面
//   -> 浏览器应用真实 CSS


export default {
  // Tailwind 只扫描这些文件里的 className，没被扫描到的类不会生成 CSS。
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // 自定义项目语义色，组件里可以写 text-ink、bg-paper、text-meadow。
      colors: {
        ink: "#202124",
        paper: "#f7f5ef",
        meadow: "#2f7d5b",
        clay: "#b8654b"
      }
    }
  },
  // 当前没有额外 Tailwind 插件，后续需要表单/排版能力时再加。
  plugins: []
} satisfies Config;
