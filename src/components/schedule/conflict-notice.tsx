import { TriangleAlert } from "lucide-react";

import type { ScheduleConflict } from "@/lib/schedule/conflicts";

/**
 * Única tarjeta de acento durazno (`bg-card-accent`) de la vista para
 * informar cruces de horario sin bloquear la edición (RF-31).
 */
export function ConflictNotice({
  conflicts,
  title,
}: {
  conflicts: readonly ScheduleConflict[];
  title?: string;
}) {
  if (conflicts.length === 0) {
    return null;
  }

  const heading =
    title ??
    (conflicts.length === 1
      ? "Cruce de horario detectado"
      : `${conflicts.length} cruces de horario detectados`);

  return (
    <section aria-label="Aviso de cruces de horario">
      <article className="flex items-start gap-3 rounded-xl bg-card-accent p-4 text-card-accent-fg">
        <TriangleAlert
          className="mt-0.5 size-5 shrink-0"
          aria-hidden="true"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-body-md font-medium">{heading}</h2>
          <ul className="flex flex-col gap-1">
            {conflicts.map((conflict, index) => (
              <li
                key={`${conflict.date}-${conflict.occurrenceIds[0]}-${conflict.occurrenceIds[1]}-${index}`}
                className="text-label text-pretty"
              >
                {conflict.message}
              </li>
            ))}
          </ul>
        </div>
      </article>
    </section>
  );
}
