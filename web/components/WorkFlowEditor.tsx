"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AiNode } from "@/components/nodes/AiNode";
import { IfElseNode } from "@/components/nodes/IfElseNode";
import { ManualNode } from "@/components/nodes/ManualNode";
import { NodeLibrary } from "@/components/nodes/NodesLibrary";
import { NodeSheet } from "@/components/nodes/NodesSheet";
import { PlaceholderNode } from "@/components/nodes/PlaceholderNode";
import { TaskNode } from "@/components/nodes/TaskNode";
import { DeletableEdge } from "@/components/edges/DeletableEdge";
import { ExecutionHistoryDrawer } from "@/components/ExecutionHistoryDrawer";
import { Button } from "@/components/ui/button";
import { newNodeParams } from "@/lib/types";
import "@xyflow/react/dist/style.css";
import { useMutation } from "@tanstack/react-query";
import {
  addEdge,
  Background,
  Connection,
  Controls,
  Edge,
  EdgeTypes,
  Node,
  NodeTypes,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import axios from "axios";
import {
  ArrowLeft,
  History,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { embeddNodeData } from "@/helper/embeddFormData";
import { executeWorkflow, getWorkflow, saveWorkflow } from "@/helper/http";
import { ProviderWrapper } from "@/helper/Providers";
import { generateRandomString } from "@/helper/randomUUID";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useAuthStore } from "@/store/auth";
import { useCredentialStore } from "@/store/credentials";
import { useNodeDataStore } from "@/store/nodedata";
import { useSheetStore } from "@/store/sheetStore";
import FullScreenLoader from "./extras/FullPageLoader";

// Defined outside component so React Flow never unmounts/remounts custom nodes on re-render.
const nodeTypes: NodeTypes = {
  manualNode: ManualNode,
  taskNode: TaskNode,
  aiNode: AiNode,
  ifelseNode: IfElseNode,
};

const edgeTypes: EdgeTypes = {
  deletable: DeletableEdge,
};

export const WorkFlowEditor = ({ workFlowId }: { workFlowId: string }) => {
  return (
    <ProviderWrapper>
      <ReactFlowProvider>
        <WorkFlowArea workFlowId={workFlowId} />
      </ReactFlowProvider>
    </ProviderWrapper>
  );
};

function WorkFlowArea({ workFlowId }: { workFlowId: string }) {
  const router = useRouter();
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { screenToFlowPosition } = useReactFlow();
  const { isOpen, openSheet, closeSheet } = useSheetStore();
  const { token, hydrated, hydrate } = useAuthStore();
  const nodesRef = useRef<Node[]>([]);
  const edgesRef = useRef<Edge[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const handleExecuteRef = useRef<() => void>(() => {});

  const { isConnected, clearNodeStatuses } = useWebSocket(workFlowId);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && !token) {
      router.replace(`/auth?redirect=/workflow/${workFlowId}`);
    }
  }, [hydrated, token, router, workFlowId]);

  const filterEdgesForExistingNodes = useCallback(
    (edgesToFilter: Edge[], nodesToCheck: Node[]) => {
      const validIds = new Set(nodesToCheck.map((n) => n.id));
      return edgesToFilter.filter(
        (e) =>
          validIds.has(e.source as string) && validIds.has(e.target as string)
      );
    },
    []
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      setNodes((n) => n.filter((node) => node.id !== id));
    },
    [setNodes]
  );

  const handleExecute = useCallback(async () => {
    try {
      clearNodeStatuses();
      await executeWorkflow(workFlowId);
      toast.success("Execution started");
    } catch (err) {
      const message = axios.isAxiosError(err)
        ? err.response?.data?.message || "Execution failed"
        : "Execution failed";
      toast.error(message);
    }
  }, [workFlowId, clearNodeStatuses]);

  useEffect(() => {
    handleExecuteRef.current = handleExecute;
  }, [handleExecute]);

  const { mutate } = useMutation({
    mutationFn: () => {
      const nodesData = embeddNodeData(nodesRef.current);
      const cleanedEdges = filterEdgesForExistingNodes(
        edgesRef.current,
        nodesRef.current
      );
      return saveWorkflow(workFlowId, nodesData, cleanedEdges, workflowName);
    },
    onSuccess: () => {
      setIsSaving(false);
      toast.success("Workflow saved successfully");
    },
    onError: (err) => {
      setIsSaving(false);
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        router.replace(`/auth?redirect=/workflow/${workFlowId}`);
        return;
      }
      toast.error("Failed to save workflow");
    },
  });

  useEffect(() => {
    if (!hydrated || !token) return;

    setLoading(true);
    clearNodeStatuses();
    useNodeDataStore.setState({ nodeData: [] });
    useCredentialStore.setState({ credentials: [] });

    getWorkflow(workFlowId)
      .then(({ nodesData, credentialData }) => {
        if (nodesData?.name) {
          setWorkflowName(nodesData.name);
        }
        if (Array.isArray(credentialData)) {
          credentialData.forEach((cred) => {
            useCredentialStore.getState().addCredentials(cred);
          });
        }
        if (nodesData?.nodes?.length) {
          nodesData.nodes.forEach((node: Node) => {
            const formData = node.data?.formData as
              | { name: string; value: string }[]
              | undefined;
            if (Array.isArray(formData) && formData.length > 0) {
              useNodeDataStore.getState().addNodeData({
                nodeId: node.id,
                data: formData,
              });
            }
          });
          const enhancedNodes = nodesData.nodes.map((node: Node) => ({
            ...node,
            data: {
              ...node.data,
              deleteNode: handleDeleteNode,
              ...(node.type === "manualNode" && {
                executeFlow: () => handleExecuteRef.current(),
              }),
            },
            draggable: true,
          }));
          setNodes(enhancedNodes);
          if (nodesData.edges?.length > 0) {
            const cleaned = filterEdgesForExistingNodes(
              nodesData.edges,
              enhancedNodes
            ).map((edge) => ({
              ...edge,
              type: "deletable",
            }));
            setEdges(cleaned);
          } else {
            setEdges([]);
          }
        } else {
          setNodes([]);
          setEdges([]);
        }
        setLoading(false);
      })
      .catch((e) => {
        if (axios.isAxiosError(e) && e.response?.status === 401) {
          router.replace(`/auth?redirect=/workflow/${workFlowId}`);
          return;
        }
        console.error("Failed to load workflow:", e);
        setLoading(false);
      });
  }, [
    hydrated,
    token,
    workFlowId,
    router,
    clearNodeStatuses,
    filterEdgesForExistingNodes,
    handleDeleteNode,
    setNodes,
    setEdges,
  ]);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  const handleAddNode = useCallback(
    (
      { name, type, variant }: newNodeParams,
      explicitPosition?: { x: number; y: number }
    ) => {
      const newNodeId = generateRandomString(10);
      const pendingSourceId = useSheetStore.getState().sourceNodeId;
      const sourceNode =
        !explicitPosition && pendingSourceId
          ? nodesRef.current.find((n) => n.id === pendingSourceId)
          : undefined;

      const position = explicitPosition
        ? explicitPosition
        : sourceNode
        ? { x: sourceNode.position.x + 260, y: sourceNode.position.y }
        : { x: 180 + nodesRef.current.length * 260, y: 200 };

      const newNode: Node = {
        id: newNodeId,
        type: variant,
        position,
        data: {
          name: name || `Node ${nodesRef.current.length + 1}`,
          id: newNodeId,
          type,
          deleteNode: handleDeleteNode,
          count: nodesRef.current.length + 1,
          ...(variant === "manualNode" && {
            executeFlow: () => handleExecuteRef.current(),
          }),
        },
        draggable: true,
      };

      setNodes((nds) => [...nds, newNode]);

      if (
        sourceNode &&
        type !== "manual" &&
        type !== "webhook" &&
        type !== "schedule"
      ) {
        setEdges((eds) =>
          addEdge(
            {
              id: `e-${sourceNode.id}-${newNodeId}`,
              source: sourceNode.id,
              target: newNodeId,
              ...(sourceNode.type === "ifelseNode"
                ? { sourceHandle: "true" }
                : {}),
            },
            eds
          )
        );
      }

      closeSheet();
    },
    [handleDeleteNode, setNodes, setEdges, closeSheet]
  );

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData("application/flowcraft-node");
      if (!raw) return;

      try {
        const params = JSON.parse(raw) as newNodeParams;
        const position = screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });
        handleAddNode(params, position);
      } catch {
        // Ignore invalid drag payload
      }
    },
    [screenToFlowPosition, handleAddNode]
  );

  const onConnect = useCallback(
    (params: Edge | Connection) => {
      setEdges((eds) => addEdge(params, eds));
    },
    [setEdges]
  );

  const handleSaveWorkflow = useCallback(() => {
    setIsSaving(true);
    mutate();
  }, [mutate]);

  const hasTrigger = nodes.some(
    (n) =>
      n.data?.type === "manual" ||
      n.data?.type === "webhook" ||
      n.data?.type === "schedule"
  );

  if (!hydrated || !token || loading) {
    return (
      <div className="relative h-screen w-full">
        <FullScreenLoader />
      </div>
    );
  }

  return (
    <div className="w-screen h-screen flex flex-col bg-background">
      <header className="h-14 border-b border-border bg-card/80 backdrop-blur px-4 flex items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/dashboard")}
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Dashboard
          </Button>
          <input
            type="text"
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            aria-label="Workflow name"
            className="bg-transparent border border-transparent hover:border-border focus:border-primary rounded px-2 py-1 text-sm font-semibold text-foreground outline-none"
          />
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${
              isConnected
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {isConnected ? "Live" : "Offline"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="h-4 w-4 mr-1" /> History
          </Button>
          {hasTrigger && (
            <Button variant="secondary" size="sm" onClick={handleExecute}>
              <Play className="h-4 w-4 mr-1" /> Run
            </Button>
          )}
          {nodes.length > 0 && (
            <Button
              size="sm"
              onClick={handleSaveWorkflow}
              disabled={isSaving}
            >
              <Save className="h-4 w-4 mr-1" />
              {isSaving ? "Saving..." : "Save Workflow"}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? "Hide tools sidebar" : "Show tools sidebar"}
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </Button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 relative min-w-0">
          <ReactFlow
            style={{ height: "100%" }}
            minZoom={0.5}
            fitView={false}
            deleteKeyCode={["Backspace", "Delete"]}
            defaultEdgeOptions={{
              type: "deletable",
              animated: true,
              style: { stroke: "#ea7a3e", strokeWidth: 2 },
            }}
            edgeTypes={edgeTypes}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            nodes={nodes}
            edges={edges}
            defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          >
            <Controls className="text-black" position="top-left" />
            <Background gap={10} size={0.5} bgColor="#1e1e1e" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer">
              {nodes.length === 0 && <PlaceholderNode />}
            </div>
          </ReactFlow>
        </div>

        {sidebarOpen && (
          <aside className="w-72 lg:w-80 border-l border-border bg-sidebar flex flex-col min-h-0 shrink-0">
            <div className="px-4 py-3 border-b border-border shrink-0">
              <h2 className="text-sm font-semibold text-primary">
                Workflow Nodes
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Click or drag any node onto the canvas
              </p>
            </div>
            <div className="flex-1 min-h-0">
              <NodeLibrary addNode={(data) => handleAddNode(data)} draggable />
            </div>
          </aside>
        )}
      </div>

      <NodeSheet
        openSheet={openSheet}
        closeSheet={closeSheet}
        isOpen={isOpen}
        addNewNode={handleAddNode}
      />

      <ExecutionHistoryDrawer
        workflowId={workFlowId}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
    </div>
  );
}
