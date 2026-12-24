-- Spec 002 · Horario semanal y mapa de calor (Fase 1)
-- Esquema base: actividades, patrones de días, responsables y ocurrencias.
-- RLS de solo lectura para el módulo; las escrituras solo entran por RPCs
-- SECURITY DEFINER de la migración 0007.

begin;

-- Enumeración del tipo de actividad
create type public.schedule_activity_kind as enum ('fija', 'variable');

-- Actividad lógica: nunca se borra físicamente; se archiva.
create table public.schedule_activities (
  id uuid primary key default gen_random_uuid(),
  kind public.schedule_activity_kind not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  "time" time without time zone,
  duration_minutes smallint check (
    duration_minutes is null or duration_minutes in (15, 20, 30, 60)
  ),
  notes text check (notes is null or char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Versiones del patrón de días de una actividad fija.
-- Los bits 0..6 de weekday_mask representan lunes..domingo (ISO 1..7).
create table public.schedule_activity_patterns (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null
    references public.schedule_activities (id) on delete cascade,
  weekday_mask smallint not null check (weekday_mask between 1 and 127),
  valid_from date not null,
  valid_to date check (valid_to is null or valid_to >= valid_from),
  created_at timestamptz not null default now()
);

create unique index schedule_activity_patterns_open_uidx
  on public.schedule_activity_patterns (activity_id)
  where valid_to is null;

create index schedule_activity_patterns_activity_idx
  on public.schedule_activity_patterns (activity_id, valid_from, valid_to);

-- Responsables de cada actividad, con nombre congelado para poder leerlo
-- entre usuarios sin exponer más campos de profiles.
create table public.schedule_activity_assignees (
  activity_id uuid not null
    references public.schedule_activities (id) on delete cascade,
  profile_id uuid not null
    references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (activity_id, profile_id)
);

create index schedule_activity_assignees_profile_idx
  on public.schedule_activity_assignees (profile_id);

-- Una fila por ocurrencia materializada (fija o variable).
-- original_date conserva la fecha del patrón o de la variable; scheduled_date
-- es la fecha efectiva y puede cambiar al reprogramar.
create table public.schedule_occurrences (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null
    references public.schedule_activities (id) on delete cascade,
  pattern_id uuid
    references public.schedule_activity_patterns (id) on delete cascade,
  original_date date not null,
  scheduled_date date not null,
  completed_at timestamptz,
  completed_by uuid
    references public.profiles (id) on delete set null,
  completed_by_name text,
  skipped_at timestamptz,
  skipped_by uuid
    references public.profiles (id) on delete set null,
  skipped_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_occurrences_not_both check (
    completed_at is null or skipped_at is null
  ),
  constraint schedule_occurrences_completed_consistent check (
    (
      completed_at is null
      and completed_by is null
      and completed_by_name is null
    )
    or (
      completed_at is not null
      and completed_by_name is not null
      and char_length(btrim(completed_by_name)) between 1 and 80
    )
  ),
  constraint schedule_occurrences_skipped_consistent check (
    (
      skipped_at is null
      and skipped_by is null
      and skipped_by_name is null
    )
    or (
      skipped_at is not null
      and skipped_by_name is not null
      and char_length(btrim(skipped_by_name)) between 1 and 80
    )
  ),
  constraint schedule_occurrences_activity_original_unique
    unique (activity_id, original_date),
  constraint schedule_occurrences_activity_scheduled_unique
    unique (activity_id, scheduled_date)
);

create index schedule_occurrences_scheduled_date_idx
  on public.schedule_occurrences (scheduled_date);
create index schedule_occurrences_activity_scheduled_idx
  on public.schedule_occurrences (activity_id, scheduled_date);
create index schedule_occurrences_pattern_idx
  on public.schedule_occurrences (pattern_id);

-- updated_at automático (reutiliza la función de la spec 001)
create trigger schedule_activities_set_updated_at
before update on public.schedule_activities
for each row execute function public.set_updated_at();

create trigger schedule_occurrences_set_updated_at
before update on public.schedule_occurrences
for each row execute function public.set_updated_at();

-- RLS activo en todas las tablas
alter table public.schedule_activities enable row level security;
alter table public.schedule_activity_patterns enable row level security;
alter table public.schedule_activity_assignees enable row level security;
alter table public.schedule_occurrences enable row level security;

-- Privilegios base: clientes solo leen; las escrituras entran por RPCs.
revoke all on table public.schedule_activities from public, anon, authenticated;
revoke all on table public.schedule_activity_patterns from public, anon, authenticated;
revoke all on table public.schedule_activity_assignees from public, anon, authenticated;
revoke all on table public.schedule_occurrences from public, anon, authenticated;

grant all on table public.schedule_activities to service_role;
grant all on table public.schedule_activity_patterns to service_role;
grant all on table public.schedule_activity_assignees to service_role;
grant all on table public.schedule_occurrences to service_role;

grant select on table public.schedule_activities to authenticated;
grant select on table public.schedule_activity_patterns to authenticated;
grant select on table public.schedule_activity_assignees to authenticated;
grant select on table public.schedule_occurrences to authenticated;

-- Políticas de lectura: cualquier nivel Lector o superior del módulo Horario.
create policy "schedule_activities_select_module"
on public.schedule_activities
for select
to authenticated
using (public.has_module_access('horario', 'lector'));

create policy "schedule_activity_patterns_select_module"
on public.schedule_activity_patterns
for select
to authenticated
using (public.has_module_access('horario', 'lector'));

create policy "schedule_activity_assignees_select_module"
on public.schedule_activity_assignees
for select
to authenticated
using (public.has_module_access('horario', 'lector'));

create policy "schedule_occurrences_select_module"
on public.schedule_occurrences
for select
to authenticated
using (public.has_module_access('horario', 'lector'));

commit;
