-- Migración 0011 · Rango horario (inicio y fin) en Horario y Estudio bíblico,
-- más sincronización automática de sesiones de Estudio bíblico en Horario.

begin;

-- 1. Horario: limpiar posibles filas previas sin hora de inicio o con duración
-- que cruce medianoche antes de ampliar la restricción de duration_minutes.
update public.schedule_activities
set duration_minutes = null
where "time" is null
  and duration_minutes is not null;

update public.schedule_activities
set duration_minutes = greatest(
  1,
  1439 - (
    extract(hour from "time")::int * 60
    + extract(minute from "time")::int
  )
)::smallint
where "time" is not null
  and duration_minutes is not null
  and (
    extract(hour from "time")::int * 60
    + extract(minute from "time")::int
    + duration_minutes
  ) > 1439;

do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.schedule_activities'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%duration_minutes%'
  loop
    execute format(
      'alter table public.schedule_activities drop constraint if exists %I',
      v_constraint.conname
    );
  end loop;
end;
$$;

alter table public.schedule_activities
  add constraint schedule_activities_time_range_check check (
    duration_minutes is null
    or (
      "time" is not null
      and duration_minutes between 1 and 1439
      and (
        extract(hour from "time")::int * 60
        + extract(minute from "time")::int
        + duration_minutes
      ) <= 1439
    )
  );

-- Vínculo opcional 1:1 con una sesión de Estudio bíblico.
alter table public.schedule_activities
  add column if not exists study_session_id uuid unique
  references public.study_sessions (id) on delete cascade;

create index if not exists schedule_activities_study_session_idx
  on public.schedule_activities (study_session_id)
  where study_session_id is not null;

grant select on table public.schedule_activities to authenticated;

-- 2. Estudio bíblico: hora de fin opcional en sesiones.
alter table public.study_sessions
  add column if not exists scheduled_end_time time without time zone;

alter table public.study_sessions
  drop constraint if exists study_sessions_time_range_check;

alter table public.study_sessions
  add constraint study_sessions_time_range_check check (
    scheduled_end_time is null
    or (
      scheduled_time is not null
      and scheduled_end_time > scheduled_time
    )
  );

grant select on table public.study_sessions to authenticated;

-- 3. Guarda de ocurrencias: las actividades vinculadas a una sesión de Estudio
-- bíblico se gobiernan únicamente desde las RPCs de Estudio (service_role) y
-- quedan bloqueadas en las RPCs públicas de Horario.
create or replace function public.schedule_guard_occurrence_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_is_study boolean := false;
begin
  select exists (
    select 1
    from public.schedule_activities a
    where a.id = old.activity_id
      and a.study_session_id is not null
  )
  into v_is_study;

  if v_is_study then
    return new;
  end if;

  if v_today > old.scheduled_date + 7 then
    if new.completed_at is distinct from old.completed_at
      or new.completed_by is distinct from old.completed_by
      or new.completed_by_name is distinct from old.completed_by_name
      or new.skipped_at is distinct from old.skipped_at
      or new.skipped_by is distinct from old.skipped_by
      or new.skipped_by_name is distinct from old.skipped_by_name
      or new.scheduled_date is distinct from old.scheduled_date
      or new.original_date is distinct from old.original_date
      or new.activity_id is distinct from old.activity_id
      or new.pattern_id is distinct from old.pattern_id
    then
      raise exception 'schedule_occurrence_closed' using errcode = 'P0001';
    end if;
  end if;

  if old.completed_at is not null or old.skipped_at is not null then
    if new.scheduled_date is distinct from old.scheduled_date
      or new.original_date is distinct from old.original_date
      or new.activity_id is distinct from old.activity_id
    then
      raise exception 'schedule_occurrence_marked' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

