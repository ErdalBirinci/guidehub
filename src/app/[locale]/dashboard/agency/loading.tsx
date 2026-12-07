export default function AgencyDashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="space-y-2">
        <div className="h-7 w-64 animate-pulse rounded bg-sand-dark" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-sand-dark" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border border-line bg-white lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border border-line bg-white" />
      </div>
      <div className="h-40 animate-pulse rounded-xl border border-line bg-white" />
    </div>
  );
}
