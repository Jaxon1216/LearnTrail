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
