-- Ajuste aprobado: el pago de deuda (capital + interes) consume siempre una
-- categoria de gasto y descuenta el total del saldo disponible del mes.
-- Solo el capital reduce el saldo pendiente de la deuda.

begin;

-- Si hubiera algun pago de deuda previo sin categoria, se asigna a Imprevistos
-- (solo si existe y su mes esta abierto).
update public.finance_movements m
set category_id = '00000000-0000-4000-8000-000000000001'
where m.kind = 'pago_deuda'
  and m.category_id is null
  and m.voided_at is null
  and exists (
    select 1
    from public.finance_months fm
    where fm.month_start = m.month_start
      and fm.status = 'abierto'
  );

alter table public.finance_movements
  drop constraint if exists finance_movements_shape;

alter table public.finance_movements
  add constraint finance_movements_shape check (
    (
      kind = 'ingreso'
      and account_id is not null
      and destination_account_id is null
      and category_id is null
      and debt_id is null
      and principal_amount is null
      and interest_amount is null
      and is_adjustment = false
      and source_month is null
    )
    or (
      kind = 'gasto'
      and account_id is not null
      and destination_account_id is null
      and category_id is not null
      and debt_id is null
      and principal_amount is null
      and interest_amount is null
      and (
        (is_adjustment = true and source_month is not null)
        or (is_adjustment = false and source_month is null)
      )
    )
    or (
      kind = 'transferencia'
      and account_id is not null
      and destination_account_id is not null
      and destination_account_id <> account_id
      and category_id is null
      and debt_id is null
      and principal_amount is null
      and interest_amount is null
      and is_adjustment = false
      and source_month is null
    )
    or (
      kind = 'pago_deuda'
      and account_id is not null
      and destination_account_id is null
      and category_id is not null
      and debt_id is not null
      and principal_amount is not null
      and principal_amount >= 0
      and interest_amount is not null
      and interest_amount >= 0
      and amount = principal_amount + interest_amount
      and is_adjustment = false
      and source_month is null
    )
  ) not valid;

create or replace function public.finance_validate_movement(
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
      or p_category_id is null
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

    select *
    into v_category
    from public.finance_categories c
    where c.id = p_category_id;

    if not found
      or v_category.is_expense = false
      or v_category.archived_at is not null then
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

create or replace function public.finance_close_month(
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

  select coalesce(sum(m.amount), 0)::bigint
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
        sum(mv.amount) as spent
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
      sum(mv.amount) as spent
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

revoke all on function public.finance_validate_movement(
  uuid, date, public.finance_movement_kind, bigint, date, text,
  uuid, uuid, uuid, uuid, bigint, bigint, boolean, date
) from public, anon, authenticated, service_role;

revoke all on function public.finance_close_month(date, date, uuid)
  from public, anon, authenticated;
grant execute on function public.finance_close_month(date, date, uuid)
  to authenticated, service_role;

commit;
