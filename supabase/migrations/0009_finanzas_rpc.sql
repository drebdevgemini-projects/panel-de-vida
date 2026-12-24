-- Spec 004 · Finanzas del hogar (COP)
-- RPCs transaccionales SECURITY DEFINER para todas las escrituras del modulo.
-- Incluyen idempotencia por (usuario, clientMutationId), UUID generado por el
-- cliente para entidades creadas offline y validacion completa en servidor/BD.

begin;

-- Nombre visible del usuario autenticado (snapshot de autor).
create function public.finance_actor_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active = true;
$$;

-- Consulta la bitacora de idempotencia. Serializa por usuario + mutacion para
-- que dos reintentos concurrentes no ejecuten dos veces la operacion.
create function public.finance_lookup_mutation(
  p_client_mutation_id uuid,
  p_operation text
)
returns table (
  already_done boolean,
  result_id uuid,
  result_payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_log public.finance_operation_log%rowtype;
begin
  if p_client_mutation_id is null then
    return query select false, null::uuid, '{}'::jsonb;
    return;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      coalesce((select auth.uid())::text, '') || ':' || p_client_mutation_id::text,
      0
    )
  );

  select *
  into v_log
  from public.finance_operation_log l
  where l.user_id = (select auth.uid())
    and l.client_mutation_id = p_client_mutation_id;

  if not found then
    return query select false, null::uuid, '{}'::jsonb;
    return;
  end if;

  if v_log.operation <> p_operation then
    raise exception 'finance_idempotency_conflict' using errcode = 'P0001';
  end if;

  return query select true, v_log.result_id, v_log.result_payload;
end;
$$;

create function public.finance_save_mutation(
  p_client_mutation_id uuid,
  p_operation text,
  p_result_id uuid default null,
  p_result_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_client_mutation_id is null then
    return;
  end if;

  insert into public.finance_operation_log (
    user_id, client_mutation_id, operation, result_id, result_payload
  ) values (
    (select auth.uid()),
    p_client_mutation_id,
    p_operation,
    p_result_id,
    coalesce(p_result_payload, '{}'::jsonb)
  );
end;
$$;

-- Apertura perezosa del mes calendario actual (Bogota). Permitida a Lector+.
create function public.finance_ensure_current_month()
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_month date := date_trunc('month', (now() at time zone 'America/Bogota')::date)::date;
begin
  if not public.has_module_access('finanzas', 'lector') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('finance_ensure_current_month', 0)
  );

  if not exists (
    select 1
    from public.finance_months m
    where m.month_start = v_month
  ) and not exists (
    select 1
    from public.finance_months m
    where m.status = 'abierto'
  ) then
    insert into public.finance_months (month_start, status)
    values (v_month, 'abierto');

    insert into public.finance_month_budgets (
      month_start, category_id, base_amount, adjustment
    )
    select v_month, c.id, 0, 0
    from public.finance_categories c
    where c.is_expense = true
      and c.archived_at is null;
  end if;

  return v_month;
end;
$$;

-- ===================== Categorias =====================

create function public.finance_create_category(
  p_name text,
  p_id uuid default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_id uuid;
  v_name text;
  v_open_month date;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'create_category');
  if v_already then
    return v_result_id;
  end if;

  if p_name is null or char_length(btrim(p_name)) not between 1 and 60 then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  v_name := btrim(p_name);
  if lower(v_name) in ('imprevistos', 'ahorro') then
    raise exception 'finance_category_reserved' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.finance_categories c
    where c.archived_at is null
      and lower(c.name) = lower(v_name)
  ) then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  v_id := coalesce(p_id, gen_random_uuid());
  if p_id is not null and exists (
    select 1 from public.finance_categories c where c.id = v_id
  ) then
    raise exception 'finance_duplicate_id' using errcode = 'P0001';
  end if;

  insert into public.finance_categories (
    id, name, is_expense, archived_at, created_by
  ) values (
    v_id, v_name, true, null, v_actor
  );

  select m.month_start
  into v_open_month
  from public.finance_months m
  where m.status = 'abierto'
  limit 1;

  if v_open_month is not null then
    insert into public.finance_month_budgets (
      month_start, category_id, base_amount, adjustment
    ) values (
      v_open_month, v_id, 0, 0
    )
    on conflict (month_start, category_id) do nothing;
  end if;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'create_category', v_id, '{}'::jsonb
  );
  return v_id;
exception
  when unique_violation then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
