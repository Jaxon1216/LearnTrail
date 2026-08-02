# 后端技术设计

## 1. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 语言 / 框架 | Node.js + TypeScript + Express | 复用 TS 能力，Express 生态资料丰富，适合学习后端全链路。 |
| 数据访问 | Prisma | 类型安全，负责 PostgreSQL schema、迁移和查询。 |
| 参数校验 | zod | 统一校验请求 body、query、params，并收敛枚举值。 |
| 日志 | pino | 输出结构化日志，便于线上排查请求、错误和 Worker 任务。 |
| 数据库 | PostgreSQL | 存储用户、路线、节点、点赞、评论、资源、访问记录等主数据。 |
| 缓存 / 状态 | Redis | 热门榜 ZSET、点赞计数、限流、结果缓存。 |
| 消息队列 | BullMQ | 第三阶段接入，用于 PV 落库、排行榜定时重算和链接预渲染。 |
| 鉴权 | 自写 JWT + bcrypt + HttpOnly Cookie | 亲手实现注册登录、密码 hash、JWT 签发和校验，同时避免前端直接持有 token。 |
| 部署 | Docker Compose / PM2 / Nginx | 单台阿里云 ECS。当前 M1 阶段 Docker Compose 托管 PostgreSQL 和 Redis，PM2 托管 Node API，Nginx 托管前端并反代 `/api`；后续再补 API Dockerfile。 |

## 2. 架构

采用 API、Worker、前端解耦。API 层负责收请求、鉴权、读写主库，并保持秒级响应；PV 落库、排行榜重算、链接抓取等重活在第三阶段交给 Worker 异步执行。MVP 先保证 PostgreSQL 同步写路径闭环。

```mermaid
flowchart TD
  FE[前端 Web 单页应用]
  subgraph SERVER[阿里云 ECS · 单机部署]
    NGINX[Nginx<br>托管前端静态资源 · 反代 /api · HTTPS]
    API[Express API 层<br>鉴权 / 路线 / 点赞 / 评论 / 埋点]
    WK[Worker 进程<br>PV 落库 · 链接抓取 · 排行榜重算]
    PG[PostgreSQL<br>用户 / 路线 / 节点 / 点赞 / 评论 / 资源]
    RD[Redis<br>热门榜 ZSET / 计数 / 队列 / 缓存]
    LOG[访问日志<br>PV 埋点缓冲]
  end
  EXT[第三方页面<br>链接预渲染抓取 og 元数据]
  FE -->|访问页面| NGINX
  NGINX -->|/api 反代| API
  API -->|读写主数据| PG
  API -->|PV/链接抓取任务入队| RD
  API -->|读热门榜/计数| RD
  RD -->|派发任务| WK
  WK -->|抓取 og 元数据| EXT
  WK -->|写聚合结果/预览| PG
  WK -->|更新排行榜 ZSET/计数| RD
  API -->|埋点写入| LOG
  LOG -->|定时批量入库| WK
```

## 3. 后端目录规划

后端是 monorepo 中的独立子项目，有自己的 `package.json`。

```text
backend/
├── package.json
├── prisma/
│   └── schema.prisma
└── src/
    ├── app.ts
    ├── middleware/
    │   ├── auth.ts
    │   └── error.ts
    ├── routes/
    │   ├── auth.ts
    │   ├── me.ts
    │   ├── routes.ts
    │   ├── social.ts
    │   ├── resources.ts
    │   ├── rank.ts
    │   └── track.ts
    ├── queue/
    │   ├── connection.ts
    │   ├── likeQueue.ts
    │   ├── pvQueue.ts
    │   └── previewQueue.ts
    ├── workers/
    │   ├── likeWorker.ts
    │   ├── pvWorker.ts
    │   ├── previewWorker.ts
    │   └── rankWorker.ts
    ├── services/
    │   ├── rank.ts
    │   ├── linkPreview.ts
    │   └── auth.ts
    ├── validators/
    └── config/
```

