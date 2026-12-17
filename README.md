# FlowCraft — Visual Workflow Automation Builder

A full-stack visual workflow automation platform built with **Next.js / React Flow**, **Express.js**, **Node.js**, **MongoDB (Mongoose)**, and **Redis**. Design node-based automations visually, trigger them manually or via webhooks, branch conditionally, and monitor step-by-step execution in real time.

---

## Features

- **Visual Canvas Editor (`/workflow/[id]`):** Drag-and-drop node graph powered by `@xyflow/react` (React Flow) and Zustand.
- **User Authentication & Dashboard (`/auth`, `/dashboard`):** JWT authentication (`scrypt` password hashing + HS256 JWT) with a workflow dashboard to create, open, rename, and delete workflows.
- **Supported Nodes:**
  - **Manual Trigger (`manual`):** Start a workflow on demand from the canvas or top bar.
  - **Webhook Trigger (`webhook`):** Trigger workflows via `ALL /webhook/:id` with optional HTTP method filtering and `x-webhook-secret` verification.
  - **HTTP Request (`http`):** Send `GET`, `POST`, `PUT`, `PATCH`, or `DELETE` requests with `{{context}}` and `{{context.path}}` template interpolation.
  - **If / Else (`ifelse`):** Evaluate conditions (`equals`, `not_equals`, `contains`, `greater_than`, `less_than`, `is_empty`, `is_not_empty`) and route execution along `True` or `False` branches.
  - **Telegram (`telegram`):** Send or listen for messages using the Telegram Bot API.
  - **Gmail (`gmail`):** Send emails using the Resend API.
  - **AI Agent (`ai`):** Prompt-driven LangGraph agent (Google Gemini) with Telegram and Gmail tool calling.
- **Encrypted Credentials:** API keys and bot tokens are encrypted at rest in MongoDB using **AES-256-GCM**.
- **Real-Time Status & Execution History:** Multi-tab WebSocket updates (`ws`) paired with Redis Pub/Sub and a MongoDB-backed Execution History drawer showing per-node outputs and errors.

---

## Architecture

| Service | Directory | Stack |
| --- | --- | --- |
| **Frontend** | `web/` | Next.js 15, React 19, TypeScript, Tailwind CSS, `@xyflow/react`, Zustand |
| **API & DAG Engine** | `server/` | Node.js, Express 5, Mongoose, WebSockets (`ws`), Redis |
| **Execution Worker** | `worker/` | Node.js, Redis (`blPop`), Axios, Resend, LangChain / LangGraph |
| **Infrastructure** | `docker-compose.yml` | MongoDB 7 (`27017`) and Redis 7 (`6379`) |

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
- `DELETE /workflows/:id` — Delete a workflow, its credentials, and execution logs
- `GET /workflow/:id` — Load workflow graph (`nodes`, `edges`)
- `POST /workflow/save` — Save workflow graph
- `POST /workflow/execute/:id` — Trigger manual workflow execution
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
