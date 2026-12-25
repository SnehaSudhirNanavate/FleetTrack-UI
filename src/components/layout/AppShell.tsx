import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronRight,
  Fuel,
  LayoutDashboard,
  MapPin,
  Menu,
  Search,
  Settings,
  Truck,
  X,
  RotateCcw,
  User,
  LogOut,
  CheckCheck,
  Navigation,
} from 'lucide-react';
import { useFleet } from '../../context/FleetContext';
import { cn, formatRelativeTime, getSeverityBadgeStyle } from '../../lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefixes: string[];
  badgeKey?: 'alerts';
  phase?: 1 | 2;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, matchPrefixes: ['/dashboard'], phase: 2 },
  { label: 'Live Tracking', to: '/live-tracking', icon: MapPin, matchPrefixes: ['/live-tracking'], phase: 2 },
  { label: 'Fuel Monitoring', to: '/fuel-monitoring', icon: Fuel, matchPrefixes: ['/fuel-monitoring'], phase: 1 },
  { label: 'Vehicles', to: '/vehicles', icon: Truck, matchPrefixes: ['/vehicles'], phase: 1 },
  { label: 'Reports', to: '/reports', icon: BarChart3, matchPrefixes: ['/reports'], phase: 2 },
  { label: 'Alerts', to: '/alerts', icon: Bell, matchPrefixes: ['/alerts'], badgeKey: 'alerts', phase: 2 },
  { label: 'Settings', to: '/settings', icon: Settings, matchPrefixes: ['/settings'], phase: 2 },
];

function getBreadcrumbs(pathname: string, getVehiclePlate: (id: string) => string | undefined) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0 || parts[0] === 'dashboard') {
    return [{ label: 'Dashboard', to: '/dashboard' }];
  }
  if (parts[0] === 'live-tracking') return [{ label: 'Live Tracking', to: '/live-tracking' }];
  if (parts[0] === 'fuel-monitoring') return [{ label: 'Fuel Monitoring', to: '/fuel-monitoring' }];
  if (parts[0] === 'reports') return [{ label: 'Reports & Analytics', to: '/reports' }];
  if (parts[0] === 'alerts') return [{ label: 'Alerts & Notifications', to: '/alerts' }];
  if (parts[0] === 'settings') return [{ label: 'Settings', to: '/settings' }];
  if (parts[0] === 'vehicles') {
    const crumbs = [{ label: 'Vehicles', to: '/vehicles' }];
    if (parts[1] === 'add') {
      crumbs.push({ label: 'Add Vehicle', to: '/vehicles/add' });
    } else if (parts[1]) {
      const plate = getVehiclePlate(parts[1]) ?? parts[1];
      crumbs.push({ label: plate, to: `/vehicles/${parts[1]}` });
      if (parts[2] === 'edit') {
        crumbs.push({ label: 'Edit', to: `/vehicles/${parts[1]}/edit` });
      }
    }
    return crumbs;
  }
  return [{ label: 'Dashboard', to: '/dashboard' }];
}

