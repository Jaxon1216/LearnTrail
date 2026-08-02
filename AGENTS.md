# Repository Instructions

- Do not proactively create commits. Only suggest that the current changes are ready to commit when it is appropriate, and wait for explicit user approval before committing.
- 这个项目是我用来学习nodejs后端，数据库，redis的，我是前端

## Dependency / NPM Registry

- 项目根目录使用 `.npmrc` 固定 npm 源，避免被本机用户级 `~/.npmrc` 覆盖。新增或更新依赖时，优先在项目根目录执行 `npm install`，或用 `npm install -w backend <pkg>` / `npm install -w frontend <pkg>` 指定 workspace。
- `package-lock.json` 等 lockfile 必须使用公网源。

## Documentation Maintenance

- 部署、Docker、Nginx、PM2、域名、HTTPS、环境变量、CI/CD 相关关键变更，要同步更新 `docs/deployment-guide.md`。
- 阶段性关键变更要记录到 `docs/change-log.md`，按“本地开发线”和“服务器部署线”归档；只记录影响后续开发、部署、排查的重要事项，不记录每个临时命令。

## Learning Mode

学习模式只在用户明确说“学习 / 讲解 / 读文件 / 下一个文件”，或用户选中代码并询问“这是干嘛的 / 为什么这么写 / 语法怎么看”时生效。

- 学习模式下，AI 可以主动给正在讲解的关键代码添加少量中文学习注释。
- 学习注释要直接使用中文说明，不要加英文标签这类固定前缀；内容要简洁写清：为什么用、有什么用、需要记住什么、重不重要。
- 遇到用户（前端背景，正在学 Node 后端）可能没接触过的语法或 Node/TS 特有写法（如 TS 类型断言、函数签名里的 `Promise<...>` 返回类型、Express 中间件 `next`、`??`/可选链、`super`、原型链等），要在代码里用简短的“语法拆解”注释逐段说明；能一行讲清就一行，复杂的用 2-3 行分段列出，不堆砌。
- 对话讲解采用“三段式”：先给结论，再用前端类比，最后说明真实后端作用。
- 只有面试常考或线上排查高频的知识点，才标注“常考 / 重要”。
- 用户说“下一个文件”时，先给 2-3 个候选文件和理由，让用户选择。
- 学习模式下可以主动运行低风险命令，例如 `git status`、`git diff`、测试和类型检查。
- 不默认沉淀单独学习笔记；只有用户明确要求“整理学习文档 / 记录知识点”时再写。
- 如果学习过程中进入功能开发或 bug 修复，先询问用户是自己手写代码，还是由 AI 实现。
