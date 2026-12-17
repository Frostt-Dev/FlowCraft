import z from "zod";

const nodeSchema = z.object({
  id: z.string(),
  position: z.object({
    x: z.number(),
    y: z.number(),
  }),
  type: z.string(),
  draggable: z.boolean().optional().default(true),
  data: z.record(z.string(), z.any()),
});

const edgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string().nullish(),
  targetHandle: z.string().nullish(),
});

export const saveSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
});

export const createWorkflowSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1).max(120).default("Untitled Workflow"),
});

export const renameWorkflowSchema = z.object({
  name: z.string().min(1).max(120),
});