## 4. 鉴权与权限

### 4.1 注册登录

- 注册时使用 bcrypt 对密码 hash 后存库。
- 登录时校验密码，成功后签发 JWT。
- JWT 中至少包含 `userId` 和过期时间。
- 登录成功后通过 `Set-Cookie` 写入 HttpOnly、Secure、SameSite=Lax Cookie。
- 后续请求通过同源 Cookie 携带身份，前端不直接读取或保存 JWT。
- 退出登录时清除 Cookie。

### 4.2 数据归属校验

权限策略是人人可看，只能改自己的。

- 读取他人路线、个人空间、完成率：允许。
- 修改个人资料、宏观目标、自己的路线、自己的节点、自己的资源：只允许 owner。
- 点赞、评论、设为参考路线：登录后允许，但后端仍需按业务规则校验唯一性和数据存在性。

数据归属校验放在后端，不依赖前端按钮显隐。

## 5. API 设计

| Method | Path | 作用 |
| --- | --- | --- |
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录并写入 HttpOnly Cookie |
| POST | `/api/auth/logout` | 登出并清除 Cookie |
| GET | `/api/me` | 获取我的信息 |
| PUT | `/api/me/profile` | 更新个人信息卡 |
| GET | `/api/goals` | 获取我的宏观目标 |
| POST | `/api/goals` | 新增宏观目标 |
| PUT | `/api/goals/:goalId` | 更新宏观目标 |
| DELETE | `/api/goals/:goalId` | 删除宏观目标 |
| PUT | `/api/goals/reorder` | 宏观目标排序 |
| GET | `/api/routes` | 获取我的学习路线 |
| POST | `/api/routes` | 新增学习路线 |
| GET | `/api/routes/:id` | 获取路线详情 |
| PUT | `/api/routes/:id` | 更新学习路线 |
| DELETE | `/api/routes/:id` | 删除学习路线 |
| PUT | `/api/routes/reorder` | 路线排序 |
| POST | `/api/routes/:id/nodes` | 新增路线节点 |
| PUT | `/api/routes/:id/nodes/:nodeId` | 更新路线节点 |
| PATCH | `/api/routes/:id/nodes/:nodeId/complete` | 切换节点完成状态 |
| DELETE | `/api/routes/:id/nodes/:nodeId` | 删除路线节点 |
| PUT | `/api/routes/:id/nodes/reorder` | 路线节点排序 |
| POST | `/api/routes/:id/like` | 点赞 |
| DELETE | `/api/routes/:id/like` | 取消点赞 |
| POST | `/api/routes/:id/reference` | 设为参考路线 |
| DELETE | `/api/routes/:id/reference` | 取消参考路线 |
| GET | `/api/routes/:id/comments` | 获取路线评论 |
| POST | `/api/routes/:id/comments` | 新增路线评论 |
| DELETE | `/api/routes/:id/comments/:commentId` | 删除路线评论 |
| GET | `/api/resources` | 获取推荐资源 |
| POST | `/api/resources` | 新增推荐资源 |
| PUT | `/api/resources/:resourceId` | 更新推荐资源 |
| DELETE | `/api/resources/:resourceId` | 删除推荐资源 |
| GET | `/api/rank?category=前端` | 热门分类榜 |
| GET | `/api/users` | 自习室用户列表 |
| GET | `/api/users/:id` | 某人的空间，包含路线和完成率 |
| POST | `/api/track` | PV 埋点 |

## 6. 异步任务

项目刻意保留异步任务作为第三阶段训练点，用来练生产者、消费者、队列和定时任务。MVP 不让 BullMQ 进入主链路，先用 PostgreSQL 同步写保证产品闭环。

