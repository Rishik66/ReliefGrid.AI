/**
 * Typed scenario seed datasets and metadata separated from UI components.
 */
import { createDemoBaselineState } from './demoData';

export interface ScenarioDescriptor {
  id: string;
  label: string;
  region: string;
  hazardFocus: string;
}

export const SCENARIO_CATALOG: readonly ScenarioDescriptor[] = [
  {
    id: 'inc-riverbend',
    label: 'Riverbend Flood Response',
    region: 'Lower Riverbend Basin (Districts 2–5)',
    hazardFocus: 'Floodwater & Bridge Washout',
  },
  {
    id: 'inc-northpass',
    label: 'Northpass Road Closure',
    region: 'Upper Northpass Valley',
    hazardFocus: 'Landslide & Mountain Detour',
  },
] as const;

export { createDemoBaselineState };
