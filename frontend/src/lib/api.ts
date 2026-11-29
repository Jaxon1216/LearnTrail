// 前端请求层：统一封装对后端 /api 的调用。
// 你是前端，这块 fetch 你很熟；这里的注释重点放在“和后端联调时容易踩的点”。

// 后端登录态是 HttpOnly Cookie（见 backend/src/lib/cookie.ts）。
// 常考/重要：浏览器默认的 fetch 不会带 Cookie 到“跨源”请求，也不会保存响应里的 Set-Cookie。
// 必须显式设置 credentials: "include"，浏览器才会：
//   1) 保存后端返回的 Set-Cookie；2) 后续请求自动带上这个 Cookie。
// 后端那边 cors 也配了 credentials: true（backend/src/app.ts）来配合，两边缺一不可。
//
// 开发期请求路径写相对路径 /api/xxx，会被 Vite proxy 转发到 http://localhost:3000（见 vite.config.ts）。
// 生产环境前后端同源（Nginx 反代 /api），所以相对路径两个环境都通用。

// 后端统一错误结构：{ code, message }（见 backend/src/middleware/error.ts）。
// 这里把它包装成一个自定义 Error，方便上层 catch 后直接拿 code/message 展示。
export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// apiFetch 是所有请求的底层封装：拼 JSON、带 Cookie、统一解析错误。
async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    // 关键：带上/保存登录态 Cookie。
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    },
    ...options
  });

  // 有些接口（如 logout）可能返回空体，这里容错解析。
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // 后端错误体形如 { code, message }；万一没有就兜底。
    const code = (data as { code?: string }).code ?? "unknown_error";
    const message = (data as { message?: string }).message ?? "请求失败";
    throw new ApiError(response.status, code, message);
  }

  return data as T;
}

// 后端返回的安全用户结构（见 backend/src/services/auth.ts 的 SafeUser）。
export interface User {
  id: string;
  email: string;
  name: string;
}

