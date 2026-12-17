import cron, { type ScheduledTask } from "node-cron";
import { WorkflowModel } from "../db/models";
import {
  extractExecNE,
  type RawEdge,
  type RawNode,
} from "../helper/serializenodes";
import { WorkFlowExecutor } from "./index";

const scheduledJobs = new Map<string, ScheduledTask>();

/** Stop and unregister any active cron job for a workflow. */
export function removeWorkflowSchedule(workflowId: string): void {
  const existing = scheduledJobs.get(workflowId);
  if (existing) {
    existing.stop();
    scheduledJobs.delete(workflowId);
    console.log(`[${workflowId}] Stopped scheduled cron job`);
  }
}

/** Register or update the cron job for a workflow containing an enabled Schedule node. */
export function syncWorkflowSchedule(
  workflowId: string,
  rawNodes: RawNode[],
  rawEdges: RawEdge[]
): void {
  removeWorkflowSchedule(workflowId);

  const { nodes, edges } = extractExecNE(rawNodes, rawEdges);
  const scheduleNode = nodes.find((n) => n.type === "schedule");
  if (!scheduleNode) return;

  const mode =
    scheduleNode.data.formData?.find((f) => f.name === "mode")?.value ||
    "enabled";
  if (mode === "paused") return;

  const expr = scheduleNode.data.formData
    ?.find((f) => f.name === "cron")
    ?.value?.trim();

  if (!expr || !cron.validate(expr)) {
    console.warn(`[${workflowId}] Invalid cron expression "${expr ?? ""}"`);
    return;
  }

  const task = cron.schedule(expr, async () => {
    try {
      const executor = new WorkFlowExecutor({
        id: workflowId,
        nodes,
        edges,
      });
      await executor.run(scheduleNode.id, {
        triggerType: "schedule",
        triggerPayload: {
          triggeredBy: "schedule",
          cron: expr,
          firedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error(`[${workflowId}] Scheduled execution failed:`, err);
    }
  });

  scheduledJobs.set(workflowId, task);
  console.log(`[${workflowId}] Scheduled cron job (${expr})`);
}

/** Load and start all active workflow schedules from MongoDB on startup. */
export async function initScheduledWorkflows(): Promise<void> {
  const workflows = await WorkflowModel.find(
    {},
    { _id: 0, id: 1, nodes: 1, edges: 1 }
  ).lean();

  for (const wf of workflows) {
    syncWorkflowSchedule(
      wf.id,
      (wf.nodes ?? []) as RawNode[],
      (wf.edges ?? []) as RawEdge[]
    );
  }
}
