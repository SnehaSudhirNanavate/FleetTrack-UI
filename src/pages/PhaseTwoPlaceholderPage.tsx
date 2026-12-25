import React from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Clock,
  Fuel,
  LayoutDashboard,
  MapPin,
  Settings,
  Truck,
  ArrowRight,
} from 'lucide-react';
import { Button, Card } from '../components/ui/Primitives';

interface PhaseTwoPlaceholderProps {
  screenName: string;
  description: string;
  plannedHighlights: string[];
  icon: 'dashboard' | 'tracking' | 'reports' | 'alerts' | 'settings';
}

export const PhaseTwoPlaceholderPage: React.FC<PhaseTwoPlaceholderProps> = ({
  screenName,
  description,
  plannedHighlights,
  icon,
}) => {
  const IconComp =
    icon === 'dashboard'
      ? LayoutDashboard
      : icon === 'tracking'
        ? MapPin
        : icon === 'reports'
          ? BarChart3
          : icon === 'alerts'
            ? Bell
            : Settings;

  return (
    <div className="max-w-3xl mx-auto py-8 space-y-5">
      <Card className="p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
          <IconComp className="w-7 h-7" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-xs font-semibold">
          <Clock className="w-3.5 h-3.5" />
          Scheduled for Implementation Phase 2
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{screenName}</h1>
          <p className="text-sm text-[#475569] mt-1.5 max-w-xl mx-auto">{description}</p>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 text-left max-w-lg mx-auto">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-2">
            Planned Enhancements (from Approved Audit Report)
          </div>
          <ul className="space-y-1.5 text-xs text-[#334155]">
            {plannedHighlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] mt-1.5 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-2">
          <p className="text-xs text-[#64748B] mb-3">
            Phase 1 completed modules available now for review:
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link to="/fuel-monitoring">
              <Button>
                <Fuel className="w-4 h-4" />
                Fuel Monitoring
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
            <Link to="/vehicles">
              <Button variant="secondary">
                <Truck className="w-4 h-4" />
                Vehicle Management
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
};
