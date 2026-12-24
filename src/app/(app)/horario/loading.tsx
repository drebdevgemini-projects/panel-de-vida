import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";

export default function HorarioLoading() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Horario semanal
        </h1>
        <p className="text-label text-on-surface-variant">
          Cargando actividades de la familia…
        </p>
      </header>
      <ScheduleSkeleton />
    </main>
  );
}
