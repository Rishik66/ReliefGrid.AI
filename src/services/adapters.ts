import type {
  DataFeed,
  HazardZone,
  IntegrationEndpoint,
  InventoryItem,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';

/**
 * Explicit service adapter interfaces so external APIs (e.g. NWS/NOAA hydrology,
 * commercial routing/GIS, supplier ERP webhooks, and fleet GPS) can be wired in
 * via backend proxies without modifying UI components or pretending demo feeds are live.
 */
export interface WeatherFeedAdapter {
  readonly adapterName: string;
  readonly isSimulated: boolean;
  getFeedMetadata(incidentId: string): Promise<DataFeed>;
  getHazardZones(incidentId: string): Promise<HazardZone[]>;
}

export interface MappingFeedAdapter {
  readonly adapterName: string;
  readonly isSimulated: boolean;
  getFeedMetadata(incidentId: string): Promise<DataFeed>;
  getRoadSegments(incidentId: string): Promise<RoadSegment[]>;
}

export interface SupplierFeedAdapter {
  readonly adapterName: string;
  readonly isSimulated: boolean;
  getFeedMetadata(incidentId: string): Promise<DataFeed>;
  getSuppliersAndInventory(
    incidentId: string,
  ): Promise<{ suppliers: Supplier[]; inventory: InventoryItem[] }>;
}

export interface VehicleTelemetryAdapter {
  readonly adapterName: string;
  readonly isSimulated: boolean;
  getFeedMetadata(incidentId: string): Promise<DataFeed>;
  getVehicles(incidentId: string): Promise<Vehicle[]>;
}

export class DemoWeatherFeedAdapter implements WeatherFeedAdapter {
  readonly adapterName = 'DemoWeatherFeedAdapter (Synthetic HydroMet)';
  readonly isSimulated = true;
  private feeds: DataFeed[];
  private zones: HazardZone[];

  constructor(feeds: DataFeed[], zones: HazardZone[]) {
    this.feeds = feeds;
    this.zones = zones;
  }

  async getFeedMetadata(incidentId: string): Promise<DataFeed> {
    const found = this.feeds.find(
      (f) => f.incidentId === incidentId && f.kind === 'weather',
    );
    if (!found) {
      throw new Error(`No demo weather feed configured for incident ${incidentId}`);
    }
    return found;
  }

  async getHazardZones(incidentId: string): Promise<HazardZone[]> {
    return this.zones.filter((z) => z.incidentId === incidentId);
  }
}

export class DemoMappingFeedAdapter implements MappingFeedAdapter {
  readonly adapterName = 'DemoMappingFeedAdapter (Schematic Graph)';
  readonly isSimulated = true;
  private feeds: DataFeed[];
  private roads: RoadSegment[];

  constructor(feeds: DataFeed[], roads: RoadSegment[]) {
    this.feeds = feeds;
    this.roads = roads;
  }

  async getFeedMetadata(incidentId: string): Promise<DataFeed> {
    const found = this.feeds.find(
      (f) => f.incidentId === incidentId && f.kind === 'mapping',
    );
    if (!found) {
      throw new Error(`No demo mapping feed configured for incident ${incidentId}`);
    }
    return found;
  }

  async getRoadSegments(incidentId: string): Promise<RoadSegment[]> {
    return this.roads.filter((r) => r.incidentId === incidentId);
  }
}

export class DemoSupplierFeedAdapter implements SupplierFeedAdapter {
  readonly adapterName = 'DemoSupplierFeedAdapter (Local Registry Sim)';
  readonly isSimulated = true;
  private feeds: DataFeed[];
  private suppliers: Supplier[];
  private inventory: InventoryItem[];

  constructor(feeds: DataFeed[], suppliers: Supplier[], inventory: InventoryItem[]) {
    this.feeds = feeds;
    this.suppliers = suppliers;
    this.inventory = inventory;
  }

  async getFeedMetadata(incidentId: string): Promise<DataFeed> {
    const found = this.feeds.find(
      (f) => f.incidentId === incidentId && f.kind === 'supplier',
    );
    if (!found) {
      throw new Error(`No demo supplier feed configured for incident ${incidentId}`);
    }
    return found;
  }

  async getSuppliersAndInventory(
    incidentId: string,
  ): Promise<{ suppliers: Supplier[]; inventory: InventoryItem[] }> {
    return {
      suppliers: this.suppliers.filter((s) => s.incidentId === incidentId),
      inventory: this.inventory.filter((i) => i.incidentId === incidentId),
    };
  }
}

export class DemoVehicleTelemetryAdapter implements VehicleTelemetryAdapter {
  readonly adapterName = 'DemoVehicleTelemetryAdapter (Simulated GPS)';
  readonly isSimulated = true;
  private feeds: DataFeed[];
  private vehicles: Vehicle[];

  constructor(feeds: DataFeed[], vehicles: Vehicle[]) {
    this.feeds = feeds;
    this.vehicles = vehicles;
  }

  async getFeedMetadata(incidentId: string): Promise<DataFeed> {
    const found = this.feeds.find(
      (f) => f.incidentId === incidentId && f.kind === 'vehicle',
    );
    if (!found) {
      throw new Error(`No demo vehicle feed configured for incident ${incidentId}`);
    }
    return found;
  }

  async getVehicles(incidentId: string): Promise<Vehicle[]> {
    return this.vehicles.filter((v) => v.incidentId === incidentId);
  }
}

export const INITIAL_INTEGRATIONS: IntegrationEndpoint[] = [
  {
    id: 'int-weather',
    name: 'Regional Hydrology & Weather Alerts',
    category: 'Weather & Hydrology',
    connectionState: 'DEMO_SIMULATED',
    adapterInterface: 'WeatherFeedAdapter',
    envVarHint: 'RELIEFGRID_WEATHER_PROXY_URL',
    description:
      'Currently bound to DemoWeatherFeedAdapter. Connect an authenticated backend proxy for live river gauge and CAP weather alerts.',
  },
  {
    id: 'int-mapping',
    name: 'Road Closure & Schematic Routing Service',
    category: 'GIS & Routing',
    connectionState: 'DEMO_SIMULATED',
    adapterInterface: 'MappingFeedAdapter',
    envVarHint: 'RELIEFGRID_GIS_PROXY_URL',
    description:
      'Currently rendering a self-contained schematic vector graph. Live DOT road closures and turn-by-turn routing are not connected.',
  },
  {
    id: 'int-supplier',
    name: 'Supplier Inventory & Reservation ERP',
    category: 'Supplier ERP',
    connectionState: 'DEMO_SIMULATED',
    adapterInterface: 'SupplierFeedAdapter',
    envVarHint: 'RELIEFGRID_SUPPLIER_API_PROXY',
    description:
      'Simulates regional warehouse stock locally. Real inventory reservations require signed server-side credentials.',
  },
  {
    id: 'int-fleet',
    name: 'Fleet GPS & Radio Telemetry',
    category: 'Fleet Telemetry',
    connectionState: 'DEMO_SIMULATED',
    adapterInterface: 'VehicleTelemetryAdapter',
    envVarHint: 'RELIEFGRID_TELEMETRY_STREAM_URL',
    description:
      'Uses synthetic vehicle coordinates and pings. Connect a secure fleet telematics gateway for live truck tracking.',
  },
  {
    id: 'int-ai',
    name: 'External LLM / Reasoning Backend',
    category: 'AI Inference',
    connectionState: 'DISCONNECTED',
    adapterInterface: 'AgentReasoningBackend',
    envVarHint: 'RELIEFGRID_AGENT_SERVER_URL',
    description:
      'Disconnected. All 6 coordination agents currently run deterministic local rules in demo mode with zero external model calls.',
  },
];
