# 部署指南

本文记录 LearnTrail 当前的部署方式和后续演进方向。当前阶段以单台阿里云 ECS 跑通 M1 部署链路为目标，先保证公网可访问、后端健康检查可用、数据库和 Redis 持久运行；后续再逐步把 API 容器化、补充 CI/CD。

## 1. 当前 M1 部署形态

当前线上部署采用过渡方案：

```text
Browser
  -> Nginx :80
    -> /      -> /opt/learntrail/frontend/dist
    -> /api   -> http://127.0.0.1:3000/api

PM2
  -> node /opt/learntrail/backend/dist/server.js

Docker Compose
  -> PostgreSQL
  -> Redis
```

各组件职责如下：

| 组件 | 当前职责 |
| --- | --- |
| Docker Compose | 只负责拉起 PostgreSQL 和 Redis。 |
| PM2 | 托管 Node API 进程，让后端在服务器后台常驻运行。 |
| Nginx | 托管前端 `frontend/dist`，并把 `/api` 反向代理到 3000 端口。 |
| Vercel DNS | 子域名 A 记录指向 ECS 公网 IP。 |

当前 API 还没有 Dockerfile，后端应用不是容器运行，而是由 PM2 在宿主机上运行。这是 M1 阶段为了先跑通部署链路采用的过渡方案。

## 2. 本地开发流程

本地开发优先使用根目录命令，避免子目录和根目录 `.env` 读取不一致。

```bash
npm ci --include=dev
cp .env.example .env
docker compose up -d
npm run db:generate
npm run db:validate
npm run db:push
npm run dev
```

默认地址：

```text
前端：http://localhost:5173
后端：http://localhost:3000/api/health
```

本地验证命令：

```bash
npm run typecheck
npm test --workspace backend
npm run build
curl http://localhost:3000/api/health
```

## 3. 服务器部署流程

服务器代码目录：

```text
/opt/learntrail
```

部署更新流程：

```bash
cd /opt/learntrail
git pull
npm ci --include=dev
npm run db:generate
npm run db:deploy
npm run build
pm2 restart learntrail-api
systemctl reload nginx
```

> M2 起数据库改用正规 Prisma 迁移：本地用 `npm run db:migrate` 生成迁移文件并提交 Git，线上用 `npm run db:deploy`（`prisma migrate deploy`）只应用已提交的迁移，不再用 `db:push` 直接改线上库。

首次启动 API：

```bash
cd /opt/learntrail
pm2 start backend/dist/server.js --name learntrail-api --cwd /opt/learntrail
pm2 save
```

PM2 开机自启：

```bash
pm2 startup systemd -u root --hp /root
pm2 save
systemctl status pm2-root --no-pager
```

## 4. Nginx 配置

当前服务器使用宿主机 Nginx。配置文件：

```text
/etc/nginx/sites-available/learntrail
```

当前配置形态：

```nginx
server {
    listen 80;
    server_name learntrail.jiangxu.net;

    root /opt/learntrail/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

修改配置后先校验，再重载：

```bash
nginx -t
systemctl reload nginx
```

## 5. 常用排查命令

后端进程：

```bash
pm2 status
pm2 logs learntrail-api --lines 80 --nostream
curl http://localhost:3000/api/health
```

Nginx：

```bash
nginx -t
systemctl status nginx --no-pager
curl http://localhost/api/health
curl -I http://localhost
```

端口监听：

```bash
ss -lntp | grep ':80'
ss -lntp | grep ':3000'
```

Docker Compose：

```bash
cd /opt/learntrail
docker compose ps
docker compose logs -f
```

`docker compose` 默认从当前目录读取 `docker-compose.yml`。如果在 `/root` 目录执行，会报 `no configuration file provided: not found`。

公网验证：

```bash
curl -I http://learntrail.jiangxu.net
curl http://learntrail.jiangxu.net/api/health
```

访问 80 端口应使用：

```text
http://learntrail.jiangxu.net
http://learntrail.jiangxu.net:80
```

不要写成 `/80`，`/80` 是 URL 路径，不是端口。

## 6. 安全边界

安全组当前只应开放：

```text
22   SSH
80   HTTP
443  HTTPS，配置证书后开放
```

不要对公网开放：

```text
3000  Node API
5432  PostgreSQL
6379  Redis
```

公网流量只进入 Nginx，Nginx 再在服务器内部反代到 Node API。

## 7. 域名和 HTTPS

域名解析使用 A 记录：

```text
learntrail.jiangxu.net  A  39.105.5.55
```

验证 DNS：

```bash
dig learntrail.jiangxu.net +short
```

HTTPS 后续使用 Certbot 接入：

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d learntrail.jiangxu.net
```

配置 HTTPS 前需要：

- 域名解析已生效。
- 安全组开放 80 和 443。
- Nginx 的 `server_name` 已配置为真实域名。

## 8. Dockerfile 与 Compose 的关系

`Dockerfile` 负责定义一个服务如何被构建成镜像，例如 Node API 镜像。

`docker-compose.yml` 负责编排多个服务如何一起运行，例如 PostgreSQL、Redis、API、Worker。

当前项目只有 `docker-compose.yml`，且只编排 PostgreSQL 和 Redis。后续 API 容器化时会新增 `backend/Dockerfile`，并在 Compose 中增加 API 服务。

目标形态示意：

```yaml
api:
  build:
    context: .
    dockerfile: backend/Dockerfile
  env_file:
    - .env
  ports:
    - "127.0.0.1:3000:3000"
  depends_on:
    postgres:
      condition: service_healthy
    redis:
      condition: service_healthy
  restart: unless-stopped
```

注意：API 容器连接 PostgreSQL 时，`DATABASE_URL` 里的主机名应使用 Compose 服务名 `postgres`，不能用 `localhost`。

```text
postgresql://learntrail:learntrail@postgres:5432/learntrail?schema=public
```

容器里的 `localhost` 指 API 容器自身，不是 PostgreSQL 容器。

## 9. CI/CD 演进方向

当前是手动部署：

```text
本地 push -> 服务器 git pull -> npm ci -> build -> pm2 restart -> nginx reload
```

后续建议分阶段演进：

1. 新增 API Dockerfile，让 API 由 Compose 托管，替代 PM2。
2. 接入 GitHub Actions，自动执行 typecheck、test、build。
3. CI 构建 Docker 镜像并推送到镜像仓库。
4. CD 通过 webhook、SSH 或部署脚本触发服务器 `docker compose pull && docker compose up -d`。

CI 主要负责检查和构建；CD 主要负责把构建产物部署到服务器。
