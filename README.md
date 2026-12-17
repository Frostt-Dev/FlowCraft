# FlowCraft — Visual Workflow Automation Builder

A full-stack visual workflow automation platform built with **Next.js / React Flow**, **Express.js**, **Node.js**, **MongoDB (Mongoose)**, and **Redis**. Design node-based automations visually, trigger them manually, via webhooks, or on cron schedules, branch conditionally, and monitor step-by-step execution in real time.

---

## Features

- **Visual Canvas Editor (`/workflow/[id]`):**
  - Powered by `@xyflow/react` (React Flow) and Zustand.
  - Persistent, scrollable **Workflow Nodes** right-hand sidebar supporting both **click-to-add** and **drag-and-drop** onto the canvas.
  - Auto-connecting **`+`** button on nodes, animated edges with clickable **`×`** disconnect buttons (`DeletableEdge`), and keyboard deletion (`Delete` / `Backspace`).
- **User Authentication & Workflows Dashboard (`/auth`, `/dashboard`):**
  - `scrypt` password hashing + HS256 JWT authentication.
  - Dashboard to create, open, rename, and delete workflows (with cascading cleanup of credentials and execution logs).
- **Step-by-Step DAG & Cron Execution Engine:**
  - Redis-backed event-driven orchestration (`WorkFlowExecutor` + `node-cron` scheduler) with live multi-tab WebSocket status borders (`processing`, `completed`, `error`).
  - `{{context}}` and dot-path `{{context.field.nested}}` template interpolation between upstream and downstream nodes.
- **Encrypted Credentials:** API keys and bot tokens are encrypted at rest in MongoDB using **AES-256-GCM**.
- **Execution History Drawer:** Inspect past manual, webhook, and scheduled runs with per-node statuses, JSON outputs, and error logs.

---

## Available Nodes (12)

### Triggers
| Node | Type | Description |
| --- | --- | --- |
| **Manual Trigger** | `manual` | Start a workflow on demand from the canvas or top bar |
| **Webhook Trigger** | `webhook` | Trigger via `ALL /webhook/:id` with optional HTTP method check and `x-webhook-secret` verification |
| **Schedule / Cron** | `schedule` | Run workflows automatically on a recurring cron expression (e.g., `*/5 * * * *`) via `node-cron` |

### Logic & Data
| Node | Type | Description |
| --- | --- | --- |
| **If / Else** | `ifelse` | Evaluate rules (`equals`, `not_equals`, `contains`, `greater_than`, `less_than`, `is_empty`, `is_not_empty`) and route along `True` or `False` branches |
| **Delay / Wait** | `delay` | Pause workflow execution for a configured number of seconds or minutes |
| **Set / Transform JSON** | `transform` | Reshape or map upstream data into JSON or plain text using `{{context}}` templates |
| **HTTP Request** | `http` | Send `GET`, `POST`, `PUT`, `PATCH`, or `DELETE` requests with dynamic URL, headers, and body |
| **MongoDB Read / Write** | `mongodb` | Run `find`, `insertOne`, `updateOne`, or `deleteOne` against any MongoDB collection |

### Integrations & AI
| Node | Type | Description |
| --- | --- | --- |
| **Slack / Discord** | `notify` | Post formatted notifications to Slack or Discord incoming webhooks |
| **Telegram** | `telegram` | Send or listen for messages via the Telegram Bot API |
| **Gmail** | `gmail` | Send emails powered by the Resend API |
| **AI Agent** | `ai` | Prompt-driven LangGraph agent (Google Gemini) with Telegram and Gmail tool calling |

---

## Architecture

| Service | Directory | Stack |
| --- | --- | --- |
| **Frontend** | `web/` | Next.js 15, React 19, TypeScript, Tailwind CSS, `@xyflow/react`, Zustand, TanStack Query |
| **API, Cron & DAG Engine** | `server/` | Node.js, Express 5, Mongoose, `node-cron`, WebSockets (`ws`), Redis |
| **Execution Worker** | `worker/` | Node.js, Redis (`blPop`), MongoDB Driver (`mongodb`), Axios, Resend, LangChain / LangGraph |
| **Infrastructure** | `docker-compose.yml` | MongoDB 7 (`27017`) and Redis 7 (`6379`) |