-- 4. RPCs de Horario: admiten cualquier rango horario válido en el mismo día
-- y protegen las actividades sincronizadas desde Estudio bíblico.
create or replace function public.schedule_create_activity(
  p_kind public.schedule_activity_kind,
  p_title text,
  p_weekday_mask smallint,
  p_scheduled_date date,
  p_time text,
  p_duration_minutes smallint,
  p_notes text,
  p_assignee_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_activity_id uuid;
  v_title text;
  v_time time without time zone;
  v_start_minutes integer;
  v_notes text;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_kind is null then
    raise exception 'schedule_kind_invalid' using errcode = 'P0001';
  end if;

  v_title := btrim(coalesce(p_title, ''));
  if char_length(v_title) not between 1 and 120 then
    raise exception 'schedule_title_invalid' using errcode = 'P0001';
  end if;

  if p_time is not null and btrim(p_time) <> '' then
    if btrim(p_time) !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then
      raise exception 'schedule_time_invalid' using errcode = 'P0001';
    end if;
    v_time := btrim(p_time)::time;
  end if;

  if p_duration_minutes is not null then
    if v_time is null then
      raise exception 'schedule_end_time_without_start' using errcode = 'P0001';
    end if;
    v_start_minutes :=
      extract(hour from v_time)::int * 60 + extract(minute from v_time)::int;
    if p_duration_minutes not between 1 and 1439
      or (v_start_minutes + p_duration_minutes) > 1439 then
      raise exception 'schedule_end_time_range' using errcode = 'P0001';
    end if;
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'schedule_notes_invalid' using errcode = 'P0001';
  end if;

  if p_kind = 'fija' then
    if p_weekday_mask is null or p_weekday_mask not between 1 and 127 then
      raise exception 'schedule_weekday_invalid' using errcode = 'P0001';
    end if;
    if p_scheduled_date is not null then
      raise exception 'schedule_date_invalid' using errcode = 'P0001';
    end if;
  else
    if p_weekday_mask is not null then
      raise exception 'schedule_weekday_invalid' using errcode = 'P0001';
    end if;
  end if;

  insert into public.schedule_activities (
    kind, title, "time", duration_minutes, notes, created_by
  ) values (
    p_kind, v_title, v_time, p_duration_minutes, v_notes, auth.uid()
  ) returning id into v_activity_id;

  perform public.schedule_write_assignees(v_activity_id, p_assignee_ids);

  if p_kind = 'fija' then
    insert into public.schedule_activity_patterns (
      activity_id, weekday_mask, valid_from
    ) values (
      v_activity_id, p_weekday_mask, v_today
    );
  elsif p_scheduled_date is not null then
    insert into public.schedule_occurrences (
      activity_id, pattern_id, original_date, scheduled_date
    ) values (
      v_activity_id, null, p_scheduled_date, p_scheduled_date
    );
  end if;

  perform public.schedule_ensure_occurrences(
    v_today,
    public.schedule_generation_end(v_today)
  );

  return v_activity_id;
end;
$$;

create or replace function public.schedule_update_activity(
  p_activity_id uuid,
  p_kind public.schedule_activity_kind,
  p_title text,
  p_weekday_mask smallint,
  p_scheduled_date date,
  p_time text,
  p_duration_minutes smallint,
  p_notes text,
  p_assignee_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_activity public.schedule_activities%rowtype;
  v_title text;
  v_time time without time zone;
  v_start_minutes integer;
  v_notes text;
  v_effective date;
  v_pattern public.schedule_activity_patterns%rowtype;
  v_occurrence public.schedule_occurrences%rowtype;
  v_has_occurrence boolean := false;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_activity_id is null then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = p_activity_id
  for update;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    raise exception 'schedule_activity_archived' using errcode = 'P0001';
  end if;

  if p_kind is null then
    raise exception 'schedule_kind_invalid' using errcode = 'P0001';
  end if;

  v_title := btrim(coalesce(p_title, ''));
  if char_length(v_title) not between 1 and 120 then
    raise exception 'schedule_title_invalid' using errcode = 'P0001';
  end if;

  if p_time is not null and btrim(p_time) <> '' then
    if btrim(p_time) !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then
      raise exception 'schedule_time_invalid' using errcode = 'P0001';
    end if;
    v_time := btrim(p_time)::time;
  end if;

  if p_duration_minutes is not null then
    if v_time is null then
      raise exception 'schedule_end_time_without_start' using errcode = 'P0001';
    end if;
    v_start_minutes :=
      extract(hour from v_time)::int * 60 + extract(minute from v_time)::int;
    if p_duration_minutes not between 1 and 1439
      or (v_start_minutes + p_duration_minutes) > 1439 then
      raise exception 'schedule_end_time_range' using errcode = 'P0001';
    end if;
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'schedule_notes_invalid' using errcode = 'P0001';
  end if;

  if p_kind = 'fija' then
    if p_weekday_mask is null or p_weekday_mask not between 1 and 127 then
      raise exception 'schedule_weekday_invalid' using errcode = 'P0001';
    end if;
    if p_scheduled_date is not null then
      raise exception 'schedule_date_invalid' using errcode = 'P0001';
    end if;
  else
    if p_weekday_mask is not null then
      raise exception 'schedule_weekday_invalid' using errcode = 'P0001';
    end if;
  end if;

  if p_kind <> v_activity.kind then
    if exists (
      select 1
      from public.schedule_occurrences o
      where o.activity_id = p_activity_id
        and (
          o.completed_at is not null
          or o.skipped_at is not null
          or o.original_date < v_today
        )
    ) then
      raise exception 'schedule_type_locked' using errcode = 'P0001';
    end if;

    delete from public.schedule_occurrences
    where activity_id = p_activity_id;
    delete from public.schedule_activity_patterns
    where activity_id = p_activity_id;
  end if;

  if p_kind = 'fija' then
    v_effective := v_today;
    if exists (
      select 1
      from public.schedule_occurrences o
      where o.activity_id = p_activity_id
        and o.original_date = v_today
        and (o.completed_at is not null or o.skipped_at is not null)
    ) then
      v_effective := v_today + 1;
    end if;

    select *
    into v_pattern
    from public.schedule_activity_patterns
    where activity_id = p_activity_id
      and valid_to is null
    for update;

    if not found then
      insert into public.schedule_activity_patterns (
        activity_id, weekday_mask, valid_from
      ) values (
        p_activity_id, p_weekday_mask, v_effective
      );
    elsif v_pattern.valid_from < v_effective then
      update public.schedule_activity_patterns
      set valid_to = v_effective - 1
      where id = v_pattern.id;

      insert into public.schedule_activity_patterns (
        activity_id, weekday_mask, valid_from
      ) values (
        p_activity_id, p_weekday_mask, v_effective
      );
    else
      update public.schedule_activity_patterns
      set weekday_mask = p_weekday_mask,
          valid_from = least(valid_from, v_effective)
      where id = v_pattern.id;
    end if;

    delete from public.schedule_occurrences
    where activity_id = p_activity_id
      and original_date >= v_effective
      and completed_at is null
      and skipped_at is null;
  else
    select *
    into v_occurrence
    from public.schedule_occurrences
    where activity_id = p_activity_id
    order by scheduled_date
    limit 1
    for update;
    v_has_occurrence := found;

    if v_has_occurrence then
      if v_occurrence.completed_at is not null
        or v_occurrence.skipped_at is not null then
        raise exception 'schedule_activity_locked' using errcode = 'P0001';
      end if;
      if v_today > v_occurrence.scheduled_date + 7 then
        raise exception 'schedule_activity_locked' using errcode = 'P0001';
      end if;

      if p_scheduled_date is null then
        delete from public.schedule_occurrences where id = v_occurrence.id;
      elsif p_scheduled_date <> v_occurrence.scheduled_date then
        update public.schedule_occurrences
        set original_date = p_scheduled_date,
            scheduled_date = p_scheduled_date
        where id = v_occurrence.id;
      end if;
    elsif p_scheduled_date is not null then
      insert into public.schedule_occurrences (
        activity_id, pattern_id, original_date, scheduled_date
      ) values (
        p_activity_id, null, p_scheduled_date, p_scheduled_date
      );
    end if;
  end if;

  update public.schedule_activities
  set kind = p_kind,
      title = v_title,
      "time" = v_time,
      duration_minutes = p_duration_minutes,
      notes = v_notes
  where id = p_activity_id;

  perform public.schedule_write_assignees(p_activity_id, p_assignee_ids);

  if p_kind = 'fija' then
    perform public.schedule_ensure_occurrences(
      v_today,
      public.schedule_generation_end(v_today)
    );
  end if;

  return p_activity_id;
exception
  when unique_violation then
    raise exception 'schedule_duplicate_date' using errcode = 'P0001';
end;
$$;

create or replace function public.schedule_archive_activity(p_activity_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_activity public.schedule_activities%rowtype;
  v_effective date;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_activity_id is null then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = p_activity_id
  for update;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    return p_activity_id;
  end if;

  if v_activity.kind = 'fija' then
    v_effective := v_today;
    if exists (
      select 1
      from public.schedule_occurrences o
      where o.activity_id = p_activity_id
        and o.original_date = v_today
        and (o.completed_at is not null or o.skipped_at is not null)
    ) then
      v_effective := v_today + 1;
    end if;

    delete from public.schedule_occurrences o
    where o.activity_id = p_activity_id
      and o.original_date >= v_effective
      and o.completed_at is null
      and o.skipped_at is null;

    update public.schedule_occurrences o
    set pattern_id = null
    where o.activity_id = p_activity_id
      and o.pattern_id in (
        select pat.id
        from public.schedule_activity_patterns pat
        where pat.activity_id = p_activity_id
          and pat.valid_to is null
          and pat.valid_from >= v_effective
      );

    delete from public.schedule_activity_patterns pat
    where pat.activity_id = p_activity_id
      and pat.valid_to is null
      and pat.valid_from >= v_effective;

    update public.schedule_activity_patterns pat
    set valid_to = v_effective - 1
    where pat.activity_id = p_activity_id
      and pat.valid_to is null
      and pat.valid_from < v_effective;
  else
    delete from public.schedule_occurrences o
    where o.activity_id = p_activity_id
      and o.completed_at is null
      and o.skipped_at is null
      and v_today <= o.scheduled_date + 7;
  end if;

  update public.schedule_activities
  set archived_at = now()
  where id = p_activity_id;

  return p_activity_id;
end;
$$;

create or replace function public.schedule_set_occurrence_completed(
  p_occurrence_id uuid,
  p_completed boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_actor uuid := auth.uid();
  v_occurrence public.schedule_occurrences%rowtype;
  v_activity public.schedule_activities%rowtype;
  v_name text;
begin
  if v_actor is null
    or not public.has_module_access('horario', 'lector') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_occurrence_id is null then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  if p_completed is null then
    raise exception 'schedule_invalid_input' using errcode = 'P0001';
  end if;

  select *
  into v_occurrence
  from public.schedule_occurrences
  where id = p_occurrence_id
  for update;

  if not found then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = v_occurrence.activity_id;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    raise exception 'schedule_activity_archived' using errcode = 'P0001';
  end if;

  if v_occurrence.skipped_at is not null then
    raise exception 'schedule_occurrence_skipped' using errcode = 'P0001';
  end if;

  if v_occurrence.scheduled_date > v_today then
    raise exception 'schedule_occurrence_future' using errcode = 'P0001';
  end if;

  if v_today > v_occurrence.scheduled_date + 7 then
    raise exception 'schedule_occurrence_closed' using errcode = 'P0001';
  end if;

  if p_completed then
    if not (
      public.has_module_access('horario', 'editor')
      or exists (
        select 1
        from public.schedule_activity_assignees a
        where a.activity_id = v_occurrence.activity_id
          and a.profile_id = v_actor
      )
    ) then
      raise exception 'schedule_forbidden' using errcode = 'P0001';
    end if;

    if v_occurrence.completed_at is null then
      select p.display_name
      into v_name
      from public.profiles p
      where p.id = v_actor;

      if v_name is null then
        raise exception 'schedule_forbidden' using errcode = 'P0001';
      end if;

      update public.schedule_occurrences
      set completed_at = now(),
          completed_by = v_actor,
          completed_by_name = v_name
      where id = v_occurrence.id;
    end if;
  else
    if not public.has_module_access('horario', 'editor') then
      raise exception 'schedule_forbidden' using errcode = 'P0001';
    end if;

    if v_occurrence.completed_at is not null then
      update public.schedule_occurrences
      set completed_at = null,
          completed_by = null,
          completed_by_name = null
      where id = v_occurrence.id;
    end if;
  end if;

  return v_occurrence.id;
end;
$$;

create or replace function public.schedule_set_occurrence_skipped(
  p_occurrence_id uuid,
  p_skipped boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_actor uuid := auth.uid();
  v_occurrence public.schedule_occurrences%rowtype;
  v_activity public.schedule_activities%rowtype;
  v_name text;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_occurrence_id is null then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  if p_skipped is null then
    raise exception 'schedule_invalid_input' using errcode = 'P0001';
  end if;

  select *
  into v_occurrence
  from public.schedule_occurrences
  where id = p_occurrence_id
  for update;

  if not found then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = v_occurrence.activity_id;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    raise exception 'schedule_activity_archived' using errcode = 'P0001';
  end if;

  if v_occurrence.completed_at is not null then
    raise exception 'schedule_occurrence_completed' using errcode = 'P0001';
  end if;

  if v_today > v_occurrence.scheduled_date + 7 then
    raise exception 'schedule_occurrence_closed' using errcode = 'P0001';
  end if;

  if p_skipped then
    if v_occurrence.skipped_at is null then
      select p.display_name
      into v_name
      from public.profiles p
      where p.id = v_actor;

      if v_name is null then
        raise exception 'schedule_forbidden' using errcode = 'P0001';
      end if;

      update public.schedule_occurrences
      set skipped_at = now(),
          skipped_by = v_actor,
          skipped_by_name = v_name
      where id = v_occurrence.id;
    end if;
  else
    if v_occurrence.skipped_at is not null then
      update public.schedule_occurrences
      set skipped_at = null,
          skipped_by = null,
          skipped_by_name = null
      where id = v_occurrence.id;
    end if;
  end if;

  return v_occurrence.id;
end;
$$;

create or replace function public.schedule_move_occurrence(
  p_occurrence_id uuid,
  p_new_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_occurrence public.schedule_occurrences%rowtype;
  v_activity public.schedule_activities%rowtype;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_new_date is null then
    raise exception 'schedule_date_invalid' using errcode = 'P0001';
  end if;

  if p_new_date < v_today then
    raise exception 'schedule_date_past' using errcode = 'P0001';
  end if;

  if p_occurrence_id is null then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_occurrence
  from public.schedule_occurrences
  where id = p_occurrence_id
  for update;

  if not found then
    raise exception 'schedule_occurrence_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = v_occurrence.activity_id;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    raise exception 'schedule_activity_archived' using errcode = 'P0001';
  end if;

  if v_occurrence.completed_at is not null then
    raise exception 'schedule_occurrence_completed' using errcode = 'P0001';
  end if;

  if v_occurrence.skipped_at is not null then
    raise exception 'schedule_occurrence_skipped' using errcode = 'P0001';
  end if;

  if v_today > v_occurrence.scheduled_date + 7 then
    raise exception 'schedule_occurrence_closed' using errcode = 'P0001';
  end if;

  if p_new_date = v_occurrence.scheduled_date then
    return v_occurrence.id;
  end if;

  update public.schedule_occurrences
  set scheduled_date = p_new_date
  where id = v_occurrence.id;

  return v_occurrence.id;
exception
  when unique_violation then
    raise exception 'schedule_duplicate_date' using errcode = 'P0001';
end;
$$;

create or replace function public.schedule_assign_variable(
  p_activity_id uuid,
  p_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_activity public.schedule_activities%rowtype;
  v_occurrence_id uuid;
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_date is null then
    raise exception 'schedule_date_invalid' using errcode = 'P0001';
  end if;

  if p_date < v_today then
    raise exception 'schedule_date_past' using errcode = 'P0001';
  end if;

  if p_activity_id is null then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_activity
  from public.schedule_activities
  where id = p_activity_id
  for update;

  if not found then
    raise exception 'schedule_activity_not_found' using errcode = 'P0001';
  end if;

  if v_activity.study_session_id is not null then
    raise exception 'schedule_study_managed' using errcode = 'P0001';
  end if;

  if v_activity.archived_at is not null then
    raise exception 'schedule_activity_archived' using errcode = 'P0001';
  end if;

  if v_activity.kind <> 'variable' then
    raise exception 'schedule_kind_invalid' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.schedule_occurrences o
    where o.activity_id = p_activity_id
  ) then
    raise exception 'schedule_occurrence_exists' using errcode = 'P0001';
  end if;

  insert into public.schedule_occurrences (
    activity_id, pattern_id, original_date, scheduled_date
  ) values (
    p_activity_id, null, p_date, p_date
  ) returning id into v_occurrence_id;

  return v_occurrence_id;
exception
  when unique_violation then
    raise exception 'schedule_duplicate_date' using errcode = 'P0001';
end;
$$;

-- 5. Sincronización automática Estudio bíblico -> Horario semanal.
create or replace function public.study_sync_schedule_activity(
  p_session_id uuid,
  p_actor_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions%rowtype;
  v_topic public.study_topics%rowtype;
  v_activity_id uuid;
  v_occurrence public.schedule_occurrences%rowtype;
  v_has_occurrence boolean := false;
  v_title text;
  v_notes text;
  v_duration smallint;
  v_assignee_ids uuid[];
  v_actor_id uuid;
  v_actor_name text;
begin
  if p_session_id is null then
    return null;
  end if;

  select *
  into v_session
  from public.study_sessions
  where id = p_session_id;

  if not found then
    return null;
  end if;

  select *
  into v_topic
  from public.study_topics
  where id = v_session.topic_id;

  if not found then
    return null;
  end if;

  v_title := left('Estudio bíblico: ' || btrim(v_topic.title), 120);

  if v_topic.reference is not null and btrim(v_topic.reference) <> '' then
    v_notes := left(
      'Sesión de Estudio bíblico · Lectura: ' || btrim(v_topic.reference),
      2000
    );
  else
    v_notes := 'Sesión de Estudio bíblico';
  end if;

  if v_session.scheduled_time is not null
    and v_session.scheduled_end_time is not null then
    v_duration := (
      (
        extract(hour from v_session.scheduled_end_time)::int * 60
        + extract(minute from v_session.scheduled_end_time)::int
      )
      - (
        extract(hour from v_session.scheduled_time)::int * 60
        + extract(minute from v_session.scheduled_time)::int
      )
    )::smallint;
  else
    v_duration := null;
  end if;

  v_actor_id := coalesce(p_actor_id, v_session.created_by);
  if v_actor_id is not null then
    select btrim(p.display_name)
    into v_actor_name
    from public.profiles p
    where p.id = v_actor_id;
  end if;
  if v_actor_name is null or v_actor_name = '' then
    select p.id, btrim(p.display_name)
    into v_actor_id, v_actor_name
    from public.profiles p
    where p.is_active = true
      and p.is_admin = true
    order by p.created_at
    limit 1;
  end if;
  if v_actor_name is null or v_actor_name = '' then
    v_actor_name := 'Administrador';
  end if;

  select array_agg(p.id order by p.display_name, p.id)
  into v_assignee_ids
  from public.profiles p
  where p.is_active = true
    and (
      p.is_admin = true
      or exists (
        select 1
        from public.user_module_permissions ump
        where ump.user_id = p.id
          and ump.module = 'horario'
          and ump.level in ('lector', 'editor')
      )
    );

  select a.id
  into v_activity_id
  from public.schedule_activities a
  where a.study_session_id = p_session_id
  for update;

  if v_activity_id is null then
    insert into public.schedule_activities (
      kind,
      title,
      "time",
      duration_minutes,
      notes,
      created_by,
      study_session_id
    ) values (
      'variable',
      v_title,
      v_session.scheduled_time,
      v_duration,
      v_notes,
      v_actor_id,
      p_session_id
    ) returning id into v_activity_id;
  else
    update public.schedule_activities
    set kind = 'variable',
        title = v_title,
        "time" = v_session.scheduled_time,
        duration_minutes = v_duration,
        notes = v_notes,
        archived_at = null
    where id = v_activity_id;
  end if;

  if v_assignee_ids is not null
    and coalesce(array_length(v_assignee_ids, 1), 0) >= 1 then
    perform public.schedule_write_assignees(v_activity_id, v_assignee_ids);
  end if;

  select *
  into v_occurrence
  from public.schedule_occurrences o
  where o.activity_id = v_activity_id
  order by o.scheduled_date
  limit 1
  for update;
  v_has_occurrence := found;

  if not v_has_occurrence then
    insert into public.schedule_occurrences (
      activity_id,
      pattern_id,
      original_date,
      scheduled_date,
      completed_at,
      completed_by,
      completed_by_name
    ) values (
      v_activity_id,
      null,
      v_session.scheduled_date,
      v_session.scheduled_date,
      v_session.completed_at,
      case when v_session.completed_at is not null then v_actor_id else null end,
      case when v_session.completed_at is not null then left(v_actor_name, 80) else null end
    );
  else
    delete from public.schedule_occurrences
    where activity_id = v_activity_id
      and id <> v_occurrence.id;

    if v_session.completed_at is not null then
      update public.schedule_occurrences
      set pattern_id = null,
          original_date = v_session.scheduled_date,
          scheduled_date = v_session.scheduled_date,
          skipped_at = null,
          skipped_by = null,
          skipped_by_name = null,
          completed_at = coalesce(v_occurrence.completed_at, v_session.completed_at),
          completed_by = coalesce(v_occurrence.completed_by, v_actor_id),
          completed_by_name = coalesce(v_occurrence.completed_by_name, left(v_actor_name, 80))
      where id = v_occurrence.id;
    else
      update public.schedule_occurrences
      set pattern_id = null,
          original_date = v_session.scheduled_date,
          scheduled_date = v_session.scheduled_date,
          skipped_at = null,
          skipped_by = null,
          skipped_by_name = null,
          completed_at = null,
          completed_by = null,
          completed_by_name = null
      where id = v_occurrence.id;
    end if;
  end if;

  return v_activity_id;
end;
$$;

-- Si se edita el título o la lectura de un tema ya programado, refresca su
-- actividad espejo en Horario.
create or replace function public.study_sync_schedule_on_topic_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if new.title is distinct from old.title
    or new.reference is distinct from old.reference then
    for v_session_id in
      select s.id
      from public.study_sessions s
      where s.topic_id = new.id
    loop
      perform public.study_sync_schedule_activity(v_session_id, null);
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists study_topics_sync_schedule on public.study_topics;
create trigger study_topics_sync_schedule
after update of title, reference on public.study_topics
for each row execute function public.study_sync_schedule_on_topic_update();

-- Si cambian los integrantes activos o sus permisos de Horario, actualiza los
-- responsables de las sesiones de Estudio bíblico pendientes.
create or replace function public.study_refresh_active_session_assignees()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  for v_session_id in
    select s.id
    from public.study_sessions s
    where s.completed_at is null
  loop
    perform public.study_sync_schedule_activity(v_session_id, null);
  end loop;

  return null;
end;
$$;

drop trigger if exists profiles_refresh_study_schedule on public.profiles;
create trigger profiles_refresh_study_schedule
after insert or update of display_name, is_active, is_admin or delete on public.profiles
for each statement execute function public.study_refresh_active_session_assignees();

drop trigger if exists permissions_refresh_study_schedule on public.user_module_permissions;
create trigger permissions_refresh_study_schedule
after insert or update or delete on public.user_module_permissions
for each statement execute function public.study_refresh_active_session_assignees();

-- 6. Actualizar RPCs de Estudio bíblico para soportar hora de fin y reflejar
-- sesiones/cumplimiento en Horario semanal.
drop function if exists public.study_save_session(
  uuid, uuid, uuid, date, time without time zone, jsonb, uuid
);

create function public.study_save_session(
  p_session_id uuid,
  p_plan_week_id uuid,
  p_topic_id uuid,
  p_scheduled_date date,
  p_scheduled_time time without time zone,
  p_scheduled_end_time time without time zone,
  p_sections jsonb,
  p_created_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.study_plan_weeks%rowtype;
  v_topic public.study_topics%rowtype;
  v_session public.study_sessions%rowtype;
  v_session_id uuid;
  v_section jsonb;
  v_count integer := 0;
begin
  if p_scheduled_date is null then
    raise exception 'study_date_required' using errcode = 'P0001';
  end if;

  if p_scheduled_end_time is not null then
    if p_scheduled_time is null then
      raise exception 'study_end_time_without_start' using errcode = 'P0001';
    end if;
    if p_scheduled_end_time <= p_scheduled_time then
      raise exception 'study_end_time_range' using errcode = 'P0001';
    end if;
  end if;

  if p_sections is null
    or jsonb_typeof(p_sections) <> 'array'
    or jsonb_array_length(p_sections) = 0 then
    raise exception 'study_sections_required' using errcode = 'P0001';
  end if;

  select *
  into v_week
  from public.study_plan_weeks
  where id = p_plan_week_id
  for update;

  if not found then
    raise exception 'study_week_not_found' using errcode = 'P0001';
  end if;

  if p_scheduled_date < v_week.week_start
    or p_scheduled_date > (v_week.week_start + 6) then
    raise exception 'study_date_out_of_week' using errcode = 'P0001';
  end if;

  select *
  into v_topic
  from public.study_topics
  where id = p_topic_id
  for update;

  if not found then
    raise exception 'study_topic_not_found' using errcode = 'P0001';
  end if;

  if v_topic.archived_at is not null then
    raise exception 'study_topic_archived' using errcode = 'P0001';
  end if;

  if v_topic.category <> v_week.category then
    raise exception 'study_topic_category_mismatch' using errcode = 'P0001';
  end if;

  if p_session_id is not null then
    select *
    into v_session
    from public.study_sessions
    where id = p_session_id
    for update;

    if not found then
      raise exception 'study_session_not_found' using errcode = 'P0001';
    end if;

    if v_session.completed_at is not null then
      raise exception 'study_session_archived' using errcode = 'P0001';
    end if;

    if v_session.plan_week_id <> p_plan_week_id then
      raise exception 'study_session_week_mismatch' using errcode = 'P0001';
    end if;

    if v_session.topic_id <> p_topic_id and exists (
      select 1
      from public.study_sessions
      where topic_id = p_topic_id and id <> p_session_id
    ) then
      raise exception 'study_topic_already_scheduled' using errcode = 'P0001';
    end if;

    update public.study_sessions
    set topic_id = p_topic_id,
        scheduled_date = p_scheduled_date,
        scheduled_time = p_scheduled_time,
        scheduled_end_time = p_scheduled_end_time
    where id = p_session_id;

    v_session_id := p_session_id;
  else
    if exists (
      select 1 from public.study_sessions where plan_week_id = p_plan_week_id
    ) then
      raise exception 'study_week_has_session' using errcode = 'P0001';
    end if;

    if exists (
      select 1 from public.study_sessions where topic_id = p_topic_id
    ) then
      raise exception 'study_topic_already_scheduled' using errcode = 'P0001';
    end if;

    insert into public.study_sessions (
      plan_week_id,
      topic_id,
      scheduled_date,
      scheduled_time,
      scheduled_end_time,
      created_by
    ) values (
      p_plan_week_id,
      p_topic_id,
      p_scheduled_date,
      p_scheduled_time,
      p_scheduled_end_time,
      p_created_by
    ) returning id into v_session_id;
  end if;

  delete from public.study_session_sections where session_id = v_session_id;

  for v_section in
    select elem from jsonb_array_elements(p_sections) as t(elem)
  loop
    insert into public.study_session_sections (
      session_id,
      section_type,
      position,
      body,
      links,
      responsible_user_id,
      responsible_name
    ) values (
      v_session_id,
      (v_section->>'section_type')::public.study_section_type,
      (v_section->>'position')::smallint,
      coalesce(v_section->>'body', ''),
      coalesce(v_section->'links', '[]'::jsonb),
      nullif(v_section->>'responsible_user_id', '')::uuid,
      nullif(v_section->>'responsible_name', '')
    );

    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'study_sections_required' using errcode = 'P0001';
  end if;

  perform public.study_sync_schedule_activity(v_session_id, p_created_by);

  return v_session_id;
end;
$$;

drop function if exists public.study_complete_session(uuid);

create function public.study_complete_session(
  p_session_id uuid,
  p_completed_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions%rowtype;
begin
  select *
  into v_session
  from public.study_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'study_session_not_found' using errcode = 'P0001';
  end if;

  if v_session.completed_at is null then
    update public.study_sessions
    set completed_at = now()
    where id = p_session_id;
  end if;

  update public.study_topics
  set archived_at = now()
  where id = v_session.topic_id
    and archived_at is null;

  perform public.study_sync_schedule_activity(
    p_session_id,
    coalesce(p_completed_by, v_session.created_by)
  );

  return v_session.topic_id;
end;
$$;

-- 7. Sincronizar sesiones de Estudio bíblico ya existentes en la base de datos.
do $$
declare
  v_row record;
begin
  for v_row in
    select s.id, s.created_by
    from public.study_sessions s
    order by s.scheduled_date, s.created_at
  loop
    perform public.study_sync_schedule_activity(v_row.id, v_row.created_by);
  end loop;
end;
$$;

-- 8. Privilegios.
revoke all on function public.schedule_guard_occurrence_update()
  from public, anon, authenticated;
revoke all on function public.study_sync_schedule_activity(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.study_sync_schedule_on_topic_update()
  from public, anon, authenticated;
revoke all on function public.study_refresh_active_session_assignees()
  from public, anon, authenticated;

revoke all on function public.schedule_create_activity(
  public.schedule_activity_kind, text, smallint, date, text, smallint, text, uuid[]
) from public, anon, authenticated;
grant execute on function public.schedule_create_activity(
  public.schedule_activity_kind, text, smallint, date, text, smallint, text, uuid[]
) to authenticated, service_role;

revoke all on function public.schedule_update_activity(
  uuid, public.schedule_activity_kind, text, smallint, date, text, smallint, text, uuid[]
) from public, anon, authenticated;
grant execute on function public.schedule_update_activity(
  uuid, public.schedule_activity_kind, text, smallint, date, text, smallint, text, uuid[]
) to authenticated, service_role;

revoke all on function public.schedule_archive_activity(uuid)
  from public, anon, authenticated;
grant execute on function public.schedule_archive_activity(uuid)
  to authenticated, service_role;

revoke all on function public.schedule_set_occurrence_completed(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.schedule_set_occurrence_completed(uuid, boolean)
  to authenticated, service_role;

revoke all on function public.schedule_set_occurrence_skipped(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.schedule_set_occurrence_skipped(uuid, boolean)
  to authenticated, service_role;

revoke all on function public.schedule_move_occurrence(uuid, date)
  from public, anon, authenticated;
grant execute on function public.schedule_move_occurrence(uuid, date)
  to authenticated, service_role;

revoke all on function public.schedule_assign_variable(uuid, date)
  from public, anon, authenticated;
grant execute on function public.schedule_assign_variable(uuid, date)
  to authenticated, service_role;

revoke all on function public.study_save_session(
  uuid, uuid, uuid, date, time without time zone, time without time zone, jsonb, uuid
) from public, anon, authenticated;
grant execute on function public.study_save_session(
  uuid, uuid, uuid, date, time without time zone, time without time zone, jsonb, uuid
) to service_role;

revoke all on function public.study_complete_session(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.study_complete_session(uuid, uuid)
  to service_role;

commit;
