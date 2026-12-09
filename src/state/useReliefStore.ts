import { useCallback, useEffect, useRef, useState } from 'react';
import { createDemoBaselineState } from '../data/demoData';
import {
  applyRecommendationDecision,
  calculateOrderWeight,
  evaluateRouteSafety,
  nowUtcLabel,
  runDemoScenarioCycle,
  runEmergencyCrisisSimulation,
  validateOrderDraft,
  validateVehicleAssignment,
} from '../engine/coordinationEngine';
import {
  fetchDemoIncidentsFromSupabase,
  getCurrentSupabaseUser,
  isSupabaseConfigured,
  loadCloudWorkspace,
  saveCloudWorkspace,
  signInSupabaseEmail,
  signOutSupabase,
  signUpSupabaseEmail,
  supabase,
  syncActivityEntriesToCloud,
  type SupabaseSyncStatus,
} from '../services/supabaseClient';
import type {
  ActivityLogEntry,
  AutonomyPolicy,
  DeliveryMission,
  DeliveryStatus,
  NavSection,
  NotificationPrefs,
  OperatorProfile,
  OrderLineItem,
  OrderStatus,
  PriorityLevel,
  ReliefGridState,
  ReliefOrder,
} from '../types/reliefgrid';

const STORAGE_KEY = 'reliefgrid.demo.state.v1';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  text: string;
}

function loadInitialState(): ReliefGridState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDemoBaselineState();
    const parsed = JSON.parse(raw) as ReliefGridState;
    if (!parsed || !Array.isArray(parsed.incidents) || !Array.isArray(parsed.deliveries)) {
      return createDemoBaselineState();
    }
    return parsed;
  } catch {
    return createDemoBaselineState();
  }
}

