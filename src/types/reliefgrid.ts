export type NavSection =
  | 'overview'
  | 'map'
  | 'offline-maps'
  | 'safety-guide'
  | 'supplies'
  | 'deliveries'
  | 'agents'
  | 'activity'
  | 'settings';

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type IncidentStatus = 'Active - Escalating' | 'Active - Stabilizing' | 'Monitoring';
export type FeedConnectionStatus = 'connected' | 'delayed' | 'unavailable';

export type SupplyCategory =
  | 'Clean Water'
  | 'Food Kits'
  | 'Medical Supplies'
  | 'Shelter Kits'
  | 'Hygiene Kits';

export type StockStatus = 'Healthy' | 'Low Stock' | 'Unavailable';

export type OrderStatus =
  | 'Draft'
  | 'Awaiting Approval'
  | 'Reserved'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryStatus =
  | 'Unassigned'
  | 'Planned'
  | 'Awaiting Approval'
  | 'Ready'
  | 'In Transit'
  | 'Delayed'
  | 'Delivered'
  | 'Cancelled';

export type PriorityLevel = 'Critical' | 'High' | 'Standard';

export type VehicleStatus = 'Available' | 'In Transit' | 'Loading' | 'Maintenance';

export type AgentId =
  | 'hazard-monitor'
  | 'supply-matcher'
  | 'route-safety'
  | 'demand-triage'
  | 'dispatch-coordinator'
  | 'safety-audit';

export type AgentRunStatus = 'Active' | 'Awaiting Review' | 'Idle' | 'Flagged';

export interface Incident {
  id: string;
  name: string;
  code: string;
  status: IncidentStatus;
  region: string;
  startedAt: string;
  activePeriodLabel: string;
  summary: string;
  affectedPopulation: number;
  commandLead: string;
  isDemo: true;
}

