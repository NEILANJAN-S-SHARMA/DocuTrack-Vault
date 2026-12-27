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
        const haystack = `${doc.name} ${doc.category} ${doc.issuerNote ?? ''}`.toLowerCase();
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

  const hasFilters = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <div className="px-4 pt-3 pb-8 space-y-5">
      {/* Live search bar with smooth expand & focus animation */}
      <div className="min-h-[48px] flex items-center">
        <div
          className={`relative flex-1 min-w-0 flex items-center rounded-xl bg-white border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isSearchActive
              ? 'h-12 border-[#1B4D3E] ring-4 ring-[#1B4D3E]/10 shadow-[0_4px_16px_-4px_rgba(27,77,62,0.16)] scale-[1.01] motion-reduce:scale-100'
              : 'h-11 border-[#E5E7EB] shadow-none scale-100 hover:border-[#D1D5DB]'
          }`}
        >
          <Search
            className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isSearchActive
                ? 'text-[#1B4D3E] scale-110 motion-reduce:scale-100'
                : 'text-[#9CA3AF] scale-100'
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
            className="w-full h-full pl-10 pr-10 rounded-xl bg-transparent text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-cancel-button]:hidden"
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
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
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
            className="min-h-[40px] px-2 rounded-lg text-[13px] font-medium text-[#1B4D3E] hover:bg-[#1B4D3E]/[0.08] whitespace-nowrap transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Category filter buttons */}
      <div className="relative -mx-4">
        <div
          role="tablist"
          aria-label="Filter documents by category"
          onWheel={(e) => {
            const el = e.currentTarget;
            if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              el.scrollLeft += e.deltaY;
            }
          }}
          className="flex items-center gap-2 filter-scrollbar scroll-px-4 px-4 pr-8 pb-0.5"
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
                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40 ${
                  isActive
                    ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                    : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#D1D5DB] hover:text-[#111827]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 bottom-0.5 w-7 bg-gradient-to-l from-[#F9FAFB] to-transparent"
        />
      </div>

      {/* Animated document list container with skeleton shimmer on category filter switch */}
      <div
        key={`${activeFilter}-${isFilterLoading ? 'skeleton' : 'ready'}`}
        className="space-y-5 view-enter-lift"
      >
        {isFilterLoading ? (
          <DocumentListSkeleton />
        ) : documents.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl px-6 py-10 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#1B4D3E]/[0.08] text-[#1B4D3E] flex items-center justify-center mb-3.5">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[#111827]">Your vault is empty</h2>
            <p className="mt-1.5 text-sm text-[#6B7280] leading-relaxed">
              Scan a passport, driving licence, transit card, or insurance PDF to start tracking expiry dates.
            </p>
            <button
              type="button"
              onClick={onStartAdd}
              className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-white text-sm font-medium transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add or scan document</span>
            </button>
          </div>
        ) : totalVisible === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl px-6 py-9 text-center">
            <h2 className="text-sm font-semibold text-[#111827]">No matching documents</h2>
            <p className="mt-1 text-xs text-[#6B7280]">
              Try a different search term or reset your active filter.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('All');
                }}
                className="mt-4 inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-xs font-medium text-[#111827] transition-colors"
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
                    className="text-sm font-semibold text-[#111827] tracking-tight"
                  >
                    Needs Attention
                  </h2>
                  <span className="text-xs font-medium text-[#6B7280] tabular-nums">
                    {needsAttention.length} {needsAttention.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="space-y-2.5" data-testid="needs-attention-list">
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
                    className="text-sm font-semibold text-[#111827] tracking-tight"
                  >
                    {needsAttention.length > 0 ? 'Valid Documents' : 'Documents'}
                  </h2>
                  <span className="text-xs font-medium text-[#6B7280] tabular-nums">
                    {validDocs.length} {validDocs.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="space-y-2.5" data-testid="valid-docs-list">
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
