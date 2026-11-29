import { RouteCategory, RouteNodeTag } from "@prisma/client";
import { z } from "zod";

// 路线 + 节点的校验规则放一个文件，避免文件太碎。
// 常考/重要：category / tag 用 z.nativeEnum 直接引用 Prisma 生成的枚举，
// 保证“取值范围”和数据库 schema 单一真源，加新类型只改 schema 不改这里。

// ---------- 路线 ----------

export const createRouteSchema = z.object({
  name: z.string().trim().min(1, "路线名不能为空").max(30, "路线名最多 30 个字符"),
  // category 不再由用户选择，默认 other（保留字段兼容历史数据）。可选传入。
  category: z.nativeEnum(RouteCategory).optional()
});

export const updateRouteSchema = createRouteSchema;

export const reorderRoutesSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1, "排序列表不能为空")
});

export const routeIdParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法")
});

// ---------- 节点 ----------

export const createNodeSchema = z.object({
  title: z.string().trim().min(1, "节点标题不能为空").max(50, "节点标题最多 50 个字符"),
  tag: z.nativeEnum(RouteNodeTag),
  // z.coerce.date()：前端传 ISO 字符串（如 "2026-08-01"）会被转成 Date；可空。
  deadline: z.coerce.date().nullable().optional()
});

// 更新节点：所有字段可选，支持部分更新；也允许直接改 completed。
export const updateNodeSchema = z.object({
  title: z.string().trim().min(1).max(50).optional(),
  tag: z.nativeEnum(RouteNodeTag).optional(),
  deadline: z.coerce.date().nullable().optional(),
  completed: z.boolean().optional()
});

// 切换完成状态：显式传 completed，幂等更好（重复调用结果一致）。
export const completeNodeSchema = z.object({
  completed: z.boolean()
});

export const reorderNodesSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1, "排序列表不能为空")
});

// 节点相关接口的路径参数：既有父路线 id，又有节点 nodeId。
export const nodeParamSchema = z.object({
  id: z.string().cuid("路线 id 不合法"),
  nodeId: z.string().cuid("节点 id 不合法")
});

export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
export type CreateNodeInput = z.infer<typeof createNodeSchema>;
export type UpdateNodeInput = z.infer<typeof updateNodeSchema>;
