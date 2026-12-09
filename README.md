# ReliefGrid.AI — Autonomous Emergency Response & Supply Chain Logistics Swarm

ReliefGrid.AI is a local-first, offline-resilient operational command center built for emergency coordinators, dispatchers, and field teams during natural disasters. It brings together hazard advisories, interactive tactical & offline OpenStreetMap city maps, warehouse inventory, fleet dispatch, disaster safety guides, and an approval-gated **3-Agent Autonomous Swarm** (`SENTINEL`, `ATLAS`, `ORION`) unified inside a single **AI Assistant**.

---

## Problem Statement Alignment: Autonomous Emergency Response & Supply Chain Logistics Swarm

| Challenge Requirement | How ReliefGrid.AI Delivers |
| --- | --- |
| **Multi-Agent Swarm Coordination** | [`swarmCoordinator.ts`](src/services/swarmCoordinator.ts) orchestrates **SENTINEL** (Hazard & Telemetry), **ATLAS** (Supply & Inventory), and **ORION** (Autonomous Fleet & Dispatch) with traceable state handoffs (`SENTINEL → ATLAS → ORION`) on every crisis simulation and suggested action. |
| **Human-in-the-Loop Safety Gates** | Autonomous agents analyze hazards, audit stock, and match trucks continuously, while inventory reservations and vehicle dispatches require explicit operator **Approve / Change / Skip** confirmation. |
| **Google Gemini + Offline Failover** | [`/api/chat`](api/chat.ts) uses the official **`@google/genai`** SDK (`gemini-3.5-flash` / `gemini-3.5-flash-lite`) grounded in live disaster state with an 8-second `AbortController` timeout and instant deterministic failover to [`offlineEngine.ts`](src/services/offlineEngine.ts). |
| **Offline-First Resilience** | One-click **Offline Mode Test**, browser `IndexedDB` private city map downloads (OpenStreetMap), Service Worker shell caching (`public/sw.js`), and offline disaster **Safety Instructions** directly in the sidebar. |

---

## System Architecture

```mermaid
flowchart LR
  UI["ReliefGrid UI (9 Tabs + Sidebar Safety Guide)"] -->|"Simulate Emergency / Queries"| SWARM["3-Agent Swarm (SENTINEL · ATLAS · ORION)"]
  SWARM -->|"Online Query (8s AbortController)"| API["Vercel Serverless /api/chat (@google/genai)"]
  API -->|"Gemini 3.5 Flash (GEMINI_API_KEY)"| GEMINI["Google Gemini API"]
  SWARM -->|"Offline Mode / Timeout / Error"| OFFLINE["Deterministic Offline Rule Engine"]
  UI -->|"Local Persistence"| IDB["IndexedDB (Private Offline Maps) + localStorage"]
  UI -->|"Optional Cloud Sync"| SUPA["Supabase Postgres + RLS"]
```

---

## Quick Start

```bash
cd reliefgrid
npm install
npm run dev
```

> **Windows PowerShell note:** If script execution policy blocks `npm`, use `npm.cmd` (e.g., `npm.cmd run dev`).

### Environment Variables

Copy `.env.example` to `.env.local` for local development or configure in Vercel Project Settings:

- **`GEMINI_API_KEY`** *(server-only)* — Google Gemini API key used strictly inside `api/chat.ts` via `@google/genai` (never exposed to the client bundle).
- **`VITE_SUPABASE_URL`** *(optional)* — Supabase project URL.
- **`VITE_SUPABASE_PUBLISHABLE_KEY`** *(optional)* — Supabase publishable client key (`sb_publishable_...`).

---

## Verification Commands

```bash
npm run lint      # ESLint (0 errors, 0 warnings, strict no-any)
npm test          # Vitest + React Testing Library unit & integration suite
npm run build     # Strict TypeScript check (tsc -b) + Vite production bundle
```

### Test Coverage (`src/__tests__/`)
- `swarmCoordinator.test.ts` — Verifies 3-agent `SENTINEL → ATLAS → ORION` coordination, capacity checks, and `Simulate Emergency` crisis mutations.
- `offlineEngine.test.ts` — Verifies deterministic truck matching, low-stock alerts, blocked-road detours, and `AbortController` timeout fallback.
- `validators.test.ts` — Verifies `<script>`/HTML sanitization, negative/overflow quantity rejection, city query validation, and stock limits.
- `emergencyWorkflow.integration.test.tsx` — Renders `<App />`, triggers `Simulate Emergency`, toggles `Offline Mode Test`, submits an AI Assistant query, and verifies `Restore Starter Data` reset.
