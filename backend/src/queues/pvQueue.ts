import { Queue } from "bullmq";
import { VisitTargetType } from "@prisma/client";
import { redis } from "../lib/redis.js";

// PV 埋点队列（M8）。这是“生产者”侧：只负责把访问事件塞进队列，不落库。
//
// 结论：写访问日志不该卡住用户请求。入队是一次 O(1) 的内存/网络操作，很快；
//   真正慢的落库（写 Postgres）交给独立的 worker 进程异步处理。
// 前端类比：就像前端埋点 SDK 把事件先塞进本地队列，用 requestIdleCallback / sendBeacon 异步发，
//   绝不阻塞用户点击。这里是同一个思想的后端版。
// 后端作用：把“高频、可容忍延迟、不能阻塞主链路”的写操作从请求链路里剥离出去，
//   这是消息队列最经典的用途——削峰填谷、异步解耦。

// job 携带的数据结构。
export interface PvJobData {
  targetType: VisitTargetType;
  targetId?: string | null;
  visitorId?: string | null;
  ip?: string | null;
}

// 队列名。生产者（这里）和消费者（worker.ts）必须用同一个名字才能对上。
export const PV_QUEUE_NAME = "pv";

// Queue 实例：连到 Redis。BullMQ 用 Redis 存待处理任务。
export const pvQueue = new Queue<PvJobData>(PV_QUEUE_NAME, {
  connection: redis
});

// 生产者方法：把一次访问塞进队列。
export async function enqueuePv(data: PvJobData): Promise<void> {
  // add(jobName, data, opts)。
  // removeOnComplete / removeOnFail：任务完成或失败后自动清理，避免 Redis 里堆积历史任务。
  await pvQueue.add("record", data, {
    removeOnComplete: 1000, // 最多保留最近 1000 条已完成，便于排查
    removeOnFail: 1000,
    attempts: 3, // 失败自动重试 3 次（比如 DB 瞬时抖动）
    backoff: { type: "exponential", delay: 1000 } // 重试间隔指数退避
  });
}
