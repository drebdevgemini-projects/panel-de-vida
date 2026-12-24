import {
  JW_CATEGORY,
  NON_JW_CATEGORIES,
  type StudyCategory,
  type StudySectionType,
  type StudyTopicStatus,
} from "./catalog.ts";

export type PlanProposalWeek = {
  weekIndex: number;
  weekStart: string;
  category: StudyCategory;
};

export type LastSeenByCategory = Partial<
  Record<StudyCategory, string | null | undefined>
>;

function isBefore(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  if (!left && !right) {
    return false;
  }
  if (!left) {
    return true;
  }
  if (!right) {
    return false;
  }
  return left < right;
}

/**
 * Propuesta mensual (RF-21): JW Broadcasting en la semana 1 y las otras siete
 * categorías rotando desde la que lleva más tiempo sin verse. Una categoría
 * nunca vista pasa primero en el orden fijo del catálogo. Al elegir una
 * categoría se marca con el lunes de esa semana para no repetirla en el mes.
 */
export function proposeMonthPlan(
  mondays: readonly string[],
  lastSeenByCategory: LastSeenByCategory = {},
): PlanProposalWeek[] {
  if (mondays.length === 0) {
    return [];
  }

  const lastSeen = new Map<StudyCategory, string | null>();
  for (const category of NON_JW_CATEGORIES) {
    lastSeen.set(category, lastSeenByCategory[category] ?? null);
  }

  return mondays.map((weekStart, index) => {
    if (index === 0) {
      return { weekIndex: 1, weekStart, category: JW_CATEGORY };
    }

    let chosen: StudyCategory = NON_JW_CATEGORIES[0];
    let chosenLastSeen = lastSeen.get(chosen) ?? null;

    for (const category of NON_JW_CATEGORIES.slice(1)) {
      const candidateLastSeen = lastSeen.get(category) ?? null;
      if (isBefore(candidateLastSeen, chosenLastSeen)) {
        chosen = category;
        chosenLastSeen = candidateLastSeen;
      }
    }

    lastSeen.set(chosen, weekStart);
    return { weekIndex: index + 1, weekStart, category: chosen };
  });
}

export type PlanWeekLike = {
  weekIndex: number;
  category: StudyCategory;
};

export type PlanCategoryChange =
  | {
      ok: true;
      changes: Array<{ weekIndex: number; category: StudyCategory }>;
    }
  | { ok: false; message: string };

export const MENSAJE_JW_SOLO_PRIMERAS =
  "JW Broadcasting solo puede ir en la semana 1 o la semana 2.";
export const MENSAJE_JW_PERMANECE =
  "JW Broadcasting debe permanecer en la semana 1 o la semana 2. Muévelo primero a la otra semana.";

/**
 * Aplica un cambio de categoría respetando que JW Broadcasting quede en la
 * semana 1 o 2. Mover JW a la otra semana intercambia ambas categorías.
 */
export function applyPlanCategoryChange(
  weeks: readonly PlanWeekLike[],
  targetWeekIndex: number,
  newCategory: StudyCategory,
): PlanCategoryChange {
  const target = weeks.find((week) => week.weekIndex === targetWeekIndex);
  if (!target) {
    return { ok: false, message: "La semana no existe en el plan." };
  }
  if (target.category === newCategory) {
    return { ok: true, changes: [] };
  }

  const otherJw = weeks.find(
    (week) =>
      week.weekIndex !== targetWeekIndex && week.category === JW_CATEGORY,
  );

  if (newCategory === JW_CATEGORY) {
    if (targetWeekIndex > 2) {
      return { ok: false, message: MENSAJE_JW_SOLO_PRIMERAS };
    }
    if (otherJw) {
      if (otherJw.weekIndex > 2) {
        return { ok: false, message: MENSAJE_JW_SOLO_PRIMERAS };
      }
      return {
        ok: true,
        changes: [
          { weekIndex: otherJw.weekIndex, category: target.category },
          { weekIndex: targetWeekIndex, category: JW_CATEGORY },
        ],
      };
    }
    return {
      ok: true,
      changes: [{ weekIndex: targetWeekIndex, category: JW_CATEGORY }],
    };
  }

  if (target.category === JW_CATEGORY) {
    return { ok: false, message: MENSAJE_JW_PERMANECE };
  }

  return {
    ok: true,
    changes: [{ weekIndex: targetWeekIndex, category: newCategory }],
  };
}

export function deriveTopicStatus({
  archivedAt,
  hasActiveSession,
}: {
  archivedAt: string | null;
  hasActiveSession: boolean;
}): StudyTopicStatus {
  if (archivedAt) {
    return "abordado";
  }
  return hasActiveSession ? "programado" : "guardado";
}

export type SectionContentLike = {
  body: string;
  links: ReadonlyArray<{ url: string }>;
};

export function hasSectionContent(section: SectionContentLike): boolean {
  return (
    section.body.trim().length > 0 ||
    section.links.some((link) => link.url.trim().length > 0)
  );
}

export function getVisibleSectionTypes(
  sections: Partial<Record<StudySectionType, SectionContentLike>>,
): StudySectionType[] {
  const visible: StudySectionType[] = [];
  for (const type of ["discurso_video", "preguntas", "interactivo"] as const) {
    const section = sections[type];
    if (section && hasSectionContent(section)) {
      visible.push(type);
    }
  }
  return visible;
}