end;
$$;

create function public.finance_update_category(
  p_category_id uuid,
  p_name text,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category public.finance_categories%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_name text;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'update_category');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_category
  from public.finance_categories c
  where c.id = p_category_id
  for update;

  if not found then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;
  if v_category.system_key is not null then
    raise exception 'finance_category_reserved' using errcode = 'P0001';
  end if;
  if v_category.archived_at is not null then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  if p_name is null or char_length(btrim(p_name)) not between 1 and 60 then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;
  v_name := btrim(p_name);

  if lower(v_name) in ('imprevistos', 'ahorro') then
    raise exception 'finance_category_reserved' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.finance_categories c
    where c.id <> v_category.id
      and c.archived_at is null
      and lower(c.name) = lower(v_name)
  ) then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  update public.finance_categories
  set name = v_name
  where id = v_category.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'update_category', v_category.id, '{}'::jsonb
  );
  return v_category.id;
exception
  when unique_violation then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
end;
$$;

create function public.finance_archive_category(
  p_category_id uuid,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category public.finance_categories%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'archive_category');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_category
  from public.finance_categories c
  where c.id = p_category_id
  for update;

  if not found then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;
  if v_category.system_key is not null then
    raise exception 'finance_category_reserved' using errcode = 'P0001';
  end if;
  if v_category.archived_at is not null then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.finance_months m
    where m.status = 'abierto'
      and (
        exists (
          select 1
          from public.finance_month_budgets b
          where b.month_start = m.month_start
            and b.category_id = v_category.id
            and (b.base_amount <> 0 or b.adjustment <> 0)
        )
        or exists (
          select 1
          from public.finance_movements mv
          where mv.month_start = m.month_start
            and mv.category_id = v_category.id
            and mv.voided_at is null
        )
      )
  ) then
    raise exception 'finance_category_in_use' using errcode = 'P0001';
  end if;

  update public.finance_categories
  set archived_at = now()
  where id = v_category.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'archive_category', v_category.id, '{}'::jsonb
  );
  return v_category.id;
end;
$$;

-- ===================== Presupuesto =====================

create function public.finance_set_budget(
  p_month date,
  p_items jsonb,
  p_client_mutation_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_month_status public.finance_month_status;
  v_item jsonb;
  v_category_id uuid;
  v_seen uuid[] := '{}';
  v_amount numeric;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'set_budget');
  if v_already then
    return;
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  select m.status
  into v_month_status
  from public.finance_months m
  where m.month_start = p_month
  for update;

  if v_month_status is null then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;
  if v_month_status <> 'abierto' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  for v_item in
    select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object'
      or not (v_item ? 'category_id')
      or not (v_item ? 'base_amount')
      or jsonb_typeof(v_item -> 'category_id') <> 'string'
      or jsonb_typeof(v_item -> 'base_amount') <> 'number' then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

    begin
      v_category_id := (v_item ->> 'category_id')::uuid;
    exception
      when invalid_text_representation then
        raise exception 'finance_category_invalid' using errcode = 'P0001';
    end;

    if v_category_id = any(v_seen) then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
    v_seen := array_append(v_seen, v_category_id);

    if not exists (
      select 1
      from public.finance_categories c
      where c.id = v_category_id
        and c.is_expense = true
        and c.archived_at is null
    ) then
      raise exception 'finance_category_invalid' using errcode = 'P0001';
    end if;

    v_amount := (v_item ->> 'base_amount')::numeric;
    if v_amount <> trunc(v_amount)
      or v_amount < 0
      or v_amount > 999999999999 then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

    insert into public.finance_month_budgets (
      month_start, category_id, base_amount, adjustment
    ) values (
      p_month, v_category_id, v_amount::bigint, 0
    )
    on conflict (month_start, category_id)
    do update set base_amount = excluded.base_amount;
  end loop;

  perform public.finance_save_mutation(
    p_client_mutation_id,
    'set_budget',
    null,
    jsonb_build_object('month', p_month)
  );
end;
$$;

