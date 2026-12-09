import { describe, expect, it } from 'vitest';
import { createDemoBaselineState } from '../data/demoData';
import {
  applyRecommendationDecision,
  computeAdjustedConfidence,
  evaluateRouteSafety,
  getNetAvailableQty,
  runDemoScenarioCycle,
  validateOrderDraft,
  validateVehicleAssignment,
} from './coordinationEngine';

describe('ReliefGrid coordinationEngine invariants', () => {
  it('prevents order quantities from exceeding net available stock', () => {
    const state = createDemoBaselineState();
    const supplier = state.suppliers.find((s) => s.id === 'SUP-01');
    const water = state.inventory.find((i) => i.id === 'INV-01')!;
    const net = getNetAvailableQty(water); // 420 - 120 = 300

    const validRes = validateOrderDraft(supplier, [{ item: water, quantity: net }], state.feeds);
    expect(validRes.valid).toBe(true);
    // SUP-01 feed is delayed (19m), so a warning is expected
    expect(validRes.warnings.length).toBeGreaterThan(0);

    const overRes = validateOrderDraft(
      supplier,
      [{ item: water, quantity: net + 1 }],
      state.feeds,
    );
    expect(overRes.valid).toBe(false);
    expect(overRes.errors[0]).toContain('exceeds net available stock');
  });

  it('prevents assigning a vehicle over its max payload capacity', () => {
    const state = createDemoBaselineState();
    const van = state.vehicles.find((v) => v.id === 'VEH-02')!; // max 2200 kg

    const okCheck = validateVehicleAssignment(van, 1575);
    expect(okCheck.valid).toBe(true);

    const overCheck = validateVehicleAssignment(van, 2500);
    expect(overCheck.valid).toBe(false);
    expect(overCheck.errors[0]).toContain('exceeds');
  });

  it('penalizes confidence when incident feeds are stale', () => {
    const state = createDemoBaselineState();
    const rbFeeds = state.feeds.filter((f) => f.incidentId === 'inc-riverbend');
    const result = computeAdjustedConfidence(84, rbFeeds, 16);
    expect(result.staleFeedNames).toContain('Regional Supplier Stock');
    expect(result.confidencePct).toBe(68);
  });

  it('detects routes crossing closed bridges or critical hazard zones', () => {
    const state = createDemoBaselineState();
    const del102 = state.deliveries.find((d) => d.id === 'DEL-102')!;
    const roads = state.roads.filter((r) => r.incidentId === 'inc-riverbend');
    const hazards = state.hazardZones.filter((h) => h.incidentId === 'inc-riverbend');

    const evalBlocked = evaluateRouteSafety(del102.stops, roads, hazards);
    expect(evalBlocked.risk).toBe('Blocked');

    const del101 = state.deliveries.find((d) => d.id === 'DEL-101')!;
    const evalSafe = evaluateRouteSafety(del101.stops, roads, hazards);
    expect(evalSafe.risk).toBe('Safe');
  });

  it('executes full demo scenario cycle and records approved/rejected decisions in Activity Log', () => {
    const base = createDemoBaselineState();
    const afterSim = runDemoScenarioCycle(base);
    expect(afterSim.scenarioStep).toBe(1);
    expect(afterSim.recommendations.length).toBe(base.recommendations.length + 1);

    // Accept REC-02 (DEL-104 + VEH-02 + SUP-01)
    const { nextState: acceptedState, error } = applyRecommendationDecision(
      afterSim,
      'REC-02',
      'accept',
    );
    expect(error).toBeUndefined();
    const del104 = acceptedState.deliveries.find((d) => d.id === 'DEL-104')!;
    expect(del104.status).toBe('Ready');
    expect(del104.vehicleId).toBe('VEH-02');
    expect(acceptedState.activityLog[0].outcome).toBe('Accepted');

    // Reject REC-01
    const { nextState: rejectedState } = applyRecommendationDecision(
      acceptedState,
      'REC-01',
      'reject',
      { reason: 'Waiting for bridge inspector sign-off' },
    );
    expect(rejectedState.recommendations.find((r) => r.id === 'REC-01')?.status).toBe('Rejected');
    expect(rejectedState.activityLog[0].outcome).toBe('Rejected');
  });
});
