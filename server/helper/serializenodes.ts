export type RawNode = {
  id: string;
  type: string;
  data: {
    id: string;
    name: string;
    type: string;
    formData?: { name: string; value: string }[];
  };
};

export type RawEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

export type ExecNode = {
  id: string;
  type: string;
  data: { formData?: { name: string; value: string }[] };
};

export type ExecEdge = {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

export function extractExecNE(rawNodes: RawNode[], rawEdges: RawEdge[]) {
  const nodes: ExecNode[] = rawNodes.map((n) => ({
    id: n.id,
    type: n.data.type,
    data: {
      formData: n.data.formData ?? [],
    },
  }));

  const edges: ExecEdge[] = rawEdges.map((e) => ({
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    targetHandle: e.targetHandle ?? null,
  }));

  const runnerId = nodes.find(
    (n) => n.type === "manual" || n.type === "webhook" || n.type === "schedule"
  )?.id;

  return { nodes, edges, runnerId };
}
