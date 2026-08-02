# LearnTrail

LearnTrail 是一个「个人学习路线 + 多人自习室」的轻社区应用。项目目标是用一个自己每天会用的真实产品，串通 Node.js、TypeScript、Express、PostgreSQL、Redis、BullMQ 和单机部署等后端工程链路。

## 文档

- [产品需求文档](docs/product-requirements.md)：产品定位、目标用户、功能范围、迭代计划。
- [前端技术设计](docs/frontend-technical-design.md)：前端选型、页面结构、状态与接口协作、部署方式。
- [后端技术设计](docs/backend-technical-design.md)：后端架构、接口、鉴权、异步任务、部署与安全。
- [数据库设计](docs/database-design.md)：核心实体、Prisma 模型草案、索引与数据约束。
- [部署指南](docs/deployment-guide.md)：本地开发、ECS 部署、PM2、Nginx、Docker Compose、HTTPS 和 CI/CD 演进。
- [关键变更记录](docs/change-log.md)：按本地开发线和服务器部署线记录阶段性关键变更。

## 本地开发

```bash
npm install
cp .env.example .env
docker compose up -d
npm run db:generate
npm run db:validate
npm run db:push
npm run dev
```

默认服务：

- 前端：http://localhost:5173
- 后端：http://localhost:3000/api/health
