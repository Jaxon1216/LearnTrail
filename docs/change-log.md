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
