"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { fetchExecutions, type ExecutionRecord } from "@/helper/http";
import { RefreshCw, CheckCircle2, XCircle, Clock } from "lucide-react";

export function ExecutionHistoryDrawer({
  workflowId,
  open,
  onOpenChange,
}: {
  workflowId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadExecutions = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchExecutions(workflowId);
      setExecutions(list);
    } catch (err) {
      console.error("Failed to fetch execution logs:", err);
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    if (open) {
      void loadExecutions();
    }
  }, [open, loadExecutions]);

  const statusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Completed
          </span>
        );
      case "failed":
      case "error":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-400">
            <XCircle className="h-3.5 w-3.5" /> Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
            <Clock className="h-3.5 w-3.5" /> Running
          </span>
        );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto bg-sidebar">
        <SheetHeader>
          <div className="flex items-center justify-between pr-6">
            <SheetTitle className="text-primary text-lg">
              Execution History
            </SheetTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={loadExecutions}
              disabled={loading}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
          <SheetDescription className="text-muted-foreground">
            Recent manual and webhook runs for this workflow.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-col gap-4 px-4 pb-6">
          {executions.length === 0 && !loading && (
            <p className="text-sm text-muted-foreground">
              No executions recorded yet. Run the workflow or call its webhook
              URL to inspect step logs here.
            </p>
          )}

          {executions.map((exec) => (
            <div
              key={exec.executionId}
              className="rounded-lg border bg-card p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {statusBadge(exec.status)}
                  <span className="rounded bg-muted px-2 py-0.5 text-xs uppercase text-muted-foreground">
                    {exec.triggerType}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(exec.startedAt).toLocaleTimeString()}
                </span>
              </div>

              <div className="flex flex-col gap-2 mt-1">
                {exec.steps.map((step, idx) => (
                  <div
                    key={`${step.nodeId}-${idx}`}
                    className="rounded border border-border/60 bg-background/60 p-2 text-xs"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-foreground">
                        {step.nodeType} ({step.nodeId})
                      </span>
                      {statusBadge(step.status)}
                    </div>
                    {step.error && (
                      <pre className="mt-1 whitespace-pre-wrap break-all text-rose-400">
                        {step.error}
                      </pre>
                    )}
                    {step.output !== undefined && (
                      <pre className="mt-1 max-h-40 overflow-auto rounded bg-black/30 p-2 text-[11px] text-muted-foreground">
                        {typeof step.output === "string"
                          ? step.output
                          : JSON.stringify(step.output, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
