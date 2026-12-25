export type VehicleStatus = 'Moving' | 'Idle' | 'Offline';
export type VehicleType = 'Truck' | 'Van' | 'Car' | 'Bus';
export type FuelType = 'Diesel' | 'Petrol' | 'CNG' | 'EV';
export type DateRangeKey = '7d' | '14d' | '30d';

export interface FuelHistoryPoint {
  date: string; // e.g., "Dec 9"
  isoDate: string; // e.g., "2026-12-09"
  fuelPct: number; // 0..100
  fuelLiters: number;
  consumedL: number;
  distanceKm: number;
  event?: 'refill' | 'drop' | 'alert';
}

export interface RoutePoint {
  lat: number;
  lng: number;
  timestamp: string;
  speedKmh: number;
  place: string;
  stopDurationMin?: number;
}

export interface Vehicle {
  id: string;
  vehicleNumber: string;
  type: VehicleType;
  fleet: string;
  make?: string;
  model?: string;
  makeModel?: string;
  year?: number;
  fuelType: FuelType;
  fuelCapacityL: number;
  currentFuelPct: number; // Single source of truth for %
  targetMileageKmL?: number;
  status: VehicleStatus;
  speedKmh: number;
  location: string;
  lat: number;
  lng: number;
  gpsDeviceId: string;
  gpsOnline: boolean;
  odometerKm: number;
  lastUpdated: string; // ISO string
  imageUrl?: string;
  archived?: boolean;
  fuelHistory: FuelHistoryPoint[]; // Daily points, last 30 days (latest === currentFuelPct)
  routeHistory: RoutePoint[];
}

export type FuelLogEventType = 'Refill' | 'Consumption' | 'Sudden Drop' | 'Low Fuel Alert';

export interface FuelLogEntry {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  timestamp: string; // ISO string
  eventType: FuelLogEventType;
  amountL: number; // Positive for refill, negative or absolute for drop/consumption
  fuelLevelAfterPct: number;
  fuelLevelAfterL: number;
  odometerKm: number;
  distanceKm: number;
  mileageKmL: number | null;
  costInr: number | null;
  location: string;
  notes?: string;
}

export type AlertCategory = 'Low Fuel' | 'GPS' | 'Overspeed' | 'Stopped' | 'Info';
export type AlertSeverity = 'High' | 'Medium' | 'Low' | 'Info';

export interface AlertItem {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  message: string;
  timestamp: string; // ISO string
  read: boolean;
  resolved: boolean;
  targetPath: string;
}

export interface SystemSettings {
  companyName: string;
  timeZone: string;
  mapProvider: 'OpenStreetMap' | 'Google Maps';
  distanceUnit: 'km' | 'mi';
  volumeUnit: 'L' | 'gal';
  currency: 'INR' | 'USD';
  lowFuelThresholdPct: number; // Default 20
  moderateFuelThresholdPct: number; // Default 50
  overspeedThresholdKmh: number; // Default 100
  idleTimeoutMins: number; // Default 30
  notifications: {
    email: boolean;
    sms: boolean;
    push: boolean;
    criticalOnlySms: boolean;
  };
  integrations: {
    gpsWebhookEnabled: boolean;
    fuelSensorSync: boolean;
    erpExportSync: boolean;
  };
}
