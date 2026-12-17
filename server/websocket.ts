import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { createClient } from "redis";

export interface NodeStatusUpdate {
  workflowId: string;
  executionId?: string;
  nodeId: string;
  status: "processing" | "completed" | "error";
  timestamp: number;
  error?: string;
  result?: unknown;
}

class WebSocketManager {
  private wss: WebSocketServer;
  private clients: Map<string, Set<WebSocket>> = new Map();
  private redisSub;

  constructor(server: any) {
    this.wss = new WebSocketServer({ server });
    this.redisSub = createClient({
      url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
    });
    this.redisSub.on("error", (err) => {
      console.error("Redis subscriber error:", err);
    });
    this.initializeRedis();
    this.setupWebSocketServer();
  }

  private async initializeRedis() {
    try {
      await this.redisSub.connect();
      console.log("Redis subscriber connected");
    } catch (error) {
      console.error("Redis connection error:", error);
    }
  }

  private setupWebSocketServer() {
    this.wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const workflowId = url.searchParams.get("workflowId");

      if (workflowId) {
        let sockets = this.clients.get(workflowId);
        const isFirstSubscriber = !sockets || sockets.size === 0;
        if (!sockets) {
          sockets = new Set();
          this.clients.set(workflowId, sockets);
        }
        sockets.add(ws);
        console.log(`Client connected for workflow: ${workflowId} (${sockets.size} active)`);

        if (isFirstSubscriber) {
          try {
            await this.redisSub.subscribe(`updates:${workflowId}`, (message) => {
              try {
                const parsed = JSON.parse(message);
                this.broadcastToWorkflow(workflowId, {
                  workflowId,
                  executionId: parsed.executionId,
                  nodeId: parsed.nodeId,
                  status: parsed.status,
                  error: parsed.error,
                  result: parsed.output,
                  timestamp: Date.now(),
                });
              } catch (parseError) {
                console.error("Error parsing Redis message:", parseError);
              }
            });
          } catch (error) {
            console.error(
              `Error subscribing to Redis channel for workflow ${workflowId}:`,
              error
            );
          }
        }
      }

      const cleanupSocket = async () => {
        if (!workflowId) return;
        const sockets = this.clients.get(workflowId);
        if (!sockets) return;

        sockets.delete(ws);
        if (sockets.size === 0) {
          this.clients.delete(workflowId);
          try {
            await this.redisSub.unsubscribe(`updates:${workflowId}`);
          } catch (error) {
            console.error(
              `Error unsubscribing from Redis channel for workflow ${workflowId}:`,
              error
            );
          }
        }
        console.log(`Client disconnected for workflow: ${workflowId}`);
      };

      ws.on("close", () => {
        void cleanupSocket();
      });

      ws.on("error", (error) => {
        console.error("WebSocket error:", error);
        void cleanupSocket();
      });
    });
  }

  public broadcastNodeStatus(update: NodeStatusUpdate) {
    this.broadcastToWorkflow(update.workflowId, update);
  }

  public broadcastToWorkflow(workflowId: string, message: unknown) {
    const sockets = this.clients.get(workflowId);
    if (!sockets || sockets.size === 0) return;

    const payload =
      typeof message === "string" ? message : JSON.stringify(message);

    for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  public async cleanup() {
    try {
      await this.redisSub.disconnect();
      console.log("Redis subscriber disconnected");
    } catch (error) {
      console.error("Error disconnecting Redis subscriber:", error);
    }
  }
}

export default WebSocketManager;
