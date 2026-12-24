-- Spec 003 · Estudio bíblico (Fase 2)
-- Categorías fijas, biblioteca de temas, plan mensual, sesiones y secciones.
-- RLS: lectura con nivel Lector; temas editables por Editor/Admin; el resto
-- de escrituras solo por service_role tras validar admin en el servidor.

begin;

-- Enumeraciones
create type public.study_category as enum (
  'jw_broadcasting',
  'jehova',
  'jesus',
  'organizacion',
  'historia_ciencia',
  'cualidades',
  'servicio',
  'familia'
);

create type public.study_section_type as enum (
  'discurso_video',
  'preguntas',
  'interactivo'
);

-- Biblioteca de temas (nunca se borran: los abordados se archivan)
create table public.study_topics (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.study_category not null,
  reference text check (
    reference is null or char_length(btrim(reference)) <= 120
  ),
  notes text check (notes is null or char_length(notes) <= 4000),
  links jsonb not null default '[]'::jsonb check (
    jsonb_typeof(links) = 'array'
    and jsonb_array_length(links) between 1 and 8
  ),
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Plan de un mes (mes identificado por su día 1)
create table public.study_month_plans (
  id uuid primary key default gen_random_uuid(),
  month_start date not null unique check (extract(day from month_start) = 1),
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Semanas del plan: cada lunes pertenece al mes en que cae
create table public.study_plan_weeks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null
    references public.study_month_plans (id) on delete cascade,
  week_index smallint not null check (week_index between 1 and 6),
  week_start date not null check (extract(isodow from week_start) = 1),
  category public.study_category not null,
  is_manual boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (plan_id, week_index),
  unique (week_start),
  check (category <> 'jw_broadcasting' or week_index in (1, 2))
);

-- Sesiones armadas por el administrador (una por semana y una por tema)
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_week_id uuid not null unique
    references public.study_plan_weeks (id) on delete restrict,
  topic_id uuid not null unique
    references public.study_topics (id) on delete restrict,
  scheduled_date date not null,
  scheduled_time time without time zone,
  completed_at timestamptz,
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Secciones opcionales de una sesión (solo se guardan si tienen contenido)
create table public.study_session_sections (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null
    references public.study_sessions (id) on delete cascade,
  section_type public.study_section_type not null,
  position smallint not null check (position between 1 and 3),
  body text not null default '' check (char_length(body) <= 6000),
  links jsonb not null default '[]'::jsonb check (
    jsonb_typeof(links) = 'array'
    and jsonb_array_length(links) between 0 and 8
  ),
  responsible_user_id uuid
    references public.profiles (id) on delete set null,
  responsible_name text check (
    responsible_name is null
    or char_length(btrim(responsible_name)) between 1 and 80
  ),
  updated_at timestamptz not null default now(),
  unique (session_id, section_type),
  check (
    (section_type = 'discurso_video' and position = 1)
    or (section_type = 'preguntas' and position = 2)
    or (section_type = 'interactivo' and position = 3)
  ),
  check (btrim(body) <> '' or links <> '[]'::jsonb)
);

-- updated_at automático (reutiliza la función de la spec 001)
create trigger study_topics_set_updated_at
before update on public.study_topics
for each row execute function public.set_updated_at();

create trigger study_month_plans_set_updated_at
before update on public.study_month_plans
for each row execute function public.set_updated_at();

create trigger study_plan_weeks_set_updated_at
before update on public.study_plan_weeks
for each row execute function public.set_updated_at();

create trigger study_sessions_set_updated_at
before update on public.study_sessions
for each row execute function public.set_updated_at();

create trigger study_session_sections_set_updated_at
before update on public.study_session_sections
for each row execute function public.set_updated_at();

-- Índices de consulta
create index study_topics_category_idx on public.study_topics (category);
create index study_topics_archived_at_idx on public.study_topics (archived_at);
create index study_sessions_scheduled_date_idx
  on public.study_sessions (scheduled_date);
create index study_sessions_completed_at_idx
  on public.study_sessions (completed_at);

-- RLS activo en todas las tablas
alter table public.study_topics enable row level security;
alter table public.study_month_plans enable row level security;
alter table public.study_plan_weeks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_session_sections enable row level security;

-- Privilegios base
revoke all on table public.study_topics from anon, authenticated;
revoke all on table public.study_month_plans from anon, authenticated;
revoke all on table public.study_plan_weeks from anon, authenticated;
revoke all on table public.study_sessions from anon, authenticated;
revoke all on table public.study_session_sections from anon, authenticated;

grant all on table public.study_topics to service_role;
grant all on table public.study_month_plans to service_role;
grant all on table public.study_plan_weeks to service_role;
grant all on table public.study_sessions to service_role;
grant all on table public.study_session_sections to service_role;

grant select on table public.study_topics to authenticated;
grant select on table public.study_month_plans to authenticated;
grant select on table public.study_plan_weeks to authenticated;
grant select on table public.study_sessions to authenticated;
grant select on table public.study_session_sections to authenticated;

-- Los editores solo pueden tocar las columnas de contenido del tema.
-- archived_at queda reservado al servidor (service_role) y no se puede borrar.
grant insert (title, category, reference, notes, links)
  on table public.study_topics to authenticated;
grant update (title, category, reference, notes, links)
  on table public.study_topics to authenticated;

-- Políticas de lectura: cualquier nivel Lector o superior del módulo
create policy "study_topics_select_module"
on public.study_topics
for select
to authenticated
using (public.has_module_access('estudio', 'lector'));

create policy "study_month_plans_select_module"
on public.study_month_plans
for select
to authenticated
using (public.has_module_access('estudio', 'lector'));

create policy "study_plan_weeks_select_module"
on public.study_plan_weeks
for select
to authenticated
using (public.has_module_access('estudio', 'lector'));

create policy "study_sessions_select_module"
on public.study_sessions
for select
to authenticated
using (public.has_module_access('estudio', 'lector'));

create policy "study_session_sections_select_module"
on public.study_session_sections
for select
to authenticated
using (public.has_module_access('estudio', 'lector'));

-- Políticas de escritura de temas: Editor o Admin, solo temas no archivados
create policy "study_topics_insert_editor"
on public.study_topics
for insert
to authenticated
with check (
  public.has_module_access('estudio', 'editor')
  and created_by = (select auth.uid())
  and archived_at is null
);

create policy "study_topics_update_editor"
on public.study_topics
for update
to authenticated
using (
  public.has_module_access('estudio', 'editor')
  and archived_at is null
)
with check (
  public.has_module_access('estudio', 'editor')
  and archived_at is null
);

commit;
