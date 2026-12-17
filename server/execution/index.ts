import crypto from "node:crypto";
import { createClient } from "redis";
import type { ExecEdge, ExecNode } from "../helper/serializenodes";
import { CredentialModel, ExecutionModel } from "../db/models";
import { decryptCredentials } from "../utils/crypto";

export type Workflow = { id: string; nodes: ExecNode[]; edges: ExecEdge[] };

type RedisClient = ReturnType<typeof createClient>;

type ExecutionEvent = {
  executionId?: string;
  workflowId: string;
  nodeId: string;
  nodeType: string;
  status: "processing" | "completed" | "error";
  output?: unknown;
  error?: string;
  timestamp: number;
};

type ActiveRun = {
  executionId: string;
  workflowId: string;
  nodeMap: Map<string, ExecNode>;
  outgoingEdges: Map<string, ExecEdge[]>;
  parentMap: Map<string, string[]>;
  credentials: { info: { name: string; value: string }[]; service: string }[];
  pendingNodes: Set<string>;
  visitedNodes: Set<string>;
  hasError: boolean;
  dbQueue: Promise<void>;
};

let redisPubClient: RedisClient | null = null;
let redisSubClient: RedisClient | null = null;
let listenerInitialized = false;

const activeRuns = new Map<string, ActiveRun>();

async function getRedisClient(): Promise<RedisClient> {
  if (!redisPubClient) {
    redisPubClient = createClient({
      url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
    });
    redisPubClient.on("error", (err) => {
      console.error("Redis execution client error:", err);
    });
  }
  if (!redisPubClient.isOpen) {
    await redisPubClient.connect();
  }
  return redisPubClient;
}

/** Subscribe once to worker execution-events so the DAG engine advances step-by-step and logs history. */
export async function initExecutionListener(): Promise<void> {
  if (listenerInitialized) return;
  listenerInitialized = true;

  redisSubClient = createClient({
    url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  });
  redisSubClient.on("error", (err) => {
    console.error("Redis execution listener error:", err);
  });

  await redisSubClient.connect();
  await redisSubClient.subscribe("execution-events", (raw) => {
    try {
      const event = JSON.parse(raw) as ExecutionEvent;
      if (event.executionId) {
        handleExecutionEvent(event);
      }
    } catch (err) {
      console.error("Failed to parse execution event:", err);
    }
  });
  console.log("Execution DAG listener subscribed");
}

function handleExecutionEvent(event: ExecutionEvent): void {
  const run = event.executionId ? activeRuns.get(event.executionId) : undefined;
  if (!run) return;

  run.dbQueue = run.dbQueue
    .then(async () => {
      await persistStepEvent(run, event);
      await advanceDag(run, event);
    })
    .catch((err) => {
      console.error(`Error handling event for ${run.executionId}:`, err);
    });
}

async function persistStepEvent(
  run: ActiveRun,
  event: ExecutionEvent
): Promise<void> {
  const doc = await ExecutionModel.findOne({ executionId: run.executionId });
  if (!doc) return;

  const existingIndex = doc.steps.findIndex(
    (s: { nodeId: string }) => s.nodeId === event.nodeId
  );

  if (existingIndex >= 0) {
    const step = doc.steps[existingIndex]!;
    step.status = event.status;
    if (event.status === "processing" && !step.startedAt) {
      step.startedAt = new Date(event.timestamp || Date.now());
    }
    if (event.status === "completed" || event.status === "error") {
      step.finishedAt = new Date(event.timestamp || Date.now());
      if (event.output !== undefined) step.output = event.output;
      if (event.error !== undefined) step.error = event.error;
    }
  } else {
    doc.steps.push({
      nodeId: event.nodeId,
      nodeType: event.nodeType,
      status: event.status,
      output: event.output,
      error: event.error,
      startedAt: new Date(event.timestamp || Date.now()),
      finishedAt:
        event.status === "completed" || event.status === "error"
          ? new Date(event.timestamp || Date.now())
          : undefined,
    });
  }

  await doc.save();
}

