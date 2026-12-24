"use client";

import { ErrorState } from "@/components/app/error-state";

export default function HorarioError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      reset={reset}
      title="No pudimos cargar el Horario semanal"
      description="Revisa tu conexión e intenta de nuevo. Las actividades y el historial siguen seguros."
    />
  );
}
