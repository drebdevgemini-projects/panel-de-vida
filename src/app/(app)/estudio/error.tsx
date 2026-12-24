"use client";

import { ErrorState } from "@/components/app/error-state";

export default function EstudioError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      reset={reset}
      title="No pudimos cargar el Estudio bíblico"
      description="Revisa tu conexión e intenta de nuevo. Lo que ya está guardado sigue seguro."
    />
  );
}
