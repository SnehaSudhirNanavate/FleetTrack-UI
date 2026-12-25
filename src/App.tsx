import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { FleetProvider } from './context/FleetContext';
import { AppShell } from './components/layout/AppShell';
import { FuelMonitoringPage } from './pages/FuelMonitoringPage';
import { VehicleManagementPage } from './pages/VehicleManagementPage';
import { AddEditVehiclePage } from './pages/AddEditVehiclePage';
import { VehicleDetailsPage } from './pages/VehicleDetailsPage';
import { PhaseTwoPlaceholderPage } from './pages/PhaseTwoPlaceholderPage';

export default function App() {
  return (
    <FleetProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route element={<AppShell />}>
            {/* Default landing route points to completed Phase 1 module for immediate review */}
            <Route path="/" element={<Navigate to="/fuel-monitoring" replace />} />

            {/* Phase 1 — Completed Assigned Modules */}
            <Route path="/fuel-monitoring" element={<FuelMonitoringPage />} />
            <Route path="/vehicles" element={<VehicleManagementPage />} />
            <Route path="/vehicles/add" element={<AddEditVehiclePage />} />
            <Route path="/vehicles/:id" element={<VehicleDetailsPage />} />
            <Route path="/vehicles/:id/edit" element={<AddEditVehiclePage />} />

            {/* Phase 2 — Scheduled Remaining Screens (Connected Placeholders, Zero 404s) */}
            <Route
              path="/dashboard"
              element={
                <PhaseTwoPlaceholderPage
                  icon="dashboard"
                  screenName="Dashboard"
                  description="Fleet overview screen scheduled after Phase 1 review of Fuel Monitoring and Vehicle Management."
                  plannedHighlights={[
                    'Balanced KPI grid with corrected delta polarity (Offline ↓ green, Fuel ↑ warning).',
                    'Separated Fuel (L) vs Distance (km) chart — eliminating dual-unit conflation.',
                    'Synced mini-map with legend, Vehicle Status actions, and 2×2 Quick Actions.',
                  ]}
                />
              }
            />
            <Route
              path="/live-tracking"
              element={
                <PhaseTwoPlaceholderPage
                  icon="tracking"
                  screenName="Live Tracking"
                  description="Real-time style tracking workspace scheduled for Phase 2 implementation."
                  plannedHighlights={[
                    'Two-pane layout: searchable fleet list panel + full-height interactive map.',
                    'Collapsible right drawer for Vehicle Details & Route History (zero clipping).',
                    'Standardized status pin legend, fit-all control, and deep-links to Vehicle Details.',
                  ]}
                />
              }
            />
            <Route
              path="/reports"
              element={
                <PhaseTwoPlaceholderPage
                  icon="reports"
                  screenName="Reports & Analytics"
                  description="Cross-fleet analytical reports scheduled for Phase 2 implementation."
                  plannedHighlights={[
                    'Vehicle, Type, Fleet, and Custom Date Range filters.',
                    'Fixed Fuel Consumption by Vehicle chart with explicit Y-axis units and legend.',
                    'Sortable summary tables below charts with CSV/PDF export actions.',
                  ]}
                />
              }
            />
            <Route
              path="/alerts"
              element={
                <PhaseTwoPlaceholderPage
                  icon="alerts"
                  screenName="Alerts & Notifications"
                  description="Full alert management console scheduled for Phase 2 implementation."
                  plannedHighlights={[
                    'Severity/Category tabs, search, vehicle filter, and Mark All as Read.',
                    'Consistent Lucide alert icons and Info badges for Fuel Refilled events.',
                    'Direct Resolve buttons and click-through links to Fuel Monitoring & Vehicles.',
                  ]}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <PhaseTwoPlaceholderPage
                  icon="settings"
                  screenName="Settings & Alert Thresholds"
                  description="Configurable thresholds (<20% low fuel, 20–50% moderate, >100 km/h overspeed, >30 min idle) will be editable here in Phase 2."
                  plannedHighlights={[
                    'Dedicated Alert Thresholds section synced live with Fuel Monitoring & Alerts.',
                    'Clean non-duplicated tabs: General, Thresholds, Notifications, Users, Devices, Integrations.',
                    'Sticky unsaved changes bar and safe Reset to Defaults confirmation.',
                  ]}
                />
              }
            />

            <Route path="*" element={<Navigate to="/fuel-monitoring" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FleetProvider>
  );
}
