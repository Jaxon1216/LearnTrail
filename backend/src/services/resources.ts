import { badRequest } from "../lib/httpError.js";
import {
  assertNodeInRoute,
  assertResourceOwner,
  assertRouteOwner
} from "../lib/ownership.js";
import { prisma } from "../lib/prisma.js";
import type {
  CreateResourceInput,
  UpdateResourceInput
} from "../validators/resources.js";

// 推荐学习资源 service（改造版）。资源现在挂在“具体节点”上（nodeId），
// 归属通过节点所属的路线判断（复用 assertRouteOwner + assertNodeInRoute）。
// 展示时资源随路线详情（getRouteDetail）一起按节点返回，前端在节点旁展示。

// 列出某节点的资源，按 orderIndex。
export async function listNodeResources(nodeId: string) {
  return prisma.resource.findMany({
    where: { nodeId },
    orderBy: { orderIndex: "asc" }
  });
}

// 在某节点下新增资源：先校验路线归属 + 节点属于该路线，再放到该节点资源列表末尾。
export async function createNodeResource(
  userId: string,
  routeId: string,
  nodeId: string,
  input: CreateResourceInput
) {
  await assertRouteOwner(userId, routeId);
  await assertNodeInRoute(nodeId, routeId);

  const last = await prisma.resource.findFirst({
    where: { nodeId },
    orderBy: { orderIndex: "desc" }
  });
  const nextOrderIndex = last ? last.orderIndex + 1 : 0;

  return prisma.resource.create({
    data: {
      userId,
      routeId,
      nodeId,
      name: input.name,
      value: input.value,
      type: input.type,
      orderIndex: nextOrderIndex
    }
  });
}

export async function updateResource(
  userId: string,
  resourceId: string,
  input: UpdateResourceInput
) {
  await assertResourceOwner(userId, resourceId);
  return prisma.resource.update({
    where: { id: resourceId },
    // undefined 的字段 Prisma 会忽略，不会清空原值。
    data: { name: input.name, value: input.value, type: input.type }
  });
}

export async function deleteResource(userId: string, resourceId: string) {
  await assertResourceOwner(userId, resourceId);
  await prisma.resource.delete({ where: { id: resourceId } });
}

// 排序：orderedIds 全量数组 -> 一致性校验（顺带归属校验）-> 事务批量重写 orderIndex。
// 针对某个节点下的资源排序。
export async function reorderNodeResources(
  userId: string,
  nodeId: string,
  orderedIds: string[]
) {
  const resources = await prisma.resource.findMany({
    where: { nodeId },
    select: { id: true, userId: true }
  });
  // 归属校验：这些资源必须都属于当前用户。
  if (resources.some((r) => r.userId !== userId)) {
    throw badRequest("无权操作该资源", "resource_forbidden");
  }
  const ownedIds = new Set(resources.map((r) => r.id));
  const incoming = new Set(orderedIds);

  const sameSize =
    ownedIds.size === incoming.size && orderedIds.length === incoming.size;
  const allOwned = orderedIds.every((id) => ownedIds.has(id));
  if (!sameSize || !allOwned) {
    throw badRequest("排序列表与现有资源不一致", "reorder_mismatch");
  }

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.resource.update({ where: { id }, data: { orderIndex: index } })
    )
  );
  return listNodeResources(nodeId);
}
