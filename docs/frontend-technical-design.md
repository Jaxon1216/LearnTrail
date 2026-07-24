# 前端技术设计

## 1. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 框架 | Vite + React | 以 SPA 方式承载动态用户空间、路线详情、榜单等页面，构建产物由同机 Nginx 托管。 |
| 路由 | React Router | 在浏览器端处理 `/users/:id`、`/routes/:id` 等动态路由。 |
| 语言 | TypeScript | 复用已有前端 TS 能力，并让 API 类型更可控。 |
| 样式 | Tailwind CSS | 快速搭建学习路线、自习室、社区榜单等页面。 |
| 通信 | HTTP `/api` + Cookie | 前后端不互相 import，通过同源 `/api` 通信，登录态由 HttpOnly Cookie 承载。 |
| 部署 | Nginx 静态托管 | 前端 build 后输出静态资源，Nginx 托管页面并反代后端 API。 |

MVP 阶段不引入复杂 monorepo 工具。`frontend/` 是独立子项目，有自己的 `package.json`、安装命令和开发命令。

## 2. 页面结构

前端围绕「我的学习路线」「自习室」「社区榜单」「个人空间」组织。

| 页面 | 说明 |
| --- | --- |
| 登录 / 注册页 | 调用 `/api/auth/register` 和 `/api/auth/login`，登录态由后端写入 HttpOnly Cookie。 |
| 我的空间 | 展示个人信息卡、宏观目标、参考路线、我的所有学习路线。 |
| 路线编辑页 | 支持路线 CRUD、节点 CRUD、节点排序、节点完成状态切换。 |
| 自习室页 | 展示用户列表、完成率、最近路线，点击进入他人空间。 |
| 他人空间页 | 只读展示他人资料、路线、完成率、资源、评论入口。 |
| 热门分类榜 | 按分类查看热门参考路线，数据来自 `/api/rank`。 |
| 推荐资源区 | 维护或浏览 name-value 资源，支持展示名和链接分离。 |
| 评论区 | 展示路线评论，支持发布评论和一级回复。 |

## 3. 信息架构

建议首屏直接进入可用工作台，而不是营销型首页。

```text
frontend/src/
├── main.tsx
├── router.tsx
├── pages/
│   ├── LoginPage.tsx
│   ├── RegisterPage.tsx
│   ├── MySpacePage.tsx
│   ├── StudyRoomPage.tsx
│   ├── UserSpacePage.tsx
│   ├── RouteDetailPage.tsx
│   └── RankPage.tsx
├── components/
│   ├── auth/
│   ├── profile/
│   ├── routes/
│   ├── study-room/
│   ├── resources/
│   └── comments/
├── lib/
│   ├── api.ts
│   ├── auth.ts
│   └── types.ts
└── styles/
```

## 4. 状态与数据流

### 4.1 登录态

- 登录成功后后端写入 HttpOnly、Secure、SameSite=Lax Cookie。
- 前端不直接读取或保存 JWT。
- 后续 API 请求通过同源 Cookie 自动携带登录态。
- 未登录访问需要鉴权的页面时跳转登录页。
- 退出登录时调用后端登出接口清除 Cookie，并回到登录页。

### 4.2 路线编辑

路线编辑页需要维护三类状态：

- 服务端状态：路线、节点、目标、个人资料。
- 表单状态：新增或编辑路线、节点、目标。
- 交互状态：排序、完成状态切换、加载和错误提示。

节点完成后前端可以立即乐观更新 UI，再调用接口持久化；如果接口失败，需要回滚并提示。

### 4.3 自习室与他人空间

自习室页读取 `/api/users` 获取用户列表和基础完成率。点击某个用户后进入 `/api/users/:id` 的只读空间详情。

他人空间不展示编辑入口，但保留点赞、设为参考、评论等互动入口。后端负责鉴权和数据归属校验，前端只做入口显隐和交互提示。

### 4.4 热门榜与资源

热门榜通过 `/api/rank?category=前端` 读取 Redis 聚合后的结果。前端只负责分类切换和榜单展示，不在前端重新计算热度。

推荐资源先采用 Markdown 式链接重命名展示，也就是展示名和链接分离。链接预渲染成功后，可以补充标题、图片等预览信息；失败时保持纯链接。

## 5. API 协作

前端只依赖后端 HTTP API，不直接访问数据库、Redis 或队列。

| Method | Path | 前端用途 |
| --- | --- | --- |
| POST | `/api/auth/register`、`/api/auth/login` | 注册 / 登录 |
| GET / PUT | `/api/me`、`/api/me/profile` | 我的资料读取和更新 |
| GET / POST / PUT / DELETE | `/api/goals` | 宏观目标管理 |
| GET / POST / PUT / DELETE | `/api/routes` | 学习路线管理 |
| GET / POST / PUT / DELETE | `/api/routes/:id/nodes` | 路线节点管理 |
| POST / DELETE | `/api/routes/:id/like` | 点赞 / 取消点赞 |
| PUT | `/api/routes/:id/reference` | 设为 / 取消参考路线 |
| GET / POST / DELETE | `/api/routes/:id/comments` | 评论区 |
| GET / POST / PUT / DELETE | `/api/resources` | 推荐资源管理 |
| GET | `/api/rank?category=前端` | 热门分类榜 |
| GET | `/api/users`、`/api/users/:id` | 自习室和他人空间 |
| POST | `/api/track` | PV 埋点 |

## 6. 埋点

前端在以下场景调用 `/api/track`：

- 访问首页或自习室。
- 访问用户空间。
- 访问路线详情。

埋点请求不应阻塞主页面渲染。失败时前端静默降级，不影响用户操作。

## 7. 部署

前端构建为静态资源，由同机 Nginx 托管。

```text
Browser
  -> Nginx /
    -> frontend/dist static assets
    -> history fallback to index.html
  -> Nginx /api
    -> Express backend
```

同源部署可以避免 MVP 阶段额外处理 CORS。前端环境变量只保留公开配置，不存放密钥。

## 8. MVP 前端范围

MVP 优先完成：

- 登录 / 注册。
- 我的个人信息卡。
- 宏观目标管理。
- 我的学习路线和节点管理。
- 节点完成状态与完成率展示。
- 自习室用户列表。
- 他人空间只读查看。

MVP 后再做点赞、参考路线、评论、资源、热门榜和监控看板。
