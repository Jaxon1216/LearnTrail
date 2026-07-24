# 数据库设计

## 1. 数据库选型

主数据库使用 PostgreSQL，数据访问层使用 Prisma。PostgreSQL 负责持久化用户、学习路线、节点、互动、资源和访问记录；Redis 只承载队列、排行榜、计数和缓存，不作为主数据源。

## 2. 核心实体

| 实体 | 说明 |
| --- | --- |
| `User` | 用户账号、个人资料、联系方式。 |
| `MacroGoal` | 用户宏观目标，每人最多 5 个。 |
| `Route` | 学习路线，包含分类、排序、点赞数、访问数、参考路线标记。 |
| `RouteNode` | 路线节点，包含标题、标签、截止日期、完成状态和排序。 |
| `RouteReference` | 用户参考某条路线的关系。 |
| `Like` | 用户对路线的点赞，每个用户对每条路线最多一条记录。 |
| `Comment` | 路线评论，支持一级回复和自关联回复关系。 |
| `Resource` | 推荐学习资源，支持挂到用户全局或具体路线。 |
| `Visit` | PV 埋点记录，用于后续批量落库和聚合；粗略 UV 后续按 visitor 标识扩展。 |

## 3. Prisma 模型草案

```prisma
model User {
  id           String      @id @default(cuid())
  email        String      @unique
  password     String
  name         String
  education    String?
  bio          String?
  contactType  String?
  contactValue String?
  goals        MacroGoal[]
  routes       Route[]
  references   RouteReference[]
  likes        Like[]
  comments     Comment[]
  resources    Resource[]
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt
}

model MacroGoal {
  id         String   @id @default(cuid())
  userId     String
  title      String
  orderIndex Int      @default(0)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, orderIndex])
}

model Route {
  id          String      @id @default(cuid())
  userId      String
  name        String
  category    RouteCategory
  orderIndex  Int         @default(0)
  likeCount   Int         @default(0)
  viewCount   Int         @default(0)
  nodes       RouteNode[]
  references  RouteReference[]
  likes       Like[]
  comments    Comment[]
  resources   Resource[]
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt
  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, orderIndex])
  @@index([category, likeCount])
}

model RouteNode {
  id         String    @id @default(cuid())
  routeId    String
  title      String
  tag        RouteNodeTag
  deadline   DateTime?
  completed  Boolean   @default(false)
  orderIndex Int       @default(0)
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt
  route      Route     @relation(fields: [routeId], references: [id], onDelete: Cascade)

  @@index([routeId, orderIndex])
  @@index([routeId, completed])
}

model RouteReference {
  id        String   @id @default(cuid())
  userId    String
  routeId   String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  route     Route    @relation(fields: [routeId], references: [id], onDelete: Cascade)

  @@unique([userId, routeId])
  @@index([userId, createdAt])
  @@index([routeId])
}

model Like {
  id        String   @id @default(cuid())
  userId    String
  routeId   String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  route     Route    @relation(fields: [routeId], references: [id], onDelete: Cascade)

  @@unique([userId, routeId])
  @@index([routeId])
}

model Comment {
  id        String    @id @default(cuid())
  userId    String
  routeId   String
  content   String    @db.Text
  parentId  String?
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  route     Route     @relation(fields: [routeId], references: [id], onDelete: Cascade)
  parent    Comment?  @relation("CommentReplies", fields: [parentId], references: [id])
  replies   Comment[] @relation("CommentReplies")

  @@index([routeId, createdAt])
  @@index([parentId])
}

model Resource {
  id          String   @id @default(cuid())
  userId      String
  routeId     String?
  name        String
  value       String
  type        ResourceType
  previewJson Json?
  orderIndex  Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  route       Route?   @relation(fields: [routeId], references: [id], onDelete: Cascade)

  @@index([userId, orderIndex])
  @@index([routeId, orderIndex])
  @@index([type])
}

model Visit {
  id         String   @id @default(cuid())
  targetType VisitTargetType
  targetId   String?
  visitorId  String?
  ip         String?
  createdAt  DateTime @default(now())

  @@index([targetType, targetId, createdAt])
  @@index([visitorId, createdAt])
}

enum RouteCategory {
  frontend
  backend
  english
  network
  other
}

enum RouteNodeTag {
  study
  project
}

enum ResourceType {
  github
  book
  blogger
  course
  link
}

enum VisitTargetType {
  route
  user
  home
}
```

## 4. 字段说明

### 4.1 User

- `email`：登录账号，唯一。
- `password`：bcrypt hash，不保存明文密码。
- `contactType`：联系方式类型，取值建议为 `wx`、`qq`、`github`、`email`。MVP 可用字符串，service 层必须用 zod enum 校验。
- `contactValue`：联系方式内容。

