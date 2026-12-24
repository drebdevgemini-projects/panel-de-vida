"use client";

import { useRouter } from "next/navigation";

import type {
  HeatmapActivitySelectOption,
  SemesterSelectOption,
} from "@/lib/schedule/data";

import { scheduleLabelClassName, scheduleSelectClassName } from "./form-styles";

export function HeatmapSemesterSelect({
  semesterKey,
  options,
  mode,
  selectedActivityId,
}: {
  semesterKey: string;
  options: readonly SemesterSelectOption[];
  mode: "general" | "actividad";
  selectedActivityId: string | null;
}) {
  const router = useRouter();

  function handleChange(nextSemester: string) {
    const params = new URLSearchParams();
    params.set("semestre", nextSemester);
    if (mode === "actividad") {
      params.set("modo", "actividad");
      if (selectedActivityId) {
        params.set("actividad", selectedActivityId);
      }
    }
    router.push(`/horario/mapa?${params.toString()}`);
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <label
        htmlFor="heatmap-semester-select"
        className="text-label text-on-surface-variant"
      >
        Semestre
      </label>
      <select
        id="heatmap-semester-select"
        aria-label="Seleccionar semestre"
        value={semesterKey}
        onChange={(event) => handleChange(event.target.value)}
        className="min-h-11 rounded-full border border-outline bg-surface-variant px-4 text-label text-on-surface transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30"
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function HeatmapActivitySelect({
  semesterKey,
  selectedActivityId,
  options,
}: {
  semesterKey: string;
  selectedActivityId: string;
  options: readonly HeatmapActivitySelectOption[];
}) {
  const router = useRouter();

  function handleChange(nextActivityId: string) {
    const params = new URLSearchParams();
    params.set("semestre", semesterKey);
    params.set("modo", "actividad");
    params.set("actividad", nextActivityId);
    router.push(`/horario/mapa?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor="heatmap-activity-select"
        className={scheduleLabelClassName}
      >
        Actividad fija
      </label>
      <select
        id="heatmap-activity-select"
        value={selectedActivityId}
        onChange={(event) => handleChange(event.target.value)}
        className={scheduleSelectClassName}
      >
        {options.map((option) => {
          const daysSuffix = option.weekdaysLabel
            ? ` (${option.weekdaysLabel})`
            : "";
          const archivedSuffix = option.archived ? " · archivada" : "";
          return (
            <option key={option.id} value={option.id}>
              {option.title}
              {daysSuffix}
              {archivedSuffix}
            </option>
          );
        })}
      </select>
    </div>
  );
}
