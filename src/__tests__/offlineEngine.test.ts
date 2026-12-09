import { describe, expect, it, vi } from 'vitest';
import { createDemoBaselineState } from '../data/scenarios';
import { askReliefGridAssistant } from '../services/aiAssistant';
import { runOfflineEngine } from '../services/offlineEngine';

function buildWorkspaceInput() {
  const state = createDemoBaselineState();
  const incident = state.incidents[0];
  return {
    incident,
    hazards: state.hazardZones.filter((h) => h.incidentId === incident.id),
    roads: state.roads.filter((r) => r.incidentId === incident.id),
    suppliers: state.suppliers.filter((s) => s.incidentId === incident.id),
    inventory: state.inventory.filter((i) => i.incidentId === incident.id),
    orders: state.orders.filter((o) => o.incidentId === incident.id),
    vehicles: state.vehicles.filter((v) => v.incidentId === incident.id),
    deliveries: state.deliveries.filter((d) => d.incidentId === incident.id),
    locations: state.locations.filter((l) => l.incidentId === incident.id),
  };
}

describe('Deterministic Offline Engine', () => {
  it('matches free trucks within capacity and unblocked routes for destinations', () => {
    const ws = buildWorkspaceInput();
    const res = runOfflineEngine('Which truck can deliver to Cedar Point?', ws);

    expect(res.source).toBe('builtin');
    expect(res.provider).toBe('Answered via Local Offline Engine');
    const dispatch = res.proposedActions.find((a) => a.type === 'assign-dispatch');
    expect(dispatch).toBeDefined();
    expect(dispatch?.vehicleId).toBe('VEH-02');
    expect(dispatch?.handoffTrace).toContain('ORION:');
  });

  it('reports low-stock inventory warnings and closed-road detours deterministically', () => {
    const ws = buildWorkspaceInput();
    const stockRes = runOfflineEngine('Which supplies are running low?', ws);
    expect(stockRes.reply).toContain('Baby & Hygiene Kits');

    const roadRes = runOfflineEngine('Find a safe route for delayed deliveries', ws);
    expect(roadRes.reply).toContain('East River Bridge');
    expect(roadRes.proposedActions.some((a) => a.type === 'reroute-delivery')).toBe(true);
  });

  it('falls back cleanly when AbortController times out on /api/chat', async () => {
    const ws = buildWorkspaceInput();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    ) as typeof fetch;

    try {
      const reply = await askReliefGridAssistant('Match a free truck', ws, {
        timeoutMs: 25,
      });
      expect(reply.source).toBe('builtin');
      expect(reply.provider).toBe('Answered via Local Offline Engine');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
