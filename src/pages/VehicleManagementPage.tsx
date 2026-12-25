import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Fuel,
  LayoutGrid,
  List,
  LocateFixed,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Truck,
  AlertTriangle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { useFleet } from '../context/FleetContext';
import type { Vehicle, VehicleStatus, VehicleType } from '../types/fleet';
import {
  cn,
  exportToCSV,
  formatRelativeTime,
  getFuelLiters,
} from '../lib/utils';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  FuelProgressBar,
  StatusPill,
  VehicleTypeIcon,
} from '../components/ui/Primitives';

type SortField = 'vehicleNumber' | 'type' | 'status' | 'currentFuelPct' | 'lastUpdated';
type FuelFilter = 'all' | 'low' | 'moderate' | 'healthy';

export const VehicleManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { vehicles, settings, toggleArchiveVehicle } = useFleet();

  const initialStatus = (searchParams.get('status') as VehicleStatus | 'All') || 'All';
  const initialFuel = (searchParams.get('fuel') as FuelFilter) || 'all';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | VehicleStatus>(initialStatus);
  const [typeFilter, setTypeFilter] = useState<'All' | VehicleType>('All');
  const [fleetFilter, setFleetFilter] = useState<string>('All');
  const [fuelFilter, setFuelFilter] = useState<FuelFilter>(initialFuel);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const [sortField, setSortField] = useState<SortField>('vehicleNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Vehicle | null>(null);

  const fleets = useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.fleet))).sort(),
    [vehicles]
  );

  // Summary counts derived from single source of truth
  const counts = useMemo(() => {
    const moving = vehicles.filter((v) => v.status === 'Moving').length;
    const idle = vehicles.filter((v) => v.status === 'Idle').length;
    const offline = vehicles.filter((v) => v.status === 'Offline').length;
    const lowFuel = vehicles.filter((v) => v.currentFuelPct < settings.lowFuelThresholdPct).length;
    return { total: vehicles.length, moving, idle, offline, lowFuel };
  }, [vehicles, settings.lowFuelThresholdPct]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = vehicles.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false;
      if (typeFilter !== 'All' && v.type !== typeFilter) return false;
      if (fleetFilter !== 'All' && v.fleet !== fleetFilter) return false;
      if (fuelFilter === 'low' && v.currentFuelPct >= settings.lowFuelThresholdPct) return false;
      if (
        fuelFilter === 'moderate' &&
        (v.currentFuelPct < settings.lowFuelThresholdPct ||
          v.currentFuelPct >= settings.moderateFuelThresholdPct)
      )
        return false;
      if (fuelFilter === 'healthy' && v.currentFuelPct < settings.moderateFuelThresholdPct)
        return false;
      if (q) {
        const hay = `${v.vehicleNumber} ${v.gpsDeviceId} ${v.location} ${v.fleet} ${v.makeModel ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'currentFuelPct') cmp = a.currentFuelPct - b.currentFuelPct;
      else if (sortField === 'lastUpdated') cmp = a.lastUpdated.localeCompare(b.lastUpdated);
      else cmp = String(a[sortField]).localeCompare(String(b[sortField]));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [vehicles, search, statusFilter, typeFilter, fleetFilter, fuelFilter, sortField, sortDir, settings]);

  const totalPages = Math.max(1, Math.ceil(filteredVehicles.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredVehicles.slice((safePage - 1) * pageSize, safePage * pageSize);

  const hasActiveFilters =
    search !== '' || statusFilter !== 'All' || typeFilter !== 'All' || fleetFilter !== 'All' || fuelFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setTypeFilter('All');
    setFleetFilter('All');
    setFuelFilter('all');
    setPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const toggleAllOnPage = () => {
    const allSelected = pageItems.length > 0 && pageItems.every((v) => selectedIds.has(v.id));
    const next = new Set(selectedIds);
    pageItems.forEach((v) => (allSelected ? next.delete(v.id) : next.add(v.id)));
    setSelectedIds(next);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleExport = (onlySelected = false) => {
    const rowsSource = onlySelected
      ? vehicles.filter((v) => selectedIds.has(v.id))
      : filteredVehicles;
    if (rowsSource.length === 0) {
      toast.error('No vehicles to export');
      return;
    }
    exportToCSV(
      onlySelected ? 'fleettrack-selected-vehicles' : 'fleettrack-vehicles',
      [
        'Vehicle No.',
        'Type',
        'Fleet',
        'Fuel Type',
        'Status',
        'Fuel (%)',
        'Fuel (L)',
        'Tank Capacity (L)',
        'Speed (km/h)',
        'Location',
        'GPS Device ID',
        'Odometer (km)',
      ],
      rowsSource.map((v) => [
        v.vehicleNumber,
        v.type,
        v.fleet,
        v.fuelType,
        v.status,
        v.currentFuelPct,
        getFuelLiters(v.currentFuelPct, v.fuelCapacityL),
        v.fuelCapacityL,
        v.speedKmh,
        v.location,
        v.gpsDeviceId,
        v.odometerKm,
      ])
    );
    toast.success(`Exported ${rowsSource.length} vehicles to CSV`);
  };

  const summaryChips = [
    {
      label: 'All Vehicles',
      count: counts.total,
      dot: 'bg-[#2563EB]',
      active: statusFilter === 'All' && fuelFilter === 'all',
      onClick: () => {
        setStatusFilter('All');
        setFuelFilter('all');
        setPage(1);
      },
    },
    {
      label: 'Moving',
      count: counts.moving,
      dot: 'bg-[#16A34A]',
      active: statusFilter === 'Moving' && fuelFilter === 'all',
      onClick: () => {
        setStatusFilter('Moving');
        setFuelFilter('all');
        setPage(1);
      },
    },
    {
      label: 'Idle',
      count: counts.idle,
      dot: 'bg-[#D97706]',
      active: statusFilter === 'Idle' && fuelFilter === 'all',
      onClick: () => {
        setStatusFilter('Idle');
        setFuelFilter('all');
        setPage(1);
      },
    },
    {
      label: 'Offline',
      count: counts.offline,
      dot: 'bg-[#DC2626]',
      active: statusFilter === 'Offline' && fuelFilter === 'all',
      onClick: () => {
        setStatusFilter('Offline');
        setFuelFilter('all');
        setPage(1);
      },
    },
    {
      label: `Low Fuel (<${settings.lowFuelThresholdPct}%)`,
      count: counts.lowFuel,
      dot: 'bg-[#DC2626]',
      active: fuelFilter === 'low',
      highlight: counts.lowFuel > 0,
      onClick: () => {
        setStatusFilter('All');
        setFuelFilter(fuelFilter === 'low' ? 'all' : 'low');
        setPage(1);
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Vehicle Management</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Register, monitor, filter, and manage your fleet vehicles and linked GPS devices.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={() => handleExport(false)}>
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
          <Button onClick={() => navigate('/vehicles/add')}>
            <Plus className="w-4 h-4" />
            Add Vehicle
          </Button>
        </div>
      </div>

      {/* Interactive Summary Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {summaryChips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={chip.onClick}
            className={cn(
              'flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all bg-white shadow-card',
              chip.active
                ? 'border-[#2563EB] ring-1 ring-[#2563EB] bg-[#EFF6FF]/60'
                : 'border-[#E2E8F0] hover:border-[#93C5FD]'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={cn('w-2 h-2 rounded-full shrink-0', chip.dot)} />
              <span className="text-xs font-medium text-[#475569] truncate">{chip.label}</span>
            </div>
            <span
              className={cn(
                'text-lg font-bold tabular-nums ml-2',
                chip.highlight && !chip.active ? 'text-[#DC2626]' : 'text-[#0F172A]'
              )}
            >
              {chip.count}
            </span>
          </button>
        ))}
      </div>

      {/* Main Card Container */}
      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search plate, GPS ID, location..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-[13px] placeholder:text-[#64748B] focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as 'All' | VehicleType);
                  setPage(1);
                }}
                aria-label="Filter by vehicle type"
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="All">All Types</option>
                <option value="Truck">Truck</option>
                <option value="Van">Van</option>
                <option value="Car">Car</option>
                <option value="Bus">Bus</option>
              </select>

              <select
                value={fleetFilter}
                onChange={(e) => {
                  setFleetFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by fleet"
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="All">All Fleets</option>
                {fleets.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <select
                value={fuelFilter}
                onChange={(e) => {
                  setFuelFilter(e.target.value as FuelFilter);
                  setPage(1);
                }}
                aria-label="Filter by fuel level"
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Fuel Levels</option>
                <option value="low">Low (&lt;{settings.lowFuelThresholdPct}%)</option>
                <option value="moderate">
                  Moderate ({settings.lowFuelThresholdPct}–{settings.moderateFuelThresholdPct}%)
                </option>
                <option value="healthy">Healthy (&ge;{settings.moderateFuelThresholdPct}%)</option>
              </select>

              {hasActiveFilters && (
                <button
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedIds.size > 0 && (
              <div className="inline-flex items-center gap-2 px-3 h-9 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-medium text-[#1D4ED8]">
                <span>{selectedIds.size} selected</span>
                <button
                  onClick={() => handleExport(true)}
                  className="font-semibold underline hover:text-[#1E3A8A]"
                >
                  Export
                </button>
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-[#64748B] hover:text-[#0F172A]"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]">
              <button
                onClick={() => setViewMode('table')}
                title="Table view"
                aria-label="Table view"
                className={cn(
                  'p-1.5 rounded-md transition-colors',
                  viewMode === 'table' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
                )}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                title="Card grid view"
                aria-label="Card grid view"
                className={cn(
                  'p-1.5 rounded-md transition-colors',
                  viewMode === 'grid' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
                )}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        {pageItems.length === 0 ? (
          <EmptyState
            icon={<Truck className="w-6 h-6" />}
            title="No vehicles match your filters"
            description="Try adjusting your search query, status, vehicle type, or fuel level filters."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Clear All Filters
              </Button>
            }
          />
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] h-11 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                  <th className="w-10 px-4">
                    <input
                      type="checkbox"
                      checked={pageItems.length > 0 && pageItems.every((v) => selectedIds.has(v.id))}
                      onChange={toggleAllOnPage}
                      aria-label="Select all on page"
                      className="rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                    />
                  </th>
                  <th className="px-3">
                    <button
                      onClick={() => handleSort('vehicleNumber')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Vehicle No.
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3">
                    <button
                      onClick={() => handleSort('type')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Type / Fleet
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3">
                    <button
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Status
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3">
                    <button
                      onClick={() => handleSort('currentFuelPct')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Fuel Level
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3">Location &amp; Speed</th>
                  <th className="px-3">GPS Device</th>
                  <th className="px-3">
                    <button
                      onClick={() => handleSort('lastUpdated')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Updated
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {pageItems.map((v) => {
                  const isLow = v.currentFuelPct < settings.lowFuelThresholdPct;
                  return (
                    <tr
                      key={v.id}
                      className={cn(
                        'h-14 hover:bg-[#F8FAFC] transition-colors group',
                        selectedIds.has(v.id) && 'bg-[#EFF6FF]/40'
                      )}
                    >
                      <td className="px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(v.id)}
                          onChange={() => toggleOne(v.id)}
                          aria-label={`Select ${v.vehicleNumber}`}
                          className="rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                        />
                      </td>
                      <td className="px-3">
                        <Link
                          to={`/vehicles/${v.id}`}
                          className="inline-flex items-center gap-2 font-mono text-[13px] font-semibold text-[#0F172A] hover:text-[#2563EB]"
                        >
                          {v.vehicleNumber}
                          {isLow && (
                            <span title="Below low fuel threshold" className="text-[#DC2626]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </Link>
                        {v.makeModel && (
                          <div className="text-[11px] text-[#64748B] truncate max-w-[160px]">
                            {v.makeModel}
                          </div>
                        )}
                      </td>
                      <td className="px-3">
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#0F172A]">
                          <VehicleTypeIcon type={v.type} className="w-3.5 h-3.5 text-[#64748B]" />
                          {v.type}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {v.fleet} · {v.fuelType}
                        </div>
                      </td>
                      <td className="px-3">
                        <StatusPill status={v.status} />
                      </td>
                      <td className="px-3">
                        <FuelProgressBar
                          pct={v.currentFuelPct}
                          capacityL={v.fuelCapacityL}
                          lowThreshold={settings.lowFuelThresholdPct}
                          moderateThreshold={settings.moderateFuelThresholdPct}
                          showLiters
                        />
                      </td>
                      <td className="px-3">
                        <div className="text-[13px] text-[#0F172A] truncate max-w-[175px]">
                          {v.location}
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {v.status === 'Offline' ? 'No live speed' : `${v.speedKmh} km/h`}
                        </div>
                      </td>
                      <td className="px-3">
                        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#334155]">
                          {v.gpsOnline ? (
                            <Wifi className="w-3.5 h-3.5 text-[#16A34A]" />
                          ) : (
                            <WifiOff className="w-3.5 h-3.5 text-[#DC2626]" />
                          )}
                          {v.gpsDeviceId}
                        </div>
                      </td>
                      <td className="px-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatRelativeTime(v.lastUpdated)}
                      </td>
                      <td className="px-4 text-right">
                        <div className="inline-flex items-center gap-1 relative">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View vehicle details"
                            aria-label={`View ${v.vehicleNumber}`}
                            onClick={() => navigate(`/vehicles/${v.id}`)}
                          >
                            <Eye className="w-4 h-4 text-[#475569] hover:text-[#2563EB]" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit vehicle"
                            aria-label={`Edit ${v.vehicleNumber}`}
                            onClick={() => navigate(`/vehicles/${v.id}/edit`)}
                          >
                            <Pencil className="w-4 h-4 text-[#475569] hover:text-[#2563EB]" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Track live on map"
                            aria-label={`Track ${v.vehicleNumber}`}
                            onClick={() => navigate(`/live-tracking?vehicleId=${v.id}`)}
                          >
                            <LocateFixed className="w-4 h-4 text-[#475569] hover:text-[#2563EB]" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="More actions"
                            aria-label={`More actions for ${v.vehicleNumber}`}
                            onClick={() => setMenuOpenId(menuOpenId === v.id ? null : v.id)}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </Button>

                          {menuOpenId === v.id && (
                            <div
                              onMouseLeave={() => setMenuOpenId(null)}
                              className="absolute right-0 top-9 w-44 bg-white rounded-xl border border-[#E2E8F0] shadow-popover py-1.5 z-30 text-left"
                            >
                              <button
                                onClick={() => {
                                  setMenuOpenId(null);
                                  navigate(`/fuel-monitoring?vehicleId=${v.id}`);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC]"
                              >
                                <Fuel className="w-3.5 h-3.5 text-[#2563EB]" />
                                View Fuel Monitoring
                              </button>
                              <button
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setArchiveTarget(v);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#DC2626] hover:bg-[#FEF2F2]"
                              >
                                <Archive className="w-3.5 h-3.5" />
                                Deactivate Vehicle
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Card Grid View */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pageItems.map((v) => (
              <Card key={v.id} className="p-4 hover:border-[#93C5FD] transition-all flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/vehicles/${v.id}`}
                      className="font-mono text-sm font-bold text-[#0F172A] hover:text-[#2563EB]"
                    >
                      {v.vehicleNumber}
                    </Link>
                    <p className="text-xs text-[#64748B]">
                      {v.type} · {v.fleet} · {v.fuelType}
                    </p>
                  </div>
                  <StatusPill status={v.status} />
                </div>

                <FuelProgressBar
                  pct={v.currentFuelPct}
                  capacityL={v.fuelCapacityL}
                  lowThreshold={settings.lowFuelThresholdPct}
                  moderateThreshold={settings.moderateFuelThresholdPct}
                  showLiters
                />

                <div className="text-xs text-[#475569] flex items-center justify-between">
                  <span className="truncate">{v.location}</span>
                  <span className="font-mono text-[11px] text-[#64748B] shrink-0 ml-2">
                    {v.gpsDeviceId}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => navigate(`/vehicles/${v.id}`)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Details
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => navigate(`/vehicles/${v.id}/edit`)}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Track Live"
                    onClick={() => navigate(`/live-tracking?vehicleId=${v.id}`)}
                  >
                    <LocateFixed className="w-4 h-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Footer Pagination */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-[#475569]">
            <span className="tabular-nums">
              Showing{' '}
              <strong>
                {filteredVehicles.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredVehicles.length)}
              </strong>{' '}
              of <strong>{filteredVehicles.length}</strong> vehicles
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Rows per page"
              className="h-7 px-2 rounded-md border border-[#CBD5E1] bg-white text-xs text-[#0F172A]"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="icon"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={cn(
                  'h-8 min-w-[32px] px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors',
                  n === safePage
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9]'
                )}
              >
                {n}
              </button>
            ))}
            <Button
              variant="secondary"
              size="icon"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title={`Deactivate ${archiveTarget?.vehicleNumber}?`}
        description="This softly archives the vehicle from active fleet listings and live tracking while preserving its historical fuel logs, routes, and alerts."
        confirmLabel="Deactivate Vehicle"
        variant="danger"
        onConfirm={() => {
          if (archiveTarget) toggleArchiveVehicle(archiveTarget.id);
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
};
