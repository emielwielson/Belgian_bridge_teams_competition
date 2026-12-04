/** Split-view placeholder shown while the inbox streams in. Keep sync. */
export function ArbiterInboxSkeleton() {
  return (
    <div
      className="lg:grid lg:grid-cols-[minmax(22rem,26rem)_1fr] lg:gap-5"
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-zinc-100 p-3">
          <div className="h-9 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-9 animate-pulse rounded-lg bg-zinc-100" />
        </div>
        <ul className="divide-y divide-zinc-100">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex gap-3 px-4 py-3.5">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-zinc-200" />
              <span className="flex-1 space-y-2">
                <span className="block h-4 w-3/4 animate-pulse rounded bg-zinc-200" />
                <span className="block h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
              </span>
              <span className="h-3 w-8 animate-pulse rounded bg-zinc-100" />
            </li>
          ))}
        </ul>
      </div>
      <div className="hidden rounded-xl border border-zinc-200 bg-white p-6 shadow-sm lg:block">
        <div className="h-4 w-24 animate-pulse rounded bg-zinc-100" />
        <div className="mt-3 h-7 w-2/3 animate-pulse rounded bg-zinc-200" />
        <div className="mt-6 h-24 animate-pulse rounded-lg bg-zinc-100" />
        <div className="mt-4 h-40 animate-pulse rounded-lg bg-zinc-100" />
      </div>
    </div>
  );
}
