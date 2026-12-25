import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { AlertSeverity, SystemSettings, VehicleStatus } from '../types/fleet';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getFuelLiters(pct: number, capacityL: number): number {
  return Math.round(((Math.max(0, Math.min(100, pct)) / 100) * capacityL) * 10) / 10;
}

export function getFuelStatusColor(
  pct: number,
  lowThreshold = 20,
  moderateThreshold = 50
): {
  label: 'Healthy' | 'Moderate' | 'Low Fuel';
  bar: string;
  text: string;
  bg: string;
  hex: string;
} {
  if (pct < lowThreshold) {
    return {
      label: 'Low Fuel',
      bar: 'bg-[#DC2626]',
      text: 'text-[#DC2626]',
      bg: 'bg-[#FEE2E2]',
      hex: '#DC2626',
    };
  }
  if (pct < moderateThreshold) {
    return {
      label: 'Moderate',
      bar: 'bg-[#D97706]',
      text: 'text-[#B45309]',
      bg: 'bg-[#FEF3C7]',
      hex: '#D97706',
    };
  }
  return {
    label: 'Healthy',
    bar: 'bg-[#16A34A]',
    text: 'text-[#15803D]',
    bg: 'bg-[#DCFCE7]',
    hex: '#16A34A',
  };
}

export function getStatusBadgeStyle(status: VehicleStatus): {
  dot: string;
  bg: string;
  text: string;
  hex: string;
} {
  switch (status) {
    case 'Moving':
      return {
        dot: 'bg-[#16A34A]',
        bg: 'bg-[#DCFCE7]',
        text: 'text-[#15803D]',
        hex: '#16A34A',
      };
    case 'Idle':
      return {
        dot: 'bg-[#D97706]',
        bg: 'bg-[#FEF3C7]',
        text: 'text-[#B45309]',
        hex: '#D97706',
      };
    case 'Offline':
      return {
        dot: 'bg-[#DC2626]',
        bg: 'bg-[#FEE2E2]',
        text: 'text-[#B91C1C]',
        hex: '#DC2626',
      };
  }
}

export function getSeverityBadgeStyle(severity: AlertSeverity): {
  bg: string;
  text: string;
  iconBg: string;
  iconColor: string;
  label: string;
} {
  switch (severity) {
    case 'High':
      return {
        bg: 'bg-[#FEE2E2]',
        text: 'text-[#B91C1C]',
        iconBg: 'bg-[#FEE2E2]',
        iconColor: 'text-[#DC2626]',
        label: 'High',
      };
    case 'Medium':
      return {
        bg: 'bg-[#FEF3C7]',
        text: 'text-[#B45309]',
        iconBg: 'bg-[#FEF3C7]',
        iconColor: 'text-[#D97706]',
        label: 'Medium',
      };
    case 'Low':
      return {
        bg: 'bg-[#E0F2FE]',
        text: 'text-[#0369A1]',
        iconBg: 'bg-[#E0F2FE]',
        iconColor: 'text-[#0284C7]',
        label: 'Low',
      };
    case 'Info':
      return {
        bg: 'bg-[#DCFCE7]',
        text: 'text-[#15803D]',
        iconBg: 'bg-[#DCFCE7]',
        iconColor: 'text-[#16A34A]',
        label: 'Info',
      };
  }
}

// Reference timestamp aligned with mockup sample data (Dec 15, 2026 07:25 PM IST)
export const SAMPLE_NOW_ISO = '2026-12-15T19:25:00+05:30';

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatDateTimeFull(iso: string): string {
  const d = new Date(iso);
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  return `${formatTimeShort(iso)}, ${datePart}`;
}

export function formatRelativeTime(iso: string): string {
  const now = new Date(SAMPLE_NOW_ISO).getTime();
  const then = new Date(iso).getTime();
  const diffMin = Math.max(1, Math.round((now - then) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatNumber(n: number, decimals = 0): string {
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCurrency(amount: number, currency: SystemSettings['currency'] = 'INR'): string {
  if (currency === 'USD') {
    return `$${formatNumber(Math.round(amount / 84))}`;
  }
  return `₹${formatNumber(Math.round(amount))}`;
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escapeCell = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getRangeDays(range: '7d' | '14d' | '30d'): number {
  if (range === '7d') return 7;
  if (range === '14d') return 14;
  return 30;
}

export function isValidIndianPlate(plate: string): boolean {
  return /^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/.test(plate.toUpperCase().replace(/\s+/g, ''));
}
