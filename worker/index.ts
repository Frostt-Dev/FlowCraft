import "dotenv/config";
import { createClient } from "redis";
import { ExecNodeFunction } from "./exec";
import { setOutput } from "./redis";

const redis = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
});

redis.on("error", (err) => {
  console.error("Worker Redis error:", err);
});

async function startWorker() {
  await redis.connect();
  console.log("---Worker started (Node.js + Redis)--------");

  while (true) {
    const data = await redis.blPop("tasks", 0);
    if (!data) continue;
    const rawData: string = "element" in data ? data.element : data[1];

    let parseData;
    try {
      parseData = JSON.parse(rawData);
    } catch (err) {
      console.error("Invalid JSON task:", rawData, err);
      continue;
    }

    if (parseData?.data?.triggerPayload !== undefined) {
      await setOutput(redis, parseData.nodeId, parseData.data.triggerPayload);
    }

    await ExecNodeFunction({ redis, node: parseData });
    await new Promise((r) => setTimeout(r, 300));
  }
}

startWorker().catch((err) => {
  console.error("Worker fatal error:", err);
  process.exit(1);
});

export type RedisClient = typeof redis;
