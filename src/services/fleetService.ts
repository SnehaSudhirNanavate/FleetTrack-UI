/**
 * FleetTrack REST-Ready Service Layer
 *
 * Currently backed by the single internally consistent mock JSON dataset
 * (stored in localStorage for interactive Phase 1 review).
 *
 * To connect a real backend API later, set USE_REMOTE_API = true and
 * configure VITE_API_BASE_URL without changing UI components.
 */

import type { AlertItem, FuelLogEntry, SystemSettings, Vehicle } from '../types/fleet';
import {
  DEFAULT_SETTINGS,
  INITIAL_ALERTS,
  INITIAL_FUEL_LOGS,
  INITIAL_VEHICLES,
} from '../data/mockFleetData';

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  useRemoteApi: false,
  isMockData: true,
};

export const STORAGE_KEY = 'fleettrack_phase1_state_v1';

export interface FleetDatasetSnapshot {
  vehicles: Vehicle[];
  fuelLogs: FuelLogEntry[];
  alerts: AlertItem[];
  settings: SystemSettings;
  meta: {
    source: 'mock-json' | 'rest-api';
    generatedAt: string;
    note: string;
  };
}

// REST Endpoint Contract Registry (future integration blueprint)
export const ENDPOINTS = {
  vehicles: '/vehicles',
  vehicleById: (id: string) => `/vehicles/${id}`,
  archiveVehicle: (id: string) => `/vehicles/${id}/archive`,
  fuelLogs: '/fuel-logs',
  alerts: '/alerts',
  resolveAlert: (id: string) => `/alerts/${id}/resolve`,
  settings: '/settings/thresholds',
} as const;

export const fleetService = {
  loadSnapshot(): FleetDatasetSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FleetDatasetSnapshot;
        if (parsed && Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
          return {
            vehicles: parsed.vehicles,
            fuelLogs: parsed.fuelLogs ?? INITIAL_FUEL_LOGS,
            alerts: parsed.alerts ?? INITIAL_ALERTS,
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
            meta: {
              source: 'mock-json',
              generatedAt: parsed.meta?.generatedAt ?? new Date().toISOString(),
              note: 'Sample reference dataset — not live GPS or fuel telemetry.',
            },
          };
        }
      }
    } catch {
      // Fallback to clean mock seed
    }

    return {
      vehicles: INITIAL_VEHICLES,
      fuelLogs: INITIAL_FUEL_LOGS,
      alerts: INITIAL_ALERTS,
      settings: DEFAULT_SETTINGS,
      meta: {
        source: 'mock-json',
        generatedAt: '2026-12-15T19:25:00+05:30',
        note: 'Sample reference dataset — not live GPS or fuel telemetry.',
      },
    };
  },

  saveSnapshot(snapshot: Omit<FleetDatasetSnapshot, 'meta'>): void {
    try {
      const payload: FleetDatasetSnapshot = {
        ...snapshot,
        meta: {
          source: 'mock-json',
          generatedAt: new Date().toISOString(),
          note: 'Sample reference dataset — not live GPS or fuel telemetry.',
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  },

  clearSnapshot(): void {
    localStorage.removeItem(STORAGE_KEY);
  },

  /** Estimate fuel cost (INR) by fuel type using representative sample rates */
  estimateFuelCostInr(liters: number, fuelType: Vehicle['fuelType']): number {
    const ratePerUnit: Record<Vehicle['fuelType'], number> = {
      Diesel: 92,
      Petrol: 102,
      CNG: 82,
      EV: 12,
    };
    return Math.round(Math.abs(liters) * ratePerUnit[fuelType]);
  },

  getUnitRateLabel(fuelType: Vehicle['fuelType']): string {
    switch (fuelType) {
      case 'Diesel':
        return '₹92/L';
      case 'Petrol':
        return '₹102/L';
      case 'CNG':
        return '₹82/kg';
      case 'EV':
        return '₹12/kWh';
    }
  },
};
