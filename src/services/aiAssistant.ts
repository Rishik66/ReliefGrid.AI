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
} from '../types/reliefgrid';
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

export async function checkServerAiStatus(): Promise<{
  configured: boolean;
  provider: string;
}> {
  try {
    const res = await fetch('/api/ai-assistant', { method: 'GET' });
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

export function runBuiltInAssistant(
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
        deliveryId: target.id,
        status: 'pending',
      });
    }
    return {
      source: 'builtin',
      provider: 'Built-in ReliefGrid Assistant',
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

  // Disaster safety help -> instant steps + 1-tap open matching Safety Guide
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
      disasterId: matchedGuide.id,
      status: 'pending',
    });
    return {
      source: 'builtin',
      provider: 'Built-in ReliefGrid Assistant',
      reply: `${matchedGuide.name} key steps:\n• ${matchedGuide.doNow.slice(0, 3).join('\n• ')}\nAvoid: ${matchedGuide.doNotDo[0]}`,
      proposedActions: actions,
    };
  }

  // Offline map / navigation requests
  if (q.includes('offline') || q.includes('download') || q.includes('city map')) {
    actions.push({
      id: `ACT-${Date.now()}-offlinemap`,
      type: 'navigate-view',
      title: 'Open Offline City Map Saver',
      summary: 'Lets you save your local city map privately on this device for when the internet goes down.',
      targetView: 'offline-maps',
      status: 'pending',
    });
    return {
      source: 'builtin',
      provider: 'Built-in ReliefGrid Assistant',
      reply:
        'You can save your city map privately right on this device before losing internet. Click Approve below to open Offline Maps.',
      proposedActions: actions,
    };
  }

  // Supplies & ordering work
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
        supplierId: bestSupplyItem.supplierId,
        destinationId: urgentDest.id,
        inventoryItemId: bestSupplyItem.id,
        quantity: qty,
        status: 'pending',
      });
    }

    return {
      source: 'builtin',
      provider: 'Built-in ReliefGrid Assistant',
      reply: `You have ${waterStock.toLocaleString()} drinking water units ready across ${openSups.length} open warehouses. ${
        lowItems.length > 0
          ? `Running low or out: ${lowItems.map((i) => i.name).join(', ')}.`
          : 'All essential supply levels look healthy.'
      }${actions.length > 0 ? ' I prepared a warehouse supply order below for your approval.' : ''}`,
      proposedActions: actions,
    };
  }

  // Smart truck / destination matching (also detects specific destinations mentioned in the question)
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

  // Default full overview & action plan ("What needs help first?" / "Plan everything")
  if (delayed.length > 0) {
    actions.push({
      id: `ACT-${Date.now()}-reroute`,
      type: 'reroute-delivery',
      title: `Reroute ${delayed[0].id} (${delayed[0].destinationName})`,
      summary: 'Send around the closed road using open outer roads.',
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
        deliveryId: nextNeed.id,
        supplierId: openSup.id,
        vehicleId: truck.id,
        status: 'pending',
      });
    }
  }

  return {
    source: 'builtin',
    provider: 'Built-in ReliefGrid Assistant',
    reply: `Here is what needs attention in ${ws.incident.name}: ${closedRoads.length} road(s) closed, ${delayed.length} delivery delayed, ${waiting.length} waiting for approval/driver, and ${freeTrucks.length} free truck(s). ${
      actions.length > 0
        ? 'I prepared the next steps below for your approval.'
        : 'Everything is moving smoothly right now.'
    }`,
    proposedActions: actions,
  };
}

export async function askReliefGridAssistant(
  question: string,
  ws: AssistantWorkspaceInput,
  options?: { forceOffline?: boolean; timeoutMs?: number },
): Promise<AssistantReply> {
  const isBrowserOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  if (options?.forceOffline || isBrowserOffline) {
    return {
      ...runBuiltInAssistant(question, ws),
      provider: 'Answered via Local Offline Engine',
    };
  }

  const payload = {
    message: question,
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
    const res = await fetch('/api/ai-assistant', {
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

  return {
    ...runBuiltInAssistant(question, ws),
    provider: 'Answered via Local Offline Engine',
  };
}
