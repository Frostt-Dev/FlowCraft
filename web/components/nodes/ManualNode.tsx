import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import { CircleX } from "lucide-react";
import { Button } from "../ui/button";
import { TaskNodeData } from "@/lib/types";
import { useSheetStore } from "@/store/sheetStore";
import { useExecutionStatusStore } from "@/store/executionStatus";
import Image from "next/image";

interface ManualNodeData extends TaskNodeData {
  executeFlow: () => void;
}

export const ManualNode = ({ data }: NodeProps) => {
  const nodeData = data as ManualNodeData;
  const { openSheet } = useSheetStore();
  const nodeStatus = useExecutionStatusStore(
    (s) => s.statuses[nodeData.id]
  );

  const getStatusStyles = () => {
    if (!nodeStatus) return "border-4";

    switch (nodeStatus.status) {
      case "processing":
        return "border-2 border-yellow-400 shadow-lg shadow-yellow-400/20";
      case "completed":
        return "border-2 border-green-400 shadow-lg shadow-green-400/20";
      case "error":
        return "border-2 border-red-400 shadow-lg shadow-red-400/20";
      default:
        return "border-4";
    }
  };

  return (
    <div
      className={`relative bg-card text-card-foreground p-8 rounded-2xl flex items-center transition-all duration-300 ${getStatusStyles()}`}
    >
      <NodeToolbar isVisible={true} position={Position.Top}>
        <CircleX
          className="text-accent cursor-pointer"
          onClick={() => nodeData.deleteNode(nodeData.id)}
        />
      </NodeToolbar>
      <NodeToolbar isVisible={true} position={Position.Bottom}>
        <Button
          className="h-8 w-8 text-base border border-accent bg-card hover:text-white text-white"
          variant={"default"}
          title="Add connected node"
          onClick={() => openSheet(nodeData.id)}
        >
          +
        </Button>
      </NodeToolbar>
      <NodeToolbar isVisible={true} position={Position.Left}>
        <Button
          className="px-4"
          variant={"default"}
          onClick={nodeData.executeFlow}
          disabled={nodeStatus?.status === "processing"}
        >
          {nodeStatus?.status === "processing"
            ? "Executing..."
            : "Execute Workflow"}
        </Button>
      </NodeToolbar>

      <div className="flex items-center space-x-2">
        <Handle
          type="source"
          style={{ width: "10px", height: "10px" }}
          position={Position.Right}
        />
        <div className="flex items-center space-x-2">
          <Image
            src={`/icons/${nodeData.type}.svg`}
            alt={nodeData.type}
            width={64}
            height={64}
          />
        </div>
        {nodeData.count !== 1 && (
          <Handle
            type="target"
            isConnectableStart={false}
            position={Position.Left}
          />
        )}
      </div>
    </div>
  );
};
