# ReliefGrid — Emergency Supply Coordination

ReliefGrid is an interactive operational command center for coordinating essential supplies, fleet vehicles, hazard advisories, and specialist coordination agents during floods, landslides, and supply disruptions.

## Running Locally

```bash
cd reliefgrid
npm install
npm run dev
```

Run typechecking, production build, and unit tests:

```bash
npm run test
npm run build
```

> **Windows PowerShell note:** If script execution policy blocks `npm`, invoke `npm.cmd` (e.g., `npm.cmd run dev`).

## What Is Simulated (Demo Mode)

By default, ReliefGrid runs **100% locally in Demo Mode** with no API keys, external accounts, or paid services:

- **Synthetic Incidents:** *Riverbend Flood Response* (`INC-2026-RB01`) and *Northpass Landslide Disruption* (`INC-2026-NP02`) use fictional suppliers, requests, vehicles, road closures, flood zones, and UTC timestamps.
- **Schematic Vector Map:** The interactive map (`SchematicMap`) renders a self-contained SVG schematic with zoom/pan, layer toggles, and estimated route stops. It is **not** live GPS tracking or turn-by-turn GIS routing, and ETAs are estimates only.
- **Deterministic Local AI Agents:** The 6 specialist agents (*Hazard Monitor*, *Supply Matcher*, *Route Safety*, *Demand Triage*, *Dispatch Coordinator*, and *Safety and Audit*) run deterministic local rules and a simulated event loop. No external LLM or inference backend is connected.
- **Feed Staleness & Confidence Penalties:** Demo feeds intentionally model fresh, delayed/stale, and unavailable states so operators can observe confidence penalties and human-approval gates in action.
- **Local & Supabase Persistence:** Changes are persisted in `localStorage` by default and can be restored anytime via **Reset to Demo Baseline**. When linked to Supabase (`.env.local`), public demo incident metadata reads from `public.demo_incidents`, and signed-in operators sync workspace snapshots and audit logs to `public.workspace_snapshots` and `public.activity_log_entries` via Row-Level Security.
- **Private Offline City Map Vault (`Live Map → Offline City Map Vault`):** Operators can search and download their city's OpenStreetMap roads, waterways, hospitals, and shelters while online, stored exclusively in that browser's private `IndexedDB` (`reliefgrid_private_offline_maps_v1`) plus Service Worker app-shell caching (`public/sw.js`). Downloaded city maps are never uploaded to Supabase or shared with other users, and remain available after closing/reopening the site or losing internet access.

## Supabase Integration

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (only use a `sb_publishable_...` client key—never place `service_role` or `sb_secret_...` keys in the frontend).
2. Apply the SQL schema in `supabase/migrations/20261209000001_reliefgrid_schema.sql` to your Supabase Postgres database.
3. Open **Settings & Feeds** in ReliefGrid to sign in or create an operator account for RLS-protected cloud persistence.

## Real Integrations Required for Production

Explicit adapter interfaces live in `src/services/adapters.ts`:

| Domain | Adapter Interface | Required Backend Proxy / Env Hint |
| --- | --- | --- |
| Weather & Hydrology | `WeatherFeedAdapter` | `RELIEFGRID_WEATHER_PROXY_URL` (e.g. NWS/NOAA CAP & river gauge proxy) |
| GIS & Road Routing | `MappingFeedAdapter` | `RELIEFGRID_GIS_PROXY_URL` (DOT road closures & routing engine) |
| Supplier Inventory | `SupplierFeedAdapter` | `RELIEFGRID_SUPPLIER_API_PROXY` (authenticated supplier ERP reservation API) |
| Fleet Telemetry | `VehicleTelemetryAdapter` | `RELIEFGRID_TELEMETRY_STREAM_URL` (live vehicle GPS/radio gateway) |
| AI Inference (Optional) | `AgentReasoningBackend` | `RELIEFGRID_AGENT_SERVER_URL` (server-side orchestration; never place secrets in the frontend) |
