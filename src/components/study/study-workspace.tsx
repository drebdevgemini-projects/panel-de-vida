"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Plus,
  Search,
} from "lucide-react";

import {
  getStudyCategoryLabel,
  STUDY_CATEGORIES,
  STUDY_STATUS_LABELS,
  type StudyTopicStatus,
} from "@/lib/study/catalog";
import {
  formatBogotaDateFromTimestamp,
  formatStudyDateTime,
  formatWeekRange,
} from "@/lib/study/dates";
import type {
  StudyDashboard,
  StudyPlanWeekView,
  StudySessionSummary,
  StudyTopicCard,
} from "@/lib/study/types";

import { CompleteSessionButton } from "./complete-session-button";
import { studyInputClassName } from "./form-styles";
import { PlanGenerateButton, PlanWeekSelector } from "./plan-actions";

export type StudyTab = "programa" | "biblioteca" | "historial";

const TABS: ReadonlyArray<{ id: StudyTab; label: string }> = [
  { id: "programa", label: "Programa" },
  { id: "biblioteca", label: "Biblioteca" },
  { id: "historial", label: "Historial" },
];

type StatusFilter = "todos" | StudyTopicStatus;

const STATUS_FILTERS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "guardado", label: "Guardado" },
  { value: "programado", label: "Programado" },
  { value: "abordado", label: "Abordado" },
];

const PRIMARY_LINK_CLASS =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const OUTLINE_LINK_CLASS =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const ICON_BUTTON_CLASS =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const CARD_LINK_CLASS =
  "flex flex-col gap-2 rounded-xl bg-card-neutral p-4 transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

type StudyWorkspaceProps = {
  dashboard: StudyDashboard;
  monthLabel: string;
  monthKey: string;
  prevMonthKey: string;
  nextMonthKey: string;
  currentMonthKey: string;
  initialTab: StudyTab;
  aviso: string | null;
  avisoTone?: "info" | "success";
};

