import { getContext, publishUpdates, setOutput } from "../redis.ts";
import { execFunctions } from "./functions/configs.ts";
import type { ExecuteFunctionProps } from "../types.ts";

export const ExecNodeFunction = async ({
  redis,
  node,
}: ExecuteFunctionProps) => {
  const context = await getContext(redis, node.parents ?? []);
  console.log("Parent context:", context);

  const executor = execFunctions[node.type as keyof typeof execFunctions];
  if (!executor) {
    const msg = `Unknown node executor type: ${node.type}`;
    console.error(msg);
    await publishUpdates(redis, {
      executionId: node.executionId,
      workflowId: node.workflowId,
      nodeId: node.nodeId,
      nodeType: node.type,
      status: "error",
      error: msg,
    });
    return false;
  }

  try {
    await publishUpdates(redis, {
      executionId: node.executionId,
      workflowId: node.workflowId,
      nodeId: node.nodeId,
      nodeType: node.type,
      status: "processing",
    });

    const output = await executor(node.workflowId, {
      formData: node.data.formData ?? [],
      credentials: node.data.credentials ?? [],
      context,
      triggerPayload: node.data.triggerPayload,
    });

    if (output === false) {
      await publishUpdates(redis, {
        executionId: node.executionId,
        workflowId: node.workflowId,
        nodeId: node.nodeId,
        nodeType: node.type,
        status: "error",
        error: "Node execution returned false",
      });
      return false;
    }

    const outputNodes = new Set([
      "manual",
      "webhook",
      "schedule",
      "http",
      "ifelse",
      "delay",
      "transform",
      "notify",
      "mongodb",
    ]);
    const producesOutput =
      outputNodes.has(node.type) ||
      node.data.formData
        ?.find((f) => f.name === "producesOutput")
        ?.value.toLowerCase() === "true";

    if (producesOutput && output !== undefined) {
      await setOutput(redis, node.nodeId, output);
    }

    await publishUpdates(redis, {
      executionId: node.executionId,
      workflowId: node.workflowId,
      nodeId: node.nodeId,
      nodeType: node.type,
      status: "completed",
      output,
    });
    return true;
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    console.error(e);
    await publishUpdates(redis, {
      executionId: node.executionId,
      workflowId: node.workflowId,
      nodeId: node.nodeId,
      nodeType: node.type,
      status: "error",
      error: errorMessage,
    });
    return false;
  }
};