export const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    vehicles,
    alerts,
    unreadAlertCount,
    markAlertRead,
    markAllAlertsRead,
    getVehicleById,
    resetDemoData,
  } = useFleet();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // Ctrl+K / Cmd+K shortcut for global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Outside click handlers
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const searchMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return vehicles.slice(0, 5);
    return vehicles
      .filter(
        (v) =>
          v.vehicleNumber.toLowerCase().includes(q) ||
          v.location.toLowerCase().includes(q) ||
          v.gpsDeviceId.toLowerCase().includes(q) ||
          v.fleet.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [vehicles, searchText]);

  const recentAlerts = useMemo(
    () => alerts.filter((a) => !a.resolved).slice(0, 5),
    [alerts]
  );

  const breadcrumbs = useMemo(
    () => getBreadcrumbs(location.pathname, (id) => getVehicleById(id)?.vehicleNumber),
    [location.pathname, getVehicleById]
  );

  const renderSidebarContent = (isMobile = false) => {
    const isCollapsed = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-[#0F172A] text-white select-none">
        {/* Brand */}
        <div
          className={cn(
            'h-16 flex items-center border-b border-[#1E293B] shrink-0',
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          )}
        >
          <Link to="/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0 shadow-sm">
              <Navigation className="w-5 h-5 text-white -rotate-12" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-[15px] font-bold leading-tight tracking-tight text-white">
                  FleetTrack
                </div>
                <div className="text-[11px] text-[#94A3B8] truncate">Vehicle Management</div>
              </div>
            )}
          </Link>
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#1E293B]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
          {!isCollapsed && (
            <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
              Operations
            </div>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPrefixes.some((p) =>
              p === '/dashboard'
                ? location.pathname === '/' || location.pathname === '/dashboard'
                : location.pathname === p || location.pathname.startsWith(`${p}/`)
            );

            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'group relative flex items-center rounded-lg text-[13.5px] font-medium transition-colors',
                  isCollapsed ? 'justify-center h-10 w-10 mx-auto' : 'gap-3 px-3 h-10',
                  isActive
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
                )}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!isCollapsed && <span className="truncate flex-1">{item.label}</span>}
                {!isCollapsed && item.phase === 2 && !item.badgeKey && (
                  <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#1E293B] text-[#94A3B8]">
                    P2
                  </span>
                )}
                {item.badgeKey === 'alerts' && unreadAlertCount > 0 && (
                  <span
                    className={cn(
                      'inline-flex items-center justify-center rounded-full text-[10px] font-bold tabular-nums',
                      isCollapsed
                        ? 'absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-[#DC2626] text-white'
                        : 'min-w-[20px] h-5 px-1.5',
                      !isCollapsed && (isActive ? 'bg-white text-[#2563EB]' : 'bg-[#DC2626] text-white')
                    )}
                  >
                    {unreadAlertCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Persistent Profile */}
        <div className="border-t border-[#1E293B] p-3 shrink-0" ref={!isMobile ? profileRef : undefined}>
          <div className="relative">
            <button
              onClick={() => setProfileOpen((v) => !v)}
              className={cn(
                'w-full flex items-center rounded-lg p-2 hover:bg-[#1E293B] transition-colors text-left',
                isCollapsed ? 'justify-center' : 'gap-3'
              )}
            >
              <div className="w-8 h-8 rounded-full bg-[#3B82F6] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                HL
              </div>
              {!isCollapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-white truncate">Harshitha L</div>
                    <div className="text-[11px] text-[#94A3B8] truncate">Admin · Sunvarun</div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </>
              )}
            </button>

            {profileOpen && (
              <div
                className={cn(
                  'absolute bottom-full mb-2 w-52 bg-white text-[#0F172A] rounded-xl border border-[#E2E8F0] shadow-popover py-1.5 z-50',
                  isCollapsed ? 'left-12' : 'left-0'
                )}
              >
                <div className="px-3 py-2 border-b border-[#F1F5F9]">
                  <p className="text-xs font-semibold">Harshitha L</p>
                  <p className="text-[11px] text-[#64748B]">Sunvarun Technologies</p>
                </div>
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC]"
                >
                  <User className="w-3.5 h-3.5 text-[#64748B]" />
                  Account Settings
                </button>
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    resetDemoData();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC]"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
                  Reset Sample Data
                </button>
                <div className="border-t border-[#F1F5F9] mt-1 pt-1">
                  <button
                    onClick={() => setProfileOpen(false)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 border-r border-[#1E293B]',
          collapsed ? 'w-[72px]' : 'w-[248px]'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Persistent Top Header */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
          {/* Left: Menu toggle + Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) setMobileOpen(true);
                else setCollapsed((v) => !v);
              }}
              aria-label="Toggle navigation sidebar"
              className="p-2 -ml-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-sm min-w-0">
              {breadcrumbs.map((c, idx) => (
                <React.Fragment key={c.to}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />}
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-semibold text-[#0F172A] truncate">{c.label}</span>
                  ) : (
                    <Link
                      to={c.to}
                      className="text-[#64748B] hover:text-[#2563EB] transition-colors truncate"
                    >
                      {c.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          {/* Center: Global Search */}
          <div className="flex-1 max-w-md relative" ref={searchRef}>
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchText}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search Vehicle No., GPS ID, or location..."
                className="w-full h-9 pl-9 pr-14 rounded-lg bg-[#F1F5F9] border border-transparent text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none transition-all"
              />
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded absolute right-2.5">
                Ctrl K
              </kbd>
            </div>

            {searchOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-[#E2E8F0] shadow-popover overflow-hidden z-40">
                <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B] bg-[#F8FAFC] border-b border-[#F1F5F9]">
                  {searchText ? 'Matching Vehicles' : 'Quick Jump — Active Vehicles'}
                </div>
                {searchMatches.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                    No vehicles matching &ldquo;{searchText}&rdquo;
                  </div>
                ) : (
                  <div className="py-1 max-h-72 overflow-y-auto">
                    {searchMatches.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          navigate(`/vehicles/${v.id}`);
                          setSearchOpen(false);
                          setSearchText('');
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#EFF6FF]/60 transition-colors text-left"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold font-mono text-[#0F172A]">
                              {v.vehicleNumber}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {v.type} · {v.fleet}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {v.location} · GPS {v.gpsDeviceId}
                          </div>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[#2563EB] shrink-0">
                          {v.currentFuelPct}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Live Pill, Alerts Bell, Profile Avatar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-semibold whitespace-nowrap"
              title="Mock JSON dataset — not connected to live GPS or fuel telemetry"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              Sample Data
            </div>

            {/* Notification Bell Popover */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadAlertCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadAlertCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[340px] max-w-[90vw] bg-white rounded-xl border border-[#E2E8F0] shadow-popover overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A]">Active Alerts</h3>
                      <p className="text-[11px] text-[#64748B]">{unreadAlertCount} unread notifications</p>
                    </div>
                    {unreadAlertCount > 0 && (
                      <button
                        onClick={markAllAlertsRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
                    {recentAlerts.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[#64748B]">
                        All clear — no active alerts
                      </div>
                    ) : (
                      recentAlerts.map((a) => {
                        const sev = getSeverityBadgeStyle(a.severity);
                        return (
                          <button
                            key={a.id}
                            onClick={() => {
                              markAlertRead(a.id);
                              navigate(a.targetPath);
                              setNotifOpen(false);
                            }}
                            className={cn(
                              'w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors flex items-start gap-3',
                              !a.read && 'bg-[#EFF6FF]/40'
                            )}
                          >
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full mt-1.5 shrink-0',
                                !a.read ? 'bg-[#2563EB]' : 'bg-transparent'
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#0F172A] truncate">
                                  {a.title}
                                </span>
                                <span
                                  className={cn(
                                    'text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
                                    sev.bg,
                                    sev.text
                                  )}
                                >
                                  {sev.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2">
                                {a.message}
                              </p>
                              <span className="text-[10px] text-[#64748B] mt-1 block">
                                {formatRelativeTime(a.timestamp)}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="border-t border-[#F1F5F9] p-2 bg-[#F8FAFC]">
                    <Link
                      to="/alerts"
                      onClick={() => setNotifOpen(false)}
                      className="block w-full text-center text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] py-1.5 rounded-lg hover:bg-[#EFF6FF]"
                    >
                      View All Alerts &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/settings"
              title="Harshitha L — Admin"
              className="w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              HL
            </Link>
          </div>
        </header>

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-[1440px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
