import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Maximize2 } from 'lucide-react';
import type { RoutePoint, Vehicle } from '../../types/fleet';
import { getFuelLiters, getStatusBadgeStyle, formatTimeShort } from '../../lib/utils';

interface FleetMapProps {
  vehicles: Vehicle[];
  selectedVehicleId?: string | null;
  onSelectVehicle?: (vehicle: Vehicle) => void;
  routePoints?: RoutePoint[];
  heightClass?: string;
  showLegend?: boolean;
  onNavigateDetails?: (vehicleId: string) => void;
  onNavigateFuel?: (vehicleId: string) => void;
}

export const FleetMap: React.FC<FleetMapProps> = ({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  routePoints,
  heightClass = 'h-[400px]',
  showLegend = true,
  onNavigateDetails,
  onNavigateFuel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.9716, 77.5946],
      zoom: 10,
      zoomControl: true,
    });

    // Clean Voyager tiles that complement our blue-and-white palette
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Render vehicle pins & popups
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    vehicles.forEach((v) => {
      const style = getStatusBadgeStyle(v.status);
      const isSelected = v.id === selectedVehicleId;
      const size = isSelected ? 36 : 28;
      const liters = getFuelLiters(v.currentFuelPct, v.fuelCapacityL);

      const icon = L.divIcon({
        className: 'fleet-marker-icon',
        html: `
          <div style="
            width:${size}px;
            height:${size}px;
            border-radius:9999px;
            background:${style.hex};
            border:${isSelected ? '3px solid #2563EB' : '2.5px solid #ffffff'};
            box-shadow:0 4px 12px rgba(15,23,42,0.28);
            display:flex;
            align-items:center;
            justify-content:center;
            transition:transform 0.15s ease;
          ">
            <svg width="${isSelected ? 17 : 14}" height="${isSelected ? 17 : 14}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
              <path d="M15 18H9"/>
              <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
              <circle cx="17" cy="18" r="2"/>
              <circle cx="7" cy="18" r="2"/>
            </svg>
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const popupDiv = document.createElement('div');
      popupDiv.innerHTML = `
        <div style="padding:12px 14px; font-family:Inter,system-ui,sans-serif;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <span style="font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;color:#0F172A;">${v.vehicleNumber}</span>
            <span style="font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px;background:${
              v.status === 'Moving' ? '#DCFCE7' : v.status === 'Idle' ? '#FEF3C7' : '#FEE2E2'
            };color:${
              v.status === 'Moving' ? '#15803D' : v.status === 'Idle' ? '#B45309' : '#B91C1C'
            };">${v.status}</span>
          </div>
          <div style="font-size:11.5px;color:#475569;margin-top:6px;display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;">
            <span>Speed: <strong style="color:#0F172A;">${v.status === 'Offline' ? '—' : `${v.speedKmh} km/h`}</strong></span>
            <span>Fuel: <strong style="color:${v.currentFuelPct < 20 ? '#DC2626' : '#0F172A'};">${v.currentFuelPct}% (${liters} L)</strong></span>
          </div>
          <div style="font-size:11px;color:#64748B;margin-top:5px;">
            ${v.location} &middot; ${formatTimeShort(v.lastUpdated)} (sample)
          </div>
          <div style="display:flex;gap:6px;margin-top:10px;border-top:1px solid #F1F5F9;padding-top:8px;">
            <button data-action="details" style="flex:1;padding:5px 8px;font-size:11px;font-weight:600;color:#fff;background:#2563EB;border:none;border-radius:6px;cursor:pointer;">
              View Details
            </button>
            <button data-action="fuel" style="padding:5px 8px;font-size:11px;font-weight:600;color:#2563EB;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:6px;cursor:pointer;">
              Fuel
            </button>
          </div>
        </div>
      `;

      popupDiv.querySelector('[data-action="details"]')?.addEventListener('click', () => {
        onNavigateDetails?.(v.id);
      });
      popupDiv.querySelector('[data-action="fuel"]')?.addEventListener('click', () => {
        onNavigateFuel?.(v.id);
      });

      const marker = L.marker([v.lat, v.lng], { icon })
        .bindPopup(popupDiv)
        .on('click', () => {
          onSelectVehicle?.(v);
        });

      marker.addTo(layer);
    });
  }, [vehicles, selectedVehicleId, onSelectVehicle, onNavigateDetails, onNavigateFuel]);

  // Center when selectedVehicleId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedVehicleId) {
      const target = vehicles.find((v) => v.id === selectedVehicleId);
      if (target) {
        map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 11), { duration: 0.6 });
      }
    }
  }, [selectedVehicleId, vehicles]);

  // Render optional route polyline
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    if (routePoints && routePoints.length > 1) {
      const latlngs = routePoints.map((p) => [p.lat, p.lng] as L.LatLngExpression);
      L.polyline(latlngs, {
        color: '#2563EB',
        weight: 4,
        opacity: 0.85,
        dashArray: '6, 4',
      }).addTo(layer);

      routePoints.forEach((p, idx) => {
        const isFirst = idx === 0;
        const isStop = Boolean(p.stopDurationMin && idx < routePoints.length - 1);
        if (isFirst || isStop) {
          L.circleMarker([p.lat, p.lng], {
            radius: isFirst ? 6 : 5,
            fillColor: isFirst ? '#2563EB' : '#D97706',
            color: '#fff',
            weight: 2,
            fillOpacity: 1,
          })
            .bindTooltip(
              `${p.place} (${formatTimeShort(p.timestamp)})${p.stopDurationMin ? ` · Stop ${p.stopDurationMin}m` : ''}`,
              { direction: 'top' }
            )
            .addTo(layer);
        }
      });

      map.fitBounds(L.latLngBounds(latlngs).pad(0.25));
    }
  }, [routePoints]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || vehicles.length === 0) return;
    const bounds = L.latLngBounds(vehicles.map((v) => [v.lat, v.lng] as L.LatLngExpression));
    map.fitBounds(bounds.pad(0.18));
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#EFF6FF]`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Fit All button */}
      <button
        type="button"
        onClick={handleFitAll}
        title="Fit all vehicles on map"
        className="absolute top-3 right-3 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-[#CBD5E1] text-xs font-medium text-[#0F172A] shadow-sm hover:bg-white transition-colors"
      >
        <Maximize2 className="w-3.5 h-3.5 text-[#475569]" />
        Fit All
      </button>

      {/* Clear Map Legend (fixes PDF defect) */}
      {showLegend && (
        <div className="absolute bottom-3 left-3 z-[400] flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-sm text-[11px] font-medium text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> Moving
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Idle
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Offline
          </span>
        </div>
      )}
    </div>
  );
};
