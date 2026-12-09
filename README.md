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
- **Local Persistence:** Changes to orders, deliveries, recommendations, settings, and the Activity Log are persisted in `localStorage` and can be restored anytime via **Reset to Demo Baseline**.

## Real Integrations Required for Production

Explicit adapter interfaces live in `src/services/adapters.ts`:

| Domain | Adapter Interface | Required Backend Proxy / Env Hint |
| --- | --- | --- |
| Weather & Hydrology | `WeatherFeedAdapter` | `RELIEFGRID_WEATHER_PROXY_URL` (e.g. NWS/NOAA CAP & river gauge proxy) |
| GIS & Road Routing | `MappingFeedAdapter` | `RELIEFGRID_GIS_PROXY_URL` (DOT road closures & routing engine) |
| Supplier Inventory | `SupplierFeedAdapter` | `RELIEFGRID_SUPPLIER_API_PROXY` (authenticated supplier ERP reservation API) |
| Fleet Telemetry | `VehicleTelemetryAdapter` | `RELIEFGRID_TELEMETRY_STREAM_URL` (live vehicle GPS/radio gateway) |
| AI Inference (Optional) | `AgentReasoningBackend` | `RELIEFGRID_AGENT_SERVER_URL` (server-side orchestration; never place secrets in the frontend) |