| 异步任务 | 流程 | 原因 |
| --- | --- | --- |
| PV 埋点 | 访问打点，写缓冲，BullMQ 定时批量落库并聚合成日 / 周统计。 | 埋点不能拖慢页面，批量写库更高效。 |
| 链接预渲染 | 新增资源链接，入队，Worker 抓取 og:title / og:image，写回缓存。 | 第三方页面慢且易失败，必须离线处理。 |
| 排行榜重算 | 定时任务综合点赞和近期 PV 重算热度，刷新 Redis 榜单。 | 练习 BullMQ repeat 定时任务。 |

## 7. Redis 使用

- BullMQ 队列连接。
- 热门榜 ZSET，例如按分类维护 `rank:routes:<category>`。
- 点赞数或访问数临时计数。
- 热门榜查询缓存。
- 可选的接口限流状态。

排行榜热度可以先按点赞数排序，第三阶段再升级为点赞数和近期 PV 综合计算。

## 8. 校验、错误与日志

- 每个写接口都用 zod 校验 body、params 和 query。
- `category`、`tag`、`type`、`targetType`、`contactType` 等字段使用 zod enum 或 Prisma enum 收敛取值。
- 统一错误处理中间件负责把业务错误、校验错误、未知错误转成一致的 JSON 响应。
- pino 记录请求 id、用户 id、接口耗时、错误栈和 Worker 任务结果。

## 9. 链接预渲染安全

链接预渲染是可选加分项。实现时必须异步执行，不能阻塞主请求。

安全要求： 

- 设置请求超时。
- 限制响应体大小。
- 禁止抓取内网地址、本机地址和保留地址段。
- 只允许 HTTP / HTTPS。
- 抓取失败时回退纯链接，不影响资源保存。

## 10. 部署

目标服务器为阿里云 ECS，Ubuntu 22.04，2 核 4G，公网 IP。前后端同机，复用已有域名。

M1 阶段先采用过渡方案跑通部署链路：

- Docker Compose 只托管 PostgreSQL 和 Redis。
- Node API 由 PM2 在宿主机托管，进程名为 `learntrail-api`。
- 前端 `npm run build` 后生成 `frontend/dist`，由宿主机 Nginx 托管。
- Nginx 同时把 `/api` 反向代理到 `http://127.0.0.1:3000/api`。
- 域名使用 A 记录指向 ECS 公网 IP，HTTPS 后续使用 Certbot 接入。

1. SSH 登录服务器，安装 Docker 和 Docker Compose。
2. 使用 `docker-compose.yml` 拉起 PostgreSQL 和 Redis。
3. M1 当前后端通过 PM2 启动；后续规范化阶段再补 `backend/Dockerfile` 并改为 Docker Compose 启动 API。
4. 前端 build 出静态资源，交同机 Nginx 托管。
5. Nginx 同时反代后端 `/api`，同源部署，天然免 CORS。
6. 配置域名和 HTTPS。

后续 API 容器化时，需要新增 `backend/Dockerfile`，并在 Compose 中增加 `api` 服务。容器内访问 PostgreSQL 时，`DATABASE_URL` 的主机名应使用 Compose 服务名 `postgres`，不能使用 `localhost`。

安全红线：

- PostgreSQL 5432 和 Redis 6379 端口绝不对公网开放。
- 只允许容器内网互通数据库和 Redis。
- 禁用 root 密码登录，改为密钥登录。
- 安全组只开放必要端口。
- 建议安装 fail2ban。

## 11. MVP 后端范围

MVP 优先完成：

- Docker Compose 启动 PostgreSQL 和 Redis。
- Express 服务启动和健康检查。
- Prisma 连接和迁移。
- 注册 / 登录。
- HttpOnly Cookie 登录态、JWT 中间件和数据归属校验。
- zod 请求校验、统一错误处理中间件和 pino 日志。
- 宏观目标、路线、节点 CRUD。
- 完成率计算。
- 用户列表和他人空间只读接口。

点赞、评论、资源、热门榜、PV 和链接预渲染放在第二、三阶段。
