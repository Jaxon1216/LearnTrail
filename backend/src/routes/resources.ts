import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler.js";
import { unauthorized } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createNodeResource,
  deleteResource,
  reorderNodeResources,
  updateResource
} from "../services/resources.js";
import {
  createResourceSchema,
  reorderResourcesSchema,
  resourceNodeParamSchema,
  resourceParamSchema,
  updateResourceSchema
} from "../validators/resources.js";

// 推荐资源子路由（改造版）。挂在 /api/routes/:id/nodes/:nodeId/resources 下。
// mergeParams: true 让子路由能读到父级的 :id 和 :nodeId。
export const resourcesRouter = Router({ mergeParams: true });

resourcesRouter.use(requireAuth);

function currentUserId(req: { userId?: string }): string {
  if (!req.userId) {
    throw unauthorized();
  }
  return req.userId;
}

// POST /api/routes/:id/nodes/:nodeId/resources 在该节点下新增资源
resourcesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { id, nodeId } = resourceNodeParamSchema.parse(req.params);
    const input = createResourceSchema.parse(req.body);
    const resource = await createNodeResource(
      currentUserId(req),
      id,
      nodeId,
      input
    );
    res.status(201).json({ resource });
  })
);

// PUT /api/routes/:id/nodes/:nodeId/resources/reorder 排序（注册在 /:resourceId 之前）
resourcesRouter.put(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { nodeId } = resourceNodeParamSchema.parse(req.params);
    const { orderedIds } = reorderResourcesSchema.parse(req.body);
    const resources = await reorderNodeResources(
      currentUserId(req),
      nodeId,
      orderedIds
    );
    res.json({ resources });
  })
);

// PUT /api/routes/:id/nodes/:nodeId/resources/:resourceId 更新资源
resourcesRouter.put(
  "/:resourceId",
  asyncHandler(async (req, res) => {
    const { resourceId } = resourceParamSchema.parse(req.params);
    const input = updateResourceSchema.parse(req.body);
    const resource = await updateResource(
      currentUserId(req),
      resourceId,
      input
    );
    res.json({ resource });
  })
);

// DELETE /api/routes/:id/nodes/:nodeId/resources/:resourceId 删除资源
resourcesRouter.delete(
  "/:resourceId",
  asyncHandler(async (req, res) => {
    const { resourceId } = resourceParamSchema.parse(req.params);
    await deleteResource(currentUserId(req), resourceId);
    res.json({ ok: true });
  })
);
