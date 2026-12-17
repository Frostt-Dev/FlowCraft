import { Edge, Node } from "@xyflow/react";
import axios from "axios";
import { embeddNodeData } from "./embeddFormData";
import { useCredentialStore } from "@/store/credentials";
import { getStoredToken } from "@/store/auth";
import { BACKEND_URL } from "@/constants";

export const apiClient = axios.create({
  baseURL: BACKEND_URL,
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export type WorkflowSummary = {
  id: string;
  name: string;
  nodeCount: number;
  edgeCount: number;
  updatedAt?: string;
  createdAt?: string;
};

export type ExecutionStepLog = {
  nodeId: string;
  nodeType: string;
  status: "processing" | "completed" | "error";
  output?: unknown;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
};

export type ExecutionRecord = {
  executionId: string;
  workflowId: string;
  triggerType: "manual" | "webhook" | "schedule";
  status: "running" | "completed" | "failed";
  triggerPayload?: unknown;
  steps: ExecutionStepLog[];
  startedAt: string;
  finishedAt?: string;
};

export const registerUser = async (payload: {
  name: string;
  email: string;
  password: string;
}) => {
  const res = await apiClient.post("/auth/register", payload);
  return res.data as {
    token: string;
    user: { id: string; name: string; email: string };
  };
};

export const loginUser = async (payload: {
  email: string;
  password: string;
}) => {
  const res = await apiClient.post("/auth/login", payload);
  return res.data as {
    token: string;
    user: { id: string; name: string; email: string };
  };
};

export const listWorkflows = async (): Promise<WorkflowSummary[]> => {
  const res = await apiClient.get("/workflows");
  return res.data.workflows ?? [];
};

export const createWorkflow = async (name: string): Promise<WorkflowSummary> => {
  const res = await apiClient.post("/workflows", { name });
  return res.data.workflow;
};

export const renameWorkflow = async (id: string, name: string) => {
  const res = await apiClient.patch(`/workflows/${id}`, { name });
  return res.data as { id: string; name: string };
};

export const deleteWorkflow = async (id: string) => {
  const res = await apiClient.delete(`/workflows/${id}`);
  return res.data as { message: string };
};

export const saveWorkflow = async (
  workFlowId: string,
  nodes: Node[],
  edges: Edge[],
  name?: string
) => {
  const finalNodes = embeddNodeData(nodes);
  const credentials = useCredentialStore.getState().credentials;
  const body = {
    id: workFlowId,
    ...(name ? { name } : {}),
    nodes: finalNodes,
    edges,
  };
  const response = await apiClient.post("/workflow/save", body);
  await apiClient.post("/credentials/new", {
    workflowid: workFlowId,
    credentials,
  });
  return response.data.message as string;
};

export const getWorkflow = async (workflowid: string) => {
  const response = await apiClient.get(`/workflow/${workflowid}`);
  const nodesData = response.data;
  const credentialData = await getCredentials(workflowid);
  return { nodesData, credentialData };
};

const getCredentials = async (workflowid: string) => {
  const response = await apiClient.get("/credentials", {
    params: { workflowid },
  });
  return response.data?.credentials;
};

export const executeWorkflow = async (workflowId: string) => {
  const res = await apiClient.post(`/workflow/execute/${workflowId}`);
  return res.data as { message: string; executionId?: string };
};

export const fetchExecutions = async (
  workflowId: string
): Promise<ExecutionRecord[]> => {
  const res = await apiClient.get(`/executions/${workflowId}`);
  return res.data.executions ?? [];
};
