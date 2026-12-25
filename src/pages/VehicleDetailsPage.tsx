import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Clock,
  Download,
  Fuel,
  Gauge,
  LocateFixed,
  MapPin,
  MoreVertical,
  Pencil,
  Route,
  Wifi,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { useFleet } from '../context/FleetContext';
import type { DateRangeKey } from '../types/fleet';
import {
  cn,
  exportToCSV,
  formatDateTimeFull,
  formatNumber,
  formatRelativeTime,
  formatTimeShort,
  getFuelLiters,
  getRangeDays,
} from '../lib/utils';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  FuelProgressBar,
  SeverityBadge,
  StatusPill,
  VehicleTypeIcon,
} from '../components/ui/Primitives';
import { FleetMap } from '../components/maps/FleetMap';

type TabKey = 'overview' | 'fuel' | 'route' | 'alerts';

export const VehicleDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getVehicleById, fuelLogs, alerts, settings, resolveAlert, toggleArchiveVehicle } = useFleet();

  const vehicle = id ? getVehicleById(id) : undefined;
  const activeTab = (searchParams.get('tab') as TabKey) || 'overview';
  const [range, setRange] = useState<DateRangeKey>('7d');
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  const vehicleFuelLogs = useMemo(
    () => (vehicle ? fuelLogs.filter((l) => l.vehicleId === vehicle.id) : []),
    [fuelLogs, vehicle]
  );

  const vehicleAlerts = useMemo(
    () => (vehicle ? alerts.filter((a) => a.vehicleId === vehicle.id) : []),
    [alerts, vehicle]
  );

  const activeVehicleAlerts = useMemo(
    () => vehicleAlerts.filter((a) => !a.resolved),
    [vehicleAlerts]
  );

  const trendData = useMemo(() => {
    if (!vehicle) return [];
    const days = getRangeDays(range);
    return vehicle.fuelHistory.slice(-days);
  }, [vehicle, range]);

  const periodStats = useMemo(() => {
    const distance = trendData.reduce((sum, d) => sum + d.distanceKm, 0);
    const consumed = Math.round(trendData.reduce((sum, d) => sum + d.consumedL, 0) * 10) / 10;
    const avgMileage = consumed > 0 ? Math.round((distance / consumed) * 10) / 10 : 0;
    return { distance, consumed, avgMileage };
  }, [trendData]);

  if (!vehicle) {
    return (
      <Card className="p-10 text-center">
        <h2 className="text-lg font-semibold text-[#0F172A]">Vehicle not found</h2>
        <p className="text-sm text-[#64748B] mt-1">This vehicle may have been removed or the URL is invalid.</p>
        <Button className="mt-4" onClick={() => navigate('/vehicles')}>
          Return to Vehicle Management
        </Button>
      </Card>
    );
  }

  const litersRemaining = getFuelLiters(vehicle.currentFuelPct, vehicle.fuelCapacityL);

  const handleExport = () => {
    exportToCSV(
      `fleettrack-${vehicle.vehicleNumber}-${activeTab}`,
      ['Date', 'Fuel (%)', 'Fuel (L)', 'Consumed (L)', 'Distance (km)'],
      trendData.map((d) => [d.date, d.fuelPct, d.fuelLiters, d.consumedL, d.distanceKm])
    );
    toast.success(`Exported ${vehicle.vehicleNumber} report (${range})`);
  };

  return (
    <div className="space-y-5">
      {/* Action Header (fixes PDF Page 9 missing Edit / Track buttons) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button
            variant="secondary"
            size="icon"
            onClick={() => navigate('/vehicles')}
            aria-label="Back to Vehicles"
            className="mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold font-mono tracking-tight text-[#0F172A]">
                {vehicle.vehicleNumber}
              </h1>
              <StatusPill status={vehicle.status} />
              {vehicle.archived && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[#F1F5F9] text-[#475569]">
                  Archived
                </span>
              )}
            </div>
            <p className="text-sm text-[#475569] mt-0.5">
              {vehicle.type} · {vehicle.fleet} · {vehicle.fuelType}
              {vehicle.makeModel ? ` · ${vehicle.makeModel}` : ''}
              {vehicle.year ? ` (${vehicle.year})` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            onClick={() => navigate(`/live-tracking?vehicleId=${vehicle.id}`)}
          >
            <LocateFixed className="w-4 h-4 text-[#2563EB]" />
            Track on Map
          </Button>
          <Button onClick={() => navigate(`/vehicles/${vehicle.id}/edit`)}>
            <Pencil className="w-4 h-4" />
            Edit Vehicle
          </Button>
          <Button variant="secondary" onClick={handleExport}>
            <Download className="w-4 h-4" />
            Export
          </Button>
          <div className="relative">
            <Button
              variant="secondary"
              size="icon"
              aria-label="More options"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <MoreVertical className="w-4 h-4" />
            </Button>
            {moreOpen && (
              <div
                onMouseLeave={() => setMoreOpen(false)}
                className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl border border-[#E2E8F0] shadow-popover py-1.5 z-30"
              >
                <button
                  onClick={() => {
                    setMoreOpen(false);
                    navigate(`/fuel-monitoring?vehicleId=${vehicle.id}`);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC]"
                >
                  <Fuel className="w-3.5 h-3.5 text-[#2563EB]" />
                  Open in Fuel Monitoring
                </button>
                <button
                  onClick={() => {
                    setMoreOpen(false);
                    setConfirmArchive(true);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {vehicle.archived ? 'Restore Vehicle' : 'Deactivate Vehicle'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Conditional Active Alert Callout */}
      {activeVehicleAlerts.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] mt-0.5 shrink-0" />
            <div className="text-xs text-[#991B1B]">
              <strong>{activeVehicleAlerts.length} active alert(s):</strong>{' '}
              {activeVehicleAlerts[0].message}
            </div>
          </div>
          <button
            onClick={() => setTab('alerts')}
            className="text-xs font-semibold text-[#DC2626] hover:underline shrink-0 self-start sm:self-center"
          >
            View Alerts &rarr;
          </button>
        </div>
      )}

      {/* Main 4 / 8 Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sticky Summary Card */}
        <Card className="lg:col-span-4 overflow-hidden lg:sticky lg:top-0">
          {/* Vehicle Visual */}
          {vehicle.imageUrl ? (
            <div className="aspect-video w-full bg-[#F1F5F9]">
              <img
                src={vehicle.imageUrl}
                alt={vehicle.vehicleNumber}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="aspect-video w-full bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] flex flex-col items-center justify-center text-[#2563EB]">
              <VehicleTypeIcon type={vehicle.type} className="w-16 h-16 opacity-80" />
              <span className="text-xs font-medium text-[#1D4ED8] mt-2">
                {vehicle.makeModel || vehicle.type}
              </span>
            </div>
          )}

          <div className="p-5 space-y-4">
            {/* Fuel Bar with exact Liters / Capacity */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-[#2563EB]" />
                  Fuel Level
                </span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {litersRemaining} / {vehicle.fuelCapacityL} L
                </span>
              </div>
              <FuelProgressBar
                pct={vehicle.currentFuelPct}
                capacityL={vehicle.fuelCapacityL}
                lowThreshold={settings.lowFuelThresholdPct}
                moderateThreshold={settings.moderateFuelThresholdPct}
              />
            </div>

            {/* Distinct Lucide Icons for each Metadata Field */}
            <dl className="divide-y divide-[#F1F5F9] text-sm">
              <div className="py-2.5 flex items-start justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                  <MapPin className="w-4 h-4 text-[#2563EB]" />
                  Location
                </dt>
                <dd className="text-right">
                  <Link
                    to={`/live-tracking?vehicleId=${vehicle.id}`}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    {vehicle.location}
                  </Link>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                  <Gauge className="w-4 h-4 text-[#2563EB]" />
                  Current Speed
                </dt>
                <dd className="text-xs font-semibold text-[#0F172A] tabular-nums">
                  {vehicle.status === 'Offline' ? 'Offline' : `${vehicle.speedKmh} km/h`}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                  <Route className="w-4 h-4 text-[#2563EB]" />
                  Odometer
                </dt>
                <dd className="text-xs font-semibold text-[#0F172A] tabular-nums">
                  {formatNumber(vehicle.odometerKm)} km
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                  {vehicle.gpsOnline ? (
                    <Wifi className="w-4 h-4 text-[#16A34A]" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-[#DC2626]" />
                  )}
                  GPS Device
                </dt>
                <dd className="text-xs font-mono font-semibold text-[#0F172A]">
                  {vehicle.gpsDeviceId}
                  <span
                    className={cn(
                      'ml-1.5 font-sans text-[10px] font-medium',
                      vehicle.gpsOnline ? 'text-[#15803D]' : 'text-[#DC2626]'
                    )}
                  >
                    ({vehicle.gpsOnline ? 'Online' : 'Offline'})
                  </span>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                  <Clock className="w-4 h-4 text-[#2563EB]" />
                  Last Updated
                </dt>
                <dd className="text-xs font-medium text-[#0F172A] text-right tabular-nums">
                  {formatDateTimeFull(vehicle.lastUpdated)}
                </dd>
              </div>
            </dl>
          </div>
        </Card>

        {/* Right Tabbed Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {/* Tabs Bar */}
          <Card className="p-1.5 inline-flex items-center gap-1 overflow-x-auto max-w-full">
            {(
              [
                { key: 'overview', label: 'Overview' },
                { key: 'fuel', label: 'Fuel History' },
                { key: 'route', label: 'Route History' },
                { key: 'alerts', label: `Alerts (${activeVehicleAlerts.length})` },
              ] as { key: TabKey; label: string }[]
            ).map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                  activeTab === t.key
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                )}
              >
                {t.label}
              </button>
            ))}
          </Card>

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-4">
                  <div className="text-xs text-[#64748B] font-medium">Distance ({range})</div>
                  <div className="text-2xl font-bold text-[#0F172A] mt-1 tabular-nums">
                    {formatNumber(periodStats.distance)} km
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs text-[#64748B] font-medium">Fuel Consumed ({range})</div>
                  <div className="text-2xl font-bold text-[#0F172A] mt-1 tabular-nums">
                    {formatNumber(periodStats.consumed, 1)} L
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs text-[#64748B] font-medium">Avg Mileage ({range})</div>
                  <div className="text-2xl font-bold text-[#2563EB] mt-1 tabular-nums">
                    {periodStats.avgMileage} km/L
                  </div>
                </Card>
              </div>

              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Sample Location Snapshot</h3>
                  <Link
                    to={`/live-tracking?vehicleId=${vehicle.id}`}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Open Full Map &rarr;
                  </Link>
                </div>
                <FleetMap
                  vehicles={[vehicle]}
                  selectedVehicleId={vehicle.id}
                  heightClass="h-[240px]"
                  showLegend={false}
                  onNavigateFuel={(vid) => navigate(`/fuel-monitoring?vehicleId=${vid}`)}
                />
              </Card>

              <Card className="p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#0F172A]">Recent Activity</h3>
                <div className="divide-y divide-[#F1F5F9]">
                  <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                      <span className="text-[#0F172A] font-medium">
                        {vehicle.status === 'Moving'
                          ? `Vehicle moving — ${vehicle.speedKmh} km/h near ${vehicle.location}`
                          : vehicle.status === 'Idle'
                            ? `Vehicle idling at ${vehicle.location}`
                            : `Device offline — last reported at ${vehicle.location}`}
                      </span>
                    </div>
                    <span className="text-[#64748B] tabular-nums shrink-0">
                      {formatTimeShort(vehicle.lastUpdated)}
                    </span>
                  </div>
                  {vehicleFuelLogs.slice(0, 3).map((l) => (
                    <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full',
                            l.eventType === 'Refill'
                              ? 'bg-[#2563EB]'
                              : l.eventType === 'Low Fuel Alert'
                                ? 'bg-[#DC2626]'
                                : 'bg-[#D97706]'
                          )}
                        />
                        <span className="text-[#334155]">
                          <strong>{l.eventType}</strong>
                          {l.amountL !== 0 ? ` (${l.amountL > 0 ? '+' : ''}${l.amountL} L)` : ''} —{' '}
                          {l.location}
                        </span>
                      </div>
                      <span className="text-[#64748B] tabular-nums shrink-0">
                        {formatRelativeTime(l.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {/* TAB: FUEL HISTORY */}
          {activeTab === 'fuel' && (
            <div className="space-y-4">
              <Card className="p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Fuel Level History</h3>
                    <p className="text-xs text-[#64748B]">
                      Dashed red line marks the {settings.lowFuelThresholdPct}% low-fuel threshold
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={range}
                      onChange={(e) => setRange(e.target.value as DateRangeKey)}
                      className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A]"
                    >
                      <option value="7d">Last 7 Days</option>
                      <option value="14d">Last 14 Days</option>
                      <option value="30d">Last 30 Days</option>
                    </select>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/fuel-monitoring?vehicleId=${vehicle.id}`)}
                    >
                      Full Fuel View
                    </Button>
                  </div>
                </div>

                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={42}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                        formatter={(val: number, _name, props) => [
                          `${val}% (${props.payload.fuelLiters} / ${vehicle.fuelCapacityL} L)`,
                          'Fuel Level',
                        ]}
                      />
                      <ReferenceLine
                        y={settings.lowFuelThresholdPct}
                        stroke="#DC2626"
                        strokeDasharray="4 4"
                        label={{
                          value: `Low ${settings.lowFuelThresholdPct}%`,
                          position: 'insideTopRight',
                          fill: '#DC2626',
                          fontSize: 10,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="fuelPct"
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#fff', stroke: '#2563EB', strokeWidth: 2 }}
                        activeDot={{ r: 5.5, fill: '#2563EB' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Fuel Events &amp; Refill Log</h3>
                </div>
                {vehicleFuelLogs.length === 0 ? (
                  <EmptyState
                    icon={<Fuel className="w-5 h-5" />}
                    title="No fuel events logged"
                    description="Log a refill or fuel event from Fuel Monitoring to populate this timeline."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[540px]">
                      <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="py-2.5 px-4">Date &amp; Time</th>
                          <th className="py-2.5 px-3">Event</th>
                          <th className="py-2.5 px-3">Amount</th>
                          <th className="py-2.5 px-3">After Level</th>
                          <th className="py-2.5 px-4">Location</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {vehicleFuelLogs.map((l) => (
                          <tr key={l.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-4 text-[#475569] tabular-nums">
                              {formatDateTimeFull(l.timestamp)}
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#0F172A]">{l.eventType}</td>
                            <td
                              className={cn(
                                'py-3 px-3 font-semibold tabular-nums',
                                l.amountL > 0 ? 'text-[#15803D]' : l.amountL < 0 ? 'text-[#DC2626]' : 'text-[#64748B]'
                              )}
                            >
                              {l.amountL === 0 ? '—' : `${l.amountL > 0 ? '+' : ''}${l.amountL} L`}
                            </td>
                            <td className="py-3 px-3 tabular-nums">
                              {l.fuelLevelAfterPct}% ({l.fuelLevelAfterL} L)
                            </td>
                            <td className="py-3 px-4 text-[#475569]">{l.location}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB: ROUTE HISTORY */}
          {activeTab === 'route' && (
            <div className="space-y-4">
              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Recent Route Trail</h3>
                    <p className="text-xs text-[#64748B]">Dec 15, 2026 waypoints and stop durations</p>
                  </div>
                </div>
                <FleetMap
                  vehicles={[vehicle]}
                  selectedVehicleId={vehicle.id}
                  routePoints={vehicle.routeHistory}
                  heightClass="h-[300px]"
                  showLegend={false}
                />
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Waypoints &amp; Stops</h3>
                <ol className="space-y-3 border-l-2 border-[#DBEAFE] pl-4 ml-2">
                  {vehicle.routeHistory.map((pt, idx) => (
                    <li key={idx} className="relative flex items-start justify-between gap-4 text-xs">
                      <span
                        className={cn(
                          'absolute -left-[23px] top-1 w-3 h-3 rounded-full border-2 border-white',
                          pt.stopDurationMin ? 'bg-[#D97706]' : 'bg-[#2563EB]'
                        )}
                      />
                      <div>
                        <div className="font-semibold text-[#0F172A]">{pt.place}</div>
                        <div className="text-[#64748B] mt-0.5 tabular-nums">
                          {pt.speedKmh > 0 ? `Speed: ${pt.speedKmh} km/h` : 'Stopped'}
                          {pt.stopDurationMin ? ` · Stop duration: ${pt.stopDurationMin} mins` : ''}
                        </div>
                      </div>
                      <span className="text-[#64748B] tabular-nums shrink-0">
                        {formatTimeShort(pt.timestamp)}
                      </span>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )}

          {/* TAB: ALERTS */}
          {activeTab === 'alerts' && (
            <Card className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-sm font-semibold text-[#0F172A]">Vehicle Alerts History</h3>
              </div>
              {vehicleAlerts.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="w-6 h-6 text-[#16A34A]" />}
                  title="No alerts recorded"
                  description="This vehicle has no active or past alerts."
                />
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {vehicleAlerts.map((a) => (
                    <div
                      key={a.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#0F172A]">{a.title}</span>
                          <SeverityBadge severity={a.severity} />
                          {a.resolved && (
                            <span className="text-[11px] font-medium text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                              Resolved
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#475569]">{a.message}</p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          {formatDateTimeFull(a.timestamp)}
                        </p>
                      </div>
                      {!a.resolved && (
                        <Button variant="secondary" size="sm" onClick={() => resolveAlert(a.id)}>
                          Resolve
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmArchive}
        title={
          vehicle.archived
            ? `Restore ${vehicle.vehicleNumber}?`
            : `Deactivate ${vehicle.vehicleNumber}?`
        }
        description={
          vehicle.archived
            ? 'This will return the vehicle to active fleet listings and tracking.'
            : 'Historical fuel logs, route trails, and alerts remain safely preserved.'
        }
        confirmLabel={vehicle.archived ? 'Restore Vehicle' : 'Deactivate Vehicle'}
        variant={vehicle.archived ? 'primary' : 'danger'}
        onConfirm={() => toggleArchiveVehicle(vehicle.id)}
        onClose={() => setConfirmArchive(false)}
      />
    </div>
  );
};
