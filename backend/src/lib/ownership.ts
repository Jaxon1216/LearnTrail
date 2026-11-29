import { forbidden, notFound } from "./httpError.js";
import { prisma } from "./prisma.js";

// 归属校验的通用工具。M3 起，goals/routes/nodes 都遵循同一条权限规则：
// “人人可看，只能改自己的”。这些 helper 把“查资源 + 判断是不是本人”收敛到一处，
// 避免每个 service 里重复写。
// 前端类比：类似路由守卫里统一判断“这条数据是不是当前用户的”，而不是每个页面各写一遍。
// 真实作用：写操作前先过归属校验，挡住“改别人数据”的越权请求；查不到就 404，不是本人就 403。

// 断言宏观目标属于当前用户，通过则返回该目标。
export async function assertGoalOwner(userId: string, goalId: string) {
  const goal = await prisma.macroGoal.findUnique({ where: { id: goalId } });
  // 先判存在：查不到 -> 404。
  if (!goal) {
    throw notFound("目标不存在", "goal_not_found");
  }
  // 再判归属：不是本人的 -> 403。
  if (goal.userId !== userId) {
    throw forbidden("无权操作该目标", "goal_forbidden");
  }
  return goal;
}

// 断言路线属于当前用户，通过则返回该路线。写操作（改/删/加节点）用它。
export async function assertRouteOwner(userId: string, routeId: string) {
  const route = await prisma.route.findUnique({ where: { id: routeId } });
  if (!route) {
    throw notFound("路线不存在", "route_not_found");
  }
  if (route.userId !== userId) {
    throw forbidden("无权操作该路线", "route_forbidden");
  }
  return route;
}

// 断言某路线确实存在（不校验归属），用于“人人可看”的读接口，只保证目标存在。
export async function assertRouteExists(routeId: string) {
  const route = await prisma.route.findUnique({ where: { id: routeId } });
  if (!route) {
    throw notFound("路线不存在", "route_not_found");
  }
  return route;
}

// 断言节点确实挂在指定路线下，通过则返回该节点。
// 节点本身没有 userId，归属要靠“它所属的 route 是不是当前用户的”来判断，
// 所以调用方要先用 assertRouteOwner 校验 route，再用这个校验 node 属于该 route。
export async function assertNodeInRoute(nodeId: string, routeId: string) {
  const node = await prisma.routeNode.findUnique({ where: { id: nodeId } });
  if (!node || node.routeId !== routeId) {
    // 节点不存在、或不属于这条路线，都视为找不到，避免泄露“节点存在但在别的路线下”。
    throw notFound("节点不存在", "node_not_found");
  }
  return node;
}

// 断言推荐资源属于当前用户，通过则返回该资源。写操作（改/删）用它。
export async function assertResourceOwner(userId: string, resourceId: string) {
  const resource = await prisma.resource.findUnique({
    where: { id: resourceId }
  });
  if (!resource) {
    throw notFound("资源不存在", "resource_not_found");
  }
  if (resource.userId !== userId) {
    throw forbidden("无权操作该资源", "resource_forbidden");
  }
  return resource;
}
