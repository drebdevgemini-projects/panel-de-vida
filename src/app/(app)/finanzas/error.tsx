"use client";

import { ErrorState } from "@/components/app/error-state";

export default function FinanzasError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      reset={reset}
      title="No pudimos cargar las Finanzas del hogar"
      description="Revisa tu conexión e intenta de nuevo. Tus datos financieros siguen seguros."
    />
  );
}