async function advanceDag(run: ActiveRun, event: ExecutionEvent): Promise<void> {
  if (event.status === "processing") return;

  run.pendingNodes.delete(event.nodeId);

  if (event.status === "error") {
    run.hasError = true;
  } else if (event.status === "completed") {
    const node = run.nodeMap.get(event.nodeId);
    const edges = run.outgoingEdges.get(event.nodeId) ?? [];

    let edgesToFollow = edges;
    if (node?.type === "ifelse") {
      const branch =
        event.output &&
        typeof event.output === "object" &&
        "branch" in event.output
          ? String((event.output as { branch?: string }).branch)
          : "false";

      edgesToFollow = edges.filter(
        (edge) => !edge.sourceHandle || edge.sourceHandle === branch
      );
    }

    for (const edge of edgesToFollow) {
      if (!run.visitedNodes.has(edge.target)) {
        run.visitedNodes.add(edge.target);
        run.pendingNodes.add(edge.target);
        await enqueueNodeTask(run, edge.target);
      }
    }
  }

  if (run.pendingNodes.size === 0) {
    await ExecutionModel.updateOne(
      { executionId: run.executionId },
      {
        $set: {
          status: run.hasError ? "failed" : "completed",
          finishedAt: new Date(),
        },
      }
    );
    activeRuns.delete(run.executionId);
  }
}

async function enqueueNodeTask(
  run: ActiveRun,
  nodeId: string,
  triggerPayload?: unknown
): Promise<void> {
  const node = run.nodeMap.get(nodeId);
  if (!node) throw new Error(`Node ${nodeId} not found`);

  const parents = run.parentMap.get(nodeId) ?? [];
  const payload = {
    executionId: run.executionId,
    workflowId: run.workflowId,
    nodeId,
    parents,
    type: node.type,
    data: {
      formData: node.data.formData ?? [],
      credentials: run.credentials,
      ...(triggerPayload !== undefined ? { triggerPayload } : {}),
    },
  };

  const redis = await getRedisClient();
  await redis.rPush("tasks", JSON.stringify(payload));
  console.log(
    `[${run.workflowId}] (${run.executionId}) Enqueued node ${nodeId} (${node.type})`
  );
}

export class WorkFlowExecutor {
  private workflow: Workflow;

  constructor(workflow: Workflow) {
    this.workflow = workflow;
  }

  async run(
    startNodeId: string,
    options?: {
      triggerType?: "manual" | "webhook" | "schedule";
      triggerPayload?: unknown;
    }
  ): Promise<string> {
    const executionId = crypto.randomUUID();
    const triggerType = options?.triggerType ?? "manual";

    const credDoc = await CredentialModel.findOne({
      workFlowId: this.workflow.id,
    }).lean();
    const decrypted = decryptCredentials<
      { info: { name: string; value: string }[]; service: string }[]
    >(credDoc?.credentials);
    const credentials = Array.isArray(decrypted) ? decrypted : [];

    const nodeMap = new Map(this.workflow.nodes.map((n) => [n.id, n]));
    const outgoingEdges = new Map<string, ExecEdge[]>();
    const parentMap = new Map<string, string[]>();

    for (const edge of this.workflow.edges) {
      if (!outgoingEdges.has(edge.source)) outgoingEdges.set(edge.source, []);
      outgoingEdges.get(edge.source)!.push(edge);

      if (!parentMap.has(edge.target)) parentMap.set(edge.target, []);
      parentMap.get(edge.target)!.push(edge.source);
    }

    await ExecutionModel.create({
      executionId,
      workflowId: this.workflow.id,
      triggerType,
      status: "running",
      triggerPayload: options?.triggerPayload,
      steps: [],
      startedAt: new Date(),
    });

    const run: ActiveRun = {
      executionId,
      workflowId: this.workflow.id,
      nodeMap,
      outgoingEdges,
      parentMap,
      credentials,
      pendingNodes: new Set([startNodeId]),
      visitedNodes: new Set([startNodeId]),
      hasError: false,
      dbQueue: Promise.resolve(),
    };

    activeRuns.set(executionId, run);
    await enqueueNodeTask(run, startNodeId, options?.triggerPayload);
    return executionId;
  }
}
