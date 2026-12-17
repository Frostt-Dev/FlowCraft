"use client";

import { nodeConfigs } from "@/lib/nodes";
import { newNodeParams } from "@/lib/types";
import { ChevronRight, CircleX } from "lucide-react";
import { useState } from "react";
import Image from "next/image";

export const NodeLibrary = ({
  addNode,
  draggable = false,
}: {
  addNode: (data: newNodeParams) => void;
  draggable?: boolean;
}) => {
  const [search, setSearch] = useState("");

  const allNodes = Object.entries(nodeConfigs);
  const filteredNodes = allNodes.filter(([, config]) =>
    config.label.toLowerCase().includes(search.toLowerCase()) ||
    config.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex h-full min-h-0 flex-col p-3">
      <div className="flex items-center rounded-lg mb-3 px-3 py-2 border border-border bg-background/70 shadow-sm shrink-0">
        <input
          type="text"
          placeholder="Search tools..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-sm text-foreground placeholder:text-muted-foreground outline-none bg-transparent"
        />
        {search && (
          <CircleX
            className="h-4 w-4 text-muted-foreground cursor-pointer shrink-0 ml-2"
            onClick={() => setSearch("")}
          />
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-2.5">
        {filteredNodes.length === 0 && (
          <div className="text-sm text-muted-foreground py-4 text-center">
            No matching node found.
          </div>
        )}
        {filteredNodes.map(([key, config]) => {
          const payload: newNodeParams = {
            name: config.label,
            type: key,
            variant: config.variant,
          };

          return (
            <button
              key={key}
              type="button"
              draggable={draggable}
              onDragStart={(e) => {
                if (!draggable) return;
                e.dataTransfer.setData(
                  "application/flowcraft-node",
                  JSON.stringify(payload)
                );
                e.dataTransfer.effectAllowed = "move";
              }}
              onClick={() => addNode(payload)}
              className="group w-full text-left p-3 rounded-lg flex items-center gap-3 cursor-pointer border border-border bg-card/60 hover:border-primary/60 hover:bg-card transition-colors shrink-0"
            >
              <Image
                src={`/icons/${key}.svg`}
                alt={config.label}
                width={28}
                height={28}
                className="shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm text-foreground truncate">
                  {config.label}
                </p>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {config.description}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
