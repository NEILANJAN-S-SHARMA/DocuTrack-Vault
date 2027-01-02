import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Plus, FolderOpen } from 'lucide-react';
import type { FilterCategory, VaultDocument } from '../types';
import { getExpiryInfo, sortByNearestExpiry } from '../utils/dates';
import { DocumentCard } from './DocumentCard';
import { DocumentListSkeleton } from './TabSkeleton';

const FILTER_SKELETON_MS = 180;

interface VaultDashboardProps {
  documents: VaultDocument[];
  onSelectDocument: (id: string) => void;
  onStartAdd: () => void;
}

const FILTER_CATEGORIES: FilterCategory[] = [
  'All',
  'Expiring Soon',
  'Cards',
  'Official IDs',
  'Insurance',
  'Academic',
];

export function VaultDashboard({
  documents,
  onSelectDocument,
  onStartAdd,
}: VaultDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('All');
  const [isFilterLoading, setIsFilterLoading] = useState(false);
  const filterTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isSearchActive = isSearchFocused || searchQuery.length > 0;

  useEffect(() => {
    return () => {
      if (filterTimerRef.current !== null) {
        window.clearTimeout(filterTimerRef.current);
      }
    };
  }, []);

  const handleFilterChange = (category: FilterCategory) => {
    if (category === activeFilter) return;
    setActiveFilter(category);
    if (filterTimerRef.current !== null) {
      window.clearTimeout(filterTimerRef.current);
    }
    setIsFilterLoading(true);
    filterTimerRef.current = window.setTimeout(() => {
      setIsFilterLoading(false);
      filterTimerRef.current = null;
    }, FILTER_SKELETON_MS);
  };

  const { needsAttention, validDocs, totalVisible } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = documents.filter((doc) => {
      if (query) {
        const haystack = `${doc.name} ${doc.category} ${doc.owner ?? ''} ${doc.issuerNote ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (activeFilter === 'All') return true;
      if (activeFilter === 'Expiring Soon') {
        return getExpiryInfo(doc.expiryDate).needsAttention;
      }
      return doc.category === activeFilter;
    });

    const sorted = sortByNearestExpiry(filtered);
    const attention: VaultDocument[] = [];
    const valid: VaultDocument[] = [];

    for (const doc of sorted) {
      if (getExpiryInfo(doc.expiryDate).needsAttention) {
        attention.push(doc);
      } else {
        valid.push(doc);
      }
    }

    return {
      needsAttention: attention,
      validDocs: valid,
      totalVisible: sorted.length,
    };
  }, [documents, searchQuery, activeFilter]);

  const summaryCounts = useMemo(() => {
    let urgent = 0;
    let soon = 0;
    let valid = 0;
    for (const doc of documents) {
      const s = getExpiryInfo(doc.expiryDate).status;
      if (s === 'expired' || s === 'urgent') urgent += 1;
      else if (s === 'soon') soon += 1;
      else valid += 1;
    }
    return { total: documents.length, urgent, soon, valid };
  }, [documents]);

  const hasFilters = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <div className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-5">
      {/* Live desktop summary bar (single-elevation hairline dividers, zero pill clutter) */}
      <div className="hidden md:grid grid-cols-4 bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl divide-x divide-[#DFC7A4]">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#765B48]">Total Documents</p>
          <p className="mt-1 text-2xl font-semibold text-[#5A3E2B] tabular-nums">
            {summaryCounts.total}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#765B48]">Expired / Urgent</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${summaryCounts.urgent > 0 ? 'text-[#B91C1C]' : 'text-[#5A3E2B]/70'}`}>
            {summaryCounts.urgent}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#765B48]">Due in 30 Days</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${summaryCounts.soon > 0 ? 'text-[#B45309]' : 'text-[#5A3E2B]/70'}`}>
            {summaryCounts.soon}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#765B48]">Valid</p>
          <p className="mt-1 text-2xl font-semibold text-[#047857] tabular-nums">{summaryCounts.valid}</p>
        </div>
      </div>

      {/* Live search bar + category filter buttons (stacked on mobile, balanced row on desktop) */}
      <div className="space-y-4 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
      {/* Live search bar with smooth expand & amber-glow focus animation */}
      <div className="min-h-[48px] flex items-center lg:flex-1 lg:max-w-md">
        <div
          className={`relative flex-1 min-w-0 flex items-center rounded-xl bg-[#FAF6EE] border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isSearchActive
              ? 'h-12 border-[#D5851F] ring-4 ring-[#D5851F]/18 shadow-[0_6px_18px_-6px_rgba(213,133,31,0.28)] scale-[1.01] motion-reduce:scale-100'
              : 'h-11 border-[#DFC7A4] shadow-none scale-100 hover:border-[#D5851F]/70'
          }`}
        >
          <Search
            className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isSearchActive
                ? 'text-[#D5851F] scale-110 motion-reduce:scale-100'
                : 'text-[#8F5610] scale-100'
            }`}
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchQuery('');
                searchInputRef.current?.blur();
              }
            }}
            placeholder="Search passport, metro card, licence..."
            aria-label="Search documents"
            className="w-full h-full pl-10 pr-10 rounded-xl bg-transparent text-sm text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSearchQuery('');
              searchInputRef.current?.focus();
            }}
            aria-label="Clear search"
            tabIndex={searchQuery ? 0 : -1}
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#F2E5D0] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              searchQuery
                ? 'opacity-100 scale-100 pointer-events-auto'
                : 'opacity-0 scale-75 pointer-events-none'
            }`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Inline Cancel button that smoothly expands when search is active */}
        <div
          className={`shrink-0 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isSearchActive
              ? 'max-w-[68px] opacity-100 ml-2'
              : 'max-w-0 opacity-0 ml-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSearchQuery('');
              setIsSearchFocused(false);
              searchInputRef.current?.blur();
            }}
            tabIndex={isSearchActive ? 0 : -1}
            className="min-h-[40px] px-2 rounded-lg text-[13px] font-medium text-[#5A3E2B] hover:bg-[#D5851F]/18 whitespace-nowrap transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Category filter buttons */}
      <div className="relative -mx-4 md:mx-0 lg:shrink-0">
        <div
          role="tablist"
          aria-label="Filter documents by category"
          onWheel={(e) => {
            const el = e.currentTarget;
            if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              el.scrollLeft += e.deltaY;
            }
          }}
          className="flex items-center gap-2 filter-scrollbar scroll-px-4 px-4 md:px-0 pr-8 md:pr-0 pb-0.5"
        >
          {FILTER_CATEGORIES.map((category) => {
            const isActive = activeFilter === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleFilterChange(category)}
                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
                  isActive
                    ? 'bg-[#5A3E2B] text-[#FAF6EE] border-[#5A3E2B]'
                    : 'bg-[#FAF6EE] text-[#765B48] border-[#DFC7A4] hover:border-[#D5851F] hover:text-[#5A3E2B]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="md:hidden pointer-events-none absolute top-0 right-0 bottom-0.5 w-7 bg-gradient-to-l from-[#F2E5D0] to-transparent"
        />
      </div>
      </div>

      {/* Animated document list container with skeleton shimmer on category filter switch */}
      <div
        key={`${activeFilter}-${isFilterLoading ? 'skeleton' : 'ready'}`}
        className="space-y-5 view-enter-lift"
      >
        {isFilterLoading ? (
          <DocumentListSkeleton />
        ) : documents.length === 0 ? (
          <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl px-6 py-10 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FBF1E3] border border-[#E9C18A] text-[#8F5610] flex items-center justify-center mb-3.5">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[#5A3E2B]">Your vault is empty</h2>
            <p className="mt-1.5 text-sm text-[#765B48] leading-relaxed">
              Scan a passport, driving licence, transit card, or insurance PDF to start tracking expiry dates.
            </p>
            <button
              type="button"
              onClick={onStartAdd}
              className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
            >
              <Plus className="h-4 w-4 text-[#D5851F]" aria-hidden="true" />
              <span>Add or scan document</span>
            </button>
          </div>
        ) : totalVisible === 0 ? (
          <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl px-6 py-9 text-center">
            <h2 className="text-sm font-semibold text-[#5A3E2B]">No matching documents</h2>
            <p className="mt-1 text-xs text-[#765B48]">
              Try a different search term or reset your active filter.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('All');
                }}
                className="mt-4 inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] hover:bg-[#EBD8BB] text-xs font-medium text-[#5A3E2B] transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Needs Attention Section */}
            {needsAttention.length > 0 && (
              <section aria-labelledby="needs-attention-heading" className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2
                    id="needs-attention-heading"
                    className="text-sm font-semibold text-[#5A3E2B] tracking-tight"
                  >
                    Needs Attention
                  </h2>
                  <span className="text-xs font-medium text-[#8F5610] tabular-nums">
                    {needsAttention.length} {needsAttention.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4" data-testid="needs-attention-list">
                  {needsAttention.map((doc) => (
                    <DocumentCard key={doc.id} doc={doc} onSelect={onSelectDocument} />
                  ))}
                </div>
              </section>
            )}

            {/* Valid Documents Section */}
            {validDocs.length > 0 && (
              <section aria-labelledby="valid-docs-heading" className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2
                    id="valid-docs-heading"
                    className="text-sm font-semibold text-[#5A3E2B] tracking-tight"
                  >
                    {needsAttention.length > 0 ? 'Valid Documents' : 'Documents'}
                  </h2>
                  <span className="text-xs font-medium text-[#8F5610] tabular-nums">
                    {validDocs.length} {validDocs.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4" data-testid="valid-docs-list">
                  {validDocs.map((doc) => (
                    <DocumentCard key={doc.id} doc={doc} onSelect={onSelectDocument} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
