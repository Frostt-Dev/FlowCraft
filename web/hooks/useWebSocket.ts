import { WS_URL } from "@/constants";
import {
  useExecutionStatusStore,
  type NodeStatusUpdate,
} from "@/store/executionStatus";
import { useEffect, useRef, useState } from "react";

export type { NodeStatusUpdate };

const MAX_RETRIES = 5;

export const useWebSocket = (workflowId: string) => {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const setNodeStatus = useExecutionStatusStore((s) => s.setNodeStatus);
  const clearStatuses = useExecutionStatusStore((s) => s.clearStatuses);

  useEffect(() => {
    if (!workflowId) return;

    let isDisposed = false;
    let retryCount = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (isDisposed) return;

      const baseUrl = WS_URL.replace(/\/$/, "");
      const ws = new WebSocket(`${baseUrl}?workflowId=${workflowId}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isDisposed) {
          ws.close();
          return;
        }
        retryCount = 0;
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        if (isDisposed) return;
        try {
          const update: NodeStatusUpdate = JSON.parse(event.data);
          if (update.nodeId) {
            setNodeStatus(update.nodeId, update);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (isDisposed) return;

        if (retryCount < MAX_RETRIES) {
          const delayMs = Math.min(1000 * 2 ** retryCount, 10000);
          retryCount += 1;
          reconnectTimer = setTimeout(connect, delayMs);
        }
      };

      ws.onerror = () => {
        setIsConnected(false);
        if (!isDisposed && retryCount === 0) {
          console.warn(
            `WebSocket connection to ${baseUrl} unavailable; retrying...`
          );
        }
      };
    };

    connect();

    return () => {
      isDisposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);

      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      }
    };
  }, [workflowId, setNodeStatus]);

  return {
    isConnected,
    clearNodeStatuses: clearStatuses,
  };
};
