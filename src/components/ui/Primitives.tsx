import React from 'react';
import {
  Car,
  Bus,
  Truck,
  X,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import type { AlertSeverity, VehicleStatus, VehicleType } from '../../types/fleet';
import {
  cn,
  getFuelLiters,
  getFuelStatusColor,
  getSeverityBadgeStyle,
  getStatusBadgeStyle,
} from '../../lib/utils';

/* ── Button ────────────────────────────────────────────────────────────── */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline-danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<string, string> = {
      primary:
        'bg-[#2563EB] text-white hover:bg-[#1D4ED8] focus-visible:ring-[#BFDBFE] border border-transparent shadow-sm',
      secondary:
        'bg-white text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] hover:border-[#94A3B8] focus-visible:ring-[#DBEAFE]',
      ghost:
        'bg-transparent text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:ring-[#DBEAFE]',
      danger:
        'bg-[#DC2626] text-white hover:bg-[#B91C1C] focus-visible:ring-[#FECACA] border border-transparent',
      'outline-danger':
        'bg-white text-[#DC2626] border border-[#FCA5A5] hover:bg-[#FEF2F2] focus-visible:ring-[#FECACA]',
    };

    const sizes: Record<string, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
      md: 'h-9 px-3.5 text-sm rounded-lg gap-2',
      lg: 'h-10 px-4 text-sm rounded-lg gap-2',
      icon: 'h-8 w-8 rounded-lg justify-center',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

/* ── Card ──────────────────────────────────────────────────────────────── */
export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div
    className={cn(
      'bg-white border border-[#E2E8F0] rounded-xl shadow-card',
      className
    )}
    {...props}
  />
);

/* ── KPI Card (3-line hierarchy, semantic polarity, tabular numerals) ─── */
interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  iconClassName?: string;
  delta?: {
    text: string;
    direction: 'up' | 'down' | 'neutral';
    tone: 'positive' | 'negative' | 'warning' | 'neutral';
  };
  onClick?: () => void;
  active?: boolean;
  extra?: React.ReactNode;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  sublabel,
  icon,
  iconClassName,
  delta,
  onClick,
  active,
  extra,
}) => {
  const toneStyles = {
    positive: 'bg-[#DCFCE7] text-[#15803D]',
    negative: 'bg-[#FEE2E2] text-[#B91C1C]',
    warning: 'bg-[#FEF3C7] text-[#B45309]',
    neutral: 'bg-[#F1F5F9] text-[#475569]',
  };

  return (
    <Card
      onClick={onClick}
      className={cn(
        'p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-all',
        onClick && 'cursor-pointer hover:border-[#93C5FD] hover:shadow-card-hover',
        active && 'border-[#2563EB] ring-1 ring-[#2563EB] bg-[#EFF6FF]/40'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#475569] truncate">{label}</span>
        <div
          className={cn(
            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
            iconClassName ?? 'bg-[#EFF6FF] text-[#2563EB]'
          )}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-[26px] leading-[32px] font-bold tracking-tight text-[#0F172A] tabular-nums">
          {value}
        </span>
        {delta && (
          <span
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums',
              toneStyles[delta.tone]
            )}
          >
            {delta.direction === 'up' && <TrendingUp className="w-3 h-3" />}
            {delta.direction === 'down' && <TrendingDown className="w-3 h-3" />}
            {delta.direction === 'neutral' && <Minus className="w-3 h-3" />}
            {delta.text}
          </span>
        )}
      </div>

      {(sublabel || extra) && (
        <div className="flex flex-col gap-1.5">
          {extra}
          {sublabel && <span className="text-xs text-[#64748B] truncate">{sublabel}</span>}
        </div>
      )}
    </Card>
  );
};

/* ── Status Pill ───────────────────────────────────────────────────────── */
export const StatusPill: React.FC<{ status: VehicleStatus; className?: string }> = ({
  status,
  className,
}) => {
  const s = getStatusBadgeStyle(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap',
        s.bg,
        s.text,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', s.dot)} />
      {status}
    </span>
  );
};

/* ── Severity Badge ────────────────────────────────────────────────────── */
export const SeverityBadge: React.FC<{ severity: AlertSeverity }> = ({ severity }) => {
  const s = getSeverityBadgeStyle(severity);
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap min-w-[64px]',
        s.bg,
        s.text
      )}
    >
      {s.label}
    </span>
  );
};

/* ── Fuel Progress Bar (shows % + optional liters + threshold coloring) ─ */
interface FuelProgressBarProps {
  pct: number;
  capacityL?: number;
  lowThreshold?: number;
  moderateThreshold?: number;
  showLiters?: boolean;
  compact?: boolean;
}

export const FuelProgressBar: React.FC<FuelProgressBarProps> = ({
  pct,
  capacityL,
  lowThreshold = 20,
  moderateThreshold = 50,
  showLiters = false,
  compact = false,
}) => {
  const color = getFuelStatusColor(pct, lowThreshold, moderateThreshold);
  const clamped = Math.max(0, Math.min(100, pct));
  const liters = capacityL !== undefined ? getFuelLiters(clamped, capacityL) : null;

  return (
    <div
      className={cn('flex flex-col gap-1', compact ? 'min-w-[100px]' : 'min-w-[125px]')}
      title={liters !== null && capacityL ? `${clamped}% (${liters} / ${capacityL} L) — ${color.label}` : `${clamped}% — ${color.label}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className={cn('font-semibold', color.text)}>{clamped}%</span>
        {showLiters && liters !== null && capacityL !== undefined && (
          <span className="text-[#64748B] text-[11px]">
            {liters}/{capacityL} L
          </span>
        )}
      </div>
      <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-300', color.bar)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

/* ── Vehicle Type Icon Helper ──────────────────────────────────────────── */
export const VehicleTypeIcon: React.FC<{ type: VehicleType; className?: string }> = ({
  type,
  className = 'w-4 h-4',
}) => {
  switch (type) {
    case 'Truck':
      return <Truck className={className} />;
    case 'Bus':
      return <Bus className={className} />;
    case 'Van':
      return <Truck className={className} />;
    default:
      return <Car className={className} />;
  }
};

/* ── Empty State ───────────────────────────────────────────────────────── */
export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6">
    <div className="w-12 h-12 rounded-xl bg-[#F1F5F9] text-[#64748B] flex items-center justify-center mb-3">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
    <p className="text-xs text-[#64748B] mt-1 max-w-sm">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

/* ── Accessible Confirmation Modal ─────────────────────────────────────── */
interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel,
  variant = 'danger',
  onConfirm,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] shadow-popover p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
            <p className="text-sm text-[#475569] mt-1.5">{description}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="text-[#64748B] hover:text-[#0F172A] p-1 rounded-lg hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-2.5 mt-6">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
