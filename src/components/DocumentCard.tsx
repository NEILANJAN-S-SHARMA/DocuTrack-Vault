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
      className="group w-full text-left bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-3.5 hover:border-[#D5851F] hover:shadow-[0_6px_18px_-10px_rgba(90,62,43,0.18)] active:scale-[0.99] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
    >
      <div className="flex items-start gap-3">
        {hasImageThumb ? (
          <div className="h-11 w-11 rounded-xl border border-[#DFC7A4] overflow-hidden bg-[#F2E5D0] shrink-0">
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
                ? 'bg-[#5A3E2B] border-[#D5851F]/60 text-[#FBF1E3]'
                : info.status === 'soon'
                  ? 'bg-[#D5851F]/22 border-[#D5851F]/55 text-[#78460C]'
                  : 'bg-[#FBF1E3] border-[#DFC7A4] text-[#8F5610]'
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
            <h3 className="text-[15px] font-semibold text-[#5A3E2B] leading-snug truncate">
              {doc.name}
            </h3>
            <ChevronRight
              className="h-4 w-4 text-[#DFC7A4] group-hover:text-[#D5851F] shrink-0 mt-0.5 transition-colors"
              aria-hidden="true"
            />
          </div>

          <p className="mt-0.5 text-xs text-[#765B48] flex items-center gap-1.5 flex-wrap">
            <span>{doc.category}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatReadableDate(doc.expiryDate)}</span>
            {doc.isStarter && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#8F5610]">Starter</span>
              </>
            )}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <StatusBadge status={info.status} label={info.label} compact />
            {totalSteps > 0 && completedSteps > 0 && (
              <span className="text-[11px] font-medium text-[#765B48] tabular-nums">
                {completedSteps}/{totalSteps} steps
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
