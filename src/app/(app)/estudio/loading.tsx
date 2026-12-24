import { StudySkeleton } from "@/components/study/study-skeleton";

export default function EstudioLoading() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Estudio bíblico
        </h1>
        <p className="text-label text-on-surface-variant">
          Programa, biblioteca e historial
        </p>
      </header>
      <StudySkeleton />
    </main>
  );
}