create function public.finance_copy_previous_budget(
  p_month date,
  p_client_mutation_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_month_status public.finance_month_status;
  v_previous date;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'copy_previous_budget');
  if v_already then
    return;
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  select m.status
  into v_month_status
  from public.finance_months m
  where m.month_start = p_month
  for update;

  if v_month_status is null then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;
  if v_month_status <> 'abierto' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  v_previous := (p_month - interval '1 month')::date;
  if not exists (
    select 1 from public.finance_months m where m.month_start = v_previous
  ) then
    raise exception 'finance_no_previous_month' using errcode = 'P0001';
  end if;

  update public.finance_month_budgets b
  set base_amount = coalesce(
    (
      select pb.base_amount
      from public.finance_month_budgets pb
      where pb.month_start = v_previous
        and pb.category_id = b.category_id
    ),
    0
  )
  from public.finance_categories c
  where b.month_start = p_month
    and b.category_id = c.id
    and c.is_expense = true
    and c.archived_at is null;

  perform public.finance_save_mutation(
    p_client_mutation_id,
    'copy_previous_budget',
    null,
    jsonb_build_object('month', p_month)
  );
end;
$$;

-- ===================== Cuentas y ahorros =====================

create function public.finance_create_account(
  p_name text,
  p_kind public.finance_account_kind,
  p_initial_balance bigint,
  p_id uuid default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_id uuid;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'create_account');
  if v_already then
    return v_result_id;
  end if;

  if p_name is null
    or char_length(btrim(p_name)) not between 1 and 60
    or p_kind is null
    or p_initial_balance is null
    or p_initial_balance < 0
    or p_initial_balance > 999999999999 then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  v_id := coalesce(p_id, gen_random_uuid());
  if p_id is not null and exists (
    select 1 from public.finance_accounts a where a.id = v_id
  ) then
    raise exception 'finance_duplicate_id' using errcode = 'P0001';
  end if;

  insert into public.finance_accounts (
    id, name, kind, initial_balance, archived_at, created_by
  ) values (
    v_id, btrim(p_name), p_kind, p_initial_balance, null, v_actor
  );

  perform public.finance_save_mutation(
    p_client_mutation_id, 'create_account', v_id, '{}'::jsonb
  );
  return v_id;
end;
$$;

create function public.finance_update_account(
  p_id uuid,
  p_name text,
  p_initial_balance bigint,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.finance_accounts%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'update_account');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_account
  from public.finance_accounts a
  where a.id = p_id
  for update;

  if not found or v_account.archived_at is not null then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  if p_name is null
    or char_length(btrim(p_name)) not between 1 and 60
    or p_initial_balance is null
    or p_initial_balance < 0
    or p_initial_balance > 999999999999 then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  update public.finance_accounts
  set name = btrim(p_name), initial_balance = p_initial_balance
  where id = v_account.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'update_account', v_account.id, '{}'::jsonb
  );
  return v_account.id;
end;
$$;

create function public.finance_archive_account(
  p_account_id uuid,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.finance_accounts%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'archive_account');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_account
  from public.finance_accounts a
  where a.id = p_account_id
  for update;

  if not found or v_account.archived_at is not null then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  update public.finance_accounts
  set archived_at = now()
  where id = v_account.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'archive_account', v_account.id, '{}'::jsonb
  );
  return v_account.id;
end;
$$;

-- ===================== Deudas =====================

create function public.finance_create_debt(
  p_name text,
  p_initial_amount bigint,
  p_installment_amount bigint default null,
  p_due_date date default null,
  p_notes text default null,
  p_id uuid default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_id uuid;
  v_notes text;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'create_debt');
  if v_already then
    return v_result_id;
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if p_name is null
    or char_length(btrim(p_name)) not between 1 and 60
    or p_initial_amount is null
    or p_initial_amount <= 0
    or p_initial_amount > 999999999999
    or (
      p_installment_amount is not null
      and (p_installment_amount <= 0 or p_installment_amount > 999999999999)
    )
    or (v_notes is not null and char_length(v_notes) > 500) then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  v_id := coalesce(p_id, gen_random_uuid());
  if p_id is not null and exists (
    select 1 from public.finance_debts d where d.id = v_id
  ) then
    raise exception 'finance_duplicate_id' using errcode = 'P0001';
  end if;

  insert into public.finance_debts (
    id, name, initial_amount, installment_amount, due_date, notes, created_by
  ) values (
    v_id,
    btrim(p_name),
    p_initial_amount,
    p_installment_amount,
    p_due_date,
    v_notes,
    v_actor
  );

  perform public.finance_save_mutation(
    p_client_mutation_id, 'create_debt', v_id, '{}'::jsonb
  );
  return v_id;
end;
$$;

