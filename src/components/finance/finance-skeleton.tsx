export function FinanceSkeleton({
  message = "Cargando las Finanzas del hogar…",
}: {
  message?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-4"
    >
      <span className="sr-only">{message}</span>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="h-5 w-40 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-11 w-full animate-pulse rounded-full bg-surface-variant" />
        <div className="flex items-center justify-between gap-3">
          <div className="size-11 animate-pulse rounded-full bg-surface-variant" />
          <div className="h-11 w-44 animate-pulse rounded-full bg-surface-variant" />
          <div className="size-11 animate-pulse rounded-full bg-surface-variant" />
        </div>
        <div className="h-32 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-24 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-24 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
