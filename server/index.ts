import "dotenv/config";
import crypto from "node:crypto";
import cors from "cors";
import express from "express";
import { createServer } from "http";
import { connectDB } from "./db/connect";
import {
  CredentialModel,
  ExecutionModel,
  UserModel,
  WorkflowModel,
} from "./db/models";
import { initExecutionListener, WorkFlowExecutor } from "./execution";
import {
  initScheduledWorkflows,
  removeWorkflowSchedule,
  syncWorkflowSchedule,
} from "./execution/scheduler";
import {
  extractExecNE,
  type RawEdge,
  type RawNode,
} from "./helper/serializenodes";
import { requireAuth, type AuthenticatedRequest } from "./middleware/auth";
import {
  decryptCredentials,
  encryptCredentials,
  hashPassword,
  signJwt,
  verifyPassword,
} from "./utils/crypto";
import { loginSchema, registerSchema } from "./validations/auth";
import { saveCredentialSchema } from "./validations/credentials";
import {
  createWorkflowSchema,
  renameWorkflowSchema,
  saveSchema,
} from "./validations/save";
import WebSocketManager from "./websocket";

const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT) || 8000;

new WebSocketManager(server);
app.use(express.json());
app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ],
  })
);

function canAccessWorkflow(
  workflow: { userId?: string | null },
  userId: string
): boolean {
  return !workflow.userId || workflow.userId === userId;
}

app.get("/", (_req, res) => {
  res.send("Healthy");
});

// ---------------- Auth ----------------

app.post("/auth/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message || "Invalid input",
    });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      res.status(409).json({ message: "Email already registered" });
      return;
    }

    const user = await UserModel.create({
      name: parsed.data.name,
      email,
      passwordHash: hashPassword(parsed.data.password),
    });

    const id = String(user._id);
    const token = signJwt({ sub: id, email: user.email, name: user.name });
    res.status(201).json({
      token,
      user: { id, name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.post("/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message || "Invalid input",
    });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const user = await UserModel.findOne({ email }).lean();
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ message: "Invalid email or password" });
      return;
    }

    const id = String(user._id);
    const token = signJwt({ sub: id, email: user.email, name: user.name });
    res.json({
      token,
      user: { id, name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.get("/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    user: {
      id: req.user!.sub,
      name: req.user!.name,
      email: req.user!.email,
    },
  });
});

// ---------------- Workflows Dashboard CRUD ----------------

