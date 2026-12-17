import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
} from "../ui/dialog";
import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import NodeForm from "./NodeForm";
import { TaskNodeData } from "@/lib/types";
import { useExecutionStatusStore } from "@/store/executionStatus";
import { CircleX } from "lucide-react";
import Image from "next/image";

export const AiNode = ({ data }: NodeProps) => {
  const nodeData = data as TaskNodeData;
  const nodeStatus = useExecutionStatusStore(
    (s) => s.statuses[nodeData.id]
  );

  const getStatusStyles = () => {
    if (!nodeStatus) return "";

    switch (nodeStatus.status) {
      case "processing":
        return "border-2 border-yellow-400 shadow-lg shadow-yellow-400/20";
      case "completed":
        return "border-2 border-green-400 shadow-lg shadow-green-400/20";
      case "error":
        return "border-2 border-red-400 shadow-lg shadow-red-400/20";
      default:
        return "";
    }
  };

  return (
    <Dialog>
      <div
        className={`relative bg-transparent border-2 border-dashed px-4 py-2 text-white p-8 flex items-center transition-all duration-300 ${getStatusStyles()}`}
      >
        <NodeToolbar isVisible={true} position={Position.Top}>
          <CircleX
            className="text-white cursor-pointer"
            onClick={() => nodeData.deleteNode(nodeData.id)}
          />
        </NodeToolbar>

        <DialogTrigger asChild>
          <div className="flex w-full items-center justify-evenly cursor-pointer">
            <Handle type="source" position={Position.Right} />
            <div className="flex items-center space-x-2">
              <Image
                src={`/icons/${nodeData.type}.svg`}
                alt={nodeData.type}
                width={64}
                height={64}
                className="fill-accent justify-center-safe"
              />
            </div>
            <span className="text-xl"> AI Agent</span>

            {nodeData.count !== 1 && (
              <Handle type="target" position={Position.Left} />
            )}
          </div>
        </DialogTrigger>
      </div>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>AI Agent Configuration</DialogTitle>
        </DialogHeader>
        <div>
          <NodeForm nodeId={nodeData.id} type={nodeData.type} />
        </div>
      </DialogContent>
    </Dialog>
  );
};
