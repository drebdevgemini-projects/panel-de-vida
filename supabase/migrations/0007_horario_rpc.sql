-- Spec 002 · Horario semanal y mapa de calor
-- RPCs transaccionales SECURITY DEFINER (invocadas con el cliente de sesión),
-- generación idempotente de ocurrencias y guarda de inmutabilidad.

begin;

-- Último día del semestre siguiente al de la fecha dada (generación inicial).
create function public.schedule_generation_end(p_today date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_today) <= 6
      then make_date(extract(year from p_today)::int, 12, 31)
    else make_date(extract(year from p_today)::int + 1, 6, 30)
  end;
$$;

-- Valida y reemplaza los responsables de una actividad. El nombre se lee de
-- profiles (no se confía en texto enviado por el cliente).
create function public.schedule_write_assignees(
  p_activity_id uuid,
  p_assignee_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_distinct integer;
  v_valid integer;
  v_profile record;
begin
  if p_assignee_ids is null
    or coalesce(array_length(p_assignee_ids, 1), 0) < 1 then
    raise exception 'schedule_no_assignees' using errcode = 'P0001';
  end if;

  select count(*), count(distinct t.id)
  into v_count, v_distinct
  from unnest(p_assignee_ids) as t(id);

  if v_count <> v_distinct then
    raise exception 'schedule_assignee_invalid' using errcode = 'P0001';
  end if;

  select count(*)
  into v_valid
  from public.profiles p
  where p.id = any(p_assignee_ids)
    and p.is_active = true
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

  if v_valid <> v_count then
    raise exception 'schedule_assignee_invalid' using errcode = 'P0001';
  end if;

  delete from public.schedule_activity_assignees
  where activity_id = p_activity_id;

  for v_profile in
    select p.id, p.display_name
    from public.profiles p
    where p.id = any(p_assignee_ids)
  loop
    insert into public.schedule_activity_assignees (
      activity_id, profile_id, display_name
    ) values (
      p_activity_id, v_profile.id, v_profile.display_name
    );
  end loop;
end;
$$;

-- Perfiles activos que pueden ser responsables (nivel Lector/Editor en Horario
-- o Administrador). Solo Editor/Admin puede consultar la lista.
create function public.schedule_list_assignable_profiles()
returns table (id uuid, display_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_module_access('horario', 'editor') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  return query
  select p.id, p.display_name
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
    )
  order by p.display_name, p.id;
end;
$$;

-- Completa las ocurrencias faltantes de los patrones que se cruzan con el
-- rango pedido. Es idempotente (on conflict do nothing).
create function public.schedule_ensure_occurrences(
  p_from date,
  p_to date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pattern public.schedule_activity_patterns%rowtype;
  v_rows integer;
  v_total integer := 0;
begin
  if not public.has_module_access('horario', 'lector') then
    raise exception 'schedule_forbidden' using errcode = 'P0001';
  end if;

  if p_from is null
    or p_to is null
    or p_to < p_from
    or (p_to - p_from + 1) > 400 then
    raise exception 'schedule_range_invalid' using errcode = 'P0001';
  end if;

  for v_pattern in
    select pat.*
    from public.schedule_activity_patterns pat
    where pat.valid_from <= p_to
      and (pat.valid_to is null or pat.valid_to >= p_from)
    order by pat.activity_id, pat.valid_from
  loop
    insert into public.schedule_occurrences (
      activity_id, pattern_id, original_date, scheduled_date
    )
    select
      v_pattern.activity_id,
      v_pattern.id,
      g.day::date,
      g.day::date
    from generate_series(
      greatest(v_pattern.valid_from, p_from),
      least(coalesce(v_pattern.valid_to, p_to), p_to),
      interval '1 day'
    ) as g(day)
    where (
      (v_pattern.weekday_mask >> (extract(isodow from g.day)::int - 1)) & 1
    ) = 1
    on conflict do nothing;

    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
  end loop;

  return v_total;
end;
$$;

-- Crea una actividad fija (con patrón desde hoy) o variable (fecha opcional).
create function public.schedule_create_activity(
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

  if p_duration_minutes is not null
    and p_duration_minutes not in (15, 20, 30, 60) then
    raise exception 'schedule_duration_invalid' using errcode = 'P0001';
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

-- Edita una actividad. En fijas, los cambios rigen hacia adelante y conservan
-- el historial; en variables, la ocurrencia cerrada/marcada es solo lectura.
create function public.schedule_update_activity(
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

  if p_duration_minutes is not null
    and p_duration_minutes not in (15, 20, 30, 60) then
    raise exception 'schedule_duration_invalid' using errcode = 'P0001';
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

  -- Cambio de tipo: solo sin marcas ni historial anterior a hoy.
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

-- Archiva la actividad sin borrado físico; conserva ocurrencias históricas y
-- elimina las futuras/pendientes no marcadas.
create function public.schedule_archive_activity(p_activity_id uuid)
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

    -- Si un patrón abierto empezó en effective o después, no admite un
    -- valid_to anterior a valid_from: se desvincula del historial marcado y
    -- se borra para que no regenere ocurrencias.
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
    -- Variables: elimina la ocurrencia no marcada si sigue pendiente o futura;
    -- conserva cumplidas, saltadas y las ya cerradas por la regla de 7 días.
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

-- Marca o desmarca una ocurrencia como cumplida. Un Lector solo puede marcar
-- (no desmarcar) si figura como responsable y está dentro de la ventana.
create function public.schedule_set_occurrence_completed(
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

-- Salta o deshace el salto de una sola ocurrencia (solo Editor/Admin).
create function public.schedule_set_occurrence_skipped(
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

-- Reprograma una sola ocurrencia no marcada ni cerrada a una fecha >= hoy.
-- Conserva original_date y el patrón de la serie.
create function public.schedule_move_occurrence(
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

-- Asigna una fecha a una actividad variable que aún no tiene ocurrencia.
create function public.schedule_assign_variable(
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

-- Guarda de inmutabilidad de ocurrencias cerradas o marcadas, incluso ante
-- UPDATE directo de service_role.
create function public.schedule_guard_occurrence_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
begin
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

create trigger schedule_occurrences_guard_update
before update on public.schedule_occurrences
for each row execute function public.schedule_guard_occurrence_update();

-- Privilegios: helpers internos solo para el dueño de las funciones;
-- RPCs públicas para authenticated (siempre validan auth.uid()) y service_role.
revoke all on function public.schedule_generation_end(date)
  from public, anon, authenticated;
revoke all on function public.schedule_write_assignees(uuid, uuid[])
  from public, anon, authenticated;
revoke all on function public.schedule_guard_occurrence_update()
  from public, anon, authenticated;

revoke all on function public.schedule_list_assignable_profiles()
  from public, anon, authenticated;
grant execute on function public.schedule_list_assignable_profiles()
  to authenticated, service_role;

revoke all on function public.schedule_ensure_occurrences(date, date)
  from public, anon, authenticated;
grant execute on function public.schedule_ensure_occurrences(date, date)
  to authenticated, service_role;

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

commit;