app.get("/workflows", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.sub;
    const docs = await WorkflowModel.find(
      {
        $or: [{ userId }, { userId: { $exists: false } }, { userId: null }],
      },
      { _id: 0, id: 1, name: 1, nodes: 1, edges: 1, updatedAt: 1, createdAt: 1 }
    )
      .sort({ updatedAt: -1 })
      .lean();

    const workflows = docs.map((doc) => ({
      id: doc.id,
      name: doc.name || "Untitled Workflow",
      nodeCount: Array.isArray(doc.nodes) ? doc.nodes.length : 0,
      edgeCount: Array.isArray(doc.edges) ? doc.edges.length : 0,
      updatedAt: doc.updatedAt,
      createdAt: doc.createdAt,
    }));

    res.json({ workflows });
  } catch (error) {
    console.error("List workflows error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.post("/workflows", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = createWorkflowSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid workflow payload" });
    return;
  }

  try {
    const id = parsed.data.id || crypto.randomBytes(6).toString("hex");
    const created = await WorkflowModel.create({
      id,
      name: parsed.data.name,
      userId: req.user!.sub,
      nodes: [],
      edges: [],
    });

    res.status(201).json({
      workflow: {
        id: created.id,
        name: created.name,
        nodeCount: 0,
        edgeCount: 0,
      },
    });
  } catch (error) {
    console.error("Create workflow error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.patch(
  "/workflows/:id",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const parsed = renameWorkflowSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Valid workflow name is required" });
      return;
    }

    try {
      const existing = await WorkflowModel.findOne({ id: req.params.id });
      if (!existing) {
        res.status(404).json({ message: "Workflow not found" });
        return;
      }
      if (!canAccessWorkflow(existing, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      existing.name = parsed.data.name;
      if (!existing.userId) existing.userId = req.user!.sub;
      await existing.save();

      res.json({ id: existing.id, name: existing.name });
    } catch (error) {
      console.error("Rename workflow error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

app.delete(
  "/workflows/:id",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const workflowId = req.params.id;
      if (!workflowId) {
        res.status(400).json({ message: "Workflow ID required" });
        return;
      }
      const existing = await WorkflowModel.findOne({ id: workflowId }).lean();
      if (!existing) {
        res.status(404).json({ message: "Workflow not found" });
        return;
      }
      if (!canAccessWorkflow(existing, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      await Promise.all([
        WorkflowModel.deleteOne({ id: workflowId }),
        CredentialModel.deleteOne({ workFlowId: workflowId }),
        ExecutionModel.deleteMany({ workflowId }),
      ]);
      removeWorkflowSchedule(workflowId);

      res.json({ message: "Workflow deleted" });
    } catch (error) {
      console.error("Delete workflow error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// ---------------- Single Workflow Editor & Execution ----------------

app.get(
  "/workflow/:id",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const workFlowId = req.params.id;
    if (!workFlowId) {
      res.status(400).json({ message: "WorkFlowId required" });
      return;
    }

    try {
      const workFlowData = await WorkflowModel.findOne(
        { id: workFlowId },
        { _id: 0, id: 1, name: 1, userId: 1, nodes: 1, edges: 1 }
      ).lean();

      if (!workFlowData) {
        res.json(null);
        return;
      }

      if (!canAccessWorkflow(workFlowData, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      res.json({
        id: workFlowData.id,
        name: workFlowData.name || "Untitled Workflow",
        nodes: workFlowData.nodes,
        edges: workFlowData.edges,
      });
    } catch (error) {
      console.error("Failed to fetch workflow:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

app.post(
  "/workflow/save",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const { data, success, error } = saveSchema.safeParse(req.body);

    if (!success) {
      console.log(error);
      res.status(400).json({ message: "bad request" });
      return;
    }

    try {
      const existing = await WorkflowModel.findOne({ id: data.id }).lean();
      if (existing && !canAccessWorkflow(existing, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      await WorkflowModel.findOneAndUpdate(
        { id: data.id },
        {
          $set: {
            id: data.id,
            userId: req.user!.sub,
            ...(data.name ? { name: data.name } : {}),
            nodes: data.nodes,
            edges: data.edges,
          },
        },
        { upsert: true, new: true }
      );

      syncWorkflowSchedule(
        data.id,
        data.nodes as unknown as RawNode[],
        data.edges as unknown as RawEdge[]
      );

      res.json({ message: "Workflow saved successfully" });
    } catch (err) {
      console.error("Failed to save workflow:", err);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

app.post(
  "/workflow/execute/:id",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = req.params.id;
      if (!id) {
        res.status(400).json({ message: "Workflow ID required" });
        return;
      }
      const data = await WorkflowModel.findOne(
        { id },
        { _id: 0, userId: 1, nodes: 1, edges: 1 }
      ).lean();

      if (!data) {
        res.status(404).json({ message: "Workflow not found" });
        return;
      }

      if (!canAccessWorkflow(data, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      const nodes = data.nodes as RawNode[];
      const edges = data.edges as RawEdge[];
      const {
        edges: execEdges,
        nodes: execNodes,
        runnerId,
      } = extractExecNE(nodes, edges);

      if (!runnerId) {
        res
          .status(400)
          .json({
            message: "Manual, Webhook, or Schedule trigger node required",
          });
        return;
      }

      const executor = new WorkFlowExecutor({
        id,
        nodes: execNodes,
        edges: execEdges,
      });

      const startNodeId =
        execNodes.find((n) => n.type === "manual")?.id ??
        execNodes.find((n) => n.type === "webhook")?.id ??
        execNodes.find((n) => n.type === "schedule")?.id;

      if (!startNodeId) {
        res.status(400).json({ message: "Trigger node required" });
        return;
      }

      const executionId = await executor.run(startNodeId, {
        triggerType: "manual",
        triggerPayload: req.body,
      });
      res.json({ message: "executed successfully", executionId });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Public webhook ingress (authenticated via optional per-node x-webhook-secret)
app.all("/webhook/:id", async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) {
      res.status(400).json({ message: "Workflow ID required" });
      return;
    }
    const data = await WorkflowModel.findOne(
      { id },
      { _id: 0, nodes: 1, edges: 1 }
    ).lean();

    if (!data) {
      res.status(404).json({ message: "Workflow not found" });
      return;
    }

    const nodes = data.nodes as RawNode[];
    const edges = data.edges as RawEdge[];
    const { edges: execEdges, nodes: execNodes } = extractExecNE(nodes, edges);

    const webhookNode = execNodes.find((n) => n.type === "webhook");
    if (!webhookNode) {
      res
        .status(400)
        .json({ message: "Workflow does not have a Webhook trigger node" });
      return;
    }

    const expectedMethod =
      webhookNode.data.formData
        ?.find((f) => f.name === "method")
        ?.value?.toUpperCase() || "ANY";

    if (
      expectedMethod !== "ANY" &&
      req.method.toUpperCase() !== expectedMethod
    ) {
      res.status(405).json({
        message: `Method ${req.method} not allowed; expected ${expectedMethod}`,
      });
      return;
    }

    const expectedSecret = webhookNode.data.formData
      ?.find((f) => f.name === "secret")
      ?.value?.trim();

    if (expectedSecret) {
      const providedSecret =
        req.header("x-webhook-secret") ||
        (typeof req.query.secret === "string" ? req.query.secret : "");
      if (providedSecret !== expectedSecret) {
        res.status(401).json({ message: "Invalid webhook secret" });
        return;
      }
    }

    const triggerPayload = {
      method: req.method,
      headers: req.headers,
      query: req.query,
      body: req.body,
      receivedAt: new Date().toISOString(),
    };

    const executor = new WorkFlowExecutor({
      id,
      nodes: execNodes,
      edges: execEdges,
    });

    const executionId = await executor.run(webhookNode.id, {
      triggerType: "webhook",
      triggerPayload,
    });

    res.json({
      message: "Webhook accepted and workflow queued",
      workflowId: id,
      executionId,
      triggerNodeId: webhookNode.id,
    });
  } catch (error) {
    console.error("Webhook execution error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// ---------------- Encrypted Credentials ----------------

app.post(
  "/credentials/new",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const { data, success, error } = saveCredentialSchema.safeParse(req.body);

    if (!success) {
      console.log(error);
      res.status(400).json({ message: "bad request" });
      return;
    }

    try {
      const workflow = await WorkflowModel.findOne(
        { id: data.workflowid },
        { userId: 1 }
      ).lean();
      if (workflow && !canAccessWorkflow(workflow, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      const encrypted = encryptCredentials(data.credentials);
      await CredentialModel.findOneAndUpdate(
        { workFlowId: data.workflowid },
        {
          $set: {
            workFlowId: data.workflowid,
            userId: req.user!.sub,
            credentials: encrypted,
          },
        },
        { upsert: true, new: true }
      );

      res.json({ message: "credentials saved successfully" });
    } catch (err) {
      console.error("Failed to save credentials:", err);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

app.get(
  "/credentials",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const workflowId = req.query.workflowid as string;

    if (!workflowId) {
      res.status(400).json({ message: "Workflow ID is required" });
      return;
    }

    try {
      const workflow = await WorkflowModel.findOne(
        { id: workflowId },
        { userId: 1 }
      ).lean();
      if (workflow && !canAccessWorkflow(workflow, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      const record = await CredentialModel.findOne(
        { workFlowId: workflowId },
        { _id: 0, credentials: 1 }
      ).lean();

      if (!record) {
        res.json([]);
        return;
      }

      const decrypted = decryptCredentials(record.credentials);
      res.json({ credentials: decrypted });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// ---------------- Execution History ----------------

app.get(
  "/executions/:workflowId",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const workflowId = req.params.workflowId;
    try {
      const workflow = await WorkflowModel.findOne(
        { id: workflowId },
        { userId: 1 }
      ).lean();
      if (workflow && !canAccessWorkflow(workflow, req.user!.sub)) {
        res.status(403).json({ message: "Forbidden" });
        return;
      }

      const executions = await ExecutionModel.find(
        { workflowId },
        { _id: 0, __v: 0 }
      )
        .sort({ startedAt: -1 })
        .limit(25)
        .lean();

      res.json({ executions });
    } catch (error) {
      console.error("Fetch executions error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

async function startServer() {
  await connectDB();
  await initExecutionListener();
  await initScheduledWorkflows();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      `FlowCraft backend up on port ${PORT} with WebSocket, DAG Engine & MongoDB`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
