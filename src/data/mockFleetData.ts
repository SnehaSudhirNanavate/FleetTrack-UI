import type {
  AlertItem,
  FuelHistoryPoint,
  FuelLogEntry,
  FuelType,
  RoutePoint,
  SystemSettings,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '../types/fleet';
import { getFuelLiters } from '../lib/utils';

// Default system settings matching audit recommendations
export const DEFAULT_SETTINGS: SystemSettings = {
  companyName: 'Sunvarun FleetTrack Solutions',
  timeZone: 'Asia/Kolkata',
  mapProvider: 'OpenStreetMap',
  distanceUnit: 'km',
  volumeUnit: 'L',
  currency: 'INR',
  lowFuelThresholdPct: 20,
  moderateFuelThresholdPct: 50,
  overspeedThresholdKmh: 100,
  idleTimeoutMins: 30,
  notifications: {
    email: true,
    sms: true,
    push: true,
    criticalOnlySms: true,
  },
  integrations: {
    gpsWebhookEnabled: true,
    fuelSensorSync: true,
    erpExportSync: false,
  },
};

// Deterministic pseudo-random helper so sample data is stable across refreshes
function seeded(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

// Generate 30 days of daily fuel history ending on Dec 15, 2026 with final point === currentFuelPct
function generateFuelHistory(
  seedBase: number,
  currentFuelPct: number,
  capacityL: number,
  type: VehicleType,
  hadRecentRefill = false
): FuelHistoryPoint[] {
  const days = 30;
  const endDate = new Date('2026-12-15T19:00:00+05:30');
  const rawPct: number[] = new Array(days).fill(currentFuelPct);
  const events: Record<number, 'refill' | 'drop' | 'alert'> = {};

  // Walk backwards from Dec 15 so latest value is strictly guaranteed to match currentFuelPct
  let level = currentFuelPct;
  for (let i = days - 1; i >= 0; i--) {
    rawPct[i] = Math.round(level);
    if (i === days - 1) {
      if (currentFuelPct < 20) events[i] = 'alert';
      if (hadRecentRefill) events[i] = 'refill';
    }
    if (i > 0) {
      // Simulate consumption going forward (so going backward adds fuel or removes refill)
      if (hadRecentRefill && i === days - 1) {
        level = Math.max(24, level - 36);
      } else {
        const dailyDropPct = 5 + seeded(seedBase + i * 3) * 8;
        if (level + dailyDropPct > 94) {
          // A refill happened around day i
          events[i] = 'refill';
          level = 25 + seeded(seedBase + i * 7) * 20;
        } else {
          level = level + dailyDropPct;
        }
      }
    }
  }

  // Average mileage by vehicle type
  const baseMileage =
    type === 'Truck' ? 4.8 : type === 'Bus' ? 4.2 : type === 'Van' ? 9.6 : 15.2;

  return rawPct.map((pct, idx) => {
    const d = new Date(endDate);
    d.setDate(endDate.getDate() - (days - 1 - idx));
    const dateLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
    const isoDate = d.toISOString().slice(0, 10);
    const consumptionFactor = 0.75 + seeded(seedBase + idx * 11) * 0.5;
    const baseDailyDist = type === 'Truck' ? 68 : type === 'Bus' ? 75 : type === 'Van' ? 54 : 42;
    const distanceKm = Math.round(baseDailyDist * consumptionFactor);
    const consumedL = Math.round((distanceKm / (baseMileage * (0.9 + seeded(seedBase + idx * 13) * 0.2))) * 10) / 10;

    return {
      date: dateLabel,
      isoDate,
      fuelPct: idx === days - 1 ? currentFuelPct : pct,
      fuelLiters: getFuelLiters(idx === days - 1 ? currentFuelPct : pct, capacityL),
      consumedL,
      distanceKm,
      event: events[idx],
    };
  });
}

function generateRouteHistory(
  baseLat: number,
  baseLng: number,
  place: string,
  status: VehicleStatus,
  speedKmh: number
): RoutePoint[] {
  const waypoints = [
    { dLat: -0.055, dLng: -0.068, time: '2026-12-15T14:15:00+05:30', label: `${place} Depot`, stop: 12 },
    { dLat: -0.038, dLng: -0.042, time: '2026-12-15T15:30:00+05:30', label: `Outer Ring Rd, ${place}`, stop: 0 },
    { dLat: -0.021, dLng: -0.019, time: '2026-12-15T16:40:00+05:30', label: `Industrial Hub, ${place}`, stop: 25 },
    { dLat: -0.008, dLng: -0.006, time: '2026-12-15T18:05:00+05:30', label: `NH Bypass, ${place}`, stop: 0 },
    { dLat: 0, dLng: 0, time: '2026-12-15T19:24:00+05:30', label: `${place}`, stop: status === 'Idle' ? 32 : 0 },
  ];

  return waypoints.map((wp, idx) => ({
    lat: Number((baseLat + wp.dLat).toFixed(5)),
    lng: Number((baseLng + wp.dLng).toFixed(5)),
    timestamp: wp.time,
    speedKmh: idx === waypoints.length - 1 ? speedKmh : wp.stop > 0 ? 0 : Math.max(28, speedKmh - 8 + idx * 3),
    place: wp.label,
    stopDurationMin: wp.stop || undefined,
  }));
}

interface RawVehicleSeed {
  id: string;
  vehicleNumber: string;
  type: VehicleType;
  fleet: string;
  makeModel: string;
  year: number;
  fuelType: FuelType;
  fuelCapacityL: number;
  currentFuelPct: number;
  status: VehicleStatus;
  speedKmh: number;
  location: string;
  lat: number;
  lng: number;
  gpsDeviceId: string;
  gpsOnline: boolean;
  odometerKm: number;
  lastUpdated: string;
  targetMileageKmL: number;
  refilled?: boolean;
}

// 24 vehicles: 16 Moving · 4 Idle · 4 Offline · 3 Low Fuel (<20%)
const RAW_VEHICLES: RawVehicleSeed[] = [
  {
    id: 'v-01', vehicleNumber: 'KA01AB1234', type: 'Truck', fleet: 'Fleet A', makeModel: 'Tata Prima 5530.S', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 200, currentFuelPct: 78, status: 'Moving', speedKmh: 62,
    location: 'Bengaluru, KA', lat: 12.9716, lng: 77.5946, gpsDeviceId: 'GT123456', gpsOnline: true,
    odometerKm: 48210, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 5.2,
  },
  {
    id: 'v-02', vehicleNumber: 'KA02CD5678', type: 'Van', fleet: 'Fleet A', makeModel: 'Force Traveller Delivery', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 80, currentFuelPct: 30, status: 'Idle', speedKmh: 0,
    location: 'Tumkur, KA', lat: 13.3379, lng: 77.1173, gpsDeviceId: 'GT123457', gpsOnline: true,
    odometerKm: 61540, lastUpdated: '2026-12-15T19:22:00+05:30', targetMileageKmL: 10.0,
  },
  {
    id: 'v-03', vehicleNumber: 'KA03EF9012', type: 'Car', fleet: 'Fleet B', makeModel: 'Maruti Suzuki Dzire Tour', year: 2023,
    fuelType: 'Petrol', fuelCapacityL: 60, currentFuelPct: 15, status: 'Offline', speedKmh: 0,
    location: 'Mysuru, KA', lat: 12.2958, lng: 76.6394, gpsDeviceId: 'GT123458', gpsOnline: false,
    odometerKm: 39820, lastUpdated: '2026-12-15T19:20:00+05:30', targetMileageKmL: 16.0,
  },
  {
    id: 'v-04', vehicleNumber: 'KA04GH3456', type: 'Truck', fleet: 'Fleet A', makeModel: 'Ashok Leyland Ecomet 1615', year: 2025,
    fuelType: 'Diesel', fuelCapacityL: 250, currentFuelPct: 92, status: 'Moving', speedKmh: 48,
    location: 'Hassan, KA', lat: 13.0033, lng: 76.1004, gpsDeviceId: 'GT123459', gpsOnline: true,
    odometerKm: 22430, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 5.0, refilled: true,
  },
  {
    id: 'v-05', vehicleNumber: 'KA05IJ7890', type: 'Van', fleet: 'Fleet B', makeModel: 'Tata Winger Cargo', year: 2022,
    fuelType: 'Diesel', fuelCapacityL: 75, currentFuelPct: 52, status: 'Offline', speedKmh: 0,
    location: 'Mandya, KA', lat: 12.5218, lng: 76.8951, gpsDeviceId: 'GT123460', gpsOnline: false,
    odometerKm: 74910, lastUpdated: '2026-12-15T18:25:00+05:30', targetMileageKmL: 9.8,
  },
  {
    id: 'v-06', vehicleNumber: 'KA06KL1122', type: 'Truck', fleet: 'Fleet A', makeModel: 'Eicher Pro 2095XP', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 190, currentFuelPct: 68, status: 'Moving', speedKmh: 58,
    location: 'Electronic City, Bengaluru', lat: 12.8452, lng: 77.6602, gpsDeviceId: 'GT123461', gpsOnline: true,
    odometerKm: 53120, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 5.1,
  },
  {
    id: 'v-07', vehicleNumber: 'KA07MN3344', type: 'Van', fleet: 'Fleet B', makeModel: 'Mahindra Bolero Pik-Up', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 60, currentFuelPct: 44, status: 'Moving', speedKmh: 46,
    location: 'Whitefield, Bengaluru', lat: 12.9698, lng: 77.7499, gpsDeviceId: 'GT123462', gpsOnline: true,
    odometerKm: 41080, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 10.2,
  },
  {
    id: 'v-08', vehicleNumber: 'KA08OP5566', type: 'Car', fleet: 'Fleet C', makeModel: 'Toyota Etios Liva', year: 2022,
    fuelType: 'Petrol', fuelCapacityL: 45, currentFuelPct: 81, status: 'Moving', speedKmh: 66,
    location: 'Yelahanka, Bengaluru', lat: 13.1007, lng: 77.5963, gpsDeviceId: 'GT123463', gpsOnline: true,
    odometerKm: 67890, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 15.5,
  },
  {
    id: 'v-09', vehicleNumber: 'KA09QR6789', type: 'Truck', fleet: 'Fleet A', makeModel: 'BharatBenz 1617R', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 220, currentFuelPct: 18, status: 'Moving', speedKmh: 52,
    location: 'Kolar, KA', lat: 13.1367, lng: 78.1291, gpsDeviceId: 'GT123464', gpsOnline: true,
    odometerKm: 88340, lastUpdated: '2026-12-15T19:22:00+05:30', targetMileageKmL: 4.9,
  },
  {
    id: 'v-10', vehicleNumber: 'KA10ST9081', type: 'Bus', fleet: 'Fleet C', makeModel: 'Tata Starbus Ultra', year: 2024,
    fuelType: 'CNG', fuelCapacityL: 180, currentFuelPct: 63, status: 'Moving', speedKmh: 44,
    location: 'Peenya, Bengaluru', lat: 13.0285, lng: 77.5197, gpsDeviceId: 'GT123465', gpsOnline: true,
    odometerKm: 35600, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 4.6,
  },
  {
    id: 'v-11', vehicleNumber: 'KA11UV2345', type: 'Van', fleet: 'Fleet B', makeModel: 'Force Traveller 3350', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 70, currentFuelPct: 37, status: 'Idle', speedKmh: 0,
    location: 'Hoskote, KA', lat: 13.0706, lng: 77.7981, gpsDeviceId: 'GT123466', gpsOnline: true,
    odometerKm: 29140, lastUpdated: '2026-12-15T19:19:00+05:30', targetMileageKmL: 9.5,
  },
  {
    id: 'v-12', vehicleNumber: 'KA12WX4567', type: 'Car', fleet: 'Fleet C', makeModel: 'Hyundai Aura CNG', year: 2024,
    fuelType: 'CNG', fuelCapacityL: 55, currentFuelPct: 74, status: 'Moving', speedKmh: 55,
    location: 'Hebbal, Bengaluru', lat: 13.0358, lng: 77.597, gpsDeviceId: 'GT123467', gpsOnline: true,
    odometerKm: 19450, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 16.5,
  },
  {
    id: 'v-13', vehicleNumber: 'KA13YZ7788', type: 'Truck', fleet: 'Fleet A', makeModel: 'Tata LPT 1918', year: 2022,
    fuelType: 'Diesel', fuelCapacityL: 240, currentFuelPct: 59, status: 'Moving', speedKmh: 60,
    location: 'Nelamangala, KA', lat: 13.0998, lng: 77.3924, gpsDeviceId: 'GT123468', gpsOnline: true,
    odometerKm: 112300, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 4.8,
  },
  {
    id: 'v-14', vehicleNumber: 'KA14BB2210', type: 'Van', fleet: 'Fleet B', makeModel: 'Mahindra Supro Profit', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 55, currentFuelPct: 14, status: 'Idle', speedKmh: 0,
    location: 'Ramanagara, KA', lat: 12.715, lng: 77.2813, gpsDeviceId: 'GT123469', gpsOnline: true,
    odometerKm: 44780, lastUpdated: '2026-12-15T19:16:00+05:30', targetMileageKmL: 10.5,
  },
  {
    id: 'v-15', vehicleNumber: 'KA15CC3311', type: 'Truck', fleet: 'Fleet A', makeModel: 'Eicher Pro 3019', year: 2025,
    fuelType: 'Diesel', fuelCapacityL: 210, currentFuelPct: 86, status: 'Moving', speedKmh: 59,
    location: 'Doddaballapura, KA', lat: 13.2957, lng: 77.5378, gpsDeviceId: 'GT123470', gpsOnline: true,
    odometerKm: 16210, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 5.0,
  },
  {
    id: 'v-16', vehicleNumber: 'KA16DD4422', type: 'Car', fleet: 'Fleet C', makeModel: 'Tata Tigor EV Fleet', year: 2024,
    fuelType: 'EV', fuelCapacityL: 60, currentFuelPct: 69, status: 'Moving', speedKmh: 51,
    location: 'Koramangala, Bengaluru', lat: 12.9352, lng: 77.6245, gpsDeviceId: 'GT123471', gpsOnline: true,
    odometerKm: 28110, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 15.0,
  },
  {
    id: 'v-17', vehicleNumber: 'KA17EE5533', type: 'Truck', fleet: 'Fleet A', makeModel: 'Ashok Leyland 2820', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 260, currentFuelPct: 48, status: 'Offline', speedKmh: 0,
    location: 'Chikkaballapur, KA', lat: 13.4355, lng: 77.7315, gpsDeviceId: 'GT123472', gpsOnline: false,
    odometerKm: 93210, lastUpdated: '2026-12-15T17:45:00+05:30', targetMileageKmL: 4.6,
  },
  {
    id: 'v-18', vehicleNumber: 'KA18FF6644', type: 'Van', fleet: 'Fleet B', makeModel: 'Tata Ace Gold Diesel', year: 2023,
    fuelType: 'Diesel', fuelCapacityL: 50, currentFuelPct: 64, status: 'Moving', speedKmh: 42,
    location: 'Banashankari, Bengaluru', lat: 12.9255, lng: 77.5468, gpsDeviceId: 'GT123473', gpsOnline: true,
    odometerKm: 37900, lastUpdated: '2026-12-15T19:22:00+05:30', targetMileageKmL: 11.2,
  },
  {
    id: 'v-19', vehicleNumber: 'KA19GG7755', type: 'Bus', fleet: 'Fleet C', makeModel: 'Ashok Leyland Oyster', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 160, currentFuelPct: 71, status: 'Moving', speedKmh: 49,
    location: 'Marathahalli, Bengaluru', lat: 12.9591, lng: 77.6974, gpsDeviceId: 'GT123474', gpsOnline: true,
    odometerKm: 42650, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 4.5,
  },
  {
    id: 'v-20', vehicleNumber: 'KA20HH8866', type: 'Car', fleet: 'Fleet C', makeModel: 'Maruti Ertiga Tour M', year: 2023,
    fuelType: 'Petrol', fuelCapacityL: 50, currentFuelPct: 41, status: 'Idle', speedKmh: 0,
    location: 'Devanahalli, KA', lat: 13.2473, lng: 77.713, gpsDeviceId: 'GT123475', gpsOnline: true,
    odometerKm: 55420, lastUpdated: '2026-12-15T19:15:00+05:30', targetMileageKmL: 14.8,
  },
  {
    id: 'v-21', vehicleNumber: 'KA21JJ9977', type: 'Truck', fleet: 'Fleet A', makeModel: 'Tata Signa 2823.K', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 250, currentFuelPct: 57, status: 'Moving', speedKmh: 57,
    location: 'Kanakapura, KA', lat: 12.5462, lng: 77.4198, gpsDeviceId: 'GT123476', gpsOnline: true,
    odometerKm: 64230, lastUpdated: '2026-12-15T19:23:00+05:30', targetMileageKmL: 4.9,
  },
  {
    id: 'v-22', vehicleNumber: 'KA22KK1088', type: 'Van', fleet: 'Fleet B', makeModel: 'Force Urbania Cargo', year: 2025,
    fuelType: 'Diesel', fuelCapacityL: 70, currentFuelPct: 83, status: 'Moving', speedKmh: 61,
    location: 'Krishnarajapuram, Bengaluru', lat: 13.0012, lng: 77.6961, gpsDeviceId: 'GT123477', gpsOnline: true,
    odometerKm: 14800, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 10.4,
  },
  {
    id: 'v-23', vehicleNumber: 'KA23LL2199', type: 'Truck', fleet: 'Fleet A', makeModel: 'BharatBenz 2823R', year: 2022,
    fuelType: 'Diesel', fuelCapacityL: 230, currentFuelPct: 33, status: 'Offline', speedKmh: 0,
    location: 'Magadi, KA', lat: 12.9571, lng: 77.2244, gpsDeviceId: 'GT123478', gpsOnline: false,
    odometerKm: 104120, lastUpdated: '2026-12-15T17:10:00+05:30', targetMileageKmL: 4.7,
  },
  {
    id: 'v-24', vehicleNumber: 'KA24MM3200', type: 'Car', fleet: 'Fleet C', makeModel: 'Toyota Innova Crysta', year: 2024,
    fuelType: 'Diesel', fuelCapacityL: 65, currentFuelPct: 62, status: 'Moving', speedKmh: 64,
    location: 'Indiranagar, Bengaluru', lat: 12.9784, lng: 77.6408, gpsDeviceId: 'GT123479', gpsOnline: true,
    odometerKm: 31740, lastUpdated: '2026-12-15T19:24:00+05:30', targetMileageKmL: 13.2,
  },
];

export const INITIAL_VEHICLES: Vehicle[] = RAW_VEHICLES.map((raw, index) => ({
  id: raw.id,
  vehicleNumber: raw.vehicleNumber,
  type: raw.type,
  fleet: raw.fleet,
  makeModel: raw.makeModel,
  year: raw.year,
  fuelType: raw.fuelType,
  fuelCapacityL: raw.fuelCapacityL,
  currentFuelPct: raw.currentFuelPct,
  targetMileageKmL: raw.targetMileageKmL,
  status: raw.status,
  speedKmh: raw.speedKmh,
  location: raw.location,
  lat: raw.lat,
  lng: raw.lng,
  gpsDeviceId: raw.gpsDeviceId,
  gpsOnline: raw.gpsOnline,
  odometerKm: raw.odometerKm,
  lastUpdated: raw.lastUpdated,
  archived: false,
  fuelHistory: generateFuelHistory(index + 1, raw.currentFuelPct, raw.fuelCapacityL, raw.type, raw.refilled),
  routeHistory: generateRouteHistory(raw.lat, raw.lng, raw.location.split(',')[0], raw.status, raw.speedKmh),
}));

export const INITIAL_FUEL_LOGS: FuelLogEntry[] = [
  {
    id: 'fl-01',
    vehicleId: 'v-04',
    vehicleNumber: 'KA04GH3456',
    timestamp: '2026-12-15T16:20:00+05:30',
    eventType: 'Refill',
    amountL: 92,
    fuelLevelAfterPct: 92,
    fuelLevelAfterL: 230,
    odometerKm: 22430,
    distanceKm: 412,
    mileageKmL: 4.9,
    costInr: 8464,
    location: 'Hassan IOCL Highway Station',
    notes: 'Full tank scheduled refill',
  },
  {
    id: 'fl-02',
    vehicleId: 'v-03',
    vehicleNumber: 'KA03EF9012',
    timestamp: '2026-12-15T19:20:00+05:30',
    eventType: 'Low Fuel Alert',
    amountL: 0,
    fuelLevelAfterPct: 15,
    fuelLevelAfterL: 9,
    odometerKm: 39820,
    distanceKm: 0,
    mileageKmL: null,
    costInr: null,
    location: 'Mysuru, KA',
    notes: 'Dropped below 20% threshold',
  },
  {
    id: 'fl-03',
    vehicleId: 'v-09',
    vehicleNumber: 'KA09QR6789',
    timestamp: '2026-12-15T18:50:00+05:30',
    eventType: 'Low Fuel Alert',
    amountL: 0,
    fuelLevelAfterPct: 18,
    fuelLevelAfterL: 39.6,
    odometerKm: 88340,
    distanceKm: 0,
    mileageKmL: null,
    costInr: null,
    location: 'Kolar, KA',
    notes: 'Approaching reserve level',
  },
  {
    id: 'fl-04',
    vehicleId: 'v-14',
    vehicleNumber: 'KA14BB2210',
    timestamp: '2026-12-15T18:35:00+05:30',
    eventType: 'Low Fuel Alert',
    amountL: 0,
    fuelLevelAfterPct: 14,
    fuelLevelAfterL: 7.7,
    odometerKm: 44780,
    distanceKm: 0,
    mileageKmL: null,
    costInr: null,
    location: 'Ramanagara, KA',
    notes: 'Refuel recommended immediately',
  },
  {
    id: 'fl-05',
    vehicleId: 'v-01',
    vehicleNumber: 'KA01AB1234',
    timestamp: '2026-12-14T15:10:00+05:30',
    eventType: 'Refill',
    amountL: 78,
    fuelLevelAfterPct: 88,
    fuelLevelAfterL: 176,
    odometerKm: 47980,
    distanceKm: 395,
    mileageKmL: 5.1,
    costInr: 7176,
    location: 'BPCL Peenya Hub, Bengaluru',
  },
  {
    id: 'fl-06',
    vehicleId: 'v-02',
    vehicleNumber: 'KA02CD5678',
    timestamp: '2026-12-14T11:45:00+05:30',
    eventType: 'Consumption',
    amountL: -18.5,
    fuelLevelAfterPct: 36,
    fuelLevelAfterL: 28.8,
    odometerKm: 61410,
    distanceKm: 176,
    mileageKmL: 9.5,
    costInr: 1702,
    location: 'Tumkur Bypass',
  },
  {
    id: 'fl-07',
    vehicleId: 'v-06',
    vehicleNumber: 'KA06KL1122',
    timestamp: '2026-12-13T17:05:00+05:30',
    eventType: 'Sudden Drop',
    amountL: -14.2,
    fuelLevelAfterPct: 54,
    fuelLevelAfterL: 102.6,
    odometerKm: 52790,
    distanceKm: 18,
    mileageKmL: null,
    costInr: null,
    location: 'Electronic City Phase 2',
    notes: 'Sensor variance check flagged',
  },
  {
    id: 'fl-08',
    vehicleId: 'v-08',
    vehicleNumber: 'KA08OP5566',
    timestamp: '2026-12-13T09:30:00+05:30',
    eventType: 'Refill',
    amountL: 28,
    fuelLevelAfterPct: 90,
    fuelLevelAfterL: 40.5,
    odometerKm: 67540,
    distanceKm: 410,
    mileageKmL: 14.6,
    costInr: 2856,
    location: 'HP Yelahanka, Bengaluru',
  },
  {
    id: 'fl-09',
    vehicleId: 'v-15',
    vehicleNumber: 'KA15CC3311',
    timestamp: '2026-12-12T18:20:00+05:30',
    eventType: 'Refill',
    amountL: 110,
    fuelLevelAfterPct: 95,
    fuelLevelAfterL: 199.5,
    odometerKm: 15890,
    distanceKm: 530,
    mileageKmL: 4.8,
    costInr: 10120,
    location: 'Shell NH44, Doddaballapura',
  },
  {
    id: 'fl-10',
    vehicleId: 'v-05',
    vehicleNumber: 'KA05IJ7890',
    timestamp: '2026-12-12T14:15:00+05:30',
    eventType: 'Consumption',
    amountL: -16.4,
    fuelLevelAfterPct: 56,
    fuelLevelAfterL: 42,
    odometerKm: 74790,
    distanceKm: 158,
    mileageKmL: 9.6,
    costInr: 1509,
    location: 'Mandya Sugar Town Rd',
  },
  {
    id: 'fl-11',
    vehicleId: 'v-22',
    vehicleNumber: 'KA22KK1088',
    timestamp: '2026-12-11T16:40:00+05:30',
    eventType: 'Refill',
    amountL: 45,
    fuelLevelAfterPct: 91,
    fuelLevelAfterL: 63.7,
    odometerKm: 14480,
    distanceKm: 448,
    mileageKmL: 10.0,
    costInr: 4140,
    location: 'IOCL KR Puram, Bengaluru',
  },
  {
    id: 'fl-12',
    vehicleId: 'v-10',
    vehicleNumber: 'KA10ST9081',
    timestamp: '2026-12-10T10:25:00+05:30',
    eventType: 'Refill',
    amountL: 85,
    fuelLevelAfterPct: 88,
    fuelLevelAfterL: 158.4,
    odometerKm: 35120,
    distanceKm: 382,
    mileageKmL: 4.5,
    costInr: 6970,
    location: 'GAIL CNG Hub, Peenya',
  },
];

// Internally consistent alerts matching vehicle statuses and fuel thresholds
export const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'al-01',
    vehicleId: 'v-03',
    vehicleNumber: 'KA03EF9012',
    category: 'Low Fuel',
    severity: 'High',
    title: 'Low Fuel Alert — KA03EF9012',
    message: 'Fuel level dropped to 15% (9 L / 60 L) — below 20% threshold.',
    timestamp: '2026-12-15T19:20:00+05:30',
    read: false,
    resolved: false,
    targetPath: '/fuel-monitoring?vehicleId=v-03',
  },
  {
    id: 'al-02',
    vehicleId: 'v-09',
    vehicleNumber: 'KA09QR6789',
    category: 'Low Fuel',
    severity: 'High',
    title: 'Low Fuel Alert — KA09QR6789',
    message: 'Fuel level dropped to 18% (39.6 L / 220 L) near Kolar.',
    timestamp: '2026-12-15T18:50:00+05:30',
    read: false,
    resolved: false,
    targetPath: '/fuel-monitoring?vehicleId=v-09',
  },
  {
    id: 'al-03',
    vehicleId: 'v-02',
    vehicleNumber: 'KA02CD5678',
    category: 'Stopped',
    severity: 'Medium',
    title: 'Vehicle Stopped — KA02CD5678',
    message: 'No movement detected for 32 mins at Tumkur, KA.',
    timestamp: '2026-12-15T18:45:00+05:30',
    read: false,
    resolved: false,
    targetPath: '/live-tracking?vehicleId=v-02',
  },
  {
    id: 'al-04',
    vehicleId: 'v-14',
    vehicleNumber: 'KA14BB2210',
    category: 'Low Fuel',
    severity: 'High',
    title: 'Low Fuel Alert — KA14BB2210',
    message: 'Fuel critically low at 14% (7.7 L / 55 L) at Ramanagara.',
    timestamp: '2026-12-15T18:35:00+05:30',
    read: false,
    resolved: false,
    targetPath: '/fuel-monitoring?vehicleId=v-14',
  },
  {
    id: 'al-05',
    vehicleId: 'v-05',
    vehicleNumber: 'KA05IJ7890',
    category: 'GPS',
    severity: 'Medium',
    title: 'GPS Disconnected — KA05IJ7890',
    message: 'No signal from device GT123460 for 60 mins near Mandya.',
    timestamp: '2026-12-15T18:25:00+05:30',
    read: false,
    resolved: false,
    targetPath: '/vehicles/v-05',
  },
  {
    id: 'al-06',
    vehicleId: 'v-01',
    vehicleNumber: 'KA01AB1234',
    category: 'Overspeed',
    severity: 'Medium',
    title: 'Overspeed Alert — KA01AB1234',
    message: 'Speed briefly reached 104 km/h on NH48 (threshold 100 km/h).',
    timestamp: '2026-12-15T17:50:00+05:30',
    read: true,
    resolved: false,
    targetPath: '/live-tracking?vehicleId=v-01',
  },
  {
    id: 'al-07',
    vehicleId: 'v-17',
    vehicleNumber: 'KA17EE5533',
    category: 'GPS',
    severity: 'Low',
    title: 'GPS Disconnected — KA17EE5533',
    message: 'Device GT123472 last reported at Chikkaballapur, KA.',
    timestamp: '2026-12-15T17:45:00+05:30',
    read: true,
    resolved: false,
    targetPath: '/vehicles/v-17',
  },
  {
    id: 'al-08',
    vehicleId: 'v-23',
    vehicleNumber: 'KA23LL2199',
    category: 'GPS',
    severity: 'Low',
    title: 'GPS Signal Lost — KA23LL2199',
    message: 'Device GT123478 offline near Magadi, KA.',
    timestamp: '2026-12-15T17:10:00+05:30',
    read: true,
    resolved: false,
    targetPath: '/vehicles/v-23',
  },
  {
    id: 'al-09',
    vehicleId: 'v-04',
    vehicleNumber: 'KA04GH3456',
    category: 'Info',
    severity: 'Info',
    title: 'Fuel Refilled — KA04GH3456',
    message: 'Added 92 L Diesel. Fuel level is now 92% (230 L / 250 L).',
    timestamp: '2026-12-15T16:20:00+05:30',
    read: true,
    resolved: true,
    targetPath: '/fuel-monitoring?vehicleId=v-04',
  },
  {
    id: 'al-10',
    vehicleId: 'v-06',
    vehicleNumber: 'KA06KL1122',
    category: 'Overspeed',
    severity: 'Medium',
    title: 'Overspeed Alert — KA06KL1122',
    message: 'Speed exceeded 100 km/h near Electronic City flyover.',
    timestamp: '2026-12-15T15:10:00+05:30',
    read: true,
    resolved: true,
    targetPath: '/live-tracking?vehicleId=v-06',
  },
  {
    id: 'al-11',
    vehicleId: 'v-11',
    vehicleNumber: 'KA11UV2345',
    category: 'Stopped',
    severity: 'Low',
    title: 'Extended Idle — KA11UV2345',
    message: 'Vehicle idle for 34 mins at Hoskote depot.',
    timestamp: '2026-12-15T14:40:00+05:30',
    read: true,
    resolved: true,
    targetPath: '/live-tracking?vehicleId=v-11',
  },
  {
    id: 'al-12',
    vehicleId: 'v-01',
    vehicleNumber: 'KA01AB1234',
    category: 'Info',
    severity: 'Info',
    title: 'Fuel Refilled — KA01AB1234',
    message: 'Added 78 L Diesel at BPCL Peenya Hub.',
    timestamp: '2026-12-14T15:10:00+05:30',
    read: true,
    resolved: true,
    targetPath: '/fuel-monitoring?vehicleId=v-01',
  },
];
