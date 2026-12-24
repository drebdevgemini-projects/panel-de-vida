-- Spec 003 · Estudio bíblico
-- Funciones transaccionales (solo service_role) y guardas de integridad.

begin;

-- Guarda de temas: un tema abordado queda inmutable y la categoría de un tema
-- con sesión armada no se puede cambiar.
create function public.guard_study_topic_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.archived_at is not null then
    raise exception 'study_topic_archived' using errcode = 'P0001';
  end if;

  if new.category <> old.category and exists (
    select 1
    from public.study_sessions s
    where s.topic_id = old.id
  ) then
    raise exception 'study_topic_category_locked' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger study_topics_guard_update
before update on public.study_topics
for each row execute function public.guard_study_topic_update();

-- Reemplaza (o crea) la propuesta del mes de forma atómica.
-- Bloquea la regeneración si alguna semana ya tiene sesión armada.
create function public.study_replace_month_plan(
  p_month_start date,
  p_created_by uuid,
  p_weeks jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_week jsonb;
  v_week_index smallint;
  v_week_start date;
begin
  if p_month_start is null or extract(day from p_month_start) <> 1 then
    raise exception 'study_month_invalid' using errcode = 'P0001';
  end if;

  if p_weeks is null
    or jsonb_typeof(p_weeks) <> 'array'
    or jsonb_array_length(p_weeks) not between 4 and 6 then
    raise exception 'study_plan_invalid' using errcode = 'P0001';
  end if;

  select p.id
  into v_plan_id
  from public.study_month_plans p
  where p.month_start = p_month_start
  for update;

  if v_plan_id is not null then
    if exists (
      select 1
      from public.study_sessions s
      join public.study_plan_weeks w on w.id = s.plan_week_id
      where w.plan_id = v_plan_id
    ) then
      raise exception 'study_plan_has_sessions' using errcode = 'P0001';
    end if;

    update public.study_month_plans
    set created_by = p_created_by
    where id = v_plan_id;

    delete from public.study_plan_weeks where plan_id = v_plan_id;
  else
    insert into public.study_month_plans (month_start, created_by)
    values (p_month_start, p_created_by)
    returning id into v_plan_id;
  end if;

  for v_week in
    select elem from jsonb_array_elements(p_weeks) as t(elem)
  loop
    v_week_index := (v_week->>'weekIndex')::smallint;
    v_week_start := (v_week->>'weekStart')::date;

    if v_week_index is null or v_week_index not between 1 and 6 then
      raise exception 'study_plan_invalid' using errcode = 'P0001';
    end if;

    if v_week_start is null
      or extract(isodow from v_week_start) <> 1
      or date_trunc('month', v_week_start)::date <> p_month_start then
      raise exception 'study_week_invalid' using errcode = 'P0001';
    end if;

    insert into public.study_plan_weeks (
      plan_id, week_index, week_start, category, is_manual
    ) values (
      v_plan_id,
      v_week_index,
      v_week_start,
      (v_week->>'category')::public.study_category,
      false
    );
  end loop;

  return v_plan_id;
end;
$$;

-- Cambia la categoría de una semana aplicando la regla de JW Broadcasting.
-- Devuelve los ids de las semanas modificadas.
create function public.study_update_plan_week(
  p_plan_week_id uuid,
  p_category public.study_category
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.study_plan_weeks%rowtype;
  v_other public.study_plan_weeks%rowtype;
  v_changes jsonb := '[]'::jsonb;
begin
  select *
  into v_target
  from public.study_plan_weeks
  where id = p_plan_week_id
  for update;

  if not found then
    raise exception 'study_week_not_found' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.study_sessions where plan_week_id = p_plan_week_id
  ) then
    raise exception 'study_week_has_session' using errcode = 'P0001';
  end if;

  if v_target.category = p_category then
    return v_changes;
  end if;

  if p_category = 'jw_broadcasting' and v_target.week_index not in (1, 2) then
    raise exception 'study_jw_only_first' using errcode = 'P0001';
  end if;

  if v_target.category = 'jw_broadcasting' and p_category <> 'jw_broadcasting' then
    raise exception 'study_jw_must_stay' using errcode = 'P0001';
  end if;

  if p_category = 'jw_broadcasting' then
    select *
    into v_other
    from public.study_plan_weeks
    where plan_id = v_target.plan_id
      and category = 'jw_broadcasting'
      and id <> v_target.id
    for update;

    if found then
      if v_other.week_index not in (1, 2) then
        raise exception 'study_jw_only_first' using errcode = 'P0001';
      end if;

      if exists (
        select 1 from public.study_sessions where plan_week_id = v_other.id
      ) then
        raise exception 'study_week_has_session' using errcode = 'P0001';
      end if;

      update public.study_plan_weeks
      set category = v_target.category, is_manual = true
      where id = v_other.id;

      v_changes := v_changes || jsonb_build_array(v_other.id);
    end if;
  end if;

  update public.study_plan_weeks
  set category = p_category, is_manual = true
  where id = v_target.id;

  v_changes := v_changes || jsonb_build_array(v_target.id);
  return v_changes;
end;
$$;

-- Crea o edita una sesión y reemplaza sus secciones con contenido.
create function public.study_save_session(
  p_session_id uuid,
  p_plan_week_id uuid,
  p_topic_id uuid,
  p_scheduled_date date,
  p_scheduled_time time without time zone,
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
        scheduled_time = p_scheduled_time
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
      plan_week_id, topic_id, scheduled_date, scheduled_time, created_by
    ) values (
      p_plan_week_id, p_topic_id, p_scheduled_date, p_scheduled_time, p_created_by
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

  return v_session_id;
end;
$$;

-- Marca la sesión como abordada y archiva su tema (idempotente).
create function public.study_complete_session(p_session_id uuid)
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

  return v_session.topic_id;
end;
$$;

-- Solo el servidor (service_role) puede ejecutar estas funciones.
revoke all on function public.guard_study_topic_update() from public, anon, authenticated;
revoke all on function public.study_replace_month_plan(date, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.study_update_plan_week(uuid, public.study_category) from public, anon, authenticated;
revoke all on function public.study_save_session(uuid, uuid, uuid, date, time without time zone, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.study_complete_session(uuid) from public, anon, authenticated;

grant execute on function public.study_replace_month_plan(date, uuid, jsonb) to service_role;
grant execute on function public.study_update_plan_week(uuid, public.study_category) to service_role;
grant execute on function public.study_save_session(uuid, uuid, uuid, date, time without time zone, jsonb, uuid) to service_role;
grant execute on function public.study_complete_session(uuid) to service_role;

commit;
