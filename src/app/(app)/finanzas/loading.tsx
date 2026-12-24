import { FinanceSkeleton } from "@/components/finance/finance-skeleton";

export default function FinanzasLoading() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Finanzas
        </h1>
        <p className="text-label text-on-surface-variant">
          Presupuesto del hogar · COP
        </p>
      </header>
      <FinanceSkeleton />
    </main>
  );
}