export interface DataFeed {
  id: string;
  incidentId: string;
  kind: 'weather' | 'mapping' | 'supplier' | 'vehicle';
  name: string;
  sourceLabel: string;
  mode: 'DEMO' | 'DISCONNECTED';
  status: FeedConnectionStatus;
  lastUpdatedMinutesAgo: number;
  staleThresholdMinutes: number;
  note: string;
  adapterName: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface HazardZone {
  id: string;
  incidentId: string;
  name: string;
  hazardType: 'Floodwater' | 'Flash Flood Risk' | 'Landslide Zone' | 'Bridge Washout';
  severity: Severity;
  polygon: Point2D[];
  center: Point2D;
  waterLevelDeltaM?: number;
  updatedMinutesAgo: number;
  advisory: string;
}

export interface RoadSegment {
  id: string;
  incidentId: string;
  name: string;
  from: Point2D;
  to: Point2D;
  status: 'Open' | 'Caution' | 'Closed';
  closureReason?: string;
  intersectingHazardId?: string;
  updatedMinutesAgo: number;
}

export interface MapLocationNode {
  id: string;
  incidentId: string;
  kind: 'depot' | 'destination';
  name: string;
  sector: string;
  position: Point2D;
  populationServed?: number;
  statusNote: string;
}

export interface InventoryItem {
  id: string;
  supplierId: string;
  incidentId: string;
  name: string;
  category: SupplyCategory;
  unit: string;
  weightPerUnitKg: number;
  availableQty: number;
  reservedQty: number;
  minThreshold: number;
  lastConfirmedMinutesAgo: number;
}

export interface Supplier {
  id: string;
  incidentId: string;
  name: string;
  locationName: string;
  position: Point2D;
  operatingStatus: 'Open' | 'Limited' | 'Closed';
  lastConfirmationMinutesAgo: number;
  feedId: string;
  contactNote: string;
}

export interface Vehicle {
  id: string;
  incidentId: string;
  callsign: string;
  vehicleType: string;
  status: VehicleStatus;
  position: Point2D;
  maxCapacityKg: number;
  currentLoadKg: number;
  crewLabel: string;
  lastPingMinutesAgo: number;
  assignedDeliveryId?: string;
  locationLabel: string;
}

export interface OrderLineItem {
  inventoryItemId: string;
  itemName: string;
  category: SupplyCategory;
  quantity: number;
  unit: string;
  weightPerUnitKg: number;
}

export interface ReliefOrder {
  id: string;
  incidentId: string;
  requestId?: string;
  supplierId: string;
  destinationId: string;
  items: OrderLineItem[];
  totalWeightKg: number;
  status: OrderStatus;
  createdAtLabel: string;
  createdBy: string;
  notes: string;
}

export interface RouteStop {
  id: string;
  label: string;
  kind: 'supplier' | 'depot' | 'waypoint' | 'destination';
  position: Point2D;
  etaMinutesFromStart: number;
  status: 'Completed' | 'Next' | 'Pending' | 'Rerouted';
}

export interface DeliveryMission {
  id: string;
  incidentId: string;
  title: string;
  priority: PriorityLevel;
  destinationId: string;
  destinationName: string;
  supplierId?: string;
  supplierName?: string;
  orderId?: string;
  vehicleId?: string;
  items: OrderLineItem[];
  totalWeightKg: number;
  status: DeliveryStatus;
  etaMinutesEstimate: number | null;
  routeRisk: 'Safe' | 'Caution' | 'Blocked';
  routeWarnings: string[];
  stops: RouteStop[];
  responsibleAgent: AgentId;
  confidencePct: number;
  affectedByStaleFeed: boolean;
  timeline: {
    id: string;
    timeLabel: string;
    actor: string;
    detail: string;
  }[];
  affectedPopulation: number;
}

export interface OperationalAlert {
  id: string;
  incidentId: string;
  severity: Severity;
  title: string;
  source: string;
  timestampLabel: string;
  nextAction: string;
  targetView: NavSection;
  targetRecordId?: string;
  acknowledged: boolean;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  shortRole: string;
  status: AgentRunStatus;
  lastRunMinutesAgo: number;
  inputsMonitored: string[];
  latestFinding: string;
  autonomyNote: string;
}

export type SwarmAgentRole = 'SENTINEL' | 'ATLAS' | 'ORION';

export interface SwarmHandoffStep {
  agent: SwarmAgentRole;
  summary: string;
}

export interface AgentRecommendation {
  id: string;
  incidentId: string;
  agentId: AgentId;
  title: string;
  summary: string;
  explanation: string;
  evidence: string[];
  affectedRecordIds: string[];
  confidencePct: number;
  confidenceNote: string;
  timestampLabel: string;
  status: 'Pending Review' | 'Accepted' | 'Edited & Accepted' | 'Rejected';
  requiresHumanApproval: boolean;
  handoffTrace?: string;
  swarmSteps?: SwarmHandoffStep[];
  proposedAction: {
    type: 'assign-dispatch' | 'reroute-delivery' | 'reserve-supply' | 'reprioritize-request';
    deliveryId?: string;
    supplierId?: string;
    vehicleId?: string;
    newStops?: RouteStop[];
    newEtaMinutes?: number;
    newPriority?: PriorityLevel;
    routeWarnings?: string[];
  };
  decisionReason?: string;
}

export interface AgentEvent {
  id: string;
  incidentId: string;
  stepNumber: number;
  timestampLabel: string;
  agentId: AgentId;
  triggeredByAgentId?: AgentId;
  summary: string;
  affectedIds: string[];
}

export interface ActivityLogEntry {
  id: string;
  incidentId: string;
  timestampLabel: string;
  actor: string;
  actorType: 'agent' | 'operator' | 'system';
  agentId?: AgentId;
  severity: Severity;
  affectedRecord: string;
  action: string;
  outcome: 'Completed' | 'Pending Approval' | 'Accepted' | 'Rejected' | 'Flagged';
  details: string;
}

export interface AutonomyPolicy {
  autoRefreshHazardAssessments: boolean;
  autoPrioritizeRequests: boolean;
  autoProposeRoutesAndMatches: boolean;
  requireHumanApprovalForSupplierReservation: true;
  requireHumanApprovalForVehicleDispatch: true;
  requireHumanApprovalForExternalComms: true;
  staleFeedConfidencePenaltyPct: number;
}

export interface NotificationPrefs {
  alertOnCriticalHazards: boolean;
  alertOnStaleFeeds: boolean;
  alertOnDelayedDeliveries: boolean;
  alertOnAgentApprovals: boolean;
}

export interface IntegrationEndpoint {
  id: string;
  name: string;
  category: 'Weather & Hydrology' | 'GIS & Routing' | 'Supplier ERP' | 'Fleet Telemetry' | 'AI Inference';
  connectionState: 'DEMO_SIMULATED' | 'DISCONNECTED';
  adapterInterface: string;
  envVarHint: string;
  description: string;
}

export interface OperatorProfile {
  name: string;
  role: 'Emergency Coordinator' | 'Logistics Dispatcher' | 'Field Operations Lead';
  shiftLabel: string;
}

export interface ReliefGridState {
  activeIncidentId: string;
  operator: OperatorProfile;
  incidents: Incident[];
  feeds: DataFeed[];
  hazardZones: HazardZone[];
  roads: RoadSegment[];
  locations: MapLocationNode[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  alerts: OperationalAlert[];
  agents: AgentProfile[];
  recommendations: AgentRecommendation[];
  agentEvents: AgentEvent[];
  activityLog: ActivityLogEntry[];
  autonomyPolicy: AutonomyPolicy;
  notificationPrefs: NotificationPrefs;
  integrations: IntegrationEndpoint[];
  scenarioStep: number;
  lastSyncLabel: string;
  simulateErrorBanner: boolean;
}
