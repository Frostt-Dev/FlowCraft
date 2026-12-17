import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
} from "../ui/dialog";
import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import NodeForm from "./NodeForm";
import { Button } from "../ui/button";
import { TaskNodeData } from "@/lib/types";
import { useSheetStore } from "@/store/sheetStore";
import { useExecutionStatusStore } from "@/store/executionStatus";
import { CircleX } from "lucide-react";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import Image from "next/image";

export const TaskNode = ({ data }: NodeProps) => {
  const nodeData = data as TaskNodeData;
  const { openSheet } = useSheetStore();
  const nodeStatus = useExecutionStatusStore(
    (s) => s.statuses[nodeData.id]
  );

  const getStatusStyles = () => {
    if (!nodeStatus) return "border-4";

    switch (nodeStatus.status) {
      case "processing":
        return "border border-yellow-400 shadow-lg shadow-yellow-400/20";
      case "completed":
        return "border border-green-400 shadow-lg shadow-green-400/20";
      case "error":
        return "border border-red-400 shadow-lg shadow-red-400/20";
      default:
        return "border-4";
    }
  };

  return (
    <Dialog>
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

        <DialogTrigger asChild>
          <div className="flex items-center space-x-2 cursor-pointer">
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
            {nodeData.type !== "manual" &&
              nodeData.type !== "webhook" &&
              nodeData.type !== "schedule" && (
              <Handle
                type="target"
                style={{ width: "10px", height: "10px" }}
                isConnectableStart={false}
                position={Position.Left}
              />
            )}
          </div>
        </DialogTrigger>
      </div>

      <DialogContent className="sm:w-full sm:max-w-xl">
        <VisuallyHidden>
          <DialogTitle></DialogTitle>
        </VisuallyHidden>
        <NodeForm type={nodeData.type} nodeId={nodeData.id} />
      </DialogContent>
    </Dialog>
  );
};
