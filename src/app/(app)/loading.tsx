export default function AppLoading() {
  return (
    <main
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-6 px-5 pt-2 pb-6"
    >
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <div className="h-5 w-40 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-9 w-56 animate-pulse rounded-full bg-surface-variant" />
      </div>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-6 w-32 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </main>
  );
}
