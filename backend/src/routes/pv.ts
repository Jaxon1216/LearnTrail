import { VisitTargetType } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { verifyToken } from "../lib/jwt.js";
import { recordVisit } from "../services/visits.js";

// PV 埋点路由（M8）。刻意“不强制登录”：匿名访客也能打点（PRD 的 PV 就是要统计所有访问）。
// 登录用户用 userId 作为 visitorId（可去重出 UV），匿名用户用 IP 兜底。
export const pvRouter = Router();

const pvBodySchema = z.object({
  targetType: z.nativeEnum(VisitTargetType),
  targetId: z.string().cuid().optional()
});

// POST /api/pv 打一次访问点，立即返回 ok（不等落库）。
pvRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { targetType, targetId } = pvBodySchema.parse(req.body);

    // 尝试从 Cookie 里解析登录态拿 userId 当 visitorId；解析不出（未登录/失效）就用 null。
    // 这里不使用 requireAuth，因为匿名访问也要统计，不能因为没登录就 401。
    let visitorId: string | null = null;
    const token = req.cookies?.[env.COOKIE_NAME] as string | undefined;
    if (token) {
      try {
        visitorId = verifyToken(token).userId;
      } catch {
        visitorId = null; // token 失效，当匿名处理
      }
    }

    // req.ip 是 Express 解析出的客户端 IP（匿名访客的粗略标识）。
    await recordVisit({
      targetType,
      targetId: targetId ?? null,
      visitorId,
      ip: req.ip ?? null
    });

    res.json({ ok: true });
  })
);
