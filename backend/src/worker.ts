import { Queue, Worker } from "bullmq";
import { logger } from "./lib/logger.js";
import { redis } from "./lib/redis.js";
import { PV_QUEUE_NAME, type PvJobData } from "./queues/pvQueue.js";
import { recomputeHot } from "./services/hotRank.js";
import { persistVisit } from "./services/visits.js";

// 独立的 Worker 进程（M8 消费 + M9 定时重算）。
//
// 结论：worker 是和 API（server.ts）平级的、单独启动的 Node 进程，不跟 Express 跑在一起。
// 前端类比：就像前端把重活丢给 Web Worker 线程，主线程只管交互不被卡住。
// 后端作用：
//   1) 隔离：落库/重算是 IO 密集活，独立进程崩了不影响 API 收请求；反之亦然。
//   2) 可扩容：将来任务多了，可以单独多开几个 worker 进程，不用动 API。
//   3) 解耦：API 只管把任务塞进 Redis 队列，worker 从队列取，两边靠队列通信，互不依赖。

// ========== 消费者：PV 落库 ==========

// new Worker(队列名, 处理函数, 选项)。队列名要和生产者 pvQueue 完全一致。
const pvWorker = new Worker<PvJobData>(
  PV_QUEUE_NAME,
  async (job) => {
    // 每来一个 job（一次访问），就落库一条 Visit（并按需更新 viewCount）。
    // 进阶：真实高并发生产环境会攒一批再 createMany 批量落库，减少 DB 往返；
    //   本项目先逐条落库，逻辑清晰，persistVisit 已把落库细节封装好，后续要批量只改这里。
    await persistVisit(job.data);
  },
  {
    connection: redis,
    // 并发数：同时处理多少个 job。适度并发能提高吞吐，又不打爆 DB 连接。
    concurrency: 5
  }
);

pvWorker.on("completed", (job) => {
  logger.debug({ jobId: job.id }, "PV 落库完成");
});
pvWorker.on("failed", (job, err) => {
  logger.error({ jobId: job?.id, err }, "PV 落库失败");
});

// ========== 定时任务：热门榜兜底重算（M9）==========

// repeatable job：BullMQ 的“定时任务”能力，按 cron 或固定间隔自动往队列里塞任务。
// 结论：每分钟触发一次全量重算，纠正 Redis 热度与 DB likeCount 的漂移。
// 后端作用：点赞时的“双写”可能因进程重启/漏写而不一致；定时全量重建是缓存系统常见的最终一致保底。
const HOT_RECOMPUTE_JOB = "hot-recompute";

const hotWorker = new Worker(
  "hot",
  async () => {
    await recomputeHot();
    logger.debug("热门榜已重算");
  },
  { connection: redis }
);
hotWorker.on("failed", (_job, err) => {
  logger.error({ err }, "热门榜重算失败");
});

// 用一个独立的 "hot" 队列注册 repeatable job（热门榜重算的调度队列）。
const hotQueue = new Queue("hot", { connection: redis });

async function scheduleHotRecompute() {
  // BullMQ v6：用 upsertJobScheduler 注册“任务调度器”（取代旧版 add 里的 repeat 选项）。
  // 参数：调度器 id（幂等，重复调用只更新不重复注册）、调度规则（every 毫秒）、任务模板。
  // 每 60 秒自动往 "hot" 队列塞一个 HOT_RECOMPUTE_JOB 任务，由上面的 hotWorker 消费执行 recomputeHot。
  await hotQueue.upsertJobScheduler(
    HOT_RECOMPUTE_JOB,
    { every: 60000 },
    { name: HOT_RECOMPUTE_JOB }
  );
  logger.info("已注册热门榜定时重算（每 60s）");
}

// ========== 启动与优雅退出 ==========

async function main() {
  await scheduleHotRecompute();
  logger.info("LearnTrail worker 已启动，开始消费 PV 队列");
}

void main();

// 优雅退出：收到退出信号时关闭 worker（等当前 job 处理完），再退出进程。照抄 server.ts 的做法。
async function shutdown(signal: NodeJS.Signals) {
  logger.info({ signal }, "Shutting down worker");
  await Promise.allSettled([pvWorker.close(), hotWorker.close()]);
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