```
[Web UI (Next.js + React Flow)]
       │ REST (JWT) & WebSocket
       ▼
[Express API + DAG Engine + Cron Scheduler] ◄──► [MongoDB (Users, Workflows, Encrypted Creds, Executions)]
       │ Redis Queue (tasks) & Pub/Sub (updates, execution-events)
       ▼
[Worker Process (Node.js)] ──► External APIs (HTTP, Slack/Discord, Telegram, Resend, Gemini, MongoDB)
```

---

## Project Structure

```text
FlowCraft/
├── docker-compose.yml                 # Local MongoDB 7 & Redis 7 containers
├── package.json                       # Root workspace scripts (docker:up, dev:all)
├── README.md
│
├── server/                            # Express API, Auth, Cron Scheduler & DAG Orchestrator
│   ├── db/
│   │   ├── connect.ts                 # Mongoose connection helper
│   │   └── models.ts                  # User, Workflow, Credential, Execution schemas
│   ├── execution/
│   │   ├── index.ts                   # Step-by-step DAG WorkFlowExecutor & Redis event listener
│   │   └── scheduler.ts               # node-cron lifecycle for Schedule Trigger nodes
│   ├── helper/
│   │   └── serializenodes.ts          # React Flow graph -> execution node/edge serializer
│   ├── middleware/
│   │   └── auth.ts                    # Bearer JWT authentication middleware
│   ├── utils/
│   │   └── crypto.ts                  # AES-256-GCM encryption, scrypt hashing, HS256 JWT
│   ├── validations/
│   │   ├── auth.ts                    # Register/Login Zod schemas
│   │   ├── credentials.ts             # Credential payload Zod schema
│   │   └── save.ts                    # Workflow & edge handle Zod schemas
│   ├── websocket.ts                   # Multi-tab WebSocket server bridged to Redis Pub/Sub
│   ├── index.ts                       # Express routes & server entry point
│   └── .env.example
│
├── worker/                            # Redis Queue Consumer & Node Executors
│   ├── exec/
│   │   ├── agent/
│   │   │   └── index.ts               # LangGraph Gemini AI Agent executor
│   │   ├── functions/
│   │   │   ├── configs.ts             # Node type -> executor mapping
│   │   │   └── functions.ts           # HTTP, If/Else, Delay, Transform, Notify, MongoDB, Telegram, Gmail
│   │   ├── context.ts
│   │   ├── credConfig.ts
│   │   └── index.ts                   # Node execution wrapper & status/output publisher
│   ├── constant.ts
│   ├── index.ts                       # Worker blPop loop
│   ├── redis.ts                       # Redis context & event pub/sub helpers
│   ├── resend.ts                      # Resend email sender
│   ├── types.ts
│   └── .env.example
│
└── web/                               # Next.js 15 + React Flow Frontend
    ├── app/
    │   ├── auth/page.tsx              # Sign In / Register page
    │   ├── dashboard/page.tsx         # Saved workflows CRUD dashboard
    │   ├── workflow/[id]/page.tsx     # Workflow editor route
    │   ├── globals.css
    │   ├── icon.svg                   # FlowCraft app icon & favicon
    │   ├── layout.tsx
    │   └── page.tsx                   # Landing page
    ├── components/
    │   ├── edges/DeletableEdge.tsx    # Custom bezier edge with clickable disconnect button
    │   ├── extras/                    # Loading & saving overlays
    │   ├── nodes/
    │   │   ├── AiNode.tsx             # AI Agent node component
    │   │   ├── IfElseNode.tsx         # Dual-handle True/False branching node component
    │   │   ├── ManualNode.tsx         # Manual trigger node component
    │   │   ├── NodeForm.tsx           # Dynamic node configuration modal
    │   │   ├── NodesLibrary.tsx       # Searchable, draggable node catalog
    │   │   ├── NodesSheet.tsx         # Slide-over node drawer
    │   │   ├── PlaceholderNode.tsx
    │   │   └── TaskNode.tsx           # Standard trigger/action node component
    │   ├── ui/                        # Reusable Radix/Tailwind UI primitives
    │   ├── BrandLogo.tsx              # Shared FlowCraft SVG logo & wordmark
    │   ├── CredentialModal.tsx        # Workflow credentials modal
    │   ├── ExecutionHistoryDrawer.tsx # Step-by-step run history viewer
    │   ├── NewFlowButton.tsx
    │   └── WorkFlowEditor.tsx         # Main React Flow canvas, toolbar & right sidebar
    ├── helper/
    │   ├── Providers.tsx
    │   ├── embeddFormData.ts
    │   ├── http.ts                    # Axios client with JWT interceptor & API wrappers
    │   └── randomUUID.ts
    ├── hooks/
    │   └── useWebSocket.ts            # Auto-reconnecting workflow WebSocket hook
    ├── lib/
    │   ├── nodes.ts                   # Node registry & form definitions
    │   ├── types.ts
    │   └── utils.ts
    ├── public/icons/                  # SVG icons for all 12 node types
    ├── store/
    │   ├── auth.ts                    # Persisted JWT & user state
    │   ├── credentials.ts             # Credential state
    │   ├── executionStatus.ts         # Live per-node execution status state
    │   ├── nodedata.ts                # Node configuration state
    │   └── sheetStore.ts              # Node drawer & auto-connect source state
    ├── constants.ts                   # Backend & WebSocket URL config
    ├── next.config.ts
    └── .env.example
```

