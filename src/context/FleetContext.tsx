import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type {
  AlertItem,
  FuelLogEntry,
  FuelLogEventType,
  FuelType,
  SystemSettings,
  Vehicle,
  VehicleType,
} from '../types/fleet';
import {
  DEFAULT_SETTINGS,
  INITIAL_ALERTS,
  INITIAL_FUEL_LOGS,
  INITIAL_VEHICLES,
} from '../data/mockFleetData';
import { fleetService } from '../services/fleetService';
import { getFuelLiters, SAMPLE_NOW_ISO } from '../lib/utils';

interface StoredState {
  vehicles: Vehicle[];
  fuelLogs: FuelLogEntry[];
  alerts: AlertItem[];
  settings: SystemSettings;
}

export interface AddVehiclePayload {
  vehicleNumber: string;
  type: VehicleType;
  fleet: string;
  make?: string;
  model?: string;
  makeModel?: string;
  year?: number;
  fuelType: FuelType;
  fuelCapacityL: number;
  currentFuelPct?: number;
  targetMileageKmL?: number;
  gpsDeviceId: string;
  location?: string;
  odometerKm?: number;
  imageUrl?: string;
}

export interface LogFuelPayload {
  vehicleId: string;
  eventType: FuelLogEventType;
  amountL: number;
  odometerKm: number;
  costInr: number | null;
  location: string;
  notes?: string;
}

interface FleetContextValue {
  vehicles: Vehicle[]; // Non-archived vehicles by default
  allVehicles: Vehicle[]; // Includes archived
  fuelLogs: FuelLogEntry[];
  alerts: AlertItem[];
  settings: SystemSettings;
  unreadAlertCount: number;
  activeAlertCount: number;
  lowFuelVehicles: Vehicle[];
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  getVehicleById: (id: string) => Vehicle | undefined;
  addVehicle: (payload: AddVehiclePayload) => Vehicle;
  updateVehicle: (id: string, payload: Partial<AddVehiclePayload>) => void;
  toggleArchiveVehicle: (id: string) => void;
  logFuelEvent: (payload: LogFuelPayload) => void;
  markAlertRead: (id: string) => void;
  markAllAlertsRead: () => void;
  resolveAlert: (id: string) => void;
  updateSettings: (next: SystemSettings) => void;
  resetSettings: () => void;
  resetDemoData: () => void;
}

const FleetContext = createContext<FleetContextValue | null>(null);

function loadInitialState(): StoredState {
  const snap = fleetService.loadSnapshot();
  return {
    vehicles: snap.vehicles,
    fuelLogs: snap.fuelLogs,
    alerts: snap.alerts,
    settings: snap.settings,
  };
}

