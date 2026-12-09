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

  it('provides earthquake safety steps and opens the matching Safety Guide', () => {
    const state = createDemoBaselineState();
    const incident = state.incidents[0];
    const reply = runBuiltInAssistant('Earthquake safety steps & guide', {
      incident,
      roads: state.roads.filter((r) => r.incidentId === incident.id),
      suppliers: state.suppliers.filter((s) => s.incidentId === incident.id),
      inventory: state.inventory.filter((i) => i.incidentId === incident.id),
      vehicles: state.vehicles.filter((v) => v.incidentId === incident.id),
      deliveries: state.deliveries.filter((d) => d.incidentId === incident.id),
      locations: state.locations.filter((l) => l.incidentId === incident.id),
    });

    expect(reply.reply).toContain('DROP');
    const guideAction = reply.proposedActions.find((a) => a.type === 'open-safety-guide');
    expect(guideAction?.disasterId).toBe('earthquake');
  });

  it('can prepare a warehouse supply order and navigate to offline maps', () => {
    const state = createDemoBaselineState();
    const incident = state.incidents[0];
    const baseInput = {
      incident,
      roads: state.roads.filter((r) => r.incidentId === incident.id),
      suppliers: state.suppliers.filter((s) => s.incidentId === incident.id),
      inventory: state.inventory.filter((i) => i.incidentId === incident.id),
      vehicles: state.vehicles.filter((v) => v.incidentId === incident.id),
      deliveries: state.deliveries.filter((d) => d.incidentId === incident.id),
      locations: state.locations.filter((l) => l.incidentId === incident.id),
    };

    const orderReply = runBuiltInAssistant('Check low supplies & order restock', baseInput);
    expect(orderReply.proposedActions.some((a) => a.type === 'create-order')).toBe(true);

    const mapReply = runBuiltInAssistant('Open offline city map downloader', baseInput);
    const navAction = mapReply.proposedActions.find((a) => a.type === 'navigate-view');
    expect(navAction?.targetView).toBe('offline-maps');
  });
});
