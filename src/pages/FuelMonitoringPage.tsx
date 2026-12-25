import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  Droplets,
  Fuel,
  Gauge,
  IndianRupee,
  Info,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { useFleet } from '../context/FleetContext';
import { fleetService } from '../services/fleetService';
import type { DateRangeKey, FuelLogEventType, VehicleType } from '../types/fleet';
import {
  cn,
  exportToCSV,
  formatCurrency,
  formatDateTimeFull,
  formatNumber,
  getFuelLiters,
  getRangeDays,
} from '../lib/utils';
import {
  Button,
  Card,
  EmptyState,
  FuelProgressBar,
  KpiCard,
} from '../components/ui/Primitives';

type ChartMode = 'level' | 'consumption' | 'mileage';
type TableTab = 'history' | 'comparison';

export const FuelMonitoringPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { vehicles, fuelLogs, settings, logFuelEvent } = useFleet();

  const initialVehicleId = searchParams.get('vehicleId') || 'all';

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(initialVehicleId);
  const [typeFilter, setTypeFilter] = useState<'All' | VehicleType>('All');
  const [range, setRange] = useState<DateRangeKey>('7d');
  const [chartMode, setChartMode] = useState<ChartMode>('level');
  const [tableTab, setTableTab] = useState<TableTab>('history');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'healthy' | 'moderate' | 'low'>('all');

  const [logSearch, setLogSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<'All' | FuelLogEventType>('All');
  const [refillModalOpen, setRefillModalOpen] = useState(false);

  // Manual Refill Modal Form State
  const defaultModalVehicle =
    selectedVehicleId !== 'all' ? selectedVehicleId : vehicles[0]?.id ?? '';
  const [refillForm, setRefillForm] = useState({
    vehicleId: defaultModalVehicle,
    eventType: 'Refill' as FuelLogEventType,
    amountL: '40',
    odometerKm: '',
    costInr: '',
    location: '',
    notes: '',
  });

  const openRefillModal = (presetVehicleId?: string) => {
    const vid = presetVehicleId || (selectedVehicleId !== 'all' ? selectedVehicleId : vehicles[0]?.id || '');
    const v = vehicles.find((x) => x.id === vid);
    const estCost = v ? fleetService.estimateFuelCostInr(40, v.fuelType) : 3680;
    setRefillForm({
      vehicleId: vid,
      eventType: 'Refill',
      amountL: '40',
      odometerKm: v ? String(v.odometerKm + 180) : '',
      costInr: String(estCost),
      location: v?.location ?? 'Bengaluru Depot, KA',
      notes: '',
    });
    setRefillModalOpen(true);
  };

  const handleVehicleSelect = (vid: string) => {
    setSelectedVehicleId(vid);
    if (vid === 'all') {
      searchParams.delete('vehicleId');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ vehicleId: vid }, { replace: true });
    }
  };

  const scopedVehicles = useMemo(() => {
    let list = vehicles;
    if (typeFilter !== 'All') list = list.filter((v) => v.type === typeFilter);
    if (selectedVehicleId !== 'all') list = list.filter((v) => v.id === selectedVehicleId);
    return list;
  }, [vehicles, typeFilter, selectedVehicleId]);

  const activeVehicle = useMemo(
    () => (selectedVehicleId !== 'all' ? vehicles.find((v) => v.id === selectedVehicleId) : undefined),
    [vehicles, selectedVehicleId]
  );

  const days = getRangeDays(range);

  // Unified KPI Calculations (Single Source of Truth — guarantees consistency across KPIs, Charts & Tables)
  const kpis = useMemo(() => {
    const totalCapacityL = scopedVehicles.reduce((s, v) => s + v.fuelCapacityL, 0);
    const totalFuelL =
      Math.round(
        scopedVehicles.reduce((s, v) => s + getFuelLiters(v.currentFuelPct, v.fuelCapacityL), 0) * 10
      ) / 10;
    const avgFuelPct =
      totalCapacityL > 0 ? Math.round((totalFuelL / totalCapacityL) * 100) : 0;

    let consumedL = 0;
    let distanceKm = 0;
    let estFuelCostInr = 0;

    scopedVehicles.forEach((v) => {
      const slice = v.fuelHistory.slice(-days);
      const vConsumed = slice.reduce((s, p) => s + p.consumedL, 0);
      const vDist = slice.reduce((s, p) => s + p.distanceKm, 0);
      consumedL += vConsumed;
      distanceKm += vDist;
      estFuelCostInr += fleetService.estimateFuelCostInr(vConsumed, v.fuelType);
    });

    consumedL = Math.round(consumedL * 10) / 10;
    const avgMileage = consumedL > 0 ? Math.round((distanceKm / consumedL) * 10) / 10 : 0;
    const lowCount = scopedVehicles.filter((v) => v.currentFuelPct < settings.lowFuelThresholdPct).length;

    return {
      totalCapacityL,
      totalFuelL,
      avgFuelPct,
      consumedL,
      distanceKm,
      avgMileage,
      estFuelCostInr,
      lowCount,
    };
  }, [scopedVehicles, days, settings.lowFuelThresholdPct]);

  // Unified Trend Chart Data (one physical unit per Y-axis — fixes PDF dual-unit flaw)
  const trendChartData = useMemo(() => {
    if (scopedVehicles.length === 0) return [];
    const baseDates = scopedVehicles[0].fuelHistory.slice(-days);
    return baseDates.map((pt, idx) => {
      let sumPct = 0;
      let sumConsumed = 0;
      let sumDist = 0;
      let hasRefill = false;

      scopedVehicles.forEach((v) => {
        const vPt = v.fuelHistory.slice(-days)[idx];
        if (!vPt) return;
        sumPct += vPt.fuelPct;
        sumConsumed += vPt.consumedL;
        sumDist += vPt.distanceKm;
        if (vPt.event === 'refill') hasRefill = true;
      });

      const avgPct = Math.round(sumPct / scopedVehicles.length);
      const consumed = Math.round(sumConsumed * 10) / 10;
      const mileage = consumed > 0 ? Math.round((sumDist / consumed) * 10) / 10 : 0;

      return {
        date: pt.date,
        fuelPct: avgPct,
        fuelLiters: activeVehicle ? getFuelLiters(avgPct, activeVehicle.fuelCapacityL) : undefined,
        consumedL: consumed,
        distanceKm: sumDist,
        mileageKmL: mileage,
        event: hasRefill ? 'refill' : undefined,
      };
    });
  }, [scopedVehicles, days, activeVehicle]);

  // Fuel Distribution Donut (color tokens strictly matched between slices & legend — fixes PDF p.3/p.6 mismatch)
  const distributionData = useMemo(() => {
    const pool = typeFilter === 'All' ? vehicles : vehicles.filter((v) => v.type === typeFilter);
    const healthy = pool.filter((v) => v.currentFuelPct >= settings.moderateFuelThresholdPct).length;
    const moderate = pool.filter(
      (v) =>
        v.currentFuelPct >= settings.lowFuelThresholdPct &&
        v.currentFuelPct < settings.moderateFuelThresholdPct
    ).length;
    const low = pool.filter((v) => v.currentFuelPct < settings.lowFuelThresholdPct).length;

    return [
      {
        key: 'healthy' as const,
        name: `Healthy (≥${settings.moderateFuelThresholdPct}%)`,
        value: healthy,
        color: '#16A34A',
      },
      {
        key: 'moderate' as const,
        name: `Moderate (${settings.lowFuelThresholdPct}–${settings.moderateFuelThresholdPct}%)`,
        value: moderate,
        color: '#D97706',
      },
      {
        key: 'low' as const,
        name: `Low Fuel (<${settings.lowFuelThresholdPct}%)`,
        value: low,
        color: '#DC2626',
      },
    ];
  }, [vehicles, typeFilter, settings.lowFuelThresholdPct, settings.moderateFuelThresholdPct]);

  const lowFuelAlertList = useMemo(
    () =>
      scopedVehicles
        .filter((v) => v.currentFuelPct < settings.lowFuelThresholdPct)
        .sort((a, b) => a.currentFuelPct - b.currentFuelPct),
    [scopedVehicles, settings.lowFuelThresholdPct]
  );

  // Fuel History Log filtering
  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return fuelLogs.filter((l) => {
      if (selectedVehicleId !== 'all' && l.vehicleId !== selectedVehicleId) return false;
      if (typeFilter !== 'All') {
        const v = vehicles.find((x) => x.id === l.vehicleId);
        if (v && v.type !== typeFilter) return false;
      }
      if (eventFilter !== 'All' && l.eventType !== eventFilter) return false;
      if (q) {
        const hay = `${l.vehicleNumber} ${l.location} ${l.eventType} ${l.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fuelLogs, selectedVehicleId, typeFilter, vehicles, eventFilter, logSearch]);

  // Per-Vehicle Efficiency Comparison
  const comparisonRows = useMemo(() => {
    const pool = typeFilter === 'All' ? vehicles : vehicles.filter((v) => v.type === typeFilter);
    return pool
      .filter((v) => {
        if (bucketFilter === 'low') return v.currentFuelPct < settings.lowFuelThresholdPct;
        if (bucketFilter === 'moderate')
          return (
            v.currentFuelPct >= settings.lowFuelThresholdPct &&
            v.currentFuelPct < settings.moderateFuelThresholdPct
          );
        if (bucketFilter === 'healthy') return v.currentFuelPct >= settings.moderateFuelThresholdPct;
        return true;
      })
      .map((v) => {
        const slice = v.fuelHistory.slice(-days);
        const consumedL = Math.round(slice.reduce((s, p) => s + p.consumedL, 0) * 10) / 10;
        const distanceKm = slice.reduce((s, p) => s + p.distanceKm, 0);
        const avgMileage = consumedL > 0 ? Math.round((distanceKm / consumedL) * 10) / 10 : 0;
        const estCostInr = fleetService.estimateFuelCostInr(consumedL, v.fuelType);
        return { vehicle: v, consumedL, distanceKm, avgMileage, estCostInr };
      })
      .sort((a, b) => a.vehicle.currentFuelPct - b.vehicle.currentFuelPct);
  }, [vehicles, typeFilter, bucketFilter, days, settings]);

  const handleExport = () => {
    if (tableTab === 'history') {
      exportToCSV(
        'fleettrack-fuel-history',
        ['Date', 'Vehicle No.', 'Event', 'Amount (L)', 'After (%)', 'After (L)', 'Odometer (km)', 'Mileage (km/L)', 'Cost (INR)', 'Location'],
        filteredLogs.map((l) => [
          formatDateTimeFull(l.timestamp),
          l.vehicleNumber,
          l.eventType,
          l.amountL,
          l.fuelLevelAfterPct,
          l.fuelLevelAfterL,
          l.odometerKm,
          l.mileageKmL ?? '',
          l.costInr ?? '',
          l.location,
        ])
      );
      toast.success(`Exported ${filteredLogs.length} fuel log entries`);
    } else {
      exportToCSV(
        `fleettrack-fuel-efficiency-${range}`,
        ['Vehicle No.', 'Type', 'Fuel Type', 'Current (%)', 'Current (L)', 'Capacity (L)', `Consumed ${range} (L)`, `Distance ${range} (km)`, 'Avg Mileage (km/L)', 'Est. Cost (INR)'],
        comparisonRows.map((r) => [
          r.vehicle.vehicleNumber,
          r.vehicle.type,
          r.vehicle.fuelType,
          r.vehicle.currentFuelPct,
          getFuelLiters(r.vehicle.currentFuelPct, r.vehicle.fuelCapacityL),
          r.vehicle.fuelCapacityL,
          r.consumedL,
          r.distanceKm,
          r.avgMileage,
          r.estCostInr,
        ])
      );
      toast.success(`Exported ${comparisonRows.length} vehicle efficiency rows`);
    }
  };

  const handleSubmitRefill = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(refillForm.amountL);
    const v = vehicles.find((x) => x.id === refillForm.vehicleId);
    if (!v || !amount || amount <= 0) {
      toast.error('Enter a valid fuel quantity greater than 0 L.');
      return;
    }
    const odo = Number(refillForm.odometerKm) || v.odometerKm;
    const costVal =
      refillForm.costInr.trim() !== '' ? Number(refillForm.costInr) : null;

    logFuelEvent({
      vehicleId: v.id,
      eventType: refillForm.eventType,
      amountL: amount,
      odometerKm: odo,
      costInr: costVal,
      location: refillForm.location || v.location,
      notes: refillForm.notes,
    });
    setRefillModalOpen(false);
  };

  const modalVehicle = vehicles.find((v) => v.id === refillForm.vehicleId);
  const modalCurrentL = modalVehicle
    ? getFuelLiters(modalVehicle.currentFuelPct, modalVehicle.fuelCapacityL)
    : 0;
  const modalAmount = Number(refillForm.amountL) || 0;
  const modalProjectedL = modalVehicle
    ? Math.max(
        0,
        Math.min(
          modalVehicle.fuelCapacityL,
          refillForm.eventType === 'Refill'
            ? modalCurrentL + modalAmount
            : modalCurrentL - modalAmount
        )
      )
    : 0;
  const modalProjectedPct = modalVehicle
    ? Math.round((modalProjectedL / modalVehicle.fuelCapacityL) * 100)
    : 0;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Fuel Monitoring</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Track tank levels, consumption, mileage calculations, estimated fuel costs, and low-fuel alerts.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
          <Button onClick={() => openRefillModal()}>
            <Plus className="w-4 h-4" />
            Log Fuel Refill
          </Button>
        </div>
      </div>

      {/* Unified Filter Bar (fixes PDF Page 3 missing Vehicle Selector & duplicate date dropdowns) */}
      <Card className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="fuel-vehicle-select" className="text-xs font-semibold text-[#475569]">
              Vehicle:
            </label>
            <select
              id="fuel-vehicle-select"
              value={selectedVehicleId}
              onChange={(e) => handleVehicleSelect(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] font-medium text-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none min-w-[205px]"
            >
              <option value="all">All Fleet Vehicles ({vehicles.length})</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleNumber} — {v.type} ({v.currentFuelPct}%)
                </option>
              ))}
            </select>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'All' | VehicleType);
              if (selectedVehicleId !== 'all') handleVehicleSelect('all');
            }}
            aria-label="Filter by vehicle type"
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="All">All Vehicle Types</option>
            <option value="Truck">Truck</option>
            <option value="Van">Van</option>
            <option value="Car">Car</option>
            <option value="Bus">Bus</option>
          </select>

          <select
            value={range}
            onChange={(e) => setRange(e.target.value as DateRangeKey)}
            aria-label="Select date range"
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="7d">Last 7 Days</option>
            <option value="14d">Last 14 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
          <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          Showing sample data · Scope:{' '}
          <strong className="text-[#0F172A]">
            {activeVehicle ? activeVehicle.vehicleNumber : `${scopedVehicles.length} vehicles`}
          </strong>
        </div>
      </Card>

      {/* 5-Card KPI Strip (dynamic for selected vehicle or entire fleet) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label={activeVehicle ? 'Current Fuel Level' : 'Fleet Fuel Level'}
          value={`${kpis.avgFuelPct}%`}
          sublabel={`${formatNumber(kpis.totalFuelL, 1)} / ${formatNumber(kpis.totalCapacityL)} L`}
          icon={<Fuel className="w-4 h-4" />}
          iconClassName={
            kpis.avgFuelPct < settings.lowFuelThresholdPct
              ? 'bg-[#FEE2E2] text-[#DC2626]'
              : 'bg-[#EFF6FF] text-[#2563EB]'
          }
          extra={
            <FuelProgressBar
              pct={kpis.avgFuelPct}
              lowThreshold={settings.lowFuelThresholdPct}
              moderateThreshold={settings.moderateFuelThresholdPct}
              compact
            />
          }
        />

        <KpiCard
          label={`Fuel Consumed (${range})`}
          value={`${formatNumber(kpis.consumedL, 1)} L`}
          sublabel={`Distance: ${formatNumber(kpis.distanceKm)} km`}
          icon={<Droplets className="w-4 h-4" />}
          iconClassName="bg-[#E0F2FE] text-[#0284C7]"
          delta={{
            text: range === '7d' ? '+3.2%' : '+5.4%',
            direction: 'up',
            tone: 'warning',
          }}
        />

        <KpiCard
          label="Avg Mileage"
          value={`${kpis.avgMileage} km/L`}
          sublabel="Formula: Distance ÷ Fuel"
          icon={<Gauge className="w-4 h-4" />}
          iconClassName="bg-[#DCFCE7] text-[#15803D]"
        />

        <KpiCard
          label={`Est. Fuel Cost (${range})`}
          value={formatCurrency(kpis.estFuelCostInr, settings.currency)}
          sublabel="Based on sample fuel rates"
          icon={<IndianRupee className="w-4 h-4" />}
          iconClassName="bg-[#EFF6FF] text-[#2563EB]"
        />

        <KpiCard
          label="Low Fuel Alerts"
          value={kpis.lowCount}
          sublabel={`Threshold: <${settings.lowFuelThresholdPct}%`}
          icon={<AlertTriangle className="w-4 h-4" />}
          iconClassName={
            kpis.lowCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#DCFCE7] text-[#15803D]'
          }
          onClick={() => {
            setTableTab('comparison');
            setBucketFilter(bucketFilter === 'low' ? 'all' : 'low');
          }}
          active={bucketFilter === 'low' && tableTab === 'comparison'}
        />
      </div>

      {/* Main Chart Row (8 / 4 Split — Single unit per Y-axis) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Multi-Mode Trend Chart */}
        <Card className="lg:col-span-8 p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {chartMode === 'level'
                  ? 'Fuel Level Trend (%)'
                  : chartMode === 'consumption'
                    ? 'Daily Fuel Consumption (L)'
                    : 'Daily Mileage Trend (km/L)'}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {activeVehicle
                  ? `${activeVehicle.vehicleNumber} (${activeVehicle.fuelCapacityL} L tank) · Last ${days} days`
                  : `Aggregated across ${scopedVehicles.length} vehicles · Last ${days} days`}
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] self-start sm:self-center">
              {(
                [
                  { key: 'level', label: 'Level (%)' },
                  { key: 'consumption', label: 'Consumed (L)' },
                  { key: 'mileage', label: 'Mileage (km/L)' },
                ] as { key: ChartMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.key}
                  onClick={() => setChartMode(m.key)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap',
                    chartMode === m.key
                      ? 'bg-white text-[#2563EB] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'consumption' ? (
                <BarChart data={trendChartData} margin={{ top: 10, right: 16, left: 4, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v} L`}
                    width={52}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                    formatter={(val: number) => [`${val} L`, 'Consumed']}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="consumedL"
                    name="Fuel Consumed (L)"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              ) : (
                <LineChart data={trendChartData} margin={{ top: 10, right: 16, left: 4, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={chartMode === 'level' ? [0, 100] : ['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (chartMode === 'level' ? `${v}%` : `${v}`)}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                    formatter={(val: number, _name, props) => {
                      if (chartMode === 'level') {
                        const liters = props.payload.fuelLiters;
                        return [
                          liters !== undefined ? `${val}% (${liters} L)` : `${val}%`,
                          'Fuel Level',
                        ];
                      }
                      return [`${val} km/L`, 'Mileage'];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  {chartMode === 'level' && (
                    <ReferenceLine
                      y={settings.lowFuelThresholdPct}
                      stroke="#DC2626"
                      strokeDasharray="5 4"
                      label={{
                        value: `Low Fuel Threshold (${settings.lowFuelThresholdPct}%)`,
                        position: 'insideTopRight',
                        fill: '#DC2626',
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey={chartMode === 'level' ? 'fuelPct' : 'mileageKmL'}
                    name={chartMode === 'level' ? 'Fuel Level (%)' : 'Avg Mileage (km/L)'}
                    stroke={chartMode === 'level' ? '#2563EB' : '#0EA5E9'}
                    strokeWidth={2.5}
                    dot={(dotProps) => {
                      const isRefill = chartMode === 'level' && dotProps.payload?.event === 'refill';
                      return (
                        <circle
                          key={`dot-${dotProps.index}`}
                          cx={dotProps.cx}
                          cy={dotProps.cy}
                          r={isRefill ? 5.5 : 3.5}
                          fill={isRefill ? '#16A34A' : '#FFFFFF'}
                          stroke={isRefill ? '#FFFFFF' : chartMode === 'level' ? '#2563EB' : '#0EA5E9'}
                          strokeWidth={2}
                        />
                      );
                    }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
          {chartMode === 'level' && (
            <div className="flex items-center gap-4 text-[11px] text-[#64748B] pt-2 border-t border-[#F1F5F9]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] border border-white shadow" />
                Refill event detected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-[#DC2626]" />
                Configured Low Fuel alert line ({settings.lowFuelThresholdPct}%)
              </span>
            </div>
          )}
        </Card>

        {/* Right: Fuel Distribution Donut (slice colors === legend tokens) */}
        <Card className="lg:col-span-4 p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Fuel Distribution</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Click a bucket to filter the vehicle efficiency table
            </p>
          </div>

          <div className="h-[200px] w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distributionData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  onClick={(entry) => {
                    setTableTab('comparison');
                    setBucketFilter(bucketFilter === entry.key ? 'all' : entry.key);
                  }}
                  className="cursor-pointer outline-none"
                >
                  {distributionData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                  formatter={(val: number) => [`${val} vehicles`, 'Count']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
            {distributionData.map((item) => {
              const total = distributionData.reduce((s, x) => s + x.value, 0) || 1;
              const pct = Math.round((item.value / total) * 100);
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setTableTab('comparison');
                    setBucketFilter(bucketFilter === item.key ? 'all' : item.key);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors',
                    bucketFilter === item.key
                      ? 'bg-[#EFF6FF] ring-1 ring-[#BFDBFE]'
                      : 'hover:bg-[#F8FAFC]'
                  )}
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#334155]">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="tabular-nums font-semibold text-[#0F172A]">
                    {item.value} ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Actionable Low Fuel Alerts Panel */}
      {lowFuelAlertList.length > 0 && (
        <Card className="overflow-hidden border-[#FECACA]">
          <div className="px-5 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#991B1B]">
              <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
              Low Fuel Alerts ({lowFuelAlertList.length}) — Below {settings.lowFuelThresholdPct}% threshold
            </div>
            <Link to="/alerts" className="text-xs font-semibold text-[#DC2626] hover:underline">
              Open Alerts Center &rarr;
            </Link>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {lowFuelAlertList.map((v) => (
              <div
                key={v.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FEF2F2]/40 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div>
                    <Link
                      to={`/vehicles/${v.id}`}
                      className="font-mono text-sm font-bold text-[#0F172A] hover:text-[#2563EB]"
                    >
                      {v.vehicleNumber}
                    </Link>
                    <p className="text-xs text-[#475569]">
                      {v.type} · {v.location} · Tank: {getFuelLiters(v.currentFuelPct, v.fuelCapacityL)} / {v.fuelCapacityL} L
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="px-2.5 py-1 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold tabular-nums">
                    {v.currentFuelPct}% Critical
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => openRefillModal(v.id)}>
                    <Plus className="w-3.5 h-3.5" />
                    Log Refill
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/vehicles/${v.id}?tab=fuel`)}>
                    Details
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Bottom Full-Width Tabbed Data Table: Fuel History Log | Vehicle Efficiency Comparison */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] self-start">
            <button
              onClick={() => setTableTab('history')}
              className={cn(
                'px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors',
                tableTab === 'history'
                  ? 'bg-white text-[#2563EB] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              )}
            >
              Fuel History &amp; Refill Log ({filteredLogs.length})
            </button>
            <button
              onClick={() => setTableTab('comparison')}
              className={cn(
                'px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors',
                tableTab === 'comparison'
                  ? 'bg-white text-[#2563EB] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              )}
            >
              Vehicle Efficiency Comparison ({comparisonRows.length})
            </button>
          </div>

          {tableTab === 'history' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search vehicle or station..."
                  className="h-8 pl-8 pr-3 rounded-lg border border-[#CBD5E1] text-xs focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value as 'All' | FuelLogEventType)}
                className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#0F172A]"
              >
                <option value="All">All Events</option>
                <option value="Refill">Refill</option>
                <option value="Consumption">Consumption</option>
                <option value="Sudden Drop">Sudden Drop</option>
                <option value="Low Fuel Alert">Low Fuel Alert</option>
              </select>
            </div>
          ) : (
            bucketFilter !== 'all' && (
              <button
                onClick={() => setBucketFilter('all')}
                className="text-xs font-medium text-[#2563EB] hover:underline self-start lg:self-center"
              >
                Clear fuel bucket filter ({bucketFilter})
              </button>
            )
          )}
        </div>

        {tableTab === 'history' ? (
          filteredLogs.length === 0 ? (
            <EmptyState
              icon={<Fuel className="w-6 h-6" />}
              title="No fuel history entries found"
              description="Try changing your filters or log a manual fuel refill."
              action={
                <Button size="sm" onClick={() => openRefillModal()}>
                  <Plus className="w-3.5 h-3.5" />
                  Log Fuel Refill
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] h-10 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                    <th className="px-4">Date &amp; Time</th>
                    <th className="px-3">Vehicle No.</th>
                    <th className="px-3">Event Type</th>
                    <th className="px-3">Quantity (L)</th>
                    <th className="px-3">Level After</th>
                    <th className="px-3">Odometer</th>
                    <th className="px-3">Mileage</th>
                    <th className="px-3">Est. Cost</th>
                    <th className="px-4">Station / Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-xs">
                  {filteredLogs.map((l) => (
                    <tr key={l.id} className="h-12 hover:bg-[#F8FAFC]">
                      <td className="px-4 text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateTimeFull(l.timestamp)}
                      </td>
                      <td className="px-3">
                        <Link
                          to={`/vehicles/${l.vehicleId}?tab=fuel`}
                          className="font-mono font-semibold text-[#0F172A] hover:text-[#2563EB]"
                        >
                          {l.vehicleNumber}
                        </Link>
                      </td>
                      <td className="px-3">
                        <span
                          className={cn(
                            'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold',
                            l.eventType === 'Refill'
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : l.eventType === 'Low Fuel Alert' || l.eventType === 'Sudden Drop'
                                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                : 'bg-[#EFF6FF] text-[#1D4ED8]'
                          )}
                        >
                          {l.eventType}
                        </span>
                      </td>
                      <td
                        className={cn(
                          'px-3 font-semibold tabular-nums',
                          l.amountL > 0 ? 'text-[#15803D]' : l.amountL < 0 ? 'text-[#DC2626]' : 'text-[#64748B]'
                        )}
                      >
                        {l.amountL === 0 ? '—' : `${l.amountL > 0 ? '+' : ''}${l.amountL} L`}
                      </td>
                      <td className="px-3 tabular-nums text-[#0F172A]">
                        {l.fuelLevelAfterPct}%{' '}
                        <span className="text-[#64748B]">({l.fuelLevelAfterL} L)</span>
                      </td>
                      <td className="px-3 tabular-nums text-[#334155]">
                        {formatNumber(l.odometerKm)} km
                      </td>
                      <td className="px-3 tabular-nums font-medium text-[#2563EB]">
                        {l.mileageKmL ? `${l.mileageKmL} km/L` : '—'}
                      </td>
                      <td className="px-3 tabular-nums font-semibold text-[#0F172A]">
                        {l.costInr !== null ? formatCurrency(l.costInr, settings.currency) : '—'}
                      </td>
                      <td className="px-4 text-[#475569] truncate max-w-[200px]">{l.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[840px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] h-10 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                  <th className="px-4">Vehicle No.</th>
                  <th className="px-3">Type / Fuel</th>
                  <th className="px-3">Current Level</th>
                  <th className="px-3">Consumed ({range})</th>
                  <th className="px-3">Distance ({range})</th>
                  <th className="px-3">Avg Mileage</th>
                  <th className="px-3">Est. Cost ({range})</th>
                  <th className="px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {comparisonRows.map((row) => (
                  <tr key={row.vehicle.id} className="h-14 hover:bg-[#F8FAFC]">
                    <td className="px-4">
                      <button
                        onClick={() => handleVehicleSelect(row.vehicle.id)}
                        className="font-mono font-semibold text-[#0F172A] hover:text-[#2563EB]"
                      >
                        {row.vehicle.vehicleNumber}
                      </button>
                      <div className="text-[11px] text-[#64748B]">{row.vehicle.fleet}</div>
                    </td>
                    <td className="px-3 text-[#334155]">
                      {row.vehicle.type} · {row.vehicle.fuelType}
                    </td>
                    <td className="px-3">
                      <FuelProgressBar
                        pct={row.vehicle.currentFuelPct}
                        capacityL={row.vehicle.fuelCapacityL}
                        lowThreshold={settings.lowFuelThresholdPct}
                        moderateThreshold={settings.moderateFuelThresholdPct}
                        showLiters
                      />
                    </td>
                    <td className="px-3 tabular-nums font-medium text-[#0F172A]">
                      {formatNumber(row.consumedL, 1)} L
                    </td>
                    <td className="px-3 tabular-nums text-[#334155]">
                      {formatNumber(row.distanceKm)} km
                    </td>
                    <td className="px-3 tabular-nums font-semibold text-[#2563EB]">
                      {row.avgMileage} km/L
                    </td>
                    <td className="px-3 tabular-nums font-semibold text-[#0F172A]">
                      {formatCurrency(row.estCostInr, settings.currency)}
                    </td>
                    <td className="px-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleVehicleSelect(row.vehicle.id)}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Manual Fuel Refill / Event Logging Modal */}
      {refillModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg bg-white rounded-xl border border-[#E2E8F0] shadow-popover overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Log Manual Fuel Refill</h3>
                <p className="text-xs text-[#64748B]">
                  Updates tank level, fuel history log, estimated cost, and low-fuel alerts.
                </p>
              </div>
              <button
                onClick={() => setRefillModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRefill} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Vehicle *</label>
                  <select
                    value={refillForm.vehicleId}
                    onChange={(e) => {
                      const v = vehicles.find((x) => x.id === e.target.value);
                      setRefillForm((f) => ({
                        ...f,
                        vehicleId: e.target.value,
                        odometerKm: v ? String(v.odometerKm + 150) : f.odometerKm,
                        location: v?.location ?? f.location,
                        costInr: v
                          ? String(fleetService.estimateFuelCostInr(Number(f.amountL) || 0, v.fuelType))
                          : f.costInr,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleNumber} ({v.currentFuelPct}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Event Type *</label>
                  <select
                    value={refillForm.eventType}
                    onChange={(e) =>
                      setRefillForm((f) => ({ ...f, eventType: e.target.value as FuelLogEventType }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  >
                    <option value="Refill">Refill (+)</option>
                    <option value="Consumption">Consumption (−)</option>
                    <option value="Sudden Drop">Sudden Drop (−)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Quantity (Liters) *
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    required
                    value={refillForm.amountL}
                    onChange={(e) => {
                      const amt = e.target.value;
                      setRefillForm((f) => ({
                        ...f,
                        amountL: amt,
                        costInr: modalVehicle
                          ? String(fleetService.estimateFuelCostInr(Number(amt) || 0, modalVehicle.fuelType))
                          : f.costInr,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Estimated Cost (₹)
                    {modalVehicle && (
                      <span className="font-normal text-[#64748B] ml-1">
                        ({fleetService.getUnitRateLabel(modalVehicle.fuelType)})
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={refillForm.costInr}
                    onChange={(e) => setRefillForm((f) => ({ ...f, costInr: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Odometer (km)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={refillForm.odometerKm}
                    onChange={(e) => setRefillForm((f) => ({ ...f, odometerKm: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Fuel Station / Location
                  </label>
                  <input
                    type="text"
                    value={refillForm.location}
                    onChange={(e) => setRefillForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. IOCL Peenya Hub"
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>

              {modalVehicle && (
                <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs flex items-center justify-between gap-3">
                  <span className="text-[#1E3A8A]">
                    Projected Tank Level: <strong>{modalVehicle.currentFuelPct}%</strong> &rarr;{' '}
                    <strong>
                      {modalProjectedPct}% ({Math.round(modalProjectedL * 10) / 10} /{' '}
                      {modalVehicle.fuelCapacityL} L)
                    </strong>
                  </span>
                  <span className="text-[#2563EB] font-semibold">Preview</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={refillForm.notes}
                  onChange={(e) => setRefillForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Receipt ref, driver note, etc."
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#F1F5F9]">
                <Button variant="secondary" onClick={() => setRefillModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Save Fuel Entry</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
