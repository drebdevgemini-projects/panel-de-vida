"use client";

import { useActionState, useEffect, useRef, type ChangeEvent } from "react";
import { Check, ChevronDown, CircleAlert, LoaderCircle } from "lucide-react";

import { updatePermissionAction } from "@/app/actions/admin/update-permission";
import {
  INITIAL_UPDATE_PERMISSION_STATE,
  type UpdatePermissionState,
} from "@/lib/admin/admin-state";
import type { AppModule, ModuleLevel } from "@/lib/auth/module-access";

const LEVEL_OPTIONS: ReadonlyArray<{ value: ModuleLevel; label: string }> = [
  { value: "sin_acceso", label: "Sin acceso" },
  { value: "lector", label: "Lector" },
  { value: "editor", label: "Editor" },
];

type PermissionRowProps = {
  userId: string;
  module: AppModule;
  label: string;
  level: ModuleLevel;
};

export function PermissionRow({
  userId,
  module,
  label,
  level: initialLevel,
}: PermissionRowProps) {
  const [state, formAction, isPending] = useActionState<
    UpdatePermissionState,
    FormData
  >(updatePermissionAction, INITIAL_UPDATE_PERMISSION_STATE);
  const selectRef = useRef<HTMLSelectElement>(null);
  const savedLevel = useRef<ModuleLevel>(initialLevel);

  useEffect(() => {
    savedLevel.current = initialLevel;
  }, [initialLevel]);

  useEffect(() => {
    if (state.status === "success" && state.updated) {
      savedLevel.current = state.updated.level;
    } else if (state.status === "error" && selectRef.current) {
      selectRef.current.value = savedLevel.current;
    }
  }, [state]);

  const selectId = `${userId}-${module}`;

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <form action={formAction} aria-busy={isPending} className="flex flex-col gap-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label
          htmlFor={selectId}
          className="flex min-w-0 items-center gap-2 text-body-md text-on-surface"
        >
          <span>{label}</span>
          {isPending ? (
            <LoaderCircle
              className="size-4 shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
        </label>
        <div className="relative shrink-0">
          <select
            ref={selectRef}
            key={initialLevel}
            id={selectId}
            name="level"
            defaultValue={initialLevel}
            onChange={handleChange}
            disabled={isPending}
            className="h-11 appearance-none rounded-full border border-outline bg-surface pr-9 pl-3.5 text-label text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60"
          >
            {LEVEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </div>

      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="module" value={module} />

      {!isPending && state.status === "success" ? (
        <p
          role="status"
          className="flex items-center justify-end gap-1 text-label text-on-surface-variant"
        >
          <Check className="size-4" aria-hidden="true" />
          <span>Guardado</span>
        </p>
      ) : null}

      {!isPending && state.status === "error" && state.message ? (
        <p
          role="alert"
          className="flex items-start justify-end gap-1 text-right text-label text-destructive"
        >
          <CircleAlert
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span className="text-pretty">{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}
