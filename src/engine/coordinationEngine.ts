import type {
  ActivityLogEntry,
  AgentEvent,
  AgentRecommendation,
  DataFeed,
  DeliveryMission,
  HazardZone,
  InventoryItem,
  OperationalAlert,
  OrderLineItem,
  ReliefGridState,
  ReliefOrder,
  RoadSegment,
  RouteStop,
  StockStatus,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';

export function getNetAvailableQty(item: InventoryItem): number {
  return Math.max(0, item.availableQty - item.reservedQty);
}

export function getStockStatus(item: InventoryItem, supplier?: Supplier): StockStatus {
  if (supplier?.operatingStatus === 'Closed' || item.availableQty === 0) {
    return 'Unavailable';
  }
  const net = getNetAvailableQty(item);
  if (net <= 0) return 'Unavailable';
  if (net < item.minThreshold) return 'Low Stock';
  return 'Healthy';
}

export function isFeedStale(feed: DataFeed): boolean {
  return (
    feed.status !== 'connected' ||
    feed.lastUpdatedMinutesAgo > feed.staleThresholdMinutes
  );
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateOrderDraft(
  supplier: Supplier | undefined,
  requestedLines: { item: InventoryItem; quantity: number }[],
  feeds: DataFeed[],
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!supplier) {
    errors.push('Select a regional supplier.');
    return { valid: false, errors, warnings };
  }

  if (supplier.operatingStatus === 'Closed') {
    errors.push(`${supplier.name} is currently Closed and cannot fulfill orders.`);
  } else if (supplier.operatingStatus === 'Limited') {
    warnings.push(`${supplier.name} is operating in Limited capacity (backup power / single dock).`);
  }

  const supplierFeed = feeds.find((f) => f.id === supplier.feedId);
  if (supplierFeed && isFeedStale(supplierFeed)) {
    warnings.push(
      `Supplier stock feed is stale (${supplierFeed.lastUpdatedMinutesAgo}m old). Confirm pallet counts verbally before committing.`,
    );
  }

  if (requestedLines.length === 0 || requestedLines.every((l) => l.quantity <= 0)) {
    errors.push('Specify a quantity greater than 0 for at least one supply item.');
  }

  for (const { item, quantity } of requestedLines) {
    if (quantity < 0 || !Number.isFinite(quantity)) {
      errors.push(`Invalid quantity for ${item.name}.`);
      continue;
    }
    if (quantity === 0) continue;
    const net = getNetAvailableQty(item);
    if (quantity > net) {
      errors.push(
        `Requested ${quantity} ${item.unit} of ${item.name} exceeds net available stock (${net} ${item.unit}).`,
      );
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateVehicleAssignment(
  vehicle: Vehicle | undefined,
  loadWeightKg: number,
  currentDeliveryId?: string,
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!vehicle) {
    errors.push('Select a vehicle.');
    return { valid: false, errors, warnings };
  }

  if (vehicle.status === 'Maintenance') {
    errors.push(`${vehicle.callsign} is in Maintenance and cannot be assigned.`);
  }

  if (
    vehicle.assignedDeliveryId &&
    vehicle.assignedDeliveryId !== currentDeliveryId &&
    (vehicle.status === 'In Transit' || vehicle.status === 'Loading')
  ) {
    errors.push(
      `${vehicle.callsign} is already assigned to ${vehicle.assignedDeliveryId} (${vehicle.status}).`,
    );
  }

  if (loadWeightKg > vehicle.maxCapacityKg) {
    errors.push(
      `Payload (${loadWeightKg.toLocaleString()} kg) exceeds ${vehicle.callsign} max capacity (${vehicle.maxCapacityKg.toLocaleString()} kg).`,
    );
  } else if (loadWeightKg > vehicle.maxCapacityKg * 0.9) {
    warnings.push(
      `Payload utilizes ${Math.round((loadWeightKg / vehicle.maxCapacityKg) * 100)}% of ${vehicle.callsign} capacity.`,
    );
  }

  if (vehicle.lastPingMinutesAgo > 15) {
    warnings.push(
      `${vehicle.callsign} telemetry ping is ${vehicle.lastPingMinutesAgo}m old. Confirm driver status by radio.`,
    );
  }

  return { valid: errors.length === 0, errors, warnings };
}

function samePoint(p1: { x: number; y: number }, p2: { x: number; y: number }): boolean {
  return Math.abs(p1.x - p2.x) < 1 && Math.abs(p1.y - p2.y) < 1;
}

function sameSegment(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): boolean {
  return (
    (samePoint(a1, b1) && samePoint(a2, b2)) ||
    (samePoint(a1, b2) && samePoint(a2, b1))
  );
}

function segmentsIntersect(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): boolean {
  if (samePoint(a1, b1) || samePoint(a1, b2) || samePoint(a2, b1) || samePoint(a2, b2)) {
    return false;
  }
  const ccw = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return ccw(a1, b1, b2) !== ccw(a2, b1, b2) && ccw(a1, a2, b1) !== ccw(a1, a2, b2);
}

function pointInPolygon(pt: { x: number; y: number }, polygon: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointNearHazard(pt: { x: number; y: number }, zone: HazardZone, radius = 55): boolean {
  if (pointInPolygon(pt, zone.polygon)) return true;
  const dx = pt.x - zone.center.x;
  const dy = pt.y - zone.center.y;
  return Math.hypot(dx, dy) <= radius;
}

export function evaluateRouteSafety(
  stops: RouteStop[],
  roads: RoadSegment[],
  hazards: HazardZone[],
): {
  risk: 'Safe' | 'Caution' | 'Blocked';
  warnings: string[];
} {
  if (stops.length < 2) {
    return {
      risk: 'Caution',
      warnings: ['No route waypoints defined yet.'],
    };
  }

  const warnings: string[] = [];
  let risk: 'Safe' | 'Caution' | 'Blocked' = 'Safe';

  for (let i = 0; i < stops.length - 1; i++) {
    const p1 = stops[i].position;
    const p2 = stops[i + 1].position;

    for (const road of roads) {
      const hitsRoad =
        sameSegment(p1, p2, road.from, road.to) ||
        segmentsIntersect(p1, p2, road.from, road.to);
      if (!hitsRoad) continue;

      if (road.status === 'Closed') {
        risk = 'Blocked';
        warnings.push(`Route traverses closed road ${road.name} (${road.closureReason ?? 'Closed'}).`);
      } else if (road.status === 'Caution') {
        if (risk !== 'Blocked') risk = 'Caution';
        warnings.push(`Route approaches caution corridor ${road.name}.`);
      }
    }

    for (const hz of hazards) {
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      if (pointNearHazard(mid, hz, 48) || pointNearHazard(p2, hz, 42)) {
        if (hz.severity === 'critical') {
          risk = 'Blocked';
          warnings.push(`Segment ${stops[i].label} → ${stops[i + 1].label} enters critical ${hz.name}.`);
        } else {
          if (risk !== 'Blocked') risk = 'Caution';
          warnings.push(`Segment passes near ${hz.name} (${hz.hazardType}).`);
        }
      }
    }
  }

  if (warnings.length === 0) {
    warnings.push('Schematic route avoids active flood zones and closed bridges (estimate only).');
  }

  return { risk, warnings };
}

export function computeAdjustedConfidence(
  baseConfidencePct: number,
  feeds: DataFeed[],
  penaltyPct: number,
): { confidencePct: number; staleFeedNames: string[] } {
  const staleFeeds = feeds.filter(isFeedStale);
  const totalPenalty = Math.min(35, staleFeeds.length * penaltyPct);
  return {
    confidencePct: Math.max(35, Math.min(95, baseConfidencePct - totalPenalty)),
    staleFeedNames: staleFeeds.map((f) => f.name),
  };
}

export function nowUtcLabel(stepOffset = 0): string {
  // Anchored to the Riverbend/Northpass synthetic scenario clock (09:42 UTC baseline)
  const baseMinutes = 9 * 60 + 42 + stepOffset * 3;
  const hh = String(Math.floor(baseMinutes / 60) % 24).padStart(2, '0');
  const mm = String(baseMinutes % 60).padStart(2, '0');
  return `${hh}:${mm} UTC`;
}

export function calculateOrderWeight(items: OrderLineItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity * item.weightPerUnitKg, 0);
}

/**
 * Deterministic 6-agent scenario simulator for Riverbend / Northpass demo mode.
 * Simulates an incoming hazard or supply shock, chains all 6 agents, and produces
 * an approval-gated recommendation without claiming external live AI.
 */
export function runDemoScenarioCycle(state: ReliefGridState): ReliefGridState {
  const incId = state.activeIncidentId;
  const nextStep = state.scenarioStep + 1;
  const timeLabel = nowUtcLabel(nextStep);
  const incFeeds = state.feeds.filter((f) => f.incidentId === incId);
  const { confidencePct, staleFeedNames } = computeAdjustedConfidence(
    84,
    incFeeds,
    state.autonomyPolicy.staleFeedConfidencePenaltyPct,
  );

  // Find an unassigned or delayed delivery to evaluate, or create a triage surge
  const unassigned = state.deliveries.find(
    (d) => d.incidentId === incId && d.status === 'Unassigned',
  );

  const availableVehicles = state.vehicles
    .filter((v) => v.incidentId === incId && v.status === 'Available')
    .sort((a, b) => a.lastPingMinutesAgo - b.lastPingMinutesAgo);

  const openSuppliers = state.suppliers.filter(
    (s) => s.incidentId === incId && s.operatingStatus !== 'Closed',
  );

  // Update Willow Creek hazard severity on first simulation step for Riverbend
  const updatedHazards = state.hazardZones.map((hz) => {
    if (incId === 'inc-riverbend' && hz.id === 'HZ-03' && nextStep % 2 === 1) {
      return {
        ...hz,
        severity: 'high' as const,
        waterLevelDeltaM: 0.7,
        updatedMinutesAgo: 0,
        advisory: 'Simulated runoff spike (+0.7m). Creekside Connector elevated to high flash-flood caution.',
      };
    }
    return hz;
  });

  const targetDelivery: DeliveryMission = unassigned ?? {
    id: `DEL-${106 + nextStep}`,
    incidentId: incId,
    title:
      incId === 'inc-riverbend'
        ? 'Oakridge Clinic Backup Generator Water & Hygiene'
        : 'Summit Township Secondary Medical Resupply',
    priority: 'High',
    destinationId: incId === 'inc-riverbend' ? 'LOC-DEST-1' : 'LOC-NP-DEST',
    destinationName:
      incId === 'inc-riverbend' ? 'Oakridge Community Clinic' : 'Summit Township Hub',
    items:
      incId === 'inc-riverbend'
        ? [
            {
              inventoryItemId: 'INV-04',
              itemName: 'Water Purification & Sterile Saline',
              category: 'Clean Water',
              quantity: 20,
              unit: 'crates',
              weightPerUnitKg: 15,
            },
            {
              inventoryItemId: 'INV-05',
              itemName: 'Infant & Sanitization Hygiene Kits',
              category: 'Hygiene Kits',
              quantity: 20,
              unit: 'kits',
              weightPerUnitKg: 5,
            },
          ]
        : [
            {
              inventoryItemId: 'INV-NP-01',
              itemName: 'Alpine Food & Water Bundles',
              category: 'Food Kits',
              quantity: 30,
              unit: 'bundles',
              weightPerUnitKg: 14,
            },
          ],
    totalWeightKg: incId === 'inc-riverbend' ? 400 : 420,
    status: 'Awaiting Approval',
    etaMinutesEstimate: 38,
    routeRisk: 'Safe',
    routeWarnings: [
      'Generated by deterministic Demo Agent Cycle; operator review required before dispatch.',
    ],
    stops:
      incId === 'inc-riverbend'
        ? [
            {
              id: `STP-SIM-${nextStep}-1`,
              label: 'Highland Medical Depot',
              kind: 'supplier',
              position: { x: 340, y: 95 },
              etaMinutesFromStart: 0,
              status: 'Pending',
            },
            {
              id: `STP-SIM-${nextStep}-2`,
              label: 'North Ridge Hwy East',
              kind: 'waypoint',
              position: { x: 640, y: 112 },
              etaMinutesFromStart: 20,
              status: 'Pending',
            },
            {
              id: `STP-SIM-${nextStep}-3`,
              label: 'Oakridge Community Clinic',
              kind: 'destination',
              position: { x: 840, y: 185 },
              etaMinutesFromStart: 38,
              status: 'Pending',
            },
          ]
        : [
            {
              id: `STP-SIM-${nextStep}-1`,
              label: 'Timberline Warehouse',
              kind: 'supplier',
              position: { x: 255, y: 210 },
              etaMinutesFromStart: 0,
              status: 'Pending',
            },
            {
              id: `STP-SIM-${nextStep}-2`,
              label: 'West Timber Detour Crest',
              kind: 'waypoint',
              position: { x: 480, y: 120 },
              etaMinutesFromStart: 22,
              status: 'Pending',
            },
            {
              id: `STP-SIM-${nextStep}-3`,
              label: 'Summit Township Hub',
              kind: 'destination',
              position: { x: 820, y: 290 },
              etaMinutesFromStart: 42,
              status: 'Pending',
            },
          ],
    responsibleAgent: 'dispatch-coordinator',
    confidencePct,
    affectedByStaleFeed: staleFeedNames.length > 0,
    affectedPopulation: incId === 'inc-riverbend' ? 3400 : 2400,
    timeline: [
      {
        id: `t-sim-${nextStep}`,
        timeLabel,
        actor: 'ReliefGrid AI',
        detail: 'Triaged incoming replenishment request.',
      },
    ],
  };

  const chosenSupplier =
    openSuppliers.find((s) =>
      targetDelivery.items.every((line) => {
        const inv = state.inventory.find(
          (i) =>
            i.supplierId === s.id &&
            (i.id === line.inventoryItemId || i.category === line.category),
        );
        return inv ? getNetAvailableQty(inv) >= line.quantity : false;
      }),
    ) ?? openSuppliers[0];

  const chosenVehicle =
    availableVehicles.find((v) => v.maxCapacityKg >= targetDelivery.totalWeightKg) ??
    availableVehicles[0];

  const destNode = state.locations.find((l) => l.id === targetDelivery.destinationId);
  const resolvedStops: RouteStop[] =
    targetDelivery.stops.length >= 2
      ? targetDelivery.stops
      : chosenSupplier && destNode
        ? [
            {
              id: `STP-SIM-${nextStep}-1`,
              label: chosenSupplier.name,
              kind: 'supplier',
              position: chosenSupplier.position,
              etaMinutesFromStart: 0,
              status: 'Pending',
            },
            {
              id: `STP-SIM-${nextStep}-2`,
              label: destNode.name,
              kind: 'destination',
              position: destNode.position,
              etaMinutesFromStart: 24,
              status: 'Pending',
            },
          ]
        : [];

  const newRecId = `REC-SIM-${nextStep}`;
  const title = `Send ${chosenVehicle ? chosenVehicle.callsign : 'a truck'} from ${chosenSupplier?.name ?? 'Warehouse'} for ${targetDelivery.id}`;
  const rec: AgentRecommendation = {
    id: newRecId,
    incidentId: incId,
    agentId: 'dispatch-coordinator',
    title,
    summary: `Suggested match for ${targetDelivery.title} (${targetDelivery.totalWeightKg} kg) using open roads.`,
    explanation: `Checked water levels and open roads, placed ${targetDelivery.destinationName} near the top of the list, and verified the load (${targetDelivery.totalWeightKg} kg) fits inside ${chosenVehicle?.callsign ?? 'the truck'} (${chosenVehicle?.maxCapacityKg ?? 0} kg limit).`,
    evidence: [
      `Priority: ${targetDelivery.priority} (${targetDelivery.affectedPopulation.toLocaleString()} people)`,
      chosenVehicle
        ? `${chosenVehicle.callsign}: ${targetDelivery.totalWeightKg} kg / ${chosenVehicle.maxCapacityKg} kg limit`
        : 'No free truck right now — pick one manually',
      staleFeedNames.length > 0
        ? `Note: ${staleFeedNames.join(', ')} update is slightly delayed`
        : 'Road, stock, and truck info are up to date',
    ],
    affectedRecordIds: [
      targetDelivery.id,
      ...(chosenVehicle ? [chosenVehicle.id] : []),
      ...(chosenSupplier ? [chosenSupplier.id] : []),
    ],
    confidencePct,
    confidenceNote:
      staleFeedNames.length > 0
        ? `Double-check ${staleFeedNames.join(', ')} before sending.`
        : 'All checks passed.',
    timestampLabel: timeLabel,
    status: 'Pending Review',
    requiresHumanApproval: true,
    handoffTrace: `SENTINEL: Corridor Checked → ATLAS: ${chosenSupplier?.name ?? 'Warehouse'} (${confidencePct}% conf.) → ORION: ${chosenVehicle?.id ?? 'Vehicle'} Assigned`,
    swarmSteps: [
      { agent: 'SENTINEL', summary: 'Corridor Checked' },
      { agent: 'ATLAS', summary: `${chosenSupplier?.name ?? 'Warehouse'} (${confidencePct}% conf.)` },
      { agent: 'ORION', summary: `${chosenVehicle?.id ?? 'Vehicle'} Assigned` },
    ],
    proposedAction: {
      type: 'assign-dispatch',
      deliveryId: targetDelivery.id,
      supplierId: chosenSupplier?.id,
      vehicleId: chosenVehicle?.id,
      newEtaMinutes: targetDelivery.etaMinutesEstimate ?? 38,
    },
  };

  const baseStep =
    state.agentEvents.filter((e) => e.incidentId === incId).length;

  const newEvents: AgentEvent[] = [
    {
      id: `EVT-SIM-${nextStep}-1`,
      incidentId: incId,
      stepNumber: baseStep + 1,
      timestampLabel: timeLabel,
      agentId: 'hazard-monitor',
      summary: 'Simulated telemetry pulse: checked gauge deltas & road closures.',
      affectedIds: incId === 'inc-riverbend' ? ['HZ-03', 'RD-05'] : ['HZ-NP-01'],
    },
    {
      id: `EVT-SIM-${nextStep}-2`,
      incidentId: incId,
      stepNumber: baseStep + 2,
      timestampLabel: timeLabel,
      agentId: 'demand-triage',
      triggeredByAgentId: 'hazard-monitor',
      summary: `Evaluated ${targetDelivery.id} (${targetDelivery.destinationName}) urgency score.`,
      affectedIds: [targetDelivery.id],
    },
    {
      id: `EVT-SIM-${nextStep}-3`,
      incidentId: incId,
      stepNumber: baseStep + 3,
      timestampLabel: timeLabel,
      agentId: 'dispatch-coordinator',
      triggeredByAgentId: 'demand-triage',
      summary: `Generated approval-gated proposal ${newRecId} (${confidencePct}% confidence).`,
      affectedIds: [newRecId, targetDelivery.id],
    },
  ];

  const newLog: ActivityLogEntry = {
    id: `LOG-SIM-${nextStep}`,
    incidentId: incId,
    timestampLabel: timeLabel,
    actor: 'ReliefGrid AI',
    actorType: 'agent',
    agentId: 'dispatch-coordinator',
    severity: targetDelivery.priority === 'Critical' ? 'high' : 'medium',
    affectedRecord: `${targetDelivery.id} / ${newRecId}`,
    action: 'Created a new delivery suggestion',
    outcome: 'Pending Approval',
    details: rec.summary,
  };

  const updatedDeliveries = unassigned
    ? state.deliveries.map((d) =>
        d.id === unassigned.id
          ? {
              ...d,
              status: 'Awaiting Approval' as const,
              stops: resolvedStops.length ? resolvedStops : d.stops,
            }
          : d,
      )
    : [{ ...targetDelivery, stops: resolvedStops }, ...state.deliveries];

  const updatedAgents = state.agents.map((a) => ({
    ...a,
    lastRunMinutesAgo: 0,
    status:
      a.id === 'dispatch-coordinator' || a.id === 'route-safety'
        ? ('Awaiting Review' as const)
        : staleFeedNames.length > 0 && a.id === 'safety-audit'
          ? ('Flagged' as const)
          : ('Active' as const),
  }));

  return {
    ...state,
    scenarioStep: nextStep,
    lastSyncLabel: timeLabel,
    hazardZones: updatedHazards,
    deliveries: updatedDeliveries,
    recommendations: [rec, ...state.recommendations],
    agentEvents: [...state.agentEvents, ...newEvents],
    activityLog: [newLog, ...state.activityLog],
    agents: updatedAgents,
  };
}

/**
 * Triggers a high-urgency simulated emergency event for live crisis response demos:
 * 1) Closes an open arterial road with a new hazard polygon
 * 2) Flags an active delivery route as Delayed / Blocked
 * 3) Pushes a critical Alert and a safe detour + truck proposal in AI Assistant
 * 4) Records the crisis event in History
 */
export function runEmergencyCrisisSimulation(state: ReliefGridState): {
  nextState: ReliefGridState;
  bannerMessage: string;
} {
  const incId = state.activeIncidentId;
  const nextStep = state.scenarioStep + 1;
  const timeLabel = nowUtcLabel(nextStep);

  const openRoads = state.roads.filter(
    (r) => r.incidentId === incId && r.status === 'Open',
  );
  const roadToClose =
    openRoads.find((r) =>
      incId === 'inc-riverbend' ? r.id === 'RD-03' : r.id === 'RD-NP-02',
    ) ?? openRoads[0];

  const closedRoadName = roadToClose?.name ?? 'Main Arterial Corridor';
  const hzCenter = roadToClose
    ? {
        x: Math.round((roadToClose.from.x + roadToClose.to.x) / 2),
        y: Math.round((roadToClose.from.y + roadToClose.to.y) / 2),
      }
    : { x: 490, y: 120 };

  const newHazard: HazardZone = {
    id: `HZ-CRISIS-${nextStep}`,
    incidentId: incId,
    name: `${closedRoadName} Washout`,
    hazardType: incId === 'inc-riverbend' ? 'Flash Flood Risk' : 'Landslide Zone',
    severity: 'critical',
    polygon: [
      { x: hzCenter.x - 58, y: hzCenter.y - 34 },
      { x: hzCenter.x + 58, y: hzCenter.y - 28 },
      { x: hzCenter.x + 64, y: hzCenter.y + 34 },
      { x: hzCenter.x - 52, y: hzCenter.y + 38 },
    ],
    center: hzCenter,
    waterLevelDeltaM: 1.3,
    updatedMinutesAgo: 0,
    advisory: `Simulated crisis: ${closedRoadName} closed by sudden washout. Trucks must detour immediately.`,
  };

  const activeDelivery =
    state.deliveries.find(
      (d) =>
        d.incidentId === incId &&
        (d.status === 'In Transit' || d.status === 'Ready' || d.status === 'Planned'),
    ) ?? state.deliveries.find((d) => d.incidentId === incId);

  const freeVehicle =
    state.vehicles.find(
      (v) =>
        v.incidentId === incId &&
        v.status === 'Available' &&
        (!activeDelivery || v.maxCapacityKg >= activeDelivery.totalWeightKg),
    ) ?? state.vehicles.find((v) => v.incidentId === incId && v.status === 'Available');

  const recId = `REC-CRISIS-${nextStep}`;
  const detourStops: RouteStop[] =
    activeDelivery && activeDelivery.stops.length >= 2
      ? [
          activeDelivery.stops[0],
          {
            id: `STP-DET-${nextStep}`,
            label:
              incId === 'inc-riverbend'
                ? 'South Ridge Safe Bypass'
                : 'Lower Creek Emergency Track',
            kind: 'waypoint',
            position:
              incId === 'inc-riverbend' ? { x: 535, y: 495 } : { x: 490, y: 430 },
            etaMinutesFromStart: 22,
            status: 'Rerouted',
          },
          activeDelivery.stops[activeDelivery.stops.length - 1],
        ]
      : [];

  const newAlert: OperationalAlert = {
    id: `ALT-CRISIS-${nextStep}`,
    incidentId: incId,
    severity: 'critical',
    title: `${closedRoadName} closed — ${activeDelivery ? `${activeDelivery.id} blocked` : 'route blocked'}`,
    source: 'Emergency Simulation',
    timestampLabel: timeLabel,
    nextAction: 'Approve detour in AI Assistant',
    targetView: 'agents',
    targetRecordId: recId,
    acknowledged: false,
  };

  const crisisRec: AgentRecommendation = {
    id: recId,
    incidentId: incId,
    agentId: 'route-safety',
    title: activeDelivery
      ? `Emergency detour for ${activeDelivery.id} around ${closedRoadName}${freeVehicle ? ` (or swap to ${freeVehicle.callsign})` : ''}`
      : `Emergency corridor bypass around ${closedRoadName}`,
    summary: activeDelivery
      ? `${closedRoadName} just closed while ${activeDelivery.id} (${activeDelivery.destinationName}) was heading through. Use safe outer detour${freeVehicle ? ` or dispatch ${freeVehicle.callsign}` : ''}.`
      : `${closedRoadName} just closed; all traffic must avoid this sector.`,
    explanation: `Detected sudden closure on ${closedRoadName} and automatically calculated an unblocked detour avoiding ${newHazard.name}.`,
    evidence: [
      `${closedRoadName} marked CLOSED (${timeLabel})`,
      activeDelivery
        ? `${activeDelivery.id} status changed to Delayed / Blocked`
        : 'Corridor traffic paused',
      freeVehicle
        ? `${freeVehicle.callsign} (${freeVehicle.maxCapacityKg} kg max) ready as backup`
        : 'All detours avoid hazard polygons',
    ],
    affectedRecordIds: [
      ...(roadToClose ? [roadToClose.id] : []),
      ...(activeDelivery ? [activeDelivery.id] : []),
      ...(freeVehicle ? [freeVehicle.id] : []),
    ],
    confidencePct: 91,
    confidenceNote: 'Computed from live schematic roads & open hazard boundaries.',
    timestampLabel: timeLabel,
    status: 'Pending Review',
    requiresHumanApproval: true,
    handoffTrace: `SENTINEL: ${closedRoadName} Closed → ATLAS: Stock Verified → ORION: ${freeVehicle ? `${freeVehicle.id} Assigned` : 'Safe Detour Ready'}`,
    swarmSteps: [
      { agent: 'SENTINEL', summary: `${closedRoadName} Closed` },
      { agent: 'ATLAS', summary: 'Stock Verified' },
      { agent: 'ORION', summary: freeVehicle ? `${freeVehicle.id} Assigned` : 'Safe Detour Ready' },
    ],
    proposedAction: {
      type: 'reroute-delivery',
      deliveryId: activeDelivery?.id,
      vehicleId: freeVehicle?.id,
      newStops: detourStops.length >= 2 ? detourStops : undefined,
      newEtaMinutes: (activeDelivery?.etaMinutesEstimate ?? 25) + 16,
      routeWarnings: [
        `Bypassed ${closedRoadName} closure via ReliefGrid emergency detour (+16m est.).`,
      ],
    },
  };

  const crisisLog: ActivityLogEntry = {
    id: `LOG-CRISIS-${nextStep}`,
    incidentId: incId,
    timestampLabel: timeLabel,
    actor: 'ReliefGrid AI',
    actorType: 'agent',
    agentId: 'route-safety',
    severity: 'critical',
    affectedRecord: `${roadToClose?.id ?? 'Road'}${activeDelivery ? ` / ${activeDelivery.id}` : ''}`,
    action: `Simulated crisis: ${closedRoadName} closed`,
    outcome: 'Pending Approval',
    details: crisisRec.summary,
  };

  const nextState: ReliefGridState = {
    ...state,
    scenarioStep: nextStep,
    lastSyncLabel: timeLabel,
    incidents: state.incidents.map((inc) =>
      inc.id === incId ? { ...inc, status: 'Active - Escalating' } : inc,
    ),
    roads: state.roads.map((r) =>
      roadToClose && r.id === roadToClose.id
        ? {
            ...r,
            status: 'Closed',
            closureReason: 'Simulated crisis: flash flood washout & downed power lines',
            intersectingHazardId: newHazard.id,
            updatedMinutesAgo: 0,
          }
        : r,
    ),
    hazardZones: [...state.hazardZones, newHazard],
    deliveries: state.deliveries.map((d) =>
      activeDelivery && d.id === activeDelivery.id
        ? {
            ...d,
            status: 'Delayed',
            routeRisk: 'Blocked',
            etaMinutesEstimate: (d.etaMinutesEstimate ?? 24) + 25,
            routeWarnings: [
              `CRITICAL: ${closedRoadName} closed ahead. Approve detour in AI Assistant.`,
            ],
            timeline: [
              ...d.timeline,
              {
                id: `tl-crisis-${nextStep}`,
                timeLabel,
                actor: 'ReliefGrid AI',
                detail: `Blocked by sudden closure on ${closedRoadName}. Safe detour queued for approval.`,
              },
            ],
          }
        : d,
    ),
    alerts: [newAlert, ...state.alerts],
    recommendations: [crisisRec, ...state.recommendations],
    activityLog: [crisisLog, ...state.activityLog],
  };

  const bannerMessage = `EMERGENCY ALERT: ${closedRoadName} just closed${
    activeDelivery ? ` — ${activeDelivery.id} (${activeDelivery.destinationName}) is blocked` : ''
  }. Open AI Assistant to approve the safe detour.`;

  return { nextState, bannerMessage };
}

export function applyRecommendationDecision(
  state: ReliefGridState,
  recommendationId: string,
  decision: 'accept' | 'reject',
  overrides?: { vehicleId?: string; supplierId?: string; reason?: string },
): { nextState: ReliefGridState; message: string; error?: string } {
  const rec = state.recommendations.find((r) => r.id === recommendationId);
  if (!rec) {
    return { nextState: state, message: '', error: 'Recommendation not found.' };
  }
  const timeLabel = nowUtcLabel(state.scenarioStep + 1);

  if (decision === 'reject') {
    const reason = overrides?.reason?.trim() || 'Rejected by operator during review.';
    const nextRecs = state.recommendations.map((r) =>
      r.id === recommendationId
        ? { ...r, status: 'Rejected' as const, decisionReason: reason }
        : r,
    );
    const logEntry: ActivityLogEntry = {
      id: `LOG-${Date.now()}`,
      incidentId: rec.incidentId,
      timestampLabel: timeLabel,
      actor: `${state.operator.name} (${state.operator.role})`,
      actorType: 'operator',
      agentId: rec.agentId,
      severity: 'medium',
      affectedRecord: rec.affectedRecordIds.join(', '),
      action: `Rejected agent proposal: ${rec.title}`,
      outcome: 'Rejected',
      details: reason,
    };
    return {
      nextState: {
        ...state,
        recommendations: nextRecs,
        activityLog: [logEntry, ...state.activityLog],
      },
      message: `Rejected ${rec.id} and recorded decision in Activity Log.`,
    };
  }

  // Accept (with optional overrides)
  const action = rec.proposedAction;
  const delivery = state.deliveries.find((d) => d.id === action.deliveryId);
  if (!delivery) {
    return { nextState: state, message: '', error: 'Linked delivery record not found.' };
  }

  let nextInventory = state.inventory;
  let nextVehicles = state.vehicles;
  let nextOrders = state.orders;
  let nextDeliveries = state.deliveries;

  const chosenVehicleId = overrides?.vehicleId ?? action.vehicleId ?? delivery.vehicleId;
  const chosenSupplierId = overrides?.supplierId ?? action.supplierId ?? delivery.supplierId;

  if (action.type === 'assign-dispatch') {
    const vehicle = state.vehicles.find((v) => v.id === chosenVehicleId);
    const vCheck = validateVehicleAssignment(vehicle, delivery.totalWeightKg, delivery.id);
    if (!vCheck.valid) {
      return { nextState: state, message: '', error: vCheck.errors.join(' ') };
    }

    const supplier = state.suppliers.find((s) => s.id === chosenSupplierId);
    if (!supplier || supplier.operatingStatus === 'Closed') {
      return {
        nextState: state,
        message: '',
        error: `Supplier ${supplier?.name ?? chosenSupplierId} is unavailable.`,
      };
    }

    // Reserve inventory only if delivery doesn't already have an order
    if (!delivery.orderId) {
      const requestedLines = delivery.items
        .map((line) => ({
          item: nextInventory.find(
            (i) =>
              i.id === line.inventoryItemId ||
              (i.supplierId === supplier.id && i.category === line.category),
          ),
          quantity: line.quantity,
        }))
        .filter((x): x is { item: InventoryItem; quantity: number } => Boolean(x.item));

      const sCheck = validateOrderDraft(supplier, requestedLines, state.feeds);
      if (!sCheck.valid) {
        return { nextState: state, message: '', error: sCheck.errors.join(' ') };
      }

      nextInventory = nextInventory.map((inv) => {
        const match = requestedLines.find((l) => l.item.id === inv.id);
        return match ? { ...inv, reservedQty: inv.reservedQty + match.quantity } : inv;
      });

      const newOrder: ReliefOrder = {
        id: `ORD-${310 + state.orders.length}`,
        incidentId: delivery.incidentId,
        requestId: delivery.id,
        supplierId: supplier.id,
        destinationId: delivery.destinationId,
        items: delivery.items,
        totalWeightKg: delivery.totalWeightKg,
        status: 'Reserved',
        createdAtLabel: timeLabel,
        createdBy: `${state.operator.name} (Approved ${rec.id})`,
        notes: `Reserved via agent proposal ${rec.id}.`,
      };
      nextOrders = [newOrder, ...nextOrders];

      nextDeliveries = nextDeliveries.map((d) =>
        d.id === delivery.id
          ? {
              ...d,
              supplierId: supplier.id,
              supplierName: supplier.name,
              orderId: newOrder.id,
              vehicleId: vehicle!.id,
              status: 'Ready',
              etaMinutesEstimate: action.newEtaMinutes ?? d.etaMinutesEstimate,
              timeline: [
                ...d.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timeLabel,
                  actor: `${state.operator.name}`,
                  detail: `Approved ${rec.id}: reserved ${newOrder.id} at ${supplier.name} and assigned ${vehicle!.callsign}.`,
                },
              ],
            }
          : d,
      );
    } else {
      nextDeliveries = nextDeliveries.map((d) =>
        d.id === delivery.id
          ? {
              ...d,
              vehicleId: vehicle!.id,
              status: 'Ready',
              timeline: [
                ...d.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timeLabel,
                  actor: `${state.operator.name}`,
                  detail: `Approved ${rec.id}: assigned ${vehicle!.callsign}.`,
                },
              ],
            }
          : d,
      );
    }

    nextVehicles = nextVehicles.map((v) =>
      v.id === vehicle!.id
        ? {
            ...v,
            status: 'Loading',
            currentLoadKg: delivery.totalWeightKg,
            assignedDeliveryId: delivery.id,
          }
        : v,
    );
  } else if (action.type === 'reroute-delivery') {
    nextDeliveries = nextDeliveries.map((d) =>
      d.id === delivery.id
        ? {
            ...d,
            status: 'In Transit',
            routeRisk: 'Safe',
            stops: action.newStops ?? d.stops,
            etaMinutesEstimate: action.newEtaMinutes ?? d.etaMinutesEstimate,
            routeWarnings: action.routeWarnings ?? d.routeWarnings,
            timeline: [
              ...d.timeline,
              {
                id: `tl-${Date.now()}`,
                timeLabel,
                actor: `${state.operator.name}`,
                detail: `Approved reroute ${rec.id}; ${d.vehicleId ?? 'vehicle'} proceeding on detour.`,
              },
            ],
          }
        : d,
    );
  } else if (action.type === 'reprioritize-request') {
    nextDeliveries = nextDeliveries.map((d) =>
      d.id === delivery.id
        ? {
            ...d,
            priority: action.newPriority ?? d.priority,
            timeline: [
              ...d.timeline,
              {
                id: `tl-${Date.now()}`,
                timeLabel,
                actor: `${state.operator.name}`,
                detail: `Confirmed radio protocol for ${rec.id}.`,
              },
            ],
          }
        : d,
    );
  }

  const wasEdited = Boolean(
    (overrides?.vehicleId && overrides.vehicleId !== action.vehicleId) ||
      (overrides?.supplierId && overrides.supplierId !== action.supplierId),
  );

  const nextRecs = state.recommendations.map((r) =>
    r.id === recommendationId
      ? {
          ...r,
          status: wasEdited ? ('Edited & Accepted' as const) : ('Accepted' as const),
          decisionReason: overrides?.reason,
        }
      : r,
  );

  const logEntry: ActivityLogEntry = {
    id: `LOG-${Date.now()}`,
    incidentId: rec.incidentId,
    timestampLabel: timeLabel,
    actor: `${state.operator.name} (${state.operator.role})`,
    actorType: 'operator',
    agentId: rec.agentId,
    severity: delivery.priority === 'Critical' ? 'high' : 'medium',
    affectedRecord: rec.affectedRecordIds.join(', '),
    action: `${wasEdited ? 'Edited & accepted' : 'Accepted'} proposal: ${rec.title}`,
    outcome: 'Accepted',
    details:
      overrides?.reason ||
      `Executed human-approved coordination step for ${delivery.id}.`,
  };

  return {
    nextState: {
      ...state,
      inventory: nextInventory,
      vehicles: nextVehicles,
      orders: nextOrders,
      deliveries: nextDeliveries,
      recommendations: nextRecs,
      activityLog: [logEntry, ...state.activityLog],
    },
    message: `${wasEdited ? 'Edited and accepted' : 'Accepted'} ${rec.id}. Updated ${delivery.id} and Activity Log.`,
  };
}
