interface TabSkeletonProps {
  variant: 'vault' | 'scan' | 'alerts' | 'detail' | 'auth';
}

export function DocumentListSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading documents"
      className="space-y-5"
    >
      <span className="sr-only">Loading documents...</span>

      {/* Needs Attention section skeleton */}
      <div className="space-y-2.5" aria-hidden="true">
        <div className="flex items-center justify-between px-0.5">
          <div className="h-4 w-32 rounded-md skeleton-shimmer" />
          <div className="h-3.5 w-14 rounded-md skeleton-shimmer" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
          {[0, 1].map((idx) => (
            <div
              key={`attn-${idx}`}
              className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-3.5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl shrink-0 skeleton-shimmer" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="h-4 w-3/4 rounded-md skeleton-shimmer" />
                  <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
                </div>
                <div className="h-4 w-4 rounded shrink-0 mt-1 skeleton-shimmer" />
              </div>
              <div className="flex items-center justify-between">
                <div className="h-6 w-28 rounded-full skeleton-shimmer" />
                <div className="h-3 w-20 rounded-md skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Valid Documents section skeleton */}
      <div className="space-y-2.5" aria-hidden="true">
        <div className="flex items-center justify-between px-0.5">
          <div className="h-4 w-28 rounded-md skeleton-shimmer" />
          <div className="h-3.5 w-12 rounded-md skeleton-shimmer" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
          {[0, 1].map((idx) => (
            <div
              key={`valid-${idx}`}
              className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-3.5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl shrink-0 skeleton-shimmer" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="h-4 w-2/3 rounded-md skeleton-shimmer" />
                  <div className="h-3 w-2/5 rounded-md skeleton-shimmer" />
                </div>
                <div className="h-4 w-4 rounded shrink-0 mt-1 skeleton-shimmer" />
              </div>
              <div className="flex items-center justify-between">
                <div className="h-6 w-24 rounded-full skeleton-shimmer" />
                <div className="h-3 w-20 rounded-md skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TabSkeleton({ variant }: TabSkeletonProps) {
  if (variant === 'vault') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading vault"
        className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-5"
      >
        <span className="sr-only">Loading vault...</span>

        {/* Search bar skeleton */}
        <div className="h-11 w-full rounded-xl border border-[#DFC7A4] bg-[#FAF6EE] px-3.5 flex items-center gap-3" aria-hidden="true">
          <div className="h-4 w-4 rounded skeleton-shimmer shrink-0" />
          <div className="h-3.5 w-2/3 rounded-md skeleton-shimmer" />
        </div>

        {/* Filter pills skeleton */}
        <div className="flex items-center gap-2 overflow-hidden" aria-hidden="true">
          <div className="h-9 w-14 rounded-full shrink-0 skeleton-shimmer" />
          <div className="h-9 w-28 rounded-full shrink-0 skeleton-shimmer" />
          <div className="h-9 w-16 rounded-full shrink-0 skeleton-shimmer" />
          <div className="h-9 w-24 rounded-full shrink-0 skeleton-shimmer" />
          <div className="h-9 w-20 rounded-full shrink-0 skeleton-shimmer" />
        </div>

        <DocumentListSkeleton />
      </div>
    );
  }

  if (variant === 'scan') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading scanner"
        className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-4 max-w-2xl mx-auto"
      >
        <span className="sr-only">Loading scanner...</span>

        <div className="flex items-center justify-between" aria-hidden="true">
          <div className="space-y-2">
            <div className="h-5 w-36 rounded-md skeleton-shimmer" />
            <div className="h-3 w-52 rounded-md skeleton-shimmer" />
          </div>
          <div className="h-9 w-16 rounded-lg skeleton-shimmer" />
        </div>

        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-5 space-y-4" aria-hidden="true">
          <div className="mx-auto h-12 w-12 rounded-2xl skeleton-shimmer" />
          <div className="space-y-2 flex flex-col items-center">
            <div className="h-4 w-40 rounded-md skeleton-shimmer" />
            <div className="h-3 w-5/6 rounded-md skeleton-shimmer" />
            <div className="h-3 w-2/3 rounded-md skeleton-shimmer" />
          </div>
          <div className="space-y-2.5 pt-1">
            <div className="h-12 w-full rounded-xl skeleton-shimmer" />
            <div className="h-11 w-full rounded-xl skeleton-shimmer" />
          </div>
        </div>

        <div className="h-12 w-full rounded-2xl bg-[#FAF6EE] border border-[#DFC7A4] px-4 flex items-center justify-center" aria-hidden="true">
          <div className="h-4 w-32 rounded-md skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (variant === 'alerts') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading alerts"
        className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-5"
      >
        <span className="sr-only">Loading alerts...</span>

        <div className="space-y-2" aria-hidden="true">
          <div className="h-5 w-20 rounded-md skeleton-shimmer" />
          <div className="h-3 w-64 rounded-md skeleton-shimmer" />
        </div>

        {/* Browser reminders card skeleton */}
        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3" aria-hidden="true">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl shrink-0 skeleton-shimmer" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded-md skeleton-shimmer" />
              <div className="h-3 w-full rounded-md skeleton-shimmer" />
              <div className="h-3 w-3/4 rounded-md skeleton-shimmer" />
            </div>
          </div>
          <div className="h-10 w-full rounded-xl skeleton-shimmer" />
        </div>

        {/* Alert entries skeleton */}
        <div className="space-y-2.5" aria-hidden="true">
          <div className="h-3.5 w-36 rounded-md skeleton-shimmer" />
          {[0, 1].map((idx) => (
            <div
              key={`alert-${idx}`}
              className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-3.5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-3/5 rounded-md skeleton-shimmer" />
                  <div className="h-3 w-4/5 rounded-md skeleton-shimmer" />
                </div>
                <div className="h-4 w-4 rounded shrink-0 mt-1 skeleton-shimmer" />
              </div>
              <div className="h-6 w-28 rounded-full skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading document details"
        className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-4"
      >
        <span className="sr-only">Loading document details...</span>

        <div className="flex items-center justify-between" aria-hidden="true">
          <div className="h-9 w-20 rounded-lg skeleton-shimmer" />
          <div className="h-9 w-24 rounded-lg skeleton-shimmer" />
        </div>

        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3" aria-hidden="true">
          <div className="h-40 w-full rounded-xl skeleton-shimmer" />
          <div className="h-5 w-2/3 rounded-md skeleton-shimmer" />
          <div className="h-6 w-32 rounded-full skeleton-shimmer" />
          <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
        </div>

        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3" aria-hidden="true">
          <div className="h-4 w-32 rounded-md skeleton-shimmer" />
          {[0, 1, 2].map((idx) => (
            <div key={`chk-${idx}`} className="flex items-center justify-between">
              <div className="h-3.5 w-44 rounded-md skeleton-shimmer" />
              <div className="h-6 w-11 rounded-full skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // auth variant
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading form"
      className="flex-1 flex flex-col space-y-5"
    >
      <span className="sr-only">Loading form...</span>
      <div className="h-8 w-44 rounded-lg skeleton-shimmer" aria-hidden="true" />
      <div className="space-y-3.5" aria-hidden="true">
        <div className="h-12 w-full rounded-full skeleton-shimmer" />
        <div className="h-12 w-full rounded-full skeleton-shimmer" />
        <div className="flex items-center justify-between pt-1">
          <div className="h-4 w-28 rounded skeleton-shimmer" />
          <div className="h-4 w-24 rounded skeleton-shimmer" />
        </div>
        <div className="h-12 w-full rounded-full skeleton-shimmer" />
      </div>
      <div className="space-y-3 pt-2" aria-hidden="true">
        <div className="h-3 w-28 mx-auto rounded skeleton-shimmer" />
        <div className="h-12 w-full rounded-full skeleton-shimmer" />
      </div>
    </div>
  );
}
