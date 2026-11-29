# 关键变更记录

本文只记录会影响后续开发、部署和排查的关键变更，不记录每个临时命令和小修小补。

## 本地开发线

### M0 环境地基

- 建立 npm workspaces，根目录统一管理 `backend` 和 `frontend`。
- 使用 `.npmrc` 固定项目 npm 源，避免本机用户级 `~/.npmrc` 把内网源写入 lockfile。
- `package-lock.json` 改为公网源，保证 ECS 服务器可以执行 `npm ci`。
- 根目录 `.env.example` 作为环境变量模板，真实 `.env` 不提交 Git。
- Prisma 命令统一从仓库根目录执行：

```bash
npm run db:generate
npm run db:validate
npm run db:push
npm run db:migrate
```

### M1 本地验证链路

- 本地使用 Docker Compose 启动 PostgreSQL 和 Redis。
- 本地部署前验证命令固定为：

```bash
npm ci --include=dev
npm run db:validate
npm run db:generate
npm run db:push
npm run typecheck
npm test --workspace backend
npm run build
```

### M2 用户系统与迁移正规化

- 数据库从 `db:push` 模式切换为正规 Prisma 迁移：生成首份迁移 `init`（`backend/prisma/migrations/`），保留迁移历史，线上用 `npm run db:deploy`（`prisma migrate deploy`）。
- 新增基础设施：`lib/prisma.ts`（PrismaClient 单例，防热重载连接泄漏）、`lib/httpError.ts`（业务错误类型）、`middleware/error.ts`（统一错误处理，识别 zod / HttpError / 未知错误）、`lib/asyncHandler.ts`（兜住 async 路由抛错）。
- 实现自写鉴权：bcrypt 密码 hash（`lib/` + `services/auth.ts`）、JWT 签发校验（`lib/jwt.ts`）、HttpOnly Cookie 登录态（`lib/cookie.ts`）、`requireAuth` 中间件（`middleware/auth.ts`）。
- 新增接口：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/me`。
- 新增 `backend/src/auth.test.ts` 覆盖注册 / 登录 / /me / 登出全链路，8 个用例通过。
- 登录态验证命令：

```bash
npm run db:migrate        # 本地生成/应用迁移
npm run typecheck
npm test --workspace backend
```

### M3 学习路线（后端）

- 新增归属校验通用工具 `lib/ownership.ts`（`assertGoalOwner` / `assertRouteOwner` / `assertRouteExists` / `assertNodeInRoute`），统一“人人可看、只能改自己的”规则：查不到抛 404，非本人抛 403。
- 个人信息卡：`PUT /api/me/profile`，联系方式类型用 zod enum 收敛，类型与内容需同时填写（refine 联合校验）。
- 宏观目标：`GET/POST/PUT/DELETE /api/goals` + `PUT /api/goals/reorder`，业务约束“每人最多 5 个”，超限返回 409 `goal_limit_exceeded`。
- 学习路线：`GET/POST/GET :id/PUT/DELETE /api/routes` + `PUT /api/routes/reorder`，`category` 用 `z.nativeEnum(RouteCategory)`。详情接口“人人可看”，只校验存在不校验归属（为 M4 他人空间留口子）。
- 路线节点：`POST/PUT/DELETE /api/routes/:id/nodes/:nodeId` + `PATCH .../complete` + `PUT .../reorder`，用 `mergeParams` 子路由挂载；节点归属通过父路线判断。
- 完成率：`computeCompletionRate` 精确两位小数、`total=0` 特判返回 0；列表接口用 `groupBy` 聚合避免 N+1，详情接口内存计算。
- reorder 统一约定：前端传 `orderedIds` 全量数组，后端做一致性校验（顺带完成归属校验）+ `$transaction` 批量重写 `orderIndex`。
- 关键坑：`/reorder` 路由必须注册在 `/:id`、`/:goalId`、`/:nodeId` 之前，否则被动态参数吞掉。
- 新增测试 `goals.test.ts` / `routes.test.ts` / `profile.test.ts`，含归属校验、限额、reorder、完成率精度等，累计 25 个用例通过。

### M3 学习路线（前端）

- `lib/api.ts` 扩展 goals/routes/nodes/profile 的请求方法与类型（`Goal` / `RouteListItem` / `RouteDetail` / `RouteNode` / `ProfileUser`），复用现有 `apiFetch`（带 `credentials: include`、统一解析后端错误为 `ApiError`）。
- 新增组件：`GoalsCard`（宏观目标增删，满 5 个隐藏输入）、`RoutesPanel`（路线增删 + 完成率进度条 + 展开加载详情）、`NodesList`（节点增删 + 勾选完成切换）、`ProfileModal`（个人信息卡编辑）。
- `App.tsx` 顶掉写死的假数据：未登录显示引导登录页，已登录用 `Promise.all` 拉取目标+路线并组装面板；任何增删改后回调 `reload` 刷新，完成率随节点变更实时联动。
- 浏览器端到端实测通过：注册 → 建目标 → 建路线 → 加节点 → 勾选完成（0/1→1/1、完成率联动）→ 刷新数据持久。
- 本次前端未做拖拽排序（reorder 接口后端已就绪，前端后续可加）。

### M4 自习室互看

- 后端新增只读接口：`GET /api/users`（自习室列表）、`GET /api/users/:id`（他人空间），均需登录。落地“人人可看”的最后一块——任何登录用户都能围观别人的路线与完成率。
- 隐私处理：对外一律用 `PublicUser`（`services/users.ts`），只暴露用户主动填写的公开信息（姓名 / 学历 / 简介 / 联系方式），刻意剔除登录用 `email` 和 `password`。
- 自习室列表的总体完成率用“固定 3 次查询 + 内存聚合”算，避免按用户循环查库的 N+1：①查全部用户公开资料 → ②查全部路线的 `id + userId`（建 `routeId→userId` 映射）→ ③一次 `groupBy` 聚合 `routeId × completed` 的节点数，再在内存里汇总到人头。往返次数与用户 / 路线数量无关。
- 他人空间复用 M3 的 `listGoals` / `listRoutes`（它们只按 `userId` 过滤，天然支持看别人），用 `Promise.all` 并发拉目标 + 路线。
- 新增测试 `users.test.ts`：未登录 401、列表带总体完成率且不含 email、B 看 A 空间、用户不存在 404、非法 id 400，累计后端 30 个用例通过。
- 前端：`lib/api.ts` 扩展 `PublicUser` / `StudyRoomItem` / `UserSpace` 类型与 `listUsers` / `getUserSpace`；新增 `StudyRoom`（用户卡片网格 + 总体完成率，标记“我”）、`UserSpaceModal`（只读弹窗：信息卡 + 目标标签 + 路线，展开路线看只读节点，用小圆点区分完成态而非 checkbox）。`App.tsx` 加“我的路线 / 自习室”Tab 切换。
- 浏览器端到端实测通过：注册 Alice 造路线 + 节点（完成率 50%）→ 注册 Bob → 自习室看到两人及完成率 → 点开 Alice 空间 → 展开路线看到只读节点（完成态带删除线、无 checkbox / 删除按钮）。
- 至此第一阶段 MVP（M0–M4）全部完成：注册登录 → 建路线 → 加节点 → 标完成 → 进自习室看别人进度，最小闭环打通。

### M5 点赞 + 参考路线

- 新增 `services/likes.ts` + `routes/likes.ts`（挂 `/api`）：`POST/DELETE /api/routes/:id/like`、`POST/DELETE /api/routes/:id/reference`、`GET /api/references`。
- 学习点「反向归属校验」：M2–M4 都是“只能改自己的”，点赞相反——`likeRoute` 校验 `route.userId === userId` 则拒绝（`cannot_like_own` 400）。
- 点赞用 `$transaction` 双写：`like.create` + `Route.likeCount increment`；靠 `@@unique([userId,routeId])` 防重复，捕获 Prisma P2002 转 409。取消点赞用 `deleteMany` 幂等。
- 点赞成功后同步更新 Redis 热门榜 ZSET（`bumpHotScore`，见 M9）。
- `getUserSpace` 增加 `viewerId` 入参，用两次 `in` 查询（防 N+1）标记每条路线 `likedByMe` / `referencedByMe`。
- 关键坑：`likesRouter` 挂在 `/api` 前缀会前缀匹配所有 `/api/*`，因此**不能用 `router.use(requireAuth)` 全局守卫**（会误拦 `/api/pv`），改为每个具体路由单独挂 `requireAuth`。
- 前端：`UserSpaceModal` 每条路线加❤️点赞 / 🔖参考按钮（自己的路线禁用点赞）；新增 `ReferencesCard`（我的参考路线，可移除）。测试 `likes.test.ts` 7 例。

### M6 评论系统

- Schema 唯一变更：`Comment.parent` 自关联加 `onDelete: Cascade`（迁移 `comment_cascade`），删顶层评论时其一级回复级联删除。
- 新增 `services/comments.ts` + `routes/comments.ts`（`/api/routes/:id/comments` 子路由，`mergeParams`）：列表 / 发评论 / 删评论。
- 一次查出该路线全部评论，内存组装成“顶层 + 回复”两层树（防 N+1）。严格一级回复：`parentId` 指向的父评论其 `parentId` 必须为 null，否则 `reply_too_deep` 400。删评论走正向归属（只能删自己的，否则 403）。
- 前端：新增 `CommentsSection`，挂在他人空间展开的路线详情底部；回复缩进展示，只有自己的评论显示删除按钮。测试 `comments.test.ts` 4 例。

### M7 推荐学习资源

- 新增 `services/resources.ts` + `routes/resources.ts`（`/api/resources` CRUD + `/reorder`），完整复用 goals 的“归属 + orderIndex 末尾追加 + reorder 事务”套路；`assertResourceOwner` 加入 `lib/ownership.ts`。
- `type` 用 `z.nativeEnum(ResourceType)`；本轮只做用户全局资源（`routeId = null`）。`getUserSpace` 增加返回该用户公开资源。
- 前端：新增 `ResourcesCard`（我的路线页右栏，类型下拉 + Markdown 式链接重命名展示，URL 渲染成可点链接）；`UserSpaceModal` 加只读推荐资源区。测试 `resources.test.ts` 4 例。

### M8 PV 异步落库（BullMQ + 独立 Worker）

- 引入 `bullmq`（`ioredis` 已有）。新增 `lib/redis.ts`（ioredis 单例，照抄 Prisma 的 globalThis 防热重载套路，`maxRetriesPerRequest: null` 满足 BullMQ 要求）。
- 生产者 `queues/pvQueue.ts`：`enqueuePv` 把访问事件入队（O(1)，不阻塞主链路）。路由 `routes/pv.ts`（`POST /api/pv`，**匿名可打**：登录用户用 userId 作 visitorId，否则用 IP），入队即返回。
- 消费者 `worker.ts`（与 `server.ts` 平级的独立进程）：`Worker("pv")` 消费落库 `Visit` + 路线 `viewCount +1`。**容错**：`viewCount` 用 `updateMany`（路线可能已删，匹配 0 条不抛错）。优雅退出 `worker.close()`。
- 落库逻辑抽成 `persistVisit` 便于直接测试（不依赖 worker 端到端）。`package.json` 加 `worker` / `worker:start` 脚本。测试 `pv.test.ts` 3 例。

### M9 热门分类榜（Redis ZSET）

- 新增 `services/hotRank.ts`：每分类一个 ZSET（`hot:{category}`），member=routeId、score=热度。`bumpHotScore`（ZINCRBY，点赞 +1 / 取消 -1）、`getHotRoutes`（ZREVRANGE 取 TopN → 回 DB 补详情 → 按名次重排）、`recomputeHot`（从 DB `likeCount` 全量重建，pipeline 批量）。
- 双写：M5 点赞/取消同步更新 ZSET；`worker.ts` 用 BullMQ v6 的 `upsertJobScheduler` 每 60s 触发一次 `recomputeHot` 兜底纠偏。热度公式本轮简化为 `score = likeCount`（PV / 时间衰减留扩展点）。
- 路由 `routes/hot.ts`（`GET /api/hot?category=`）。前端新增 `HotBoard` + App 第三个 Tab「热门榜」，分类切换 + TopN 榜单，点条目打开作者空间。测试 `hot.test.ts` 3 例。

### M10 PV/UV 监控看板

- `services/visits.ts` 增 `getMyDashboard`：聚合我所有路线的 `viewCount` / `likeCount` 之和 + 路线数；粗略 UV 用 `visit.groupBy(visitorId)` 去重计数。路由挂在 `GET /api/me/dashboard`。
- 前端新增 `DashboardCard`（我的路线页右栏，2×2 指标：总访问 / 访客数 / 总点赞 / 路线数）。
- 浏览器端到端实测通过：Alice 建路线 → Bob 点赞（计数 1、热门榜出现、爱心实心）+ 设为参考（进 Bob 的参考列表）+ 评论 + 一级回复 → Alice 看板显示总访问 1 / 访客 1 / 点赞 1 / 路线 1（PV 经 worker 异步落库后聚合）。
- 至此第二 + 三阶段（M5–M10）完成；**M11 链接预渲染（可选加分项）本轮跳过**。累计后端测试 51 例通过。

### 产品语义调整（路线/节点/资源/点赞/榜单）

按产品反馈对已实现功能做了一轮语义重构（迁移 `product_semantics_refactor`）：

- **路线去分类**：建路线只填自定义名称，前端去掉分类下拉。`RouteCategory` 字段在 schema 保留（`@default(other)`）兼容历史，但接口 `category` 变为可选、前端不再暴露。索引从 `@@index([category, likeCount])` 改为 `@@index([likeCount])`。
- **节点可编辑**：前端 `NodesList` 给每个节点加 inline 编辑（标题 + 标签，铅笔图标进入编辑态，勾/叉保存或取消），调用已就绪的 `PUT /api/routes/:id/nodes/:nodeId`。
- **推荐资源挂节点**：`Resource` 加 `nodeId`（可空，`onDelete: Cascade`），接口从 `/api/resources` 改为 `/api/routes/:id/nodes/:nodeId/resources`（子路由 `mergeParams`），归属经父路线校验。资源随 `getRouteDetail` 按节点返回；前端在节点下就地增删/展示（URL 渲染成可点链接）。移除了旧的“用户全局资源卡”。
- **点赞放开 + 移除参考路线**：删除 `RouteReference` 表及“收藏别人路线 / 设为参考”全部逻辑与前端卡片。改为**所有别人的路线都可点赞**（仍禁止给自己点赞），点赞即计入排行榜。
- **全局排行榜**：热门榜从“按分类分桶”改为**单一全局榜**（Redis key `hot:all`），按点赞数降序。`bumpHotScore` / `getHotRoutes` / `recomputeHot` 去掉 category 参数；`GET /api/hot` 去掉 category query；前端 `HotBoard` 去掉分类切换标签。
- 测试相应更新（likes 去参考用例、hot 改全局、resources 改挂节点），后端 49 例通过。
- 浏览器端到端实测通过：建路线无分类下拉 → 节点改标题 → 节点下加 GitHub 资源 → 勾完成 100% → 他人点赞（计数 1、爱心实心，无“设为参考”）→ 全局热门榜出现该路线（无分类标签）→ 我的路线页右栏只剩看板 + 宏观目标。

## 服务器部署线

### M1 ECS 基础部署

- ECS 操作系统为 Ubuntu 22.04。
- 项目目录固定为 `/opt/learntrail`。
- PostgreSQL 和 Redis 由 Docker Compose 托管。
- Node API 当前由 PM2 托管，进程名为 `learntrail-api`。
- PM2 已配置 systemd 开机自启，进程列表通过 `pm2 save` 固化。
- Nginx 安装在宿主机，负责：
  - 托管 `/opt/learntrail/frontend/dist`
  - 将 `/api` 反向代理到 `http://127.0.0.1:3000/api`
- 域名 `learntrail.jiangxu.net` 通过 A 记录指向 ECS 公网 IP。
- 安全组当前只需要开放 `22` 和 `80`；配置 HTTPS 后再开放 `443`。
- 不开放 `3000`、`5432`、`6379` 到公网。

### M1 后续收尾

- 接入 HTTPS，计划使用 Certbot + Nginx。
- 补充 SSH 安全加固，例如密钥登录、禁用 root 密码登录、fail2ban。
- API Dockerfile 暂缓，等 M2 或 M1 收尾稳定后再把 API 从 PM2 迁移到 Docker Compose。

### Worker 进程部署（M8 起新增）

- 自 M8 起后端多了一个**独立的 worker 进程**（BullMQ 消费 PV 落库 + 每 60s 重算热门榜），与 API 进程分离。
- 线上需用 PM2 额外托管一个进程，建议进程名 `learntrail-worker`，启动命令 `npm run worker:start --workspace backend`（即 `node dist/worker.js`），并 `pm2 save` 固化。
- worker 与 API 共享同一 `.env`（同一 `REDIS_URL` / `DATABASE_URL`）。Redis 是二者通信的队列后端，务必先起 Redis。
- 部署更新流程：`git pull` → `npm ci` → `npm run build` → `npm run db:deploy` → `pm2 restart learntrail-api learntrail-worker`。

## 后续演进线

### API 容器化

- 新增 `backend/Dockerfile`。
- Compose 增加 `api` 服务。
- API 容器连接 PostgreSQL 时，`DATABASE_URL` 使用 Compose 服务名 `postgres`，不是 `localhost`。
- API 容器化后，PM2 不再托管 API，避免双重进程管理。

### CI/CD

- CI 阶段：自动安装依赖、类型检查、测试、构建、构建 Docker 镜像。
- 镜像仓库阶段：推送 API 镜像到 Docker Registry。
- CD 阶段：服务器通过 webhook、SSH 或脚本拉取镜像，并执行 `docker compose up -d`。
