import { describe, expect, it } from 'vitest';
import { createDemoBaselineState } from '../data/scenarios';
import { runEmergencyCrisisSimulation } from '../engine/coordinationEngine';
import {
  coordinateSwarmForDelivery,
  getSwarmStatusSnapshot,
} from '../services/swarmCoordinator';

describe('Autonomous 3-Agent Swarm Coordinator (SENTINEL · ATLAS · ORION)', () => {
  it('coordinates SENTINEL, ATLAS, and ORION for a delivery within vehicle payload limits', () => {
    const state = createDemoBaselineState();
    const incId = 'inc-riverbend';
    const del104 = state.deliveries.find((d) => d.id === 'DEL-104')!;

    const plan = coordinateSwarmForDelivery({
      delivery: del104,
      roads: state.roads.filter((r) => r.incidentId === incId),
      feeds: state.feeds.filter((f) => f.incidentId === incId),
      suppliers: state.suppliers.filter((s) => s.incidentId === incId),
      inventory: state.inventory.filter((i) => i.incidentId === incId),
      vehicles: state.vehicles.filter((v) => v.incidentId === incId),
      stalePenaltyPct: state.autonomyPolicy.staleFeedConfidencePenaltyPct,
    });

    expect(plan.steps).toHaveLength(3);
    expect(plan.steps.map((s) => s.agent)).toEqual(['SENTINEL', 'ATLAS', 'ORION']);
    expect(plan.selectedSupplier).toBeDefined();
    expect(plan.selectedVehicle).toBeDefined();
    expect(plan.selectedVehicle!.maxCapacityKg).toBeGreaterThanOrEqual(del104.totalWeightKg);
    expect(plan.handoffTrace).toContain('SENTINEL:');
    expect(plan.handoffTrace).toContain('ATLAS:');
    expect(plan.handoffTrace).toContain('ORION:');
  });

  it('produces live swarm status badges for active roads, stock, and fleet', () => {
    const state = createDemoBaselineState();
    const snapshot = getSwarmStatusSnapshot({
      roads: state.roads.filter((r) => r.incidentId === 'inc-riverbend'),
      hazards: state.hazardZones.filter((h) => h.incidentId === 'inc-riverbend'),
      suppliers: state.suppliers.filter((s) => s.incidentId === 'inc-riverbend'),
      inventory: state.inventory.filter((i) => i.incidentId === 'inc-riverbend'),
      vehicles: state.vehicles.filter((v) => v.incidentId === 'inc-riverbend'),
      deliveries: state.deliveries.filter((d) => d.incidentId === 'inc-riverbend'),
    });

    expect(snapshot.map((a) => a.role)).toEqual(['SENTINEL', 'ATLAS', 'ORION']);
    expect(snapshot[0].status).toBe('Alert');
  });

  it('triggers Simulate Emergency crisis with road closure, blocked route, and swarm handoff trace', () => {
    const base = createDemoBaselineState();
    const { nextState, bannerMessage } = runEmergencyCrisisSimulation(base);

    expect(bannerMessage).toContain('North Ridge Road (East)');
    expect(nextState.roads.find((r) => r.id === 'RD-03')?.status).toBe('Closed');
    expect(nextState.deliveries.find((d) => d.id === 'DEL-101')?.status).toBe('Delayed');
    expect(nextState.alerts.length).toBe(base.alerts.length + 1);
    expect(nextState.recommendations[0].handoffTrace).toContain('SENTINEL:');
    expect(nextState.recommendations[0].swarmSteps).toHaveLength(3);
  });
});
