import { Suspense, type ReactNode } from "react";

import { FinanceOfflineProvider } from "@/components/finance/finance-offline-provider";
import { SyncStatus } from "@/components/finance/sync-status";
import { requireFinancePage } from "@/lib/finance/page-access";

export default function FinanzasLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FinanzasShellFallback />}>
      <FinanzasOfflineShell>{children}</FinanzasOfflineShell>
    </Suspense>
  );
}

async function FinanzasOfflineShell({ children }: { children: ReactNode }) {
  const access = await requireFinancePage("lector");
  return (
    <FinanceOfflineProvider userId={access.profileId}>
      <SyncStatus />
      {children}
    </FinanceOfflineProvider>
  );
}

function FinanzasShellFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-6"
    >
      <span className="sr-only">Cargando Finanzas…</span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-5 w-32 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-9 w-56 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
