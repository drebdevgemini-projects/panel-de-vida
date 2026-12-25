"use client";

import { useState } from "react";
import { CircleCheck, Download } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ReportExportButton({
  text,
  filename,
}: {
  text: string;
  filename: string;
}) {
  const [exported, setExported] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleExport() {
    try {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
      setError(null);
      setExported(true);
    } catch {
      setError("No se pudo generar la descarga en este dispositivo.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={handleExport}
        className="h-12 w-full border-primary bg-surface text-on-surface hover:bg-surface-variant sm:w-fit"
      >
        <Download className="size-4 shrink-0" aria-hidden="true" />
        <span className="text-body-md">Exportar reporte (.txt)</span>
      </Button>
      {exported ? (
        <p
          role="status"
          aria-live="polite"
          className="inline-flex items-start gap-1.5 text-label text-pretty text-on-surface-variant"
        >
          <CircleCheck
            className="mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>Se descargó {filename} en texto plano.</span>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-label text-pretty text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
