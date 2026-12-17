import { create } from "zustand";

export interface NodeStatusUpdate {
  workflowId: string;
  executionId?: string;
  nodeId: string;
  status: "processing" | "completed" | "error";
  timestamp: number;
  error?: string;
  result?: unknown;
}

type ExecutionStatusStore = {
  statuses: Record<string, NodeStatusUpdate>;
  setNodeStatus: (nodeId: string, update: NodeStatusUpdate) => void;
  clearStatuses: () => void;
};

export const useExecutionStatusStore = create<ExecutionStatusStore>((set) => ({
  statuses: {},
  setNodeStatus: (nodeId, update) =>
    set((state) => ({
      statuses: {
        ...state.statuses,
        [nodeId]: update,
      },
    })),
  clearStatuses: () => set({ statuses: {} }),
}));
