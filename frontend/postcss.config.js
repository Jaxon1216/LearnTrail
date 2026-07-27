export default {
  plugins: {
    // Tailwind 在 PostCSS 阶段把 @tailwind 指令展开成真实 CSS。
    tailwindcss: {},
    // 自动补浏览器兼容前缀，例如部分场景下的 -webkit-。
    autoprefixer: {}
  }
};