create function public.finance_update_debt(
  p_debt_id uuid,
  p_name text,
  p_initial_amount bigint,
  p_installment_amount bigint default null,
  p_due_date date default null,
  p_notes text default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debt public.finance_debts%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_paid bigint;
  v_notes text;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'update_debt');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_debt
  from public.finance_debts d
  where d.id = p_debt_id
  for update;

  if not found then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if p_name is null
    or char_length(btrim(p_name)) not between 1 and 60
    or p_initial_amount is null
    or p_initial_amount <= 0
    or p_initial_amount > 999999999999
    or (
      p_installment_amount is not null
      and (p_installment_amount <= 0 or p_installment_amount > 999999999999)
    )
    or (v_notes is not null and char_length(v_notes) > 500) then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  select coalesce(sum(m.principal_amount), 0)
  into v_paid
  from public.finance_movements m
  where m.debt_id = v_debt.id
    and m.kind = 'pago_deuda'
    and m.voided_at is null;

  if p_initial_amount < v_paid then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  update public.finance_debts
  set name = btrim(p_name),
      initial_amount = p_initial_amount,
      installment_amount = p_installment_amount,
      due_date = p_due_date,
      notes = v_notes
  where id = v_debt.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'update_debt', v_debt.id, '{}'::jsonb
  );
  return v_debt.id;
end;
$$;

-- ===================== Movimientos =====================

