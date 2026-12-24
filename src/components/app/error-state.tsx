"use client";

import { CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ErrorState({
  reset,
  title = "No pudimos cargar tu panel",
  description = "Revisa tu conexión e intenta de nuevo. Tus datos siguen seguros.",
}: {
  reset: () => void;
  title?: string;
  description?: string;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-5 py-10">
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-xl bg-surface-variant p-5"
      >
        <CircleAlert className="size-5 text-foreground" aria-hidden="true" />
        <h1 className="font-heading text-heading text-balance">{title}</h1>
        <p className="text-body-md text-pretty text-muted-foreground">
          {description}
        </p>
        <Button type="button" onClick={reset} className="self-start">
          <span>Reintentar</span>
        </Button>
      </div>
    </main>
  );
}
