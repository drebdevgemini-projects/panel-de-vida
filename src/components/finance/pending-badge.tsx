export function PendingSyncBadge() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-finance-pending px-2.5 py-1 text-label text-finance-pending-fg">
      <span className="text-label">Pendiente de sincronizar</span>
    </span>
  );
}

export function RejectedSyncBadge() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-finance-rejected px-2.5 py-1 text-label text-finance-rejected-fg">
      <span className="text-label">Rechazado</span>
    </span>
  );
}
