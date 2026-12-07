export default function AdminLoading() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="h-8 w-64 animate-pulse rounded bg-slate-200/70" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-line bg-white" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