-- Valida todos los campos y reglas de negocio de un movimiento antes de
-- insertarlo o actualizarlo. No modifica datos.
create function public.finance_validate_movement(
  p_movement_id uuid,
  p_month date,
  p_kind public.finance_movement_kind,
  p_amount bigint,
  p_occurred_on date,
  p_description text,
  p_account_id uuid,
  p_destination_account_id uuid,
  p_category_id uuid,
  p_debt_id uuid,
  p_principal_amount bigint,
  p_interest_amount bigint,
  p_is_adjustment boolean,
  p_source_month date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month_status public.finance_month_status;
  v_source_status public.finance_month_status;
  v_account public.finance_accounts%rowtype;
  v_category public.finance_categories%rowtype;
  v_debt public.finance_debts%rowtype;
  v_old_account_id uuid;
  v_old_destination_id uuid;
  v_is_adjustment boolean;
  v_paid bigint;
  v_remaining bigint;
  v_description text;
begin
  v_is_adjustment := coalesce(p_is_adjustment, false);

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;

  select m.status
  into v_month_status
  from public.finance_months m
  where m.month_start = p_month;

  if v_month_status is null then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;
  if v_month_status <> 'abierto' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  if p_occurred_on is null
    or p_occurred_on < p_month
    or date_trunc('month', p_occurred_on)::date <> p_month then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  v_description := btrim(coalesce(p_description, ''));
  if char_length(v_description) not between 1 and 120 then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  if p_amount is null
    or p_amount <= 0
    or p_amount > 999999999999 then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  if p_kind is null then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  if p_movement_id is not null then
    select m.account_id, m.destination_account_id
    into v_old_account_id, v_old_destination_id
    from public.finance_movements m
    where m.id = p_movement_id;
  end if;

  select *
  into v_account
  from public.finance_accounts a
  where a.id = p_account_id;

  if not found or (
    v_account.archived_at is not null
    and (p_movement_id is null or v_account.id is distinct from v_old_account_id)
  ) then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  if p_kind = 'ingreso' then
    if p_destination_account_id is not null
      or p_category_id is not null
      or p_debt_id is not null
      or p_principal_amount is not null
      or p_interest_amount is not null
      or v_is_adjustment
      or p_source_month is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

  elsif p_kind = 'gasto' then
    if p_destination_account_id is not null
      or p_category_id is null
      or p_debt_id is not null
      or p_principal_amount is not null
      or p_interest_amount is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

    select *
    into v_category
    from public.finance_categories c
    where c.id = p_category_id;

    if not found
      or v_category.is_expense = false
      or v_category.archived_at is not null then
      raise exception 'finance_category_invalid' using errcode = 'P0001';
    end if;

    if v_is_adjustment then
      if p_source_month is null
        or extract(day from p_source_month) <> 1
        or p_source_month >= p_month then
        raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
      end if;

      select m.status
      into v_source_status
      from public.finance_months m
      where m.month_start = p_source_month;

      if v_source_status is distinct from 'cerrado' then
        raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
      end if;
    elsif p_source_month is not null then
      raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
    end if;

  elsif p_kind = 'transferencia' then
    if p_destination_account_id is null
      or p_destination_account_id = p_account_id then
      raise exception 'finance_account_invalid' using errcode = 'P0001';
    end if;

    select *
    into v_account
    from public.finance_accounts a
    where a.id = p_destination_account_id;

    if not found or (
      v_account.archived_at is not null
      and (p_movement_id is null or v_account.id is distinct from v_old_destination_id)
    ) then
      raise exception 'finance_account_invalid' using errcode = 'P0001';
    end if;

    if p_category_id is not null
      or p_debt_id is not null
      or p_principal_amount is not null
      or p_interest_amount is not null
      or v_is_adjustment
      or p_source_month is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

  elsif p_kind = 'pago_deuda' then
    if p_destination_account_id is not null
      or p_debt_id is null
      or p_principal_amount is null
      or p_interest_amount is null
      or p_principal_amount < 0
      or p_interest_amount < 0
      or p_amount <> p_principal_amount + p_interest_amount
      or v_is_adjustment
      or p_source_month is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

    if p_interest_amount > 0 then
      if p_category_id is null then
        raise exception 'finance_category_invalid' using errcode = 'P0001';
      end if;

      select *
      into v_category
      from public.finance_categories c
      where c.id = p_category_id;

      if not found
        or v_category.is_expense = false
        or v_category.archived_at is not null then
        raise exception 'finance_category_invalid' using errcode = 'P0001';
      end if;
    elsif p_category_id is not null then
      raise exception 'finance_category_invalid' using errcode = 'P0001';
    end if;

    select *
    into v_debt
    from public.finance_debts d
    where d.id = p_debt_id;

    if not found then
      raise exception 'finance_debt_invalid' using errcode = 'P0001';
    end if;

    select coalesce(sum(m.principal_amount), 0)
    into v_paid
    from public.finance_movements m
    where m.debt_id = p_debt_id
      and m.kind = 'pago_deuda'
      and m.voided_at is null
      and (p_movement_id is null or m.id <> p_movement_id);

    v_remaining := v_debt.initial_amount - v_paid;

    if v_remaining <= 0 then
      raise exception 'finance_debt_paid' using errcode = 'P0001';
    end if;
    if p_principal_amount > v_remaining then
      raise exception 'finance_debt_invalid' using errcode = 'P0001';
    end if;

  else
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;
end;
$$;

create function public.finance_create_movement(
  p_month date,
  p_kind public.finance_movement_kind,
  p_amount bigint,
  p_occurred_on date,
  p_description text,
  p_account_id uuid,
  p_destination_account_id uuid default null,
  p_category_id uuid default null,
  p_debt_id uuid default null,
  p_principal_amount bigint default null,
  p_interest_amount bigint default null,
  p_is_adjustment boolean default false,
  p_source_month date default null,
  p_id uuid default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_name text;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_id uuid;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'create_movement');
  if v_already then
    return v_result_id;
  end if;

  v_id := coalesce(p_id, gen_random_uuid());
  if p_id is not null and exists (
    select 1 from public.finance_movements m where m.id = v_id
  ) then
    raise exception 'finance_duplicate_id' using errcode = 'P0001';
  end if;

  perform public.finance_validate_movement(
    null,
    p_month,
    p_kind,
    p_amount,
    p_occurred_on,
    p_description,
    p_account_id,
    p_destination_account_id,
    p_category_id,
    p_debt_id,
    p_principal_amount,
    p_interest_amount,
    p_is_adjustment,
    p_source_month
  );

  v_actor_name := public.finance_actor_name();
  if v_actor_name is null then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  insert into public.finance_movements (
    id, month_start, occurred_on, kind, amount, description,
    account_id, destination_account_id, category_id, debt_id,
    principal_amount, interest_amount, is_adjustment, source_month,
    created_by, created_by_name
  ) values (
    v_id,
    p_month,
    p_occurred_on,
    p_kind,
    p_amount,
    btrim(p_description),
    p_account_id,
    p_destination_account_id,
    p_category_id,
    p_debt_id,
    p_principal_amount,
    p_interest_amount,
    coalesce(p_is_adjustment, false),
    p_source_month,
    v_actor,
    v_actor_name
  );

  perform public.finance_save_mutation(
    p_client_mutation_id, 'create_movement', v_id, '{}'::jsonb
  );
  return v_id;
end;
$$;

create function public.finance_update_movement(
  p_movement_id uuid,
  p_kind public.finance_movement_kind,
  p_amount bigint,
  p_occurred_on date,
  p_description text,
  p_account_id uuid,
  p_destination_account_id uuid default null,
  p_category_id uuid default null,
  p_debt_id uuid default null,
  p_principal_amount bigint default null,
  p_interest_amount bigint default null,
  p_is_adjustment boolean default false,
  p_source_month date default null,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement public.finance_movements%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'update_movement');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_movement
  from public.finance_movements m
  where m.id = p_movement_id
  for update;

  if not found then
    raise exception 'finance_movement_not_found' using errcode = 'P0001';
  end if;
  if v_movement.voided_at is not null then
    raise exception 'finance_movement_voided' using errcode = 'P0001';
  end if;

  perform public.finance_validate_movement(
    v_movement.id,
    v_movement.month_start,
    p_kind,
    p_amount,
    p_occurred_on,
    p_description,
    p_account_id,
    p_destination_account_id,
    p_category_id,
    p_debt_id,
    p_principal_amount,
    p_interest_amount,
    p_is_adjustment,
    p_source_month
  );

  update public.finance_movements
  set occurred_on = p_occurred_on,
      kind = p_kind,
      amount = p_amount,
      description = btrim(p_description),
      account_id = p_account_id,
      destination_account_id = p_destination_account_id,
      category_id = p_category_id,
      debt_id = p_debt_id,
      principal_amount = p_principal_amount,
      interest_amount = p_interest_amount,
      is_adjustment = coalesce(p_is_adjustment, false),
      source_month = p_source_month
  where id = v_movement.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'update_movement', v_movement.id, '{}'::jsonb
  );
  return v_movement.id;