export function StudyWorkspace({
  dashboard,
  monthLabel,
  monthKey,
  prevMonthKey,
  nextMonthKey,
  currentMonthKey,
  initialTab,
  aviso,
  avisoTone = "info",
}: StudyWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<StudyTab>(initialTab);

  return (
    <div className="flex flex-col gap-5">
      {aviso ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          {avisoTone === "success" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <p className="text-pretty">{aviso}</p>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Vistas del módulo Estudio bíblico"
        className="grid grid-cols-3 gap-1 rounded-full bg-surface-variant p-1"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`study-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`study-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-11 rounded-full px-2 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`study-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`study-tab-${activeTab}`}
        className="flex flex-col gap-5"
      >
        {activeTab === "programa" ? (
          <ProgramaPanel
            dashboard={dashboard}
            monthLabel={monthLabel}
            monthKey={monthKey}
            prevMonthKey={prevMonthKey}
            nextMonthKey={nextMonthKey}
            currentMonthKey={currentMonthKey}
          />
        ) : null}
        {activeTab === "biblioteca" ? (
          <BibliotecaPanel dashboard={dashboard} />
        ) : null}
        {activeTab === "historial" ? (
          <HistorialPanel dashboard={dashboard} />
        ) : null}
      </div>
    </div>
  );
}

function ProgramaPanel({
  dashboard,
  monthLabel,
  monthKey,
  prevMonthKey,
  nextMonthKey,
  currentMonthKey,
}: {
  dashboard: StudyDashboard;
  monthLabel: string;
  monthKey: string;
  prevMonthKey: string;
  nextMonthKey: string;
  currentMonthKey: string;
}) {
  const { plan, nextSession, upcomingSessions, isAdmin } = dashboard;
  const planHasSessions = Boolean(
    plan?.weeks.some((week) => week.session !== null),
  );
  const isCurrentMonth = monthKey === currentMonthKey;

  return (
    <div className="flex flex-col gap-6">
      <NextStudyCard
        nextSession={nextSession}
        isAdmin={isAdmin}
        hasPlan={Boolean(plan)}
      />

      {upcomingSessions.length > 0 ? (
        <section
          aria-labelledby="proximas-sesiones-titulo"
          className="flex flex-col gap-3"
        >
          <h2
            id="proximas-sesiones-titulo"
            className="text-body-lg text-on-surface"
          >
            Próximas sesiones
          </h2>
          <ul className="flex flex-col gap-2">
            {upcomingSessions.map((session) => (
              <li key={session.id}>
                <SessionSummaryLink session={session} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="plan-mes-titulo" className="flex flex-col gap-3">
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-label text-on-surface-variant">
              Plan del mes
            </span>
            <h2
              id="plan-mes-titulo"
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              {monthLabel}
            </h2>
            {isCurrentMonth ? (
              <span className="self-start rounded-full bg-surface-variant px-2.5 py-1 text-label text-on-surface-variant">
                Mes en curso
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              href={`/estudio?mes=${prevMonthKey}&tab=programa`}
              aria-label="Mes anterior"
              className={ICON_BUTTON_CLASS}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </Link>
            <Link
              href={`/estudio?mes=${nextMonthKey}&tab=programa`}
              aria-label="Mes siguiente"
              className={ICON_BUTTON_CLASS}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {!plan ? (
          <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
            <p className="text-body-md text-pretty text-on-surface-variant">
              {isAdmin
                ? "Aún no hay plan para este mes. Genera una propuesta con una categoría por semana."
                : "El administrador aún no ha generado el plan de este mes."}
            </p>
            {isAdmin ? (
              <PlanGenerateButton
                monthStart={dashboard.monthStart}
                hasPlan={false}
              />
            ) : null}
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {plan.weeks.map((week) => (
                <PlanWeekCard key={week.id} week={week} isAdmin={isAdmin} />
              ))}
            </ul>

            {isAdmin ? (
              planHasSessions ? (
                <p className="rounded-xl bg-card-neutral p-4 text-label text-pretty text-on-surface-variant">
                  No se puede regenerar el mes mientras tenga sesiones armadas.
                  Puedes ajustar las semanas libres una por una.
                </p>
              ) : (
                <div className="rounded-xl bg-card-neutral p-4">
                  <PlanGenerateButton
                    monthStart={dashboard.monthStart}
                    hasPlan
                  />
                </div>
              )
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function NextStudyCard({
  nextSession,
  isAdmin,
  hasPlan,
}: {
  nextSession: StudySessionSummary | null;
  isAdmin: boolean;
  hasPlan: boolean;
}) {
  if (!nextSession) {
    return (
      <article
        aria-labelledby="next-study-title"
        className="flex flex-col gap-3 rounded-xl bg-card-accent p-6 text-card-accent-fg"
      >
        <span className="text-label">Próximo estudio</span>
        <h2
          id="next-study-title"
          className="font-heading text-heading-sm text-balance"
        >
          Aún no hay una sesión programada
        </h2>
        <p className="text-body-md text-pretty">
          {isAdmin
            ? hasPlan
              ? "Elige una semana del plan y arma una sesión con un tema de la biblioteca."
              : "Genera el plan del mes y luego arma la primera sesión con un tema de la biblioteca."
            : "Cuando el administrador arme una sesión, aparecerá aquí para leerla con calma."}
        </p>
      </article>
    );
  }

  return (
    <article
      aria-labelledby="next-study-title"
      className="flex flex-col gap-3 rounded-xl bg-card-accent p-6 text-card-accent-fg"
    >
      <span className="text-label tabular-nums">
        Próximo estudio ·{" "}
        {formatStudyDateTime(
          nextSession.scheduledDate,
          nextSession.scheduledTime,
          nextSession.scheduledEndTime,
        )}
      </span>
      <h2
        id="next-study-title"
        className="font-heading text-heading-sm text-balance"
      >
        {nextSession.topicTitle}
      </h2>
      <p className="text-label text-pretty">
        Categoría: {getStudyCategoryLabel(nextSession.topicCategory)}
        {nextSession.topicReference
          ? ` · Lectura: ${nextSession.topicReference}`
          : ""}
      </p>
      <footer className="flex flex-wrap items-center gap-2 pt-1">
        <Link
          href={`/estudio/sesion/${nextSession.id}`}
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Abrir programa</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        {isAdmin ? (
          <CompleteSessionButton sessionId={nextSession.id} />
        ) : null}
      </footer>
    </article>
  );
}

function SessionSummaryLink({ session }: { session: StudySessionSummary }) {
  return (
    <Link
      href={`/estudio/sesion/${session.id}`}
      prefetch={false}
      className={CARD_LINK_CLASS}
    >
      <span className="text-label tabular-nums text-on-surface-variant">
        {formatStudyDateTime(
          session.scheduledDate,
          session.scheduledTime,
          session.scheduledEndTime,
        )}
      </span>
      <span className="text-body-lg text-pretty text-on-surface">
        {session.topicTitle}
      </span>
      <span className="text-label text-on-surface-variant">
        {getStudyCategoryLabel(session.topicCategory)}
        {session.topicReference ? ` · ${session.topicReference}` : ""}
      </span>
    </Link>
  );
}

function PlanWeekCard({
  week,
  isAdmin,
}: {
  week: StudyPlanWeekView;
  isAdmin: boolean;
}) {
  const categoryLabel = getStudyCategoryLabel(week.category);
  const session = week.session;

  return (
    <li className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
      <header className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-body-lg text-on-surface">
            Semana {week.weekIndex}
          </h3>
          <span className="text-label tabular-nums text-on-surface-variant">
            {formatWeekRange(week.weekStart)}
          </span>
        </div>
        {session?.completedAt ? (
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
            Abordada
          </span>
        ) : week.isManual ? (
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
            Ajustada
          </span>
        ) : null}
      </header>

      {isAdmin && !session ? (
        <PlanWeekSelector
          planWeekId={week.id}
          weekIndex={week.weekIndex}
          initialCategory={week.category}
        />
      ) : (
        <p className="text-body-md text-on-surface">{categoryLabel}</p>
      )}

      {!session && !week.hasAvailableTopic ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-3 py-2 text-label text-on-surface-variant"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">
            No hay temas disponibles de {categoryLabel} en la biblioteca.
            {isAdmin
              ? " Agrega un tema de esta categoría antes de armar la sesión."
              : ""}
          </p>
        </div>
      ) : null}

      {session ? (
        <div className="flex flex-col gap-2 border-t border-outline pt-3">
          <p className="text-label tabular-nums text-on-surface-variant">
            {formatStudyDateTime(
              session.scheduledDate,
              session.scheduledTime,
              session.scheduledEndTime,
            )}
          </p>
          <p className="text-body-md text-pretty text-on-surface">
            {session.topicTitle}
          </p>
          {session.topicReference ? (
            <p className="text-label text-on-surface-variant">
              Lectura: {session.topicReference}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href={`/estudio/sesion/${session.id}`}
              prefetch={false}
              className={PRIMARY_LINK_CLASS}
            >
              <span className="text-label">Abrir programa</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {isAdmin && !session.completedAt ? (
              <Link
                href={`/estudio/sesion/${session.id}/editar`}
                prefetch={false}
                className={OUTLINE_LINK_CLASS}
              >
                <span className="text-label">Editar sesión</span>
              </Link>
            ) : null}
          </div>
        </div>
      ) : isAdmin ? (
        week.hasAvailableTopic ? (
          <Link
            href={`/estudio/sesion/nueva?semana=${week.id}`}
            prefetch={false}
            className={PRIMARY_LINK_CLASS}
          >
            <span className="text-label">Armar sesión</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href={`/estudio/temas/nuevo?categoria=${week.category}`}
            prefetch={false}
            className={OUTLINE_LINK_CLASS}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="text-label">Agregar tema de {categoryLabel}</span>
          </Link>
        )
      ) : null}
    </li>
  );
}

function BibliotecaPanel({ dashboard }: { dashboard: StudyDashboard }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");

  const normalizedQuery = query.trim().toLocaleLowerCase("es-CO");
  const filtered = dashboard.topics.filter((topic) => {
    if (statusFilter !== "todos" && topic.status !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = `${topic.title} ${getStudyCategoryLabel(topic.category)} ${
      topic.reference ?? ""
    }`.toLocaleLowerCase("es-CO");
    return haystack.includes(normalizedQuery);
  });

  const groups = STUDY_CATEGORIES.map((category) => ({
    category,
    topics: filtered.filter((topic) => topic.category === category),
  })).filter((group) => group.topics.length > 0);

  const hasFilters = normalizedQuery.length > 0 || statusFilter !== "todos";
  const hasTopics = dashboard.topics.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-body-lg text-on-surface">Biblioteca de temas</h2>
          <p className="text-label text-on-surface-variant">
            {dashboard.topics.length}{" "}
            {dashboard.topics.length === 1 ? "tema guardado" : "temas guardados"}
          </p>
        </div>
        {dashboard.canCreateTopics ? (
          <Link href="/estudio/temas/nuevo" prefetch={false} className={PRIMARY_LINK_CLASS}>
            <Plus className="size-4" aria-hidden="true" />
            <span className="text-label">Nuevo tema</span>
          </Link>
        ) : null}
      </header>

      <label htmlFor="library-search" className="flex flex-col gap-2">
        <span className="text-label font-medium text-on-surface">
          Buscar en biblioteca
        </span>
        <span className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 size-4 text-on-surface-variant"
            aria-hidden="true"
          />
          <input
            id="library-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tema, categoría o lectura…"
            className={`${studyInputClassName} pl-10`}
          />
        </span>
      </label>

      <div
        role="group"
        aria-label="Filtrar por estado"
        className="flex flex-wrap gap-2"
      >
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(filter.value)}
              className={`min-h-11 rounded-full px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "bg-primary text-on-primary"
                  : "bg-surface-variant text-on-surface hover:bg-surface"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {!hasTopics ? (
        <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
          <h3 className="text-body-lg text-on-surface">
            La biblioteca está vacía
          </h3>
          <p className="text-body-md text-pretty text-on-surface-variant">
            {dashboard.canCreateTopics
              ? "Agrega el primer tema con su categoría y al menos un enlace oficial de jw.org."
              : "Cuando un editor o el administrador agregue temas, aparecerán aquí."}
          </p>
          {dashboard.canCreateTopics ? (
            <Link
              href="/estudio/temas/nuevo"
              prefetch={false}
              className={`${PRIMARY_LINK_CLASS} self-start`}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="text-label">Agregar el primer tema</span>
            </Link>
          ) : null}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-pretty text-on-surface-variant">
            {hasFilters
              ? "No hay temas que coincidan con la búsqueda o el filtro."
              : "No hay temas para mostrar."}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("todos");
              }}
              className={`${OUTLINE_LINK_CLASS} self-start`}
            >
              <span className="text-label">Limpiar filtros</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section
              key={group.category}
              aria-labelledby={`library-cat-${group.category}`}
              className="flex flex-col gap-2"
            >
              <header className="flex items-center justify-between gap-2">
                <h3
                  id={`library-cat-${group.category}`}
                  className="text-body-md font-medium text-on-surface"
                >
                  {getStudyCategoryLabel(group.category)}
                </h3>
                <span className="text-label text-on-surface-variant">
                  {group.topics.length}
                </span>
              </header>
              <ul className="flex flex-col gap-2">
                {group.topics.map((topic) => (
                  <li key={topic.id}>
                    <TopicCard topic={topic} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function TopicCard({ topic }: { topic: StudyTopicCard }) {
  const categoryLabel = getStudyCategoryLabel(topic.category);
  const statusLabel = STUDY_STATUS_LABELS[topic.status];

  const statusClass =
    topic.status === "programado"
      ? "bg-primary text-on-primary"
      : topic.status === "abordado"
        ? "border border-outline bg-surface text-on-surface-variant"
        : "border border-outline bg-surface text-on-surface";

  let detail: string;
  if (topic.status === "programado" && topic.session) {
    detail = formatStudyDateTime(
      topic.session.scheduledDate,
      topic.session.scheduledTime,
      topic.session.scheduledEndTime,
    );
  } else if (topic.status === "abordado" && topic.archivedAt) {
    detail = `Archivado el ${formatBogotaDateFromTimestamp(topic.archivedAt)}`;
  } else if (topic.status === "abordado") {
    detail = "Tema abordado";
  } else {
    detail = "Pendiente de asignar fecha";
  }

  return (
    <Link
      href={`/estudio/temas/${topic.id}`}
      prefetch={false}
      className={CARD_LINK_CLASS}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-label text-on-surface-variant">
          {categoryLabel}
          {topic.reference ? ` · ${topic.reference}` : ""}
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-label ${statusClass}`}
        >
          {statusLabel}
        </span>
      </span>
      <span className="text-body-lg text-pretty text-on-surface">
        {topic.title}
      </span>
      <span className="text-label text-on-surface-variant">
        {detail} · {topic.linksCount}{" "}
        {topic.linksCount === 1 ? "enlace" : "enlaces"}
      </span>
    </Link>
  );
}

function HistorialPanel({ dashboard }: { dashboard: StudyDashboard }) {
  const { historySessions, archivedTopics } = dashboard;

  if (historySessions.length === 0 && archivedTopics.length === 0) {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-card-neutral p-5">
        <h2 className="text-body-lg text-on-surface">Historial de estudio</h2>
        <p className="text-body-md text-pretty text-on-surface-variant">
          Aún no hay sesiones marcadas como abordadas. Cuando el administrador
          marque una sesión, quedará registrada aquí junto con su tema
          archivado.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="historial-sesiones-titulo"
        className="flex flex-col gap-3"
      >
        <h2
          id="historial-sesiones-titulo"
          className="text-body-lg text-on-surface"
        >
          Sesiones realizadas
        </h2>
        {historySessions.length === 0 ? (
          <p className="text-label text-pretty text-on-surface-variant">
            Aún no hay sesiones marcadas como abordadas.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {historySessions.map((session) => (
              <li key={session.id}>
                <Link
                  href={`/estudio/sesion/${session.id}`}
                  prefetch={false}
                  className={CARD_LINK_CLASS}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-label tabular-nums text-on-surface-variant">
                      {formatStudyDateTime(
                        session.scheduledDate,
                        session.scheduledTime,
                        session.scheduledEndTime,
                      )}
                    </span>
                    <span className="shrink-0 rounded-full border border-outline bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                      Abordada
                    </span>
                  </span>
                  <span className="text-body-lg text-pretty text-on-surface">
                    {session.topicTitle}
                  </span>
                  <span className="text-label text-on-surface-variant">
                    {getStudyCategoryLabel(session.topicCategory)}
                    {session.topicReference
                      ? ` · ${session.topicReference}`
                      : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="historial-temas-titulo"
        className="flex flex-col gap-3"
      >
        <h2
          id="historial-temas-titulo"
          className="text-body-lg text-on-surface"
        >
          Temas abordados
        </h2>
        {archivedTopics.length === 0 ? (
          <p className="text-label text-pretty text-on-surface-variant">
            Aún no hay temas archivados.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {archivedTopics.map((topic) => (
              <li key={topic.id}>
                <Link
                  href={`/estudio/temas/${topic.id}`}
                  prefetch={false}
                  className={CARD_LINK_CLASS}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-label text-on-surface-variant">
                      {getStudyCategoryLabel(topic.category)}
                      {topic.reference ? ` · ${topic.reference}` : ""}
                    </span>
                    <span className="shrink-0 rounded-full border border-outline bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                      Abordado
                    </span>
                  </span>
                  <span className="text-body-lg text-pretty text-on-surface">
                    {topic.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
