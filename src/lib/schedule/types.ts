import type { ScheduleActivityKind } from "./catalog.ts";

/** Fila de `public.schedule_activities`. */
export type ScheduleActivityRow = {
  id: string;
  kind: ScheduleActivityKind;
  title: string;
  time: string | null;
  duration_minutes: number | null;
  notes: string | null;
  archived_at: string | null;
  study_session_id?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Fila de `public.schedule_activity_patterns`. */
export type ScheduleActivityPatternRow = {
  id: string;
  activity_id: string;
  weekday_mask: number;
  valid_from: string;
  valid_to: string | null;
  created_at: string;
};

/** Fila de `public.schedule_activity_assignees`. */
export type ScheduleActivityAssigneeRow = {
  activity_id: string;
  profile_id: string;
  display_name: string;
  created_at: string;
};

/** Fila de `public.schedule_occurrences`. */
export type ScheduleOccurrenceRow = {
  id: string;
  activity_id: string;
  pattern_id: string | null;
  original_date: string;
  scheduled_date: string;
  completed_at: string | null;
  completed_by: string | null;
  completed_by_name: string | null;
  skipped_at: string | null;
  skipped_by: string | null;
  skipped_by_name: string | null;
  created_at: string;
  updated_at: string;
};

/** Perfil activo que puede ser responsable (RPC de lista). */
export type AssignableProfile = {
  id: string;
  display_name: string;
};

export type ScheduleAssignee = {
  profileId: string;
  displayName: string;
};

/** Campos mínimos de una ocurrencia para el dominio puro. */
export type OccurrenceStateFields = {
  scheduled_date: string;
  completed_at: string | null;
  skipped_at: string | null;
};

/** Campos mínimos para validar el cambio de tipo y la edición hacia adelante. */
export type OccurrenceKindGuardFields = OccurrenceStateFields & {
  original_date: string;
};

/** Ocurrencia con datos de su actividad para tarjetas y vista de semana. */
export type ScheduleOccurrenceView = OccurrenceStateFields & {
  id: string;
  activityId: string;
  kind: ScheduleActivityKind;
  title: string;
  time: string | null;
  durationMinutes: number | null;
  notes: string | null;
  archivedAt: string | null;
  studySessionId: string | null;
  originalDate: string;
  completedByName: string | null;
  skippedByName: string | null;
  assignees: ScheduleAssignee[];
};

export type DayGroup<T> = {
  dateIso: string;
  weekday: number;
  occurrences: T[];
};