end;
$$;

create function public.finance_void_movement(
  p_movement_id uuid,
  p_client_mutation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_name text;
  v_movement public.finance_movements%rowtype;
  v_month_status public.finance_month_status;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
begin
  if not public.has_module_access('finanzas', 'editor') then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'void_movement');
  if v_already then
    return v_result_id;
  end if;

  select *
  into v_movement
  from public.finance_movements m
  where m.id = p_movement_id
  for update;

  if not found then
    raise exception 'finance_movement_not_found' using errcode = 'P0001';
  end if;
  if v_movement.voided_at is not null then
    raise exception 'finance_movement_voided' using errcode = 'P0001';
  end if;

  select m.status
  into v_month_status
  from public.finance_months m
  where m.month_start = v_movement.month_start;

  if v_month_status is null then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;
  if v_month_status <> 'abierto' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  v_actor_name := public.finance_actor_name();
  if v_actor_name is null then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  update public.finance_movements
  set voided_at = now(),
      voided_by = v_actor,
      voided_by_name = v_actor_name
  where id = v_movement.id;

  perform public.finance_save_mutation(
    p_client_mutation_id, 'void_movement', v_movement.id, '{}'::jsonb
  );
  return v_movement.id;
end;
$$;

-- ===================== Cierre de mes (solo Administrador) =====================

create function public.finance_close_month(
  p_month date,
  p_close_date date,
  p_client_mutation_id uuid default null
)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_name text;
  v_month public.finance_months%rowtype;
  v_already boolean;
  v_result_id uuid;
  v_result_payload jsonb;
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_next date;
  v_income bigint;
  v_expense bigint;
  v_available bigint;
  v_surplus_total bigint;
  v_prior_savings bigint;
  v_savings bigint;
  v_accounts_total bigint;
  v_debts_total bigint;
  v_paid_total bigint;
  v_net_worth bigint;
