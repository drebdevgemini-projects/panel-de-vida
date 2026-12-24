"use client";

import {
  useActionState,
  useEffect,
  useRef,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, LoaderCircle, RefreshCw } from "lucide-react";

import { generateStudyPlanAction } from "@/app/actions/study/generate-plan";
import { updatePlanWeekAction } from "@/app/actions/study/update-plan-week";
import { Button } from "@/components/ui/button";
import {
  STUDY_CATEGORIES,
  STUDY_CATEGORY_LABELS,
  type StudyCategory,
} from "@/lib/study/catalog";
import {
  INITIAL_PLAN_ACTION_STATE,
  INITIAL_PLAN_WEEK_STATE,
  type PlanActionState,
  type PlanWeekState,
} from "@/lib/study/state";

export function PlanGenerateButton({
  monthStart,
  hasPlan,
}: {
  monthStart: string;
  hasPlan: boolean;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    PlanActionState,
    FormData
  >(generateStudyPlanAction, INITIAL_PLAN_ACTION_STATE);

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} aria-busy={isPending} className="flex flex-col gap-2">
      <input type="hidden" name="monthStart" value={monthStart} />
      {hasPlan ? (
        <p className="text-label text-pretty text-on-surface-variant">
          Regenerar reemplaza las categorías propuestas de las semanas sin
          sesión armada.
        </p>
      ) : null}
      <Button type="submit" disabled={isPending} className="h-11 w-full">
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="size-4" aria-hidden="true" />
        )}
        <span className="text-label">
          {isPending
            ? "Generando propuesta…"
            : hasPlan
              ? "Regenerar propuesta del mes"
              : "Generar propuesta del mes"}
        </span>
      </Button>

      {state.status === "success" && state.message ? (
        <p
          role="status"
          className="flex items-start gap-1.5 text-label text-pretty text-on-surface-variant"
        >
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </p>
      ) : null}

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-label text-pretty text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}

export function PlanWeekSelector({
  planWeekId,
  weekIndex,
  initialCategory,
}: {
  planWeekId: string;
  weekIndex: number;
  initialCategory: StudyCategory;
}) {
  const [state, formAction, isPending] = useActionState<
    PlanWeekState,
    FormData
  >(updatePlanWeekAction, INITIAL_PLAN_WEEK_STATE);
  const selectRef = useRef<HTMLSelectElement>(null);
  const savedCategory = useRef<StudyCategory>(initialCategory);
  const router = useRouter();

  useEffect(() => {
    savedCategory.current = initialCategory;
    if (selectRef.current) {
      selectRef.current.value = initialCategory;
    }
  }, [initialCategory]);

  useEffect(() => {
    if (state.status === "success") {
      if (selectRef.current) {
        const selected = selectRef.current.value;
        if ((STUDY_CATEGORIES as readonly string[]).includes(selected)) {
          savedCategory.current = selected as StudyCategory;
        }
      }
      router.refresh();
      return;
    }
    if (state.status === "error" && selectRef.current) {
      selectRef.current.value = savedCategory.current;
    }
  }, [state, router]);

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    event.currentTarget.form?.requestSubmit();
  }

  const isJwWeek = initialCategory === "jw_broadcasting";

  return (
    <form action={formAction} aria-busy={isPending} className="flex flex-col gap-1.5">
      <input type="hidden" name="planWeekId" value={planWeekId} />
      <label
        htmlFor={`plan-week-${planWeekId}`}
        className="text-label text-on-surface-variant"
      >
        Categoría de la semana
      </label>
      <div className="flex items-center gap-2">
        <select
          ref={selectRef}
          id={`plan-week-${planWeekId}`}
          name="category"
          defaultValue={initialCategory}
          onChange={handleChange}
          disabled={isPending}
          className="h-11 min-w-0 flex-1 rounded-full border border-outline bg-surface px-4 text-label text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60"
        >
          {STUDY_CATEGORIES.map((value) => (
            <option
              key={value}
              value={value}
              disabled={
                (isJwWeek && value !== "jw_broadcasting") ||
                (value === "jw_broadcasting" && weekIndex > 2)
              }
            >
              {STUDY_CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
        {isPending ? (
          <LoaderCircle
            className="size-4 shrink-0 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {!isPending && state.status === "success" ? (
        <p
          role="status"
          className="flex items-center gap-1 text-label text-on-surface-variant"
        >
          <Check className="size-4" aria-hidden="true" />
          <span>Guardado</span>
        </p>
      ) : null}

      {!isPending && state.status === "error" && state.message ? (
        <p
          role="alert"
          className="flex items-start gap-1 text-label text-pretty text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}
