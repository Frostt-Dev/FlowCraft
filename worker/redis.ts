import type { RedisClient } from "./index.ts";

export const setOutput = async (
  redis: RedisClient,
  nodeId: string,
  data: unknown
) => {
  const key = `output:nodeId:${nodeId}`;
  const serializedOutput = JSON.stringify(data);
  try {
    await redis.set(key, serializedOutput, {
      expiration: {
        type: "EX",
        value: 300,
      },
    });
    console.log(`added output for node: ${nodeId}`);
  } catch (e) {
    console.log(e);
  }
};

export const publishUpdates = async (
  redis: RedisClient,
  params: {
    executionId?: string;
    workflowId: string;
    nodeId: string;
    nodeType: string;
    status: "processing" | "completed" | "error";
    output?: unknown;
    error?: string;
  }
) => {
  const payload = JSON.stringify({
    ...params,
    timestamp: Date.now(),
  });

  await Promise.all([
    redis.publish(`updates:${params.workflowId}`, payload),
    redis.publish("execution-events", payload),
  ]);
};

export const getContext = async (redis: RedisClient, nodes: string[]) => {
  if (nodes.length === 0) {
    return [];
  }
  const keys = nodes.map((id) => `output:nodeId:${id}`);

  let rawOutputs: (string | null)[];

  try {
    rawOutputs = await redis.mGet(keys);
  } catch (e) {
    console.log("error in getting outputs:", e);
    return [];
  }

  return rawOutputs.map((rawData, index) => {
    if (rawData === null) {
      return null;
    }

    try {
      return JSON.parse(rawData);
    } catch (e) {
      const nodeId = nodes[index];
      console.log(`error parsing context data for ${nodeId}`, e);
      return rawData;
    }
  });
};