export function useReliefStore() {
  const [state, setState] = useState<ReliefGridState>(loadInitialState);
  const [activeView, setActiveView] = useState<NavSection>('overview');
  const [focusedRecordId, setFocusedRecordId] = useState<string | null>(null);
  const [isLoadingView, setIsLoadingView] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [offlineMode, setOfflineMode] = useState(false);
  const [queuedSyncCount, setQueuedSyncCount] = useState(0);
  const [crisisBanner, setCrisisBanner] = useState<string | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseSyncStatus>({
    configured: isSupabaseConfigured,
    connected: false,
    projectUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? null,
    userEmail: null,
    userId: null,
    lastCloudSync: null,
    error: null,
  });
  const skipNextCloudSave = useRef(false);
  const prevLogLenRef = useRef(state.activityLog.length);

  useEffect(() => {
    if (offlineMode && state.activityLog.length > prevLogLenRef.current) {
      setQueuedSyncCount((q) => q + (state.activityLog.length - prevLogLenRef.current));
    }
    prevLogLenRef.current = state.activityLog.length;
  }, [offlineMode, state.activityLog.length]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [state]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], text: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigateTo = useCallback((view: NavSection, recordId?: string) => {
    setActiveView(view);
    setFocusedRecordId(recordId ?? null);
  }, []);

  const setActiveIncident = useCallback(
    (incidentId: string) => {
      setIsLoadingView(true);
      setFocusedRecordId(null);
      window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          activeIncidentId: incidentId,
        }));
        setIsLoadingView(false);
      }, 160);
    },
    [],
  );

  const setOperatorRole = useCallback(
    (role: OperatorProfile['role']) => {
      setState((prev) => ({
        ...prev,
        operator: { ...prev.operator, role },
      }));
      pushToast('info', `Role changed to ${role}.`);
    },
    [pushToast],
  );

  const acknowledgeAlert = useCallback((alertId: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) =>
        a.id === alertId ? { ...a, acknowledged: true } : a,
      ),
    }));
  }, []);

  const triggerDemoScenario = useCallback(() => {
    setState((prev) => runDemoScenarioCycle(prev));
    pushToast(
      'info',
      'Checked roads, stock, and trucks. A new suggestion is ready for you to review.',
    );
  }, [pushToast]);

  const simulateEmergencyEvent = useCallback(() => {
    const { nextState, bannerMessage } = runEmergencyCrisisSimulation(state);
    setState(nextState);
    setCrisisBanner(bannerMessage);
    pushToast('warning', bannerMessage);
  }, [state, pushToast]);

  const dismissCrisisBanner = useCallback(() => {
    setCrisisBanner(null);
  }, []);

  const toggleOfflineMode = useCallback(() => {
    setOfflineMode((wasOffline) => {
      const nextOffline = !wasOffline;
      if (nextOffline) {
        pushToast(
          'warning',
          'Offline Mode Test enabled — using Local Cache & Rule Engine.',
        );
      } else {
        setQueuedSyncCount((q) => {
          if (q > 0) {
            pushToast(
              'success',
              `Back online — synced ${q} queued local update${q === 1 ? '' : 's'}.`,
            );
          } else {
            pushToast('success', 'Back online — cloud services active.');
          }
          return 0;
        });
      }
      return nextOffline;
    });
  }, [pushToast]);

  const logAuditEvent = useCallback(
    (action: string, details: string, affectedRecord = 'Workspace', toastText?: string) => {
      const timeLabel = nowUtcLabel();
      setState((prev) => ({
        ...prev,
        activityLog: [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            incidentId: prev.activeIncidentId,
            timestampLabel: timeLabel,
            actor: prev.operator.name,
            actorType: 'operator',
            severity: 'low',
            affectedRecord,
            action,
            outcome: 'Completed',
            details: offlineMode ? `${details} (Queued offline)` : details,
          },
          ...prev.activityLog,
        ],
      }));
      if (toastText) pushToast('info', toastText);
    },
    [offlineMode, pushToast],
  );

  const refreshDemoFeeds = useCallback(() => {
    const timeLabel = nowUtcLabel();
    setState((prev) => ({
      ...prev,
      lastSyncLabel: timeLabel,
      feeds: prev.feeds.map((f) =>
        f.incidentId === prev.activeIncidentId
          ? {
              ...f,
              status: 'connected',
              lastUpdatedMinutesAgo: 0,
              note: `Updated at ${timeLabel}.`,
            }
          : f,
      ),
      suppliers: prev.suppliers.map((s) =>
        s.incidentId === prev.activeIncidentId
          ? { ...s, lastConfirmationMinutesAgo: 0 }
          : s,
      ),
      activityLog: [
        {
          id: `LOG-${Date.now()}`,
          incidentId: prev.activeIncidentId,
          timestampLabel: timeLabel,
          actor: prev.operator.name,
          actorType: 'operator',
          severity: 'low',
          affectedRecord: 'Status Update',
          action: 'Refreshed road and supply updates',
          outcome: 'Completed',
          details: 'Marked current information as up to date.',
        },
        ...prev.activityLog,
      ],
    }));
    pushToast('success', 'Updates refreshed.');
  }, [pushToast]);

  const decideRecommendation = useCallback(
    (
      recommendationId: string,
      decision: 'accept' | 'reject',
      overrides?: { vehicleId?: string; supplierId?: string; reason?: string },
    ) => {
      let outcomeMsg = '';
      let outcomeErr: string | undefined;

      setState((prev) => {
        const res = applyRecommendationDecision(
          prev,
          recommendationId,
          decision,
          overrides,
        );
        outcomeMsg = res.message;
        outcomeErr = res.error;
        return res.nextState;
      });

      if (outcomeErr) {
        pushToast('error', outcomeErr);
        return false;
      }
      if (outcomeMsg) {
        pushToast(decision === 'accept' ? 'success' : 'warning', outcomeMsg);
      }
      return true;
    },
    [pushToast],
  );

  const createDraftOrder = useCallback(
    (params: {
      supplierId: string;
      destinationId: string;
      requestId?: string;
      lines: { inventoryItemId: string; quantity: number }[];
      initialStatus: Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>;
      notes: string;
    }): { ok: boolean; error?: string } => {
      const supplier = state.suppliers.find((s) => s.id === params.supplierId);
      const requestedLines = params.lines
        .map((l) => {
          const item = state.inventory.find((i) => i.id === l.inventoryItemId);
          return item ? { item, quantity: l.quantity } : null;
        })
        .filter((x): x is { item: (typeof state.inventory)[number]; quantity: number } => Boolean(x));

      const validation = validateOrderDraft(supplier, requestedLines, state.feeds);
      if (!validation.valid) {
        const err = validation.errors.join(' ');
        pushToast('error', err);
        return { ok: false, error: err };
      }

      const orderItems: OrderLineItem[] = requestedLines
        .filter((l) => l.quantity > 0)
        .map(({ item, quantity }) => ({
          inventoryItemId: item.id,
          itemName: item.name,
          category: item.category,
          quantity,
          unit: item.unit,
          weightPerUnitKg: item.weightPerUnitKg,
        }));

      const totalWeightKg = calculateOrderWeight(orderItems);
      const timeLabel = nowUtcLabel();
      const newOrderId = `ORD-${320 + state.orders.length}`;
      const newOrder: ReliefOrder = {
        id: newOrderId,
        incidentId: state.activeIncidentId,
        requestId: params.requestId || undefined,
        supplierId: params.supplierId,
        destinationId: params.destinationId,
        items: orderItems,
        totalWeightKg,
        status: params.initialStatus,
        createdAtLabel: timeLabel,
        createdBy: `${state.operator.name} (${state.operator.role})`,
        notes: params.notes || 'Created in Supplies & Orders.',
      };

      const shouldReserve = params.initialStatus === 'Reserved';

      setState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
        inventory: shouldReserve
          ? prev.inventory.map((inv) => {
              const match = orderItems.find((oi) => oi.inventoryItemId === inv.id);
              return match
                ? { ...inv, reservedQty: inv.reservedQty + match.quantity }
                : inv;
            })
          : prev.inventory,
        activityLog: [
          {
            id: `LOG-${Date.now()}`,
            incidentId: prev.activeIncidentId,
            timestampLabel: timeLabel,
            actor: `${prev.operator.name} (${prev.operator.role})`,
            actorType: 'operator',
            severity: 'medium',
            affectedRecord: `${newOrderId} / ${supplier?.name ?? params.supplierId}`,
            action: `Created relief order (${params.initialStatus}, ${totalWeightKg} kg)`,
            outcome: shouldReserve ? 'Completed' : 'Pending Approval',
            details: `${orderItems.map((i) => `${i.quantity} ${i.unit} ${i.itemName}`).join(', ')}.`,
          },
          ...prev.activityLog,
        ],
      }));

      pushToast('success', `Order ${newOrderId} created (${params.initialStatus}).`);
      return { ok: true };
    },
    [state.suppliers, state.inventory, state.feeds, state.orders.length, state.activeIncidentId, state.operator, pushToast],
  );

  const updateOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return;
      const timeLabel = nowUtcLabel();

      // If transitioning from Draft/Awaiting Approval -> Reserved, validate stock
      const wasReserved =
        order.status === 'Reserved' ||
        order.status === 'Dispatched' ||
        order.status === 'Delivered';
      const willReserve =
        nextStatus === 'Reserved' ||
        nextStatus === 'Dispatched' ||
        nextStatus === 'Delivered';

      if (!wasReserved && willReserve) {
        const supplier = state.suppliers.find((s) => s.id === order.supplierId);
        const lines = order.items
          .map((oi) => {
            const item = state.inventory.find((i) => i.id === oi.inventoryItemId);
            return item ? { item, quantity: oi.quantity } : null;
          })
          .filter((x): x is { item: (typeof state.inventory)[number]; quantity: number } => Boolean(x));

        const check = validateOrderDraft(supplier, lines, state.feeds);
        if (!check.valid) {
          pushToast('error', check.errors.join(' '));
          return;
        }
      }

      setState((prev) => {
        let nextInv = prev.inventory;
        if (!wasReserved && willReserve) {
          nextInv = prev.inventory.map((inv) => {
            const match = order.items.find((i) => i.inventoryItemId === inv.id);
            return match ? { ...inv, reservedQty: inv.reservedQty + match.quantity } : inv;
          });
        } else if (wasReserved && nextStatus === 'Cancelled') {
          nextInv = prev.inventory.map((inv) => {
            const match = order.items.find((i) => i.inventoryItemId === inv.id);
            return match
              ? { ...inv, reservedQty: Math.max(0, inv.reservedQty - match.quantity) }
              : inv;
          });
        }

        const log: ActivityLogEntry = {
          id: `LOG-${Date.now()}`,
          incidentId: order.incidentId,
          timestampLabel: timeLabel,
          actor: `${prev.operator.name} (${prev.operator.role})`,
          actorType: 'operator',
          severity: nextStatus === 'Cancelled' ? 'medium' : 'low',
          affectedRecord: order.id,
          action: `Updated order status: ${order.status} → ${nextStatus}`,
          outcome: nextStatus === 'Cancelled' ? 'Rejected' : 'Completed',
          details: order.notes,
        };

        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId ? { ...o, status: nextStatus } : o,
          ),
          inventory: nextInv,
          activityLog: [log, ...prev.activityLog],
        };
      });
      pushToast('success', `Order ${orderId} updated to ${nextStatus}.`);
    },
    [state.orders, state.suppliers, state.inventory, state.feeds, pushToast],
  );

  const createDeliveryRequest = useCallback(
    (params: {
      title: string;
      destinationId: string;
      priority: PriorityLevel;
      inventoryItemId: string;
      quantity: number;
    }): { ok: boolean; error?: string } => {
      const dest = state.locations.find((l) => l.id === params.destinationId);
      const item = state.inventory.find((i) => i.id === params.inventoryItemId);
      if (!dest || !item) {
        return { ok: false, error: 'Destination or supply item not found.' };
      }
      if (params.quantity <= 0) {
        return { ok: false, error: 'Quantity must be greater than 0.' };
      }
      const line: OrderLineItem = {
        inventoryItemId: item.id,
        itemName: item.name,
        category: item.category,
        quantity: params.quantity,
        unit: item.unit,
        weightPerUnitKg: item.weightPerUnitKg,
      };
      const weight = calculateOrderWeight([line]);
      const timeLabel = nowUtcLabel();
      const newId = `DEL-${110 + state.deliveries.length}`;

      const supplier = state.suppliers.find((s) => s.id === item.supplierId);
      const stops = supplier
        ? [
            {
              id: `STP-${newId}-1`,
              label: supplier.name,
              kind: 'supplier' as const,
              position: supplier.position,
              etaMinutesFromStart: 0,
              status: 'Pending' as const,
            },
            {
              id: `STP-${newId}-2`,
              label: dest.name,
              kind: 'destination' as const,
              position: dest.position,
              etaMinutesFromStart: 35,
              status: 'Pending' as const,
            },
          ]
        : [];

      const safety = evaluateRouteSafety(
        stops,
        state.roads.filter((r) => r.incidentId === state.activeIncidentId),
        state.hazardZones.filter((h) => h.incidentId === state.activeIncidentId),
      );

      const newDelivery: DeliveryMission = {
        id: newId,
        incidentId: state.activeIncidentId,
        title: params.title.trim() || `${dest.name} ${item.category} Request`,
        priority: params.priority,
        destinationId: dest.id,
        destinationName: dest.name,
        items: [line],
        totalWeightKg: weight,
        status: 'Unassigned',
        etaMinutesEstimate: null,
        routeRisk: safety.risk,
        routeWarnings: [
          'New intake request — assign vehicle and confirm route before dispatch.',
          ...safety.warnings,
        ],
        stops,
        responsibleAgent: 'demand-triage',
        confidencePct: 75,
        affectedByStaleFeed: false,
        affectedPopulation: dest.populationServed ?? 1000,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timeLabel,
            actor: `${state.operator.name}`,
            detail: `Logged ${params.priority} priority request (${params.quantity} ${item.unit}, ${weight} kg).`,
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        deliveries: [newDelivery, ...prev.deliveries],
        activityLog: [
          {
            id: `LOG-${Date.now()}`,
            incidentId: prev.activeIncidentId,
            timestampLabel: timeLabel,
            actor: `${prev.operator.name} (${prev.operator.role})`,
            actorType: 'operator',
            severity: params.priority === 'Critical' ? 'high' : 'medium',
            affectedRecord: newId,
            action: `Created delivery request: ${newDelivery.title}`,
            outcome: 'Completed',
            details: `${weight} kg for ${dest.name}.`,
          },
          ...prev.activityLog,
        ],
      }));

      pushToast('success', `Request ${newId} added to Deliveries queue.`);
      return { ok: true };
    },
    [state.locations, state.inventory, state.deliveries.length, state.suppliers, state.roads, state.hazardZones, state.activeIncidentId, state.operator, pushToast],
  );

  const assignVehicleToDelivery = useCallback(
    (deliveryId: string, vehicleId: string): { ok: boolean; error?: string } => {
      const delivery = state.deliveries.find((d) => d.id === deliveryId);
      const vehicle = state.vehicles.find((v) => v.id === vehicleId);
      if (!delivery) return { ok: false, error: 'Delivery not found.' };

      const check = validateVehicleAssignment(vehicle, delivery.totalWeightKg, delivery.id);
      if (!check.valid) {
        const err = check.errors.join(' ');
        pushToast('error', err);
        return { ok: false, error: err };
      }

      const timeLabel = nowUtcLabel();
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => {
          if (v.id === delivery.vehicleId && v.id !== vehicleId) {
            return {
              ...v,
              status: 'Available',
              currentLoadKg: 0,
              assignedDeliveryId: undefined,
            };
          }
          if (v.id === vehicleId) {
            return {
              ...v,
              status: 'Loading',
              currentLoadKg: delivery.totalWeightKg,
              assignedDeliveryId: delivery.id,
            };
          }
          return v;
        }),
        deliveries: prev.deliveries.map((d) =>
          d.id === deliveryId
            ? {
                ...d,
                vehicleId,
                status: d.status === 'Unassigned' ? 'Planned' : d.status,
                etaMinutesEstimate: d.etaMinutesEstimate ?? 38,
                timeline: [
                  ...d.timeline,
                  {
                    id: `tl-${Date.now()}`,
                    timeLabel,
                    actor: `${prev.operator.name}`,
                    detail: `Assigned ${vehicle!.callsign} (${delivery.totalWeightKg} / ${vehicle!.maxCapacityKg} kg).`,
                  },
                ],
              }
            : d,
        ),
        activityLog: [
          {
            id: `LOG-${Date.now()}`,
            incidentId: delivery.incidentId,
            timestampLabel: timeLabel,
            actor: `${prev.operator.name} (${prev.operator.role})`,
            actorType: 'operator',
            severity: 'medium',
            affectedRecord: `${delivery.id} / ${vehicle!.callsign}`,
            action: `Assigned ${vehicle!.callsign} to ${delivery.id}`,
            outcome: 'Completed',
            details: `Load ${delivery.totalWeightKg} kg within ${vehicle!.maxCapacityKg} kg limit.`,
          },
          ...prev.activityLog,
        ],
      }));

      if (check.warnings.length > 0) {
        pushToast('warning', check.warnings.join(' '));
      } else {
        pushToast('success', `Assigned ${vehicle!.callsign} to ${delivery.id}.`);
      }
      return { ok: true };
    },
    [state.deliveries, state.vehicles, pushToast],
  );

  const updateDeliveryStatus = useCallback(
    (deliveryId: string, nextStatus: DeliveryStatus) => {
      const delivery = state.deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return;
      const timeLabel = nowUtcLabel();

      setState((prev) => {
        const releaseVehicle = nextStatus === 'Delivered' || nextStatus === 'Cancelled';
        return {
          ...prev,
          deliveries: prev.deliveries.map((d) =>
            d.id === deliveryId
              ? {
                  ...d,
                  status: nextStatus,
                  timeline: [
                    ...d.timeline,
                    {
                      id: `tl-${Date.now()}`,
                      timeLabel,
                      actor: `${prev.operator.name}`,
                      detail: `Status changed: ${d.status} → ${nextStatus}.`,
                    },
                  ],
                }
              : d,
          ),
          vehicles: prev.vehicles.map((v) => {
            if (v.id !== delivery.vehicleId) return v;
            if (releaseVehicle) {
              return {
                ...v,
                status: 'Available',
                currentLoadKg: 0,
                assignedDeliveryId: undefined,
              };
            }
            if (nextStatus === 'In Transit') {
              return { ...v, status: 'In Transit' };
            }
            return v;
          }),
          activityLog: [
            {
              id: `LOG-${Date.now()}`,
              incidentId: delivery.incidentId,
              timestampLabel: timeLabel,
              actor: `${prev.operator.name} (${prev.operator.role})`,
              actorType: 'operator',
              severity: nextStatus === 'Delayed' || nextStatus === 'Cancelled' ? 'high' : 'low',
              affectedRecord: delivery.id,
              action: `Updated delivery status: ${delivery.status} → ${nextStatus}`,
              outcome: nextStatus === 'Cancelled' ? 'Rejected' : 'Completed',
              details: delivery.title,
            },
            ...prev.activityLog,
          ],
        };
      });
      pushToast('success', `${deliveryId} marked ${nextStatus}.`);
    },
    [state.deliveries, pushToast],
  );

  const updateAutonomyPolicy = useCallback((patch: Partial<AutonomyPolicy>) => {
    setState((prev) => ({
      ...prev,
      autonomyPolicy: {
        ...prev.autonomyPolicy,
        ...patch,
        // Always enforce approval gates in demo mode
        requireHumanApprovalForSupplierReservation: true,
        requireHumanApprovalForVehicleDispatch: true,
        requireHumanApprovalForExternalComms: true,
      },
    }));
  }, []);

  const updateNotificationPrefs = useCallback((patch: Partial<NotificationPrefs>) => {
    setState((prev) => ({
      ...prev,
      notificationPrefs: { ...prev.notificationPrefs, ...patch },
    }));
  }, []);

  const toggleSimulatedError = useCallback((enabled: boolean) => {
    setState((prev) => ({ ...prev, simulateErrorBanner: enabled }));
  }, []);

  const resetToDemoBaseline = useCallback(() => {
    const fresh = createDemoBaselineState();
    setState(fresh);
    setFocusedRecordId(null);
    setCrisisBanner(null);
    setQueuedSyncCount(0);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    pushToast('info', 'Restored starter workspace data.');
  }, [pushToast]);

  const clearWorkspaceData = useCallback(() => {
    const base = createDemoBaselineState();
    const blank: ReliefGridState = {
      ...base,
      hazardZones: [],
      orders: [],
      deliveries: [],
      alerts: [],
      recommendations: [],
      agentEvents: [],
      activityLog: [],
    };
    setState(blank);
    setFocusedRecordId(null);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(blank));
    pushToast('info', 'Cleared sample deliveries, alerts, and history.');
  }, [pushToast]);

  // Verify Supabase connection & load public demo_incidents + auth session
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    const init = async () => {
      const { incidents, error } = await fetchDemoIncidentsFromSupabase();
      if (!active) return;
      if (error) {
        setSupabaseStatus((prev) => ({ ...prev, connected: false, error }));
      } else {
        setSupabaseStatus((prev) => ({ ...prev, connected: true, error: null }));
        if (incidents && incidents.length > 0) {
          setState((prev) => ({ ...prev, incidents }));
        }
      }

      const user = await getCurrentSupabaseUser();
      if (!active || !user) return;
      setSupabaseStatus((prev) => ({
        ...prev,
        userId: user.id,
        userEmail: user.email ?? null,
      }));
      const cloud = await loadCloudWorkspace(user.id);
      if (active && cloud.state) {
        skipNextCloudSave.current = true;
        setState(cloud.state);
        setSupabaseStatus((prev) => ({
          ...prev,
          lastCloudSync: new Date().toLocaleTimeString(),
        }));
      }
    };

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const user = session?.user ?? null;
      setSupabaseStatus((prev) => ({
        ...prev,
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
      }));
      if (user) {
        const cloud = await loadCloudWorkspace(user.id);
        if (cloud.state) {
          skipNextCloudSave.current = true;
          setState(cloud.state);
          setSupabaseStatus((prev) => ({
            ...prev,
            lastCloudSync: new Date().toLocaleTimeString(),
          }));
        }
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Debounced sync to Supabase when authenticated
  useEffect(() => {
    if (!supabaseStatus.userId || !supabaseStatus.connected) return;
    if (skipNextCloudSave.current) {
      skipNextCloudSave.current = false;
      return;
    }
    const uid = supabaseStatus.userId;
    const timer = window.setTimeout(async () => {
      const { error } = await saveCloudWorkspace(uid, state);
      const logRes = await syncActivityEntriesToCloud(uid, state.activityLog);
      const errMsg = error || logRes.error;
      setSupabaseStatus((prev) => ({
        ...prev,
        lastCloudSync: errMsg ? prev.lastCloudSync : new Date().toLocaleTimeString(),
        error: errMsg,
      }));
    }, 800);

    return () => window.clearTimeout(timer);
  }, [state, supabaseStatus.userId, supabaseStatus.connected]);

  const signInCloud = useCallback(
    async (email: string, password: string) => {
      const res = await signInSupabaseEmail(email, password);
      if (res.error) {
        pushToast('error', `Supabase sign-in failed: ${res.error}`);
        return { ok: false, error: res.error };
      }
      pushToast('success', `Signed in to Supabase as ${res.user?.email ?? email}.`);
      return { ok: true };
    },
    [pushToast],
  );

  const signUpCloud = useCallback(
    async (email: string, password: string) => {
      const res = await signUpSupabaseEmail(email, password);
      if (res.error) {
        pushToast('error', `Supabase sign-up failed: ${res.error}`);
        return { ok: false, error: res.error };
      }
      if (res.needsConfirmation) {
        pushToast('info', 'Account created. Check your email to confirm before signing in.');
      } else {
        pushToast('success', `Account created & signed in as ${email}.`);
      }
      return { ok: true, needsConfirmation: res.needsConfirmation };
    },
    [pushToast],
  );

  const signOutCloud = useCallback(async () => {
    await signOutSupabase();
    pushToast('info', 'Signed out. Your changes are still saved on this device.');
  }, [pushToast]);

  const syncNowToCloud = useCallback(async () => {
    if (!supabaseStatus.userId) {
      pushToast('warning', 'Sign in under Settings to save your data online.');
      return;
    }
    const { error } = await saveCloudWorkspace(supabaseStatus.userId, state);
    const logRes = await syncActivityEntriesToCloud(supabaseStatus.userId, state.activityLog);
    const errMsg = error || logRes.error;
    if (errMsg) {
      pushToast('error', `Could not save online: ${errMsg}`);
      setSupabaseStatus((prev) => ({ ...prev, error: errMsg }));
    } else {
      const ts = new Date().toLocaleTimeString();
      setSupabaseStatus((prev) => ({ ...prev, lastCloudSync: ts, error: null }));
      pushToast('success', `Saved online at ${ts}.`);
    }
  }, [supabaseStatus.userId, state, pushToast]);

  return {
    state,
    activeView,
    focusedRecordId,
    setFocusedRecordId,
    isLoadingView,
    toasts,
    offlineMode,
    queuedSyncCount,
    crisisBanner,
    supabaseStatus,
    dismissToast,
    navigateTo,
    setActiveIncident,
    setOperatorRole,
    acknowledgeAlert,
    triggerDemoScenario,
    simulateEmergencyEvent,
    dismissCrisisBanner,
    toggleOfflineMode,
    logAuditEvent,
    refreshDemoFeeds,
    decideRecommendation,
    createDraftOrder,
    updateOrderStatus,
    createDeliveryRequest,
    assignVehicleToDelivery,
    updateDeliveryStatus,
    updateAutonomyPolicy,
    updateNotificationPrefs,
    toggleSimulatedError,
    resetToDemoBaseline,
    clearWorkspaceData,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNowToCloud,
  };
}