---

## Prerequisites

- **Node.js** v18+ (tested with Node v26) and **npm**
- **Docker** & **Docker Compose** (for local MongoDB and Redis)

---

## Quick Start

### 1. Start MongoDB & Redis
```powershell
npm run docker:up
```

### 2. Install Dependencies
```powershell
npm install
npm --prefix server install
npm --prefix worker install
npm --prefix web install
```

### 3. Configure Environment Variables

- **`server/.env`** (copy from `server/.env.example`):
  ```env
  MONGODB_URI="mongodb://127.0.0.1:27017/n8n_clone"
  REDIS_URL="redis://127.0.0.1:6379"
  JWT_SECRET="change-this-jwt-secret"
  CREDENTIAL_ENCRYPTION_KEY="change-this-encryption-key"
  RESEND_API_KEY=""
  PORT=8000
  ```

- **`worker/.env`** (copy from `worker/.env.example`):
  ```env
  REDIS_URL="redis://127.0.0.1:6379"
  MONGODB_URI="mongodb://127.0.0.1:27017/n8n_clone"
  RESEND_FROM_EMAIL="onboarding@resend.dev"
  GOOGLE_API_KEY=""
  RESEND_API_KEY=""
  ```

- **`web/.env.local`** (copy from `web/.env.example`):
  ```env
  NEXT_PUBLIC_BACKEND_URL="http://localhost:8000"
  NEXT_PUBLIC_WS_URL="ws://localhost:8000"
  ```

### 4. Run All Services
```powershell
npm run dev:all
```

- **Web UI:** `http://localhost:3000`
- **Backend API & WebSocket:** `http://localhost:8000`

---

## API Overview

### Auth
- `POST /auth/register` — Create an account and receive a JWT
- `POST /auth/login` — Sign in and receive a JWT
- `GET /auth/me` — Fetch the authenticated user

### Workflows & Executions (Requires `Authorization: Bearer <token>`)
- `GET /workflows` — List user workflows
- `POST /workflows` — Create a new workflow
- `PATCH /workflows/:id` — Rename a workflow
- `DELETE /workflows/:id` — Delete a workflow, its cron schedule, credentials, and execution logs
- `GET /workflow/:id` — Load workflow graph (`nodes`, `edges`)
- `POST /workflow/save` — Save workflow graph and sync any `schedule` cron job
- `POST /workflow/execute/:id` — Trigger workflow execution manually
- `GET /executions/:workflowId` — Get the 25 most recent execution logs

### Credentials (Requires `Authorization: Bearer <token>`)
- `POST /credentials/new` — Encrypt (AES-256-GCM) and save workflow credentials
- `GET /credentials?workflowid=:id` — Retrieve decrypted credentials for the workflow owner

### Public Webhook Ingress
- `ALL /webhook/:id` — Trigger a workflow containing a Webhook Trigger node (validates optional HTTP method and `x-webhook-secret` header/query param)

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run docker:up` | Start MongoDB & Redis containers |
| `npm run docker:down` | Stop MongoDB & Redis containers |
| `npm run dev:all` | Start `worker`, `server`, and `web` concurrently |
| `npm --prefix server run typecheck` | Type-check the Express server |
| `npm --prefix worker run typecheck` | Type-check the worker |
| `npm --prefix web run build` | Build the Next.js frontend |

---

Built by **Krish**.