export const FleetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StoredState>(loadInitialState);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  useEffect(() => {
    fleetService.saveSnapshot(state);
  }, [state]);

  const activeVehicles = useMemo(
    () => state.vehicles.filter((v) => !v.archived),
    [state.vehicles]
  );

  const lowFuelVehicles = useMemo(
    () => activeVehicles.filter((v) => v.currentFuelPct < state.settings.lowFuelThresholdPct),
    [activeVehicles, state.settings.lowFuelThresholdPct]
  );

  const unreadAlertCount = useMemo(
    () => state.alerts.filter((a) => !a.read && !a.resolved).length,
    [state.alerts]
  );

  const activeAlertCount = useMemo(
    () => state.alerts.filter((a) => !a.resolved).length,
    [state.alerts]
  );

  const getVehicleById = (id: string) => state.vehicles.find((v) => v.id === id);

  const addVehicle = (payload: AddVehiclePayload): Vehicle => {
    const id = `v-${Date.now()}`;
    const fuelPct = payload.currentFuelPct ?? 100;
    const fuelLiters = getFuelLiters(fuelPct, payload.fuelCapacityL);
    const location = payload.location?.trim() || 'Bengaluru Depot, KA';
    const plate = payload.vehicleNumber.toUpperCase().replace(/\s+/g, '');

    // Build flat 30-day starter history ending at initial fuelPct
    const endDate = new Date('2026-12-15T19:00:00+05:30');
    const history = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(endDate);
      d.setDate(endDate.getDate() - (29 - idx));
      return {
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' }),
        isoDate: d.toISOString().slice(0, 10),
        fuelPct,
        fuelLiters,
        consumedL: 0,
        distanceKm: 0,
      };
    });

    const combinedMakeModel =
      [payload.make, payload.model].filter(Boolean).join(' ').trim() ||
      payload.makeModel?.trim() ||
      undefined;

    const newVehicle: Vehicle = {
      id,
      vehicleNumber: plate,
      type: payload.type,
      fleet: payload.fleet,
      make: payload.make?.trim() || undefined,
      model: payload.model?.trim() || undefined,
      makeModel: combinedMakeModel,
      year: payload.year || undefined,
      fuelType: payload.fuelType,
      fuelCapacityL: payload.fuelCapacityL,
      currentFuelPct: fuelPct,
      targetMileageKmL: payload.targetMileageKmL,
      status: 'Idle',
      speedKmh: 0,
      location,
      lat: 12.9716 + (Math.random() - 0.5) * 0.08,
      lng: 77.5946 + (Math.random() - 0.5) * 0.08,
      gpsDeviceId: payload.gpsDeviceId.toUpperCase().trim(),
      gpsOnline: true,
      odometerKm: payload.odometerKm ?? 0,
      lastUpdated: SAMPLE_NOW_ISO,
      imageUrl: payload.imageUrl,
      archived: false,
      fuelHistory: history,
      routeHistory: [
        {
          lat: 12.9716,
          lng: 77.5946,
          timestamp: SAMPLE_NOW_ISO,
          speedKmh: 0,
          place: location,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      vehicles: [newVehicle, ...prev.vehicles],
      alerts: [
        {
          id: `al-${Date.now()}`,
          vehicleId: id,
          vehicleNumber: plate,
          category: 'Info',
          severity: 'Info',
          title: `Vehicle Added — ${plate}`,
          message: `Registered ${payload.type} (${payload.fuelCapacityL} L ${payload.fuelType}) with GPS ${newVehicle.gpsDeviceId}.`,
          timestamp: SAMPLE_NOW_ISO,
          read: true,
          resolved: true,
          targetPath: `/vehicles/${id}`,
        },
        ...prev.alerts,
      ],
    }));

    toast.success(`Vehicle ${plate} added to fleet`, {
      description: `Assigned to ${payload.fleet} · ${payload.fuelCapacityL} L ${payload.fuelType}`,
    });

    return newVehicle;
  };

  const updateVehicle = (id: string, payload: Partial<AddVehiclePayload>) => {
    setState((prev) => {
      const nextVehicles = prev.vehicles.map((v) => {
        if (v.id !== id) return v;
        const nextCapacity = payload.fuelCapacityL ?? v.fuelCapacityL;
        const nextPct = payload.currentFuelPct ?? v.currentFuelPct;
        const nextLiters = getFuelLiters(nextPct, nextCapacity);
        const updatedHistory = v.fuelHistory.map((pt, i, arr) =>
          i === arr.length - 1 ? { ...pt, fuelPct: nextPct, fuelLiters: nextLiters } : pt
        );
        const nextMake = payload.make !== undefined ? payload.make.trim() || undefined : v.make;
        const nextModel = payload.model !== undefined ? payload.model.trim() || undefined : v.model;
        const combinedMakeModel =
          [nextMake, nextModel].filter(Boolean).join(' ').trim() ||
          (payload.makeModel !== undefined ? payload.makeModel.trim() || undefined : v.makeModel);
        return {
          ...v,
          vehicleNumber: payload.vehicleNumber
            ? payload.vehicleNumber.toUpperCase().replace(/\s+/g, '')
            : v.vehicleNumber,
          type: payload.type ?? v.type,
          fleet: payload.fleet ?? v.fleet,
          make: nextMake,
          model: nextModel,
          makeModel: combinedMakeModel,
          year: payload.year !== undefined ? payload.year : v.year,
          fuelType: payload.fuelType ?? v.fuelType,
          fuelCapacityL: nextCapacity,
          currentFuelPct: nextPct,
          targetMileageKmL:
            payload.targetMileageKmL !== undefined ? payload.targetMileageKmL : v.targetMileageKmL,
          gpsDeviceId: payload.gpsDeviceId
            ? payload.gpsDeviceId.toUpperCase().trim()
            : v.gpsDeviceId,
          location: payload.location !== undefined ? payload.location.trim() || v.location : v.location,
          odometerKm: payload.odometerKm ?? v.odometerKm,
          imageUrl: payload.imageUrl !== undefined ? payload.imageUrl : v.imageUrl,
          lastUpdated: SAMPLE_NOW_ISO,
          fuelHistory: updatedHistory,
        };
      });
      return { ...prev, vehicles: nextVehicles };
    });

    toast.success('Vehicle information updated');
  };

  const toggleArchiveVehicle = (id: string) => {
    const target = state.vehicles.find((v) => v.id === id);
    if (!target) return;
    const willArchive = !target.archived;
    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, archived: willArchive } : v)),
    }));
    toast.success(
      willArchive
        ? `${target.vehicleNumber} archived from active fleet`
        : `${target.vehicleNumber} restored to active fleet`
    );
  };

  const logFuelEvent = (payload: LogFuelPayload) => {
    const vehicle = state.vehicles.find((v) => v.id === payload.vehicleId);
    if (!vehicle) return;

    const currentL = getFuelLiters(vehicle.currentFuelPct, vehicle.fuelCapacityL);
    const signedDelta = payload.eventType === 'Refill' ? Math.abs(payload.amountL) : -Math.abs(payload.amountL);
    const nextL = Math.max(0, Math.min(vehicle.fuelCapacityL, Math.round((currentL + signedDelta) * 10) / 10));
    const nextPct = Math.round((nextL / vehicle.fuelCapacityL) * 100);
    const distDiff = Math.max(0, payload.odometerKm - vehicle.odometerKm);
    const mileageKmL =
      distDiff > 0 && Math.abs(payload.amountL) > 0
        ? Math.round((distDiff / Math.abs(payload.amountL)) * 10) / 10
        : null;

    const newLog: FuelLogEntry = {
      id: `fl-${Date.now()}`,
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.vehicleNumber,
      timestamp: SAMPLE_NOW_ISO,
      eventType: payload.eventType,
      amountL: signedDelta,
      fuelLevelAfterPct: nextPct,
      fuelLevelAfterL: nextL,
      odometerKm: Math.max(vehicle.odometerKm, payload.odometerKm),
      distanceKm: distDiff,
      mileageKmL,
      costInr: payload.costInr,
      location: payload.location.trim() || vehicle.location,
      notes: payload.notes?.trim() || undefined,
    };

    const newAlerts: AlertItem[] = [];
    if (payload.eventType === 'Refill') {
      newAlerts.push({
        id: `al-${Date.now()}-r`,
        vehicleId: vehicle.id,
        vehicleNumber: vehicle.vehicleNumber,
        category: 'Info',
        severity: 'Info',
        title: `Fuel Refilled — ${vehicle.vehicleNumber}`,
        message: `Added ${Math.abs(payload.amountL)} L. Level is now ${nextPct}% (${nextL} L / ${vehicle.fuelCapacityL} L).`,
        timestamp: SAMPLE_NOW_ISO,
        read: true,
        resolved: true,
        targetPath: `/fuel-monitoring?vehicleId=${vehicle.id}`,
      });
    } else if (nextPct < state.settings.lowFuelThresholdPct) {
      newAlerts.push({
        id: `al-${Date.now()}-l`,
        vehicleId: vehicle.id,
        vehicleNumber: vehicle.vehicleNumber,
        category: 'Low Fuel',
        severity: 'High',
        title: `Low Fuel Alert — ${vehicle.vehicleNumber}`,
        message: `Fuel level dropped to ${nextPct}% (${nextL} L / ${vehicle.fuelCapacityL} L) — below ${state.settings.lowFuelThresholdPct}% threshold.`,
        timestamp: SAMPLE_NOW_ISO,
        read: false,
        resolved: false,
        targetPath: `/fuel-monitoring?vehicleId=${vehicle.id}`,
      });
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => {
        if (v.id !== vehicle.id) return v;
        const nextHistory = v.fuelHistory.map((pt, i, arr) =>
          i === arr.length - 1
            ? {
                ...pt,
                fuelPct: nextPct,
                fuelLiters: nextL,
                consumedL:
                  payload.eventType !== 'Refill'
                    ? Math.round((pt.consumedL + Math.abs(payload.amountL)) * 10) / 10
                    : pt.consumedL,
                distanceKm: pt.distanceKm + distDiff,
                event: payload.eventType === 'Refill' ? 'refill' : payload.eventType === 'Sudden Drop' ? 'drop' : pt.event,
              }
            : pt
        );
        return {
          ...v,
          currentFuelPct: nextPct,
          odometerKm: Math.max(v.odometerKm, payload.odometerKm),
          lastUpdated: SAMPLE_NOW_ISO,
          fuelHistory: nextHistory,
        };
      }),
      fuelLogs: [newLog, ...prev.fuelLogs],
      alerts: [...newAlerts, ...prev.alerts],
    }));

    toast.success(`${payload.eventType} logged for ${vehicle.vehicleNumber}`, {
      description: `Fuel level updated to ${nextPct}% (${nextL} L / ${vehicle.fuelCapacityL} L)`,
    });
  };

  const markAlertRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === id ? { ...a, read: true } : a)),
    }));
  };

  const markAllAlertsRead = () => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => ({ ...a, read: true })),
    }));
    toast.success('All alerts marked as read');
  };

  const resolveAlert = (id: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === id ? { ...a, read: true, resolved: true } : a)),
    }));
    toast.success('Alert resolved');
  };

  const updateSettings = (next: SystemSettings) => {
    setState((prev) => ({ ...prev, settings: next }));
    toast.success('Settings saved', {
      description: 'Alert thresholds and display preferences are now active across all modules.',
    });
  };

  const resetSettings = () => {
    setState((prev) => ({ ...prev, settings: DEFAULT_SETTINGS }));
    toast.info('Settings reset to defaults');
  };

  const resetDemoData = () => {
    fleetService.clearSnapshot();
    setState({
      vehicles: INITIAL_VEHICLES,
      fuelLogs: INITIAL_FUEL_LOGS,
      alerts: INITIAL_ALERTS,
      settings: DEFAULT_SETTINGS,
    });
    toast.info('Sample fleet dataset restored');
  };

  return (
    <FleetContext.Provider
      value={{
        vehicles: activeVehicles,
        allVehicles: state.vehicles,
        fuelLogs: state.fuelLogs,
        alerts: state.alerts,
        settings: state.settings,
        unreadAlertCount,
        activeAlertCount,
        lowFuelVehicles,
        globalSearchQuery,
        setGlobalSearchQuery,
        getVehicleById,
        addVehicle,
        updateVehicle,
        toggleArchiveVehicle,
        logFuelEvent,
        markAlertRead,
        markAllAlertsRead,
        resolveAlert,
        updateSettings,
        resetSettings,
        resetDemoData,
      }}
    >
      {children}
    </FleetContext.Provider>
  );
};

export function useFleet() {
  const ctx = useContext(FleetContext);
  if (!ctx) throw new Error('useFleet must be used inside FleetProvider');
  return ctx;
}
