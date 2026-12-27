import { ChevronRight, FileText } from 'lucide-react';
import type { VaultDocument } from '../types';
import { formatReadableDate, getExpiryInfo } from '../utils/dates';
import { CategoryIcon } from './CategoryIcon';
import { StatusBadge } from './StatusBadge';

interface DocumentCardProps {
  doc: VaultDocument;
  onSelect: (id: string) => void;
}

export function DocumentCard({ doc, onSelect }: DocumentCardProps) {
  const info = getExpiryInfo(doc.expiryDate);
  const completedSteps = doc.checklist.filter((item) => item.done).length;
  const totalSteps = doc.checklist.length;
  const isPdf = doc.fileMimeType === 'application/pdf';
  const hasImageThumb = Boolean(doc.thumbnailDataUrl && !isPdf);

  return (
    <button
      type="button"
      onClick={() => onSelect(doc.id)}
      className="group w-full text-left bg-white border border-[#E5E7EB] rounded-2xl p-3.5 hover:border-[#1B4D3E]/35 active:scale-[0.99] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
    >
      <div className="flex items-start gap-3">
        {hasImageThumb ? (
          <div className="h-11 w-11 rounded-xl border border-[#E5E7EB] overflow-hidden bg-[#F9FAFB] shrink-0">
            <img
              src={doc.thumbnailDataUrl}
              alt={`${doc.name} preview`}
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        ) : (
          <div
            className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${
              info.status === 'expired' || info.status === 'urgent'
                ? 'bg-red-50/70 border-red-100 text-red-700'
                : info.status === 'soon'
                  ? 'bg-amber-50/70 border-amber-100 text-amber-800'
                  : 'bg-[#1B4D3E]/[0.06] border-[#1B4D3E]/10 text-[#1B4D3E]'
            }`}
          >
            {isPdf ? (
              <FileText className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CategoryIcon category={doc.category} className="h-5 w-5" />
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[#111827] leading-snug truncate">
              {doc.name}
            </h3>
            <ChevronRight
              className="h-4 w-4 text-[#9CA3AF] group-hover:text-[#1B4D3E] shrink-0 mt-0.5 transition-colors"
              aria-hidden="true"
            />
          </div>

          <p className="mt-0.5 text-xs text-[#6B7280] flex items-center gap-1.5 flex-wrap">
            <span>{doc.category}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatReadableDate(doc.expiryDate)}</span>
            {doc.isStarter && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#9CA3AF]">Starter</span>
              </>
            )}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <StatusBadge status={info.status} label={info.label} compact />
            {totalSteps > 0 && completedSteps > 0 && (
              <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                {completedSteps}/{totalSteps} steps
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
