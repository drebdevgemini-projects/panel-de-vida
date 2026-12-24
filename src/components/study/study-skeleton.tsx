export function StudySkeleton({
  message = "Cargando tu Estudio bíblico…",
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
        <div className="h-11 w-full animate-pulse rounded-full bg-surface-variant" />
        <div className="h-36 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
