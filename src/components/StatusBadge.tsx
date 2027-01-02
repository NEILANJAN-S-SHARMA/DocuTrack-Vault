import { AlertCircle, CheckCircle2, Clock, FileWarning } from 'lucide-react';
import type { ExpiryStatus } from '../types';

interface StatusBadgeProps {
  status: ExpiryStatus;
  label: string;
  compact?: boolean;
}

export function StatusBadge({ status, label, compact = false }: StatusBadgeProps) {
  const styles: Record<ExpiryStatus, string> = {
    expired: 'bg-[#991B1B] text-[#FAF6EE] border-[#7F1D1D]',
    urgent: 'bg-[#B91C1C] text-[#FAF6EE] border-[#991B1B]',
    soon: 'bg-[#F59E0B] text-[#3D2818] border-[#D97706]',
    valid: 'bg-[#047857] text-[#FAF6EE] border-[#065F46]',
    draft: 'bg-[#FFFBEB] text-[#92400E] border-[#D97706] border-dashed',
  };

  const Icon =
    status === 'expired' || status === 'urgent'
      ? AlertCircle
      : status === 'soon'
        ? Clock
        : status === 'draft'
          ? FileWarning
          : CheckCircle2;

  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1 rounded-md border font-semibold tabular-nums whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-1 text-xs leading-4'
      } ${styles[status]}`}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
