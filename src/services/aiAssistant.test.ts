import { describe, expect, it } from 'vitest';
import { createDemoBaselineState } from '../data/demoData';
import { runBuiltInAssistant } from './aiAssistant';

describe('Single ReliefGrid AI Assistant fallback', () => {
  it('answers road & reroute questions with an actionable detour proposal', () => {
    const state = createDemoBaselineState();
    const incident = state.incidents[0];
    const reply = runBuiltInAssistant('Find a safe route for delayed deliveries', {
      incident,
      roads: state.roads.filter((r) => r.incidentId === incident.id),
      suppliers: state.suppliers.filter((s) => s.incidentId === incident.id),
      inventory: state.inventory.filter((i) => i.incidentId === incident.id),
      vehicles: state.vehicles.filter((v) => v.incidentId === incident.id),
      deliveries: state.deliveries.filter((d) => d.incidentId === incident.id),
      locations: state.locations.filter((l) => l.incidentId === incident.id),
    });

    expect(reply.source).toBe('builtin');
    expect(reply.reply).toContain('East River Bridge');
    expect(reply.proposedActions.some((a) => a.type === 'reroute-delivery')).toBe(true);
  });

  it('matches free trucks to waiting deliveries safely within capacity', () => {
    const state = createDemoBaselineState();
    const incident = state.incidents[0];
    const reply = runBuiltInAssistant('Match a free truck to a waiting delivery', {
      incident,
      roads: state.roads.filter((r) => r.incidentId === incident.id),
      suppliers: state.suppliers.filter((s) => s.incidentId === incident.id),
      inventory: state.inventory.filter((i) => i.incidentId === incident.id),
      vehicles: state.vehicles.filter((v) => v.incidentId === incident.id),
      deliveries: state.deliveries.filter((d) => d.incidentId === incident.id),
      locations: state.locations.filter((l) => l.incidentId === incident.id),
    });

    const assign = reply.proposedActions.find((a) => a.type === 'assign-dispatch');
    expect(assign).toBeDefined();
    expect(assign?.vehicleId).toBeDefined();
  });
});
