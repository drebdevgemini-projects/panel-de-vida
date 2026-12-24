export function ScheduleSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-4"
    >
      <span className="sr-only">Cargando el horario semanal…</span>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="h-12 animate-pulse rounded-full bg-surface-variant" />
        <div className="flex items-center justify-between gap-3">
          <div className="h-11 w-24 animate-pulse rounded-full bg-surface-variant" />
          <div className="h-11 w-36 animate-pulse rounded-full bg-surface-variant" />
        </div>
        <div className="h-24 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-24 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-24 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
