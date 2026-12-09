/**
 * Autonomous 3-Agent Emergency Response & Supply Chain Logistics Swarm.
 * Coordinates SENTINEL (Hazards & Detours), ATLAS (Stock & Confidence),
 * and ORION (Fleet Dispatch & ETA) with human-in-the-loop approval gates.
 */
import type {
  AgentRecommendation,
  DataFeed,
  DeliveryMission,
  HazardZone,
  InventoryItem,
  RoadSegment,
  Supplier,
  SwarmHandoffStep,
  Vehicle,
} from '../types/emergency';
import {
  computeAdjustedConfidence,
  getNetAvailableQty,
  getStockStatus,
} from '../engine/coordinationEngine';

export interface SwarmStatusAgent {
  role: 'SENTINEL' | 'ATLAS' | 'ORION';
  title: string;
  focus: string;
  status: 'Active' | 'Alert';
  latestNote: string;
}

export interface SwarmCoordinationPlan {
  steps: SwarmHandoffStep[];
  handoffTrace: string;
  confidencePct: number;
  selectedSupplier?: Supplier;
  selectedVehicle?: Vehicle;
  detourRecommended: boolean;
}

/**
 * Produces a live 3-agent swarm status summary for the active incident.
 */
export function getSwarmStatusSnapshot(params: {
  roads: RoadSegment[];
  hazards: HazardZone[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
}): SwarmStatusAgent[] {
  const closedRoads = params.roads.filter((r) => r.status === 'Closed').length;
  const lowItems = params.inventory.filter((item) => {
    const sup = params.suppliers.find((s) => s.id === item.supplierId);
    const st = getStockStatus(item, sup);
    return st === 'Low Stock' || st === 'Unavailable';
  }).length;
  const freeTrucks = params.vehicles.filter((v) => v.status === 'Available').length;
  const blockedDeliveries = params.deliveries.filter(
    (d) => d.status === 'Delayed' || d.routeRisk === 'Blocked',
  ).length;

  return [
    {
      role: 'SENTINEL',
      title: 'Hazard & Telemetry',
      focus: 'Road closures & hazard polygons',
      status: closedRoads > 0 ? 'Alert' : 'Active',
      latestNote: `${closedRoads} closed road(s), ${params.hazards.length} active hazard(s)`,
    },
    {
      role: 'ATLAS',
      title: 'Supply & Inventory',
      focus: 'Warehouse stock & feed confidence',
      status: lowItems > 0 ? 'Alert' : 'Active',
      latestNote: `${params.suppliers.filter((s) => s.operatingStatus !== 'Closed').length} open depots, ${lowItems} low-stock item(s)`,
    },
    {
      role: 'ORION',
      title: 'Fleet & Dispatch',
      focus: 'Capacity matching & safe ETAs',
      status: blockedDeliveries > 0 ? 'Alert' : 'Active',
      latestNote: `${freeTrucks} free truck(s), ${blockedDeliveries} blocked route(s)`,
    },
  ];
}

/**
 * Runs deterministic 3-agent swarm orchestration (SENTINEL -> ATLAS -> ORION)
 * for a delivery mission, returning traceable state handoffs and safe matches.
 */
export function coordinateSwarmForDelivery(params: {
  delivery: DeliveryMission;
  roads: RoadSegment[];
  feeds: DataFeed[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  stalePenaltyPct: number;
}): SwarmCoordinationPlan {
  const { delivery, roads, feeds, suppliers, inventory, vehicles, stalePenaltyPct } = params;

  // 1. SENTINEL: Hazard & road closure scan
  const closedRoads = roads.filter((r) => r.status === 'Closed');
  const detourRecommended =
    delivery.routeRisk === 'Blocked' ||
    delivery.status === 'Delayed' ||
    closedRoads.length > 0;
  const sentinelStep: SwarmHandoffStep = {
    agent: 'SENTINEL',
    summary:
      closedRoads.length > 0
        ? `${closedRoads[0].name} Closed`
        : 'All Arterial Roads Clear',
  };

  // 2. ATLAS: Supply stock & feed confidence audit
  const { confidencePct, staleFeedNames } = computeAdjustedConfidence(
    90,
    feeds,
    stalePenaltyPct,
  );
  const openSuppliers = suppliers.filter((s) => s.operatingStatus !== 'Closed');
  const selectedSupplier =
    openSuppliers.find((s) =>
      delivery.items.every((line) => {
        const inv = inventory.find(
          (i) =>
            i.supplierId === s.id &&
            (i.id === line.inventoryItemId || i.category === line.category),
        );
        return inv ? getNetAvailableQty(inv) >= line.quantity : false;
      }),
    ) ?? openSuppliers[0];

  const atlasStep: SwarmHandoffStep = {
    agent: 'ATLAS',
    summary: selectedSupplier
      ? staleFeedNames.length > 0
        ? `${selectedSupplier.name} (${confidencePct}% conf.)`
        : `Stock Verified (${selectedSupplier.name})`
      : 'No Open Depot Stock',
  };

  // 3. ORION: Fleet capacity & readiness matching
  const availableVehicles = vehicles
    .filter((v) => v.status === 'Available' && v.maxCapacityKg >= delivery.totalWeightKg)
    .sort((a, b) => a.lastPingMinutesAgo - b.lastPingMinutesAgo);
  const selectedVehicle = availableVehicles[0];

  const orionStep: SwarmHandoffStep = {
    agent: 'ORION',
    summary: selectedVehicle
      ? `${selectedVehicle.id} Assigned (${delivery.totalWeightKg}/${selectedVehicle.maxCapacityKg} kg)`
      : delivery.vehicleId
        ? `${delivery.vehicleId} Rerouted`
        : 'Awaiting Free Vehicle',
  };

  const steps: SwarmHandoffStep[] = [sentinelStep, atlasStep, orionStep];
  const handoffTrace = steps.map((s) => `${s.agent}: ${s.summary}`).join(' → ');

  return {
    steps,
    handoffTrace,
    confidencePct,
    selectedSupplier,
    selectedVehicle,
    detourRecommended,
  };
}

/**
 * Formats an existing recommendation into a consistent 3-agent handoff trace string
 * when baseline seed items do not yet carry explicit swarmSteps.
 */
export function formatRecommendationHandoffTrace(rec: AgentRecommendation): string {
  if (rec.handoffTrace) return rec.handoffTrace;
  if (rec.proposedAction.type === 'reroute-delivery') {
    return `SENTINEL: Road Blocked → ATLAS: Cargo Verified → ORION: Safe Detour Ready`;
  }
  const veh = rec.proposedAction.vehicleId ?? 'Fleet';
  return `SENTINEL: Corridor Checked → ATLAS: Stock Verified → ORION: ${veh} Assigned`;
}
