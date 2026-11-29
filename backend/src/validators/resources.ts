import { ResourceType } from "@prisma/client";
import { z } from "zod";

// 推荐学习资源校验（改造版：资源挂在节点上）。type 用 z.nativeEnum 引用 Prisma 枚举。

export const createResourceSchema = z.object({
  name: z.string().trim().min(1, "名称不能为空").max(50, "名称最多 50 个字符"),
  value: z.string().trim().min(1, "内容不能为空").max(500, "内容最多 500 个字符"),
  type: z.nativeEnum(ResourceType)
});

// 更新：字段可选，支持部分更新。
export const updateResourceSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  value: z.string().trim().min(1).max(500).optional(),
  type: z.nativeEnum(ResourceType).optional()
});

export const reorderResourcesSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1, "排序列表不能为空")
});

// 资源相关接口的路径参数：父路线 id + 节点 nodeId。
export const resourceNodeParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法"),
  nodeId: z.string().cuid("节点 id 不合法")
});

// 单个资源操作的路径参数：父路线 id + 节点 nodeId + 资源 resourceId。
export const resourceParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法"),
  nodeId: z.string().cuid("节点 id 不合法"),
  resourceId: z.string().cuid("资源 id 不合法")
});

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