// 注册：成功后后端已种下登录 Cookie，直接返回 user。
export function register(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ user: User }> {
  return apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

// 登录：同上，成功后 Cookie 已种下。
export function login(input: {
  email: string;
  password: string;
}): Promise<{ user: User }> {
  return apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

// 登出：后端清除 Cookie。
export function logout(): Promise<{ ok: boolean }> {
  return apiFetch("/api/auth/logout", { method: "POST" });
}

// 获取当前登录用户：靠 Cookie 识别身份。未登录后端会返回 401，apiFetch 会抛 ApiError。
export function getMe(): Promise<{ user: User }> {
  return apiFetch("/api/me");
}

// ========== M3：个人信息卡 ==========

// 完整个人资料（含 profile 字段，仍不含 password）。
export interface ProfileUser extends User {
  education: string | null;
  bio: string | null;
  contactType: string | null;
  contactValue: string | null;
}

export function updateProfile(input: {
  name: string;
  education?: string | null;
  bio?: string | null;
  contactType?: string | null;
  contactValue?: string | null;
}): Promise<{ user: ProfileUser }> {
  return apiFetch("/api/me/profile", {
    method: "PUT",
    body: JSON.stringify(input)
  });
}

// ========== M3：宏观目标 ==========

export interface Goal {
  id: string;
  title: string;
  orderIndex: number;
}

export function listGoals(): Promise<{ goals: Goal[] }> {
  return apiFetch("/api/goals");
}

export function createGoal(title: string): Promise<{ goal: Goal }> {
  return apiFetch("/api/goals", {
    method: "POST",
    body: JSON.stringify({ title })
  });
}

export function deleteGoal(goalId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/goals/${goalId}`, { method: "DELETE" });
}

// ========== M3：学习路线 ==========

// 后端路线分类枚举，和 schema 的 RouteCategory 对齐。
export type RouteCategory =
  | "frontend"
  | "backend"
  | "english"
  | "network"
  | "other";

// 节点标签，和 schema 的 RouteNodeTag 对齐。
export type RouteNodeTag = "study" | "project";

// 推荐资源类型，和 schema 的 ResourceType 对齐。
export type ResourceType = "github" | "book" | "blogger" | "course" | "link";

// 挂在节点上的推荐资源。
export interface Resource {
  id: string;
  name: string;
  value: string;
  type: ResourceType;
  nodeId: string | null;
  orderIndex: number;
}

// 列表项：路线基本信息 + 完成率统计（后端 listRoutes 返回）。
export interface RouteListItem {
  id: string;
  name: string;
  orderIndex: number;
  totalNodes: number;
  completedNodes: number;
  completionRate: number;
  likeCount: number;
}

export interface RouteNode {
  id: string;
  routeId: string;
  title: string;
  tag: RouteNodeTag;
  deadline: string | null;
  completed: boolean;
  orderIndex: number;
  // 路线详情里，节点会带上挂在它上面的推荐资源。
  resources?: Resource[];
}

// 详情：路线 + 节点列表 + 完成率（后端 getRouteDetail 返回）。
export interface RouteDetail extends RouteListItem {
  nodes: RouteNode[];
}

export function listRoutes(): Promise<{ routes: RouteListItem[] }> {
  return apiFetch("/api/routes");
}

export function getRoute(routeId: string): Promise<{ route: RouteDetail }> {
  return apiFetch(`/api/routes/${routeId}`);
}

// 建路线只需名称（路线名用户自定义，不再选分类）。
export function createRoute(input: {
  name: string;
}): Promise<{ route: RouteListItem }> {
  return apiFetch("/api/routes", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function updateRoute(
  routeId: string,
  input: { name: string }
): Promise<{ route: RouteListItem }> {
  return apiFetch(`/api/routes/${routeId}`, {
    method: "PUT",
    body: JSON.stringify(input)
  });
}

export function deleteRoute(routeId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/routes/${routeId}`, { method: "DELETE" });
}

// ========== M3：路线节点 ==========

export function createNode(
  routeId: string,
  input: { title: string; tag: RouteNodeTag; deadline?: string | null }
): Promise<{ node: RouteNode }> {
  return apiFetch(`/api/routes/${routeId}/nodes`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

// 编辑节点：标题 / 标签 / 截止 / 完成态，字段可选，部分更新。
export function updateNode(
  routeId: string,
  nodeId: string,
  input: {
    title?: string;
    tag?: RouteNodeTag;
    deadline?: string | null;
    completed?: boolean;
  }
): Promise<{ node: RouteNode }> {
  return apiFetch(`/api/routes/${routeId}/nodes/${nodeId}`, {
    method: "PUT",
    body: JSON.stringify(input)
  });
}

// 切换完成状态：显式传 completed，幂等。
export function setNodeComplete(
  routeId: string,
  nodeId: string,
  completed: boolean
): Promise<{ node: RouteNode }> {
  return apiFetch(`/api/routes/${routeId}/nodes/${nodeId}/complete`, {
    method: "PATCH",
    body: JSON.stringify({ completed })
  });
}

export function deleteNode(
  routeId: string,
  nodeId: string
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/routes/${routeId}/nodes/${nodeId}`, {
    method: "DELETE"
  });
}

// ========== M4：自习室 / 他人空间 ==========

// 对外公开的用户资料（后端刻意剔除了 email/password，见 services/users.ts 的 PublicUser）。
export interface PublicUser {
  id: string;
  name: string;
  education: string | null;
  bio: string | null;
  contactType: string | null;
  contactValue: string | null;
  createdAt: string;
}

// 自习室列表项：公开资料 + 总体学习统计。
export interface StudyRoomItem extends PublicUser {
  routeCount: number;
  totalNodes: number;
  completedNodes: number;
  completionRate: number;
}

// 他人空间里的路线：在 RouteListItem 基础上多两个“我对它的态度”标记。
export interface SpaceRoute extends RouteListItem {
  likedByMe: boolean;
}

// 他人空间：公开资料 + 目标 + 路线（各带完成率）。节点/资源在展开路线详情时再拉。
export interface UserSpace {
  user: PublicUser;
  goals: Goal[];
  routes: SpaceRoute[];
}

// 自习室：所有用户 + 各自总体完成率。
export function listUsers(): Promise<{ users: StudyRoomItem[] }> {
  return apiFetch("/api/users");
}

// 查看某个用户的空间。
export function getUserSpace(userId: string): Promise<UserSpace> {
  return apiFetch(`/api/users/${userId}`);
}

// ========== M5：点赞（所有路线都可被别人点赞）==========

export function likeRoute(routeId: string): Promise<{ liked: boolean }> {
  return apiFetch(`/api/routes/${routeId}/like`, { method: "POST" });
}

export function unlikeRoute(routeId: string): Promise<{ liked: boolean }> {
  return apiFetch(`/api/routes/${routeId}/like`, { method: "DELETE" });
}

// ========== M7：推荐资源（挂在节点上）==========

export function createNodeResource(
  routeId: string,
  nodeId: string,
  input: { name: string; value: string; type: ResourceType }
): Promise<{ resource: Resource }> {
  return apiFetch(`/api/routes/${routeId}/nodes/${nodeId}/resources`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function deleteNodeResource(
  routeId: string,
  nodeId: string,
  resourceId: string
): Promise<{ ok: boolean }> {
  return apiFetch(
    `/api/routes/${routeId}/nodes/${nodeId}/resources/${resourceId}`,
    { method: "DELETE" }
  );
}

// ========== M6：评论 ==========

// 评论节点：作者 + 是否我发的（决定显不显示删除按钮）+ 一级回复列表。
export interface CommentNode {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  isMine: boolean;
  replies: CommentNode[];
}

export function listComments(
  routeId: string
): Promise<{ comments: CommentNode[] }> {
  return apiFetch(`/api/routes/${routeId}/comments`);
}

export function createComment(
  routeId: string,
  content: string,
  parentId?: string
): Promise<{ comment: { id: string } }> {
  return apiFetch(`/api/routes/${routeId}/comments`, {
    method: "POST",
    body: JSON.stringify({ content, parentId })
  });
}

export function deleteComment(
  routeId: string,
  commentId: string
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/routes/${routeId}/comments/${commentId}`, {
    method: "DELETE"
  });
}

// ========== M8：PV 埋点 ==========

// 打一次访问点。失败静默（埋点不该打扰用户），所以单独 fetch 不走 apiFetch 的抛错。
export function recordPv(
  targetType: "route" | "user" | "home",
  targetId?: string
): void {
  // 不 await、不 catch 报错：埋点是“尽力而为”，失败无所谓，绝不阻塞或打断用户操作。
  void fetch("/api/pv", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetType, targetId })
  }).catch(() => {
    /* 埋点失败静默忽略 */
  });
}

// ========== M9：全局热门排行榜 ==========

export interface HotRoute {
  rank: number;
  id: string;
  name: string;
  likeCount: number;
  hotScore: number;
  authorId: string;
  authorName: string;
  completionRate: number;
}

// 全局榜，按点赞数降序。
export function getHotRoutes(): Promise<{ routes: HotRoute[] }> {
  return apiFetch("/api/hot");
}

// ========== M10：我的看板 ==========

export interface Dashboard {
  routeCount: number;
  totalViews: number;
  totalLikes: number;
  uv: number;
}

export function getDashboard(): Promise<Dashboard> {
  return apiFetch("/api/me/dashboard");
}
