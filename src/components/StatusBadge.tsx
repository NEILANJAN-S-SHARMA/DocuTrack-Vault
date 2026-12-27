import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import type { ExpiryStatus } from '../types';

interface StatusBadgeProps {
  status: ExpiryStatus;
  label: string;
  compact?: boolean;
}

export function StatusBadge({ status, label, compact = false }: StatusBadgeProps) {
  const styles: Record<ExpiryStatus, string> = {
    expired: 'bg-red-50 text-red-700 border-red-200',
    urgent: 'bg-red-50 text-red-700 border-red-200',
    soon: 'bg-amber-50 text-amber-800 border-amber-200',
    valid: 'bg-emerald-50 text-[#1B4D3E] border-emerald-200',
  };

  const Icon =
    status === 'expired' || status === 'urgent'
      ? AlertCircle
      : status === 'soon'
        ? Clock
        : CheckCircle2;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-medium tabular-nums whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-1 text-xs leading-4'
      } ${styles[status]}`}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
