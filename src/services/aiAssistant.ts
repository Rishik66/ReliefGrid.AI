/**
 * Unified ReliefGrid AI Assistant client gateway.
 * Routes online queries to `/api/chat` (Google Gemini via `@google/genai`)
 * with an 8s AbortController timeout, falling back cleanly to `offlineEngine`.
 */
import { getNetAvailableQty } from '../engine/coordinationEngine';
import {
  runOfflineEngine,
  type AssistantActionProposal,
  type AssistantReply,
  type AssistantWorkspaceInput,
} from './offlineEngine';
import { sanitizeText } from './validators';

export type {
  AssistantActionProposal,
  AssistantReply,
  AssistantWorkspaceInput,
};

/**
 * Alias preserved for backwards compatibility with existing callers/tests.
 */
export const runBuiltInAssistant = runOfflineEngine;

/**
 * Checks whether the server-side AI endpoint (`/api/chat`) has a configured LLM provider.
 */
export async function checkServerAiStatus(): Promise<{
  configured: boolean;
  provider: string;
}> {
  try {
    const res = await fetch('/api/chat', { method: 'GET' });
    if (!res.ok) return { configured: false, provider: 'local' };
    const data = (await res.json()) as { configured?: boolean; provider?: string };
    return {
      configured: Boolean(data.configured),
      provider: data.provider ?? 'local',
    };
  } catch {
    return { configured: false, provider: 'local' };
  }
}

/**
 * Submits a sanitized prompt and live disaster workspace snapshot to `/api/chat`
 * with an 8-second AbortController timeout and deterministic offline fallback.
 */
export async function askReliefGridAssistant(
  question: string,
  ws: AssistantWorkspaceInput,
  options?: { forceOffline?: boolean; timeoutMs?: number },
): Promise<AssistantReply> {
  const cleanQuestion = sanitizeText(question, 800);
  const isBrowserOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  if (options?.forceOffline || isBrowserOffline || !cleanQuestion) {
    return runOfflineEngine(cleanQuestion || question, ws);
  }

  const payload = {
    message: cleanQuestion,
    context: {
      incidentName: ws.incident.name,
      region: ws.incident.region,
      summary: ws.incident.summary,
      hazards: (ws.hazards ?? []).map((h) => ({
        name: h.name,
        severity: h.severity,
        advisory: h.advisory,
      })),
      closedRoads: ws.roads
        .filter((r) => r.status !== 'Open')
        .map((r) => ({ name: r.name, reason: r.closureReason })),
      suppliers: ws.suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        status: s.operatingStatus,
      })),
      inventory: ws.inventory.map((i) => ({
        id: i.id,
        supplierId: i.supplierId,
        name: i.name,
        category: i.category,
        netAvailable: getNetAvailableQty(i),
        unit: i.unit,
      })),
      orders: (ws.orders ?? []).map((o) => ({
        id: o.id,
        supplierId: o.supplierId,
        destinationId: o.destinationId,
        status: o.status,
        totalWeightKg: o.totalWeightKg,
        notes: o.notes,
      })),
      vehicles: ws.vehicles.map((v) => ({
        id: v.id,
        callsign: v.callsign,
        status: v.status,
        maxCapacityKg: v.maxCapacityKg,
      })),
      deliveries: ws.deliveries.map((d) => ({
        id: d.id,
        title: d.title,
        destinationName: d.destinationName,
        priority: d.priority,
        status: d.status,
        totalWeightKg: d.totalWeightKg,
        routeRisk: d.routeRisk,
        vehicleId: d.vehicleId,
        supplierName: d.supplierName,
      })),
      locations: ws.locations.map((l) => ({
        id: l.id,
        name: l.name,
        kind: l.kind,
      })),
    },
  };

  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 8000;
  const timeoutHandle = globalThis.setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        configured?: boolean;
        provider?: string;
        reply?: string;
        proposedActions?: AssistantActionProposal[];
      };
      if (data.configured && data.reply) {
        return {
          source: 'cloud',
          provider: data.provider ?? 'cloud-ai',
          reply: data.reply,
          proposedActions: (data.proposedActions ?? []).map((a, idx) => ({
            ...a,
            id: a.id || `CLOUD-${Date.now()}-${idx}`,
            status: 'pending',
          })),
        };
      }
    }
  } catch {
    // Fallback cleanly to deterministic local rule engine on timeout, rate-limit, or offline
  } finally {
    globalThis.clearTimeout(timeoutHandle);
  }

  return runOfflineEngine(cleanQuestion, ws);
}