begin
  if not public.is_admin() then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select *
  into v_already, v_result_id, v_result_payload
  from public.finance_lookup_mutation(p_client_mutation_id, 'close_month');
  if v_already then
    if v_result_payload ->> 'next_month' is null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
    return (v_result_payload ->> 'next_month')::date;
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;

  select *
  into v_month
  from public.finance_months m
  where m.month_start = p_month
  for update;

  if not found then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;
  if v_month.status <> 'abierto' then
    raise exception 'finance_month_already_closed' using errcode = 'P0001';
  end if;

  v_next := (p_month + interval '1 month')::date;
  if p_close_date is null
    or p_close_date < p_month
    or p_close_date >= v_next
    or p_close_date > v_today then
    raise exception 'finance_close_date_invalid' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.finance_months m where m.month_start = v_next
  ) then
    raise exception 'finance_next_month_exists' using errcode = 'P0001';
  end if;

  v_actor_name := public.finance_actor_name();
  if v_actor_name is null then
    raise exception 'finance_forbidden' using errcode = 'P0001';
  end if;

  select coalesce(sum(m.amount), 0)::bigint
  into v_income
  from public.finance_movements m
  where m.month_start = p_month
    and m.kind = 'ingreso'
    and m.voided_at is null;

  select coalesce(
    sum(
      case
        when m.kind = 'gasto' then m.amount
        when m.kind = 'pago_deuda' then m.interest_amount
        else 0
      end
    ),
    0
  )::bigint
  into v_expense
  from public.finance_movements m
  where m.month_start = p_month
    and m.kind in ('gasto', 'pago_deuda')
    and m.voided_at is null;

  select coalesce(sum(b.base_amount + b.adjustment), 0)::bigint
  into v_available
  from public.finance_month_budgets b
  where b.month_start = p_month;

  select coalesce(sum(greatest(line.available - line.spent, 0)), 0)::bigint
  into v_surplus_total
  from (
    select
      coalesce(b.base_amount + b.adjustment, 0)::bigint as available,
      coalesce(m.spent, 0)::bigint as spent
    from public.finance_categories c
    left join public.finance_month_budgets b
      on b.month_start = p_month
      and b.category_id = c.id
    left join (
      select
        mv.category_id,
        sum(
          case
            when mv.kind = 'gasto' then mv.amount
            else mv.interest_amount
          end
        ) as spent
      from public.finance_movements mv
      where mv.month_start = p_month
        and mv.voided_at is null
        and mv.kind in ('gasto', 'pago_deuda')
        and mv.category_id is not null
      group by mv.category_id
    ) m on m.category_id = c.id
    where b.category_id is not null
      or m.category_id is not null
  ) as line;

  select coalesce(sum(c.surplus_total), 0)::bigint
  into v_prior_savings
  from public.finance_month_closures c;

  v_savings := v_prior_savings + v_surplus_total;

  select coalesce(sum(a.initial_balance), 0)::bigint
  into v_accounts_total
  from public.finance_accounts a;

  select coalesce(
    sum(
      case m.kind
        when 'ingreso' then m.amount
        when 'gasto' then -m.amount
        when 'pago_deuda' then -m.amount
        else 0
      end
    ),
    0
  )::bigint
  into v_paid_total
  from public.finance_movements m
  where m.voided_at is null;

  v_accounts_total := v_accounts_total + v_paid_total;

  select coalesce(sum(d.initial_amount), 0)::bigint
  into v_debts_total
  from public.finance_debts d;

  select coalesce(sum(m.principal_amount), 0)::bigint
  into v_paid_total
  from public.finance_movements m
  where m.kind = 'pago_deuda'
    and m.voided_at is null;

  v_net_worth := v_accounts_total - (v_debts_total - v_paid_total);

  insert into public.finance_month_closures (
    month_start, closed_on, closed_by, closed_by_name,
    income_total, expense_total, available_total,
    surplus_total, savings_accumulated, net_worth
  ) values (
    p_month, p_close_date, v_actor, v_actor_name,
    v_income, v_expense, v_available,
    v_surplus_total, v_savings, v_net_worth
  );

  insert into public.finance_month_closure_lines (
    month_start, category_id, category_name,
    budget_available, spent, surplus, excess, next_adjustment
  )
  select
    p_month,
    c.id,
    c.name,
    coalesce(b.base_amount + b.adjustment, 0),
    coalesce(m.spent, 0),
    greatest(coalesce(b.base_amount + b.adjustment, 0) - coalesce(m.spent, 0), 0),
    greatest(coalesce(m.spent, 0) - coalesce(b.base_amount + b.adjustment, 0), 0),
    -greatest(coalesce(m.spent, 0) - coalesce(b.base_amount + b.adjustment, 0), 0)
  from public.finance_categories c
  left join public.finance_month_budgets b
    on b.month_start = p_month
    and b.category_id = c.id
  left join (
    select
      mv.category_id,
      sum(
        case
          when mv.kind = 'gasto' then mv.amount
          else mv.interest_amount
        end
      ) as spent
    from public.finance_movements mv
    where mv.month_start = p_month
      and mv.voided_at is null
      and mv.kind in ('gasto', 'pago_deuda')
      and mv.category_id is not null
    group by mv.category_id
  ) m on m.category_id = c.id
  where b.category_id is not null
    or m.category_id is not null;

  update public.finance_months
  set status = 'cerrado',
      closed_on = p_close_date,
      closed_by = v_actor,
      closed_by_name = v_actor_name
  where month_start = p_month;

  insert into public.finance_months (month_start, status)
  values (v_next, 'abierto');

  insert into public.finance_month_budgets (
    month_start, category_id, base_amount, adjustment
  )
  select
    v_next,
    c.id,
    0,
    coalesce(cl.next_adjustment, 0)
  from public.finance_categories c
  left join public.finance_month_closure_lines cl
    on cl.month_start = p_month
    and cl.category_id = c.id
  where c.is_expense = true
    and c.archived_at is null;

  perform public.finance_save_mutation(
    p_client_mutation_id,
    'close_month',
    null,
    jsonb_build_object('next_month', v_next)
  );

  return v_next;