### 4.2 MacroGoal

- `title`：目标文案，例如「六级 600」。
- `orderIndex`：用户自定义排序。
- 业务层限制每个用户最多 5 条宏观目标。

### 4.3 Route

- `category`：用于热门分类榜，例如前端、后端、英语、网工。
- `likeCount`：冗余点赞计数，由同步逻辑或 Worker 维护。
- `viewCount`：冗余访问计数，由 PV 聚合逻辑维护。

### 4.4 RouteNode

- `tag`：节点类型，建议限制为 `study` 或 `project`。
- `deadline`：可选截止时间，用于倒计时展示。
- `completed`：完成状态。
- `orderIndex`：节点排序。

### 4.5 RouteReference

- 表达「某个用户把某条路线设为参考」。
- `@@unique([userId, routeId])` 保证同一个用户不会重复参考同一条路线。
- 如果后续要支持置顶唯一参考路线，可以增加 `isPinned` 字段，并在业务层保证每个用户只有一条置顶。

### 4.6 Like

- `@@unique([userId, routeId])` 保证每人每路线只能点赞一次。
- 取消点赞可以删除记录。
- 点赞计数通过 `Route.likeCount` 冗余保存，避免热门榜频繁 count。

### 4.7 Comment

- `parentId` 用于一级回复。
- MVP 可在业务层限制只允许回复顶层评论，避免无限层级。
- Prisma 层通过 `parent` / `replies` 建立自关联关系。

### 4.8 Resource

- `name`：展示名，例如「尚硅谷 Vue」。
- `value`：链接、书名、博主名或课程地址。
- `routeId`：可选。为空表示用户全局资源，不为空表示某条路线下的资源。
- `type`：限制为 `github`、`book`、`blogger`、`course`、`link`。
- `previewJson`：链接预渲染缓存，保存 og:title、og:image 等结果；失败时为空。

### 4.9 Visit

- `targetType`：访问目标类型，建议限制为 `route`、`user`、`home`。
- `targetId`：访问路线或用户空间时保存目标 id。
- `visitorId`：登录用户 id 或匿名 visitor cookie。MVP 可以只做 PV，第三阶段再用它做粗略 UV。
- `ip`：辅助风控或粗略统计，不作为主要 UV 依据，注意不要在前端展示。

## 5. 约束与索引

| 约束 / 索引 | 目的 |
| --- | --- |
| `User.email @unique` | 保证登录账号唯一。 |
| `RouteReference @@unique([userId, routeId])` | 保证同一用户不会重复参考同一条路线。 |
| `Like @@unique([userId, routeId])` | 保证每人每路线只能点赞一次。 |
| `MacroGoal @@index([userId, orderIndex])` | 快速读取并排序用户宏观目标。 |
| `Route @@index([userId, orderIndex])` | 快速读取并排序用户路线。 |
| `Route @@index([category, likeCount])` | 支持分类热门榜的数据库兜底查询。 |
| `RouteNode @@index([routeId, orderIndex])` | 快速读取并排序路线节点。 |
| `Comment @@index([routeId, createdAt])` | 快速读取路线评论。 |
| `Resource @@index([userId, orderIndex])` | 快速读取并排序用户全局推荐资源。 |
| `Resource @@index([routeId, orderIndex])` | 快速读取并排序路线推荐资源。 |
| `Visit @@index([targetType, targetId, createdAt])` | 支持 PV 按目标和时间聚合。 |

## 6. 业务层限制

以下限制建议放在 service 层，不只依赖前端：

- 每个用户最多 5 个宏观目标。
- 只有资源、目标、路线、节点的 owner 可以修改或删除。
- 评论内容不能为空，并限制最大长度。
- 路线节点标题不能为空。
- 资源类型必须在允许列表中。
- 路线分类、节点标签、访问目标类型必须在允许列表中。
- 链接预渲染只处理合法 HTTP / HTTPS URL。
- 点赞和取消点赞必须保证幂等。
- 参考和取消参考必须保证幂等。

## 7. 未来扩展

### 7.1 VisitDailyStat

如果 PV 查询变多，可以把 Visit 聚合成日表：

```prisma
model VisitDailyStat {
  id         String   @id @default(cuid())
  targetType String
  targetId   String?
  date       DateTime
  pv         Int      @default(0)
  uv         Int      @default(0)

  @@unique([targetType, targetId, date])
}
```

### 7.2 Notification

如果二期做点赞、评论通知，可以新增通知表，异步写入：

```prisma
model Notification {
  id        String   @id @default(cuid())
  userId    String
  type      String
  payload   Json
  readAt    DateTime?
  createdAt DateTime @default(now())

  @@index([userId, readAt, createdAt])
}
```
