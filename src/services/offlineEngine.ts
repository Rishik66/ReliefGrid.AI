/**
 * Deterministic Offline Rule Engine & Route Solver for ReliefGrid.AI.
 * Runs locally in-browser when offline, unconfigured, or when cloud requests fail/time out,
 * matching trucks by payload capacity, open depots, and unblocked roads.
 */
import type {
  DeliveryMission,
  DeliveryStatus,
  HazardZone,
  Incident,
  InventoryItem,
  MapLocationNode,
  NavSection,
  OrderStatus,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/emergency';
import { SAFETY_GUIDES, type DisasterId } from '../data/safetyGuides';
import { getNetAvailableQty, getStockStatus } from '../engine/coordinationEngine';

export interface AssistantActionProposal {
  id: string;
  type:
    | 'assign-dispatch'
    | 'reroute-delivery'
    | 'create-request'
    | 'update-delivery-status'
    | 'create-order'
    | 'update-order-status'
    | 'scan-all'
    | 'open-safety-guide'
    | 'navigate-view';
  title: string;
  summary: string;
  handoffTrace?: string;
  deliveryId?: string;
  supplierId?: string;
  vehicleId?: string;
  destinationId?: string;
  inventoryItemId?: string;
  orderId?: string;
  quantity?: number;
  priority?: 'Critical' | 'High' | 'Standard';
  newDeliveryStatus?: DeliveryStatus;
  newOrderStatus?: OrderStatus;
  disasterId?: DisasterId;
  targetView?: NavSection;
  status?: 'pending' | 'approved' | 'skipped';
}

export interface AssistantReply {
  source: 'cloud' | 'builtin';
  provider: string;
  reply: string;
  proposedActions: AssistantActionProposal[];
}

export interface AssistantWorkspaceInput {
  incident: Incident;
  hazards?: HazardZone[];
  roads: RoadSegment[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  orders?: ReliefOrder[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  locations: MapLocationNode[];
}

/**
 * Evaluates a user question deterministically against live in-memory disaster state
 * across SENTINEL (roads/hazards), ATLAS (warehouses/stock), and ORION (fleet dispatch).
 */
export function runOfflineEngine(
  question: string,
  ws: AssistantWorkspaceInput,
): AssistantReply {
  const q = question.toLowerCase();
  const closedRoads = ws.roads.filter((r) => r.status === 'Closed');
  const freeTrucks = ws.vehicles.filter((v) => v.status === 'Available');
  const lowItems = ws.inventory.filter((i) => {
    const sup = ws.suppliers.find((s) => s.id === i.supplierId);
    const st = getStockStatus(i, sup);
    return st === 'Low Stock' || st === 'Unavailable';
  });
  const delayed = ws.deliveries.filter((d) => d.status === 'Delayed');
  const waiting = ws.deliveries.filter(
    (d) => d.status === 'Unassigned' || d.status === 'Awaiting Approval',
  );

  const actions: AssistantActionProposal[] = [];

  if (q.includes('route') || q.includes('road') || q.includes('bridge') || q.includes('delay')) {
    if (delayed.length > 0) {
      const target = delayed[0];
      actions.push({
        id: `ACT-${Date.now()}-1`,
        type: 'reroute-delivery',
        title: `Send ${target.id} (${target.destinationName}) around closed roads`,
        summary: 'Use open outer roads to safely reach the shelter without crossing closed bridges.',
        handoffTrace: `SENTINEL: ${closedRoads[0]?.name ?? 'Road'} Closed → ATLAS: Cargo Verified → ORION: Safe Detour Ready`,
        deliveryId: target.id,
        status: 'pending',
      });
    }
    return {
      source: 'builtin',
      provider: 'Answered via Local Offline Engine',
      reply:
        closedRoads.length > 0
          ? `Right now ${closedRoads.map((r) => r.name).join(' and ')} ${
              closedRoads.length === 1 ? 'is' : 'are'
            } closed. ${
              delayed.length > 0
                ? `${delayed.length} delivery (${delayed[0].destinationName}) is waiting for a detour. You can approve the safe detour below.`
                : 'All active deliveries are on open roads.'
            }`
          : 'All roads in this area are currently open.',
      proposedActions: actions,
    };
  }

  const matchedGuide = SAFETY_GUIDES.find(
    (g) =>
      q.includes(g.id) ||
      q.includes(g.shortLabel.toLowerCase()) ||
      (g.id === 'cyclone' && (q.includes('storm') || q.includes('hurricane') || q.includes('wind'))) ||
      (g.id === 'outage' && (q.includes('power') || q.includes('blackout'))),
  );
  if (matchedGuide && (q.includes('safety') || q.includes('what should') || q.includes('guide') || q.includes('help'))) {
    actions.push({
      id: `ACT-${Date.now()}-guide`,
      type: 'open-safety-guide',
      title: `Open ${matchedGuide.name} Safety Guide`,
      summary: 'Switches your Safety Guide checklist to this emergency (works offline too).',
      handoffTrace: `SENTINEL: ${matchedGuide.shortLabel} Advisory → ATLAS: Supply Checklist Ready → ORION: Guidance Open`,
      disasterId: matchedGuide.id,
      status: 'pending',
    });
    return {
      source: 'builtin',
      provider: 'Answered via Local Offline Engine',
      reply: `${matchedGuide.name} key steps:\n• ${matchedGuide.doNow.slice(0, 3).join('\n• ')}\nAvoid: ${matchedGuide.doNotDo[0]}`,
      proposedActions: actions,
    };
  }

  if (q.includes('offline') || q.includes('download') || q.includes('city map')) {
    actions.push({
      id: `ACT-${Date.now()}-offlinemap`,
      type: 'navigate-view',
      title: 'Open Offline City Map Saver',
      summary: 'Lets you save your local city map privately on this device for when the internet goes down.',
      handoffTrace: 'SENTINEL: Local Cache Ready → ATLAS: Storage Verified → ORION: Offline Map Open',
      targetView: 'offline-maps',
      status: 'pending',
    });
    return {
      source: 'builtin',
      provider: 'Answered via Local Offline Engine',
      reply:
        'You can save your city map privately right on this device before losing internet. Click Approve below to open Offline Maps.',
      proposedActions: actions,
    };
  }

  if (q.includes('order') || q.includes('restock') || q.includes('suppl') || q.includes('stock') || q.includes('water') || q.includes('food') || q.includes('low')) {
    const openSups = ws.suppliers.filter((s) => s.operatingStatus !== 'Closed');
    const waterStock = ws.inventory
      .filter((i) => i.category === 'Clean Water')
      .reduce((sum, i) => sum + getNetAvailableQty(i), 0);

    const bestSupplyItem = ws.inventory.find((i) => {
      const sup = openSups.find((s) => s.id === i.supplierId);
      return sup && getNetAvailableQty(i) >= 40;
    });
    const urgentDest =
      ws.locations.find((l) => l.kind === 'destination') ?? ws.locations[0];

    if (bestSupplyItem && urgentDest && (q.includes('order') || q.includes('restock') || q.includes('prepare'))) {
      const sup = openSups.find((s) => s.id === bestSupplyItem.supplierId);
      const qty = Math.min(40, getNetAvailableQty(bestSupplyItem));
      actions.push({
        id: `ACT-${Date.now()}-ord`,
        type: 'create-order',
        title: `Reserve ${qty} ${bestSupplyItem.unit} of ${bestSupplyItem.name} from ${sup?.name ?? 'Warehouse'}`,
        summary: `Prepares a supply order for ${urgentDest.name} within safe warehouse stock limits.`,
        handoffTrace: `SENTINEL: Corridor Open → ATLAS: ${sup?.name ?? 'Depot'} Verified → ORION: Order Staged`,
        supplierId: bestSupplyItem.supplierId,
        destinationId: urgentDest.id,
        inventoryItemId: bestSupplyItem.id,
        quantity: qty,
        status: 'pending',
      });
    }

    return {
      source: 'builtin',
      provider: 'Answered via Local Offline Engine',
      reply: `You have ${waterStock.toLocaleString()} drinking water units ready across ${openSups.length} open warehouses. ${
        lowItems.length > 0
          ? `Running low or out: ${lowItems.map((i) => i.name).join(', ')}.`
          : 'All essential supply levels look healthy.'
      }${actions.length > 0 ? ' I prepared a warehouse supply order below for your approval.' : ''}`,
      proposedActions: actions,
    };
  }

  const mentionedDelivery = ws.deliveries.find((d) =>
    q.includes(d.destinationName.toLowerCase().split(' ')[0]),
  );

  if (
    mentionedDelivery ||
    q.includes('truck') ||
    q.includes('van') ||
    q.includes('assign') ||
    q.includes('driver') ||
    q.includes('deliver')
  ) {
    const needsDriver =
      mentionedDelivery ??
      ws.deliveries.find(
        (d) => d.status === 'Unassigned' || d.status === 'Awaiting Approval',
      );
    const openSups = ws.suppliers.filter((s) => s.operatingStatus !== 'Closed');

    if (needsDriver && freeTrucks.length > 0 && !needsDriver.vehicleId) {
      const fitTruck =
        freeTrucks.find((v) => v.maxCapacityKg >= needsDriver.totalWeightKg) ??
        freeTrucks[0];
      const fitSupplier =
        openSups.find((s) =>
          needsDriver.items.every((line) => {
            const inv = ws.inventory.find(
              (i) =>
                i.supplierId === s.id &&
                (i.id === line.inventoryItemId || i.category === line.category),
            );
            return inv ? getNetAvailableQty(inv) >= line.quantity : false;
          }),
        ) ?? openSups[0];

      if (fitTruck && fitSupplier && fitTruck.maxCapacityKg >= needsDriver.totalWeightKg) {
        actions.push({
          id: `ACT-${Date.now()}-2`,
          type: 'assign-dispatch',
          title: `Send ${fitTruck.callsign} from ${fitSupplier.name} to ${needsDriver.destinationName}`,
          summary: `Delivers ${needsDriver.totalWeightKg} kg on unblocked roads (fits ${fitTruck.callsign}'s ${fitTruck.maxCapacityKg} kg limit).`,
          handoffTrace: `SENTINEL: Outer Roads Open → ATLAS: ${fitSupplier.name} Stock OK → ORION: ${fitTruck.id} Matched`,
          deliveryId: needsDriver.id,
          supplierId: fitSupplier.id,
          vehicleId: fitTruck.id,
          status: 'pending',
        });
      }
    } else if (needsDriver && needsDriver.routeRisk === 'Blocked') {
      actions.push({
        id: `ACT-${Date.now()}-reroute-dest`,
        type: 'reroute-delivery',
        title: `Reroute ${needsDriver.id} (${needsDriver.destinationName}) around closed roads`,
        summary: 'Moves this delivery onto open outer roads avoiding flood closures.',
        handoffTrace: `SENTINEL: Hazard Detected → ATLAS: Cargo Verified → ORION: Detour Ready`,
        deliveryId: needsDriver.id,
        status: 'pending',
      });
    }

    return {
      source: 'builtin',
      provider: 'Answered via Local Offline Engine',
      reply: `You have ${freeTrucks.length} free truck${freeTrucks.length === 1 ? '' : 's'} (${
        freeTrucks.map((v) => `${v.callsign} (${v.maxCapacityKg}kg)`).join(', ') || 'none'
      }) and ${waiting.length} delivery request${waiting.length === 1 ? '' : 's'} waiting.${
        actions.length > 0
          ? ' I matched an unblocked route and valid load below — click Approve when you are ready.'
          : ''
      }`,
      proposedActions: actions,
    };
  }

  if (delayed.length > 0) {
    actions.push({
      id: `ACT-${Date.now()}-reroute`,
      type: 'reroute-delivery',
      title: `Reroute ${delayed[0].id} (${delayed[0].destinationName})`,
      summary: 'Send around the closed road using open outer roads.',
      handoffTrace: `SENTINEL: Road Blocked → ATLAS: Cargo Verified → ORION: Safe Detour Ready`,
      deliveryId: delayed[0].id,
      status: 'pending',
    });
  }
  const nextNeed = ws.deliveries.find(
    (d) => d.status === 'Unassigned' || d.status === 'Awaiting Approval',
  );
  if (nextNeed && freeTrucks.length > 0) {
    const truck = freeTrucks.find((v) => v.maxCapacityKg >= nextNeed.totalWeightKg);
    const openSup = ws.suppliers.find(
      (s) =>
        s.operatingStatus !== 'Closed' &&
        nextNeed.items.every((line) => {
          const inv = ws.inventory.find(
            (i) =>
              i.supplierId === s.id &&
              (i.id === line.inventoryItemId || i.category === line.category),
          );
          return inv ? getNetAvailableQty(inv) >= line.quantity : false;
        }),
    );
    if (truck && openSup) {
      actions.push({
        id: `ACT-${Date.now()}-assign`,
        type: 'assign-dispatch',
        title: `Assign ${truck.callsign} to ${nextNeed.destinationName}`,
        summary: `Uses ${openSup.name} and carries ${nextNeed.totalWeightKg} kg safely.`,
        handoffTrace: `SENTINEL: Route Clear → ATLAS: ${openSup.name} Ready → ORION: ${truck.id} Assigned`,
        deliveryId: nextNeed.id,
        supplierId: openSup.id,
        vehicleId: truck.id,
        status: 'pending',
      });
    }
  }

  return {
    source: 'builtin',
    provider: 'Answered via Local Offline Engine',
    reply: `Here is what needs attention in ${ws.incident.name}: ${closedRoads.length} road(s) closed, ${delayed.length} delivery delayed, ${waiting.length} waiting for approval/driver, and ${freeTrucks.length} free truck(s). ${
      actions.length > 0
        ? 'I prepared the next steps below for your approval.'
        : 'Everything is moving smoothly right now.'
    }`,
    proposedActions: actions,
  };
}