end;
$$;

-- ===================== Privilegios de funciones =====================

-- Funciones internas y triggers: solo uso interno desde RPCs/BD.
revoke all on function public.finance_actor_name()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_lookup_mutation(uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.finance_save_mutation(uuid, text, uuid, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.finance_validate_movement(
  uuid, date, public.finance_movement_kind, bigint, date, text,
  uuid, uuid, uuid, uuid, bigint, bigint, boolean, date
) from public, anon, authenticated, service_role;

revoke all on function public.finance_forbid_mutation()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_category_write()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_month_write()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_budget_write()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_account_write()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_debt_write()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_guard_movement_write()
  from public, anon, authenticated, service_role;

-- RPCs publicas: authenticated (siempre validan auth.uid()/permisos) y service_role.
revoke all on function public.finance_ensure_current_month()
  from public, anon, authenticated;
grant execute on function public.finance_ensure_current_month()
  to authenticated, service_role;

revoke all on function public.finance_create_category(text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_create_category(text, uuid, uuid)
  to authenticated, service_role;

revoke all on function public.finance_update_category(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_update_category(uuid, text, uuid)
  to authenticated, service_role;

revoke all on function public.finance_archive_category(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_archive_category(uuid, uuid)
  to authenticated, service_role;

revoke all on function public.finance_set_budget(date, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_set_budget(date, jsonb, uuid)
  to authenticated, service_role;

revoke all on function public.finance_copy_previous_budget(date, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_copy_previous_budget(date, uuid)
  to authenticated, service_role;

revoke all on function public.finance_create_account(
  text, public.finance_account_kind, bigint, uuid, uuid
) from public, anon, authenticated;
grant execute on function public.finance_create_account(
  text, public.finance_account_kind, bigint, uuid, uuid
) to authenticated, service_role;

revoke all on function public.finance_update_account(uuid, text, bigint, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_update_account(uuid, text, bigint, uuid)
  to authenticated, service_role;

revoke all on function public.finance_archive_account(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_archive_account(uuid, uuid)
  to authenticated, service_role;

revoke all on function public.finance_create_debt(
  text, bigint, bigint, date, text, uuid, uuid
) from public, anon, authenticated;
grant execute on function public.finance_create_debt(
  text, bigint, bigint, date, text, uuid, uuid
) to authenticated, service_role;

revoke all on function public.finance_update_debt(
  uuid, text, bigint, bigint, date, text, uuid
) from public, anon, authenticated;
grant execute on function public.finance_update_debt(
  uuid, text, bigint, bigint, date, text, uuid
) to authenticated, service_role;

revoke all on function public.finance_create_movement(
  date, public.finance_movement_kind, bigint, date, text, uuid,
  uuid, uuid, uuid, bigint, bigint, boolean, date, uuid, uuid
) from public, anon, authenticated;
grant execute on function public.finance_create_movement(
  date, public.finance_movement_kind, bigint, date, text, uuid,
  uuid, uuid, uuid, bigint, bigint, boolean, date, uuid, uuid
) to authenticated, service_role;

revoke all on function public.finance_update_movement(
  uuid, public.finance_movement_kind, bigint, date, text, uuid,
  uuid, uuid, uuid, bigint, bigint, boolean, date, uuid
) from public, anon, authenticated;
grant execute on function public.finance_update_movement(
  uuid, public.finance_movement_kind, bigint, date, text, uuid,
  uuid, uuid, uuid, bigint, bigint, boolean, date, uuid
) to authenticated, service_role;

revoke all on function public.finance_void_movement(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_void_movement(uuid, uuid)
  to authenticated, service_role;

revoke all on function public.finance_close_month(date, date, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_close_month(date, date, uuid)
  to authenticated, service_role;

commit;
