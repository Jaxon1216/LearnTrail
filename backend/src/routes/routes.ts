import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import { commentsRouter } from "./comments.js";
import { resourcesRouter } from "./resources.js";
import {
  createNode,
  createRoute,
  deleteNode,
  deleteRoute,
  getRouteDetail,
  listRoutes,
  reorderNodes,
  reorderRoutes,
  setNodeComplete,
  updateNode,
  updateRoute
} from "../services/routes.js";
import {
  completeNodeSchema,
  createNodeSchema,
  createRouteSchema,
  nodeParamSchema,
  reorderNodesSchema,
  reorderRoutesSchema,
  routeIdParamSchema,
  updateNodeSchema,
  updateRouteSchema
} from "../validators/routes.js";

export const routesRouter = Router();

// 整个 routes（含子路由 nodes）都需要登录。
routesRouter.use(requireAuth);

function currentUserId(req: { userId?: string }): string {
  if (!req.userId) {
    throw unauthorized();
  }
  return req.userId;
}

// ========== 路线接口 ==========

// GET /api/routes 我的路线列表（含完成率）
routesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const routes = await listRoutes(currentUserId(req));
    res.json({ routes });
  })
);

// POST /api/routes 新增路线
routesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = createRouteSchema.parse(req.body);
    const route = await createRoute(currentUserId(req), input);
    res.status(201).json({ route });
  })
);

// PUT /api/routes/reorder 路线排序（注册在 /:id 之前）
routesRouter.put(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { orderedIds } = reorderRoutesSchema.parse(req.body);
    const routes = await reorderRoutes(currentUserId(req), orderedIds);
    res.json({ routes });
  })
);

// GET /api/routes/:id 路线详情（含节点 + 完成率）。读接口人人可看。
routesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const route = await getRouteDetail(id);
    res.json({ route });
  })
);

// PUT /api/routes/:id 更新路线
routesRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const input = updateRouteSchema.parse(req.body);
    const route = await updateRoute(currentUserId(req), id, input);
    res.json({ route });
  })
);

// DELETE /api/routes/:id 删除路线（级联删节点）
routesRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    await deleteRoute(currentUserId(req), id);
    res.json({ ok: true });
  })
);

// ========== 节点接口（挂在 /:id/nodes 下）==========
// mergeParams: true 让子路由能读到父级的 :id。
const nodesRouter = Router({ mergeParams: true });

// POST /api/routes/:id/nodes 新增节点
nodesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const input = createNodeSchema.parse(req.body);
    const node = await createNode(currentUserId(req), id, input);
    res.status(201).json({ node });
  })
);

// PUT /api/routes/:id/nodes/reorder 节点排序（注册在 /:nodeId 之前）
nodesRouter.put(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { id } = routeIdParamSchema.parse(req.params);
    const { orderedIds } = reorderNodesSchema.parse(req.body);
    const nodes = await reorderNodes(currentUserId(req), id, orderedIds);
    res.json({ nodes });
  })
);

// PATCH /api/routes/:id/nodes/:nodeId/complete 切换完成状态
nodesRouter.patch(
  "/:nodeId/complete",
  asyncHandler(async (req, res) => {
    const { id, nodeId } = nodeParamSchema.parse(req.params);
    const { completed } = completeNodeSchema.parse(req.body);
    const node = await setNodeComplete(currentUserId(req), id, nodeId, completed);
    res.json({ node });
  })
);

// PUT /api/routes/:id/nodes/:nodeId 更新节点
nodesRouter.put(
  "/:nodeId",
  asyncHandler(async (req, res) => {
    const { id, nodeId } = nodeParamSchema.parse(req.params);
    const input = updateNodeSchema.parse(req.body);
    const node = await updateNode(currentUserId(req), id, nodeId, input);
    res.json({ node });
  })
);

// DELETE /api/routes/:id/nodes/:nodeId 删除节点
nodesRouter.delete(
  "/:nodeId",
  asyncHandler(async (req, res) => {
    const { id, nodeId } = nodeParamSchema.parse(req.params);
    await deleteNode(currentUserId(req), id, nodeId);
    res.json({ ok: true });
  })
);

// 把 nodes 子路由挂到 /:id/nodes 前缀下。
routesRouter.use("/:id/nodes", nodesRouter);

// 把 resources 子路由挂到 /:id/nodes/:nodeId/resources 前缀下（资源挂节点）。
nodesRouter.use("/:nodeId/resources", resourcesRouter);

// 把 comments 子路由挂到 /:id/comments 前缀下（M6）。
routesRouter.use("/:id/comments", commentsRouter);
