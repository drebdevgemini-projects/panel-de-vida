-- Spec 004 · Finanzas del hogar (COP)
-- Esquema base: categorias variables + reservadas, meses, presupuestos,
-- cuentas/ahorros, deudas, movimientos, cierres inmutables e idempotencia.
-- RLS de solo lectura para el modulo; las escrituras solo entran por RPCs
-- SECURITY DEFINER de la migracion 0009.

begin;

-- Enumeraciones
create type public.finance_month_status as enum ('abierto', 'cerrado');
create type public.finance_account_kind as enum ('cuenta', 'ahorro');
create type public.finance_movement_kind as enum (
  'ingreso', 'gasto', 'transferencia', 'pago_deuda'
);

-- Catalogo de categorias: las reservadas (Imprevistos y Ahorro) se siembran
-- con system_key; las demas son categorias de gasto variables.
create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_expense boolean not null default true,
  system_key text unique,
  archived_at timestamptz,
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_categories_system_key_valid check (
    system_key is null or system_key in ('imprevistos', 'ahorro')
  ),
  constraint finance_categories_system_shape check (
    system_key is null
    or (
      system_key = 'imprevistos'
      and is_expense = true
      and name = 'Imprevistos'
      and archived_at is null
    )
    or (
      system_key = 'ahorro'
      and is_expense = false
      and name = 'Ahorro'
      and archived_at is null
    )
  )
);

create unique index finance_categories_active_name_uidx
  on public.finance_categories ((lower(name)))
  where archived_at is null;

insert into public.finance_categories (id, name, is_expense, system_key)
values
  ('00000000-0000-4000-8000-000000000001', 'Imprevistos', true, 'imprevistos'),
  ('00000000-0000-4000-8000-000000000002', 'Ahorro', false, 'ahorro')
on conflict (system_key) do nothing;

-- Meses calendario del presupuesto; como maximo uno abierto.
create table public.finance_months (
  month_start date primary key,
  status public.finance_month_status not null default 'abierto',
  closed_on date,
  closed_by uuid references public.profiles (id) on delete set null,
  closed_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_months_first_day check (
    extract(day from month_start) = 1
  ),
  constraint finance_months_closed_consistent check (
    (
      status = 'abierto'
      and closed_on is null
      and closed_by is null
      and closed_by_name is null
    )
    or (
      status = 'cerrado'
      and closed_on is not null
      and closed_by_name is not null
      and char_length(btrim(closed_by_name)) between 1 and 80
    )
  )
);

create unique index finance_months_single_open_uidx
  on public.finance_months (status)
  where status = 'abierto';

-- Presupuesto base + ajuste automatico por categoria y mes.
create table public.finance_month_budgets (
  month_start date not null
    references public.finance_months (month_start) on delete restrict,
  category_id uuid not null
    references public.finance_categories (id) on delete restrict,
  base_amount bigint not null default 0
    check (base_amount between 0 and 999999999999),
  adjustment bigint not null default 0
    check (adjustment <= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (month_start, category_id)
);

create index finance_month_budgets_category_idx
  on public.finance_month_budgets (category_id);

-- Resumen inmutable del cierre de un mes.
create table public.finance_month_closures (
  month_start date primary key
    references public.finance_months (month_start) on delete restrict,
  closed_on date not null,
  closed_by uuid references public.profiles (id) on delete set null,
  closed_by_name text not null
    check (char_length(btrim(closed_by_name)) between 1 and 80),
  income_total bigint not null default 0 check (income_total >= 0),
  expense_total bigint not null default 0 check (expense_total >= 0),
  available_total bigint not null,
  surplus_total bigint not null check (surplus_total >= 0),
  savings_accumulated bigint not null check (savings_accumulated >= 0),
  net_worth bigint not null,
  created_at timestamptz not null default now(),
  constraint finance_month_closures_date_in_month check (
    closed_on >= month_start
    and date_trunc('month', closed_on)::date = month_start
  )
);

-- Detalle inmutable por categoria del cierre (nombre congelado).
create table public.finance_month_closure_lines (
  month_start date not null
    references public.finance_month_closures (month_start) on delete restrict,
  category_id uuid not null
    references public.finance_categories (id) on delete restrict,
  category_name text not null
    check (char_length(btrim(category_name)) between 1 and 60),
  budget_available bigint not null,
  spent bigint not null check (spent >= 0),
  surplus bigint not null check (surplus >= 0),
  excess bigint not null check (excess >= 0),
  next_adjustment bigint not null check (next_adjustment <= 0),
  created_at timestamptz not null default now(),
  primary key (month_start, category_id),
  constraint finance_closure_lines_surplus_or_excess check (
    surplus = 0 or excess = 0
  ),
  constraint finance_closure_lines_adjustment check (
    next_adjustment = -excess
  )
);

-- Cuentas reales del hogar (tipo cuenta) y depositos de ahorro (tipo ahorro).
create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind public.finance_account_kind not null,
  initial_balance bigint not null
    check (initial_balance between 0 and 999999999999),
  archived_at timestamptz,
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index finance_accounts_active_idx
  on public.finance_accounts (archived_at);

-- Deudas del hogar.
create table public.finance_debts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  initial_amount bigint not null
    check (initial_amount > 0 and initial_amount <= 999999999999),
  installment_amount bigint
    check (
      installment_amount is null
      or (installment_amount > 0 and installment_amount <= 999999999999)
    ),
  due_date date,
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Movimientos del mes (ingreso, gasto, transferencia y pago de deuda).
create table public.finance_movements (
  id uuid primary key default gen_random_uuid(),
  month_start date not null
    references public.finance_months (month_start) on delete restrict,
  occurred_on date not null,
  kind public.finance_movement_kind not null,
  amount bigint not null
    check (amount > 0 and amount <= 999999999999),
  description text not null
    check (char_length(btrim(description)) between 1 and 120),
  account_id uuid
    references public.finance_accounts (id) on delete restrict,
  destination_account_id uuid
    references public.finance_accounts (id) on delete restrict,
  category_id uuid
    references public.finance_categories (id) on delete restrict,
  debt_id uuid
    references public.finance_debts (id) on delete restrict,
  principal_amount bigint,
  interest_amount bigint,
  is_adjustment boolean not null default false,
  source_month date
    references public.finance_months (month_start) on delete restrict,
  created_by uuid default auth.uid()
    references public.profiles (id) on delete set null,
  created_by_name text not null
    check (char_length(btrim(created_by_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  voided_by_name text,
  constraint finance_movements_date_in_month check (
    occurred_on >= month_start
    and date_trunc('month', occurred_on)::date = month_start
  ),
  constraint finance_movements_source_month_valid check (
    source_month is null
    or (
      extract(day from source_month) = 1
      and source_month < month_start
    )
  ),
  constraint finance_movements_void_consistent check (
    (
      voided_at is null
      and voided_by is null
      and voided_by_name is null
    )
    or (
      voided_at is not null
      and voided_by_name is not null
      and char_length(btrim(voided_by_name)) between 1 and 80
    )
  ),
  constraint finance_movements_shape check (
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
      and debt_id is not null
      and principal_amount is not null
      and principal_amount >= 0
      and interest_amount is not null
      and interest_amount >= 0
      and amount = principal_amount + interest_amount
      and is_adjustment = false
      and source_month is null
      and (
        (interest_amount > 0 and category_id is not null)
        or (interest_amount = 0 and category_id is null)
      )
    )
  )
);

create index finance_movements_month_date_idx
  on public.finance_movements (month_start, occurred_on);
create index finance_movements_month_kind_idx
  on public.finance_movements (month_start, kind);
create index finance_movements_month_category_idx
  on public.finance_movements (month_start, category_id);
create index finance_movements_account_idx
  on public.finance_movements (account_id);
create index finance_movements_destination_idx
  on public.finance_movements (destination_account_id);
create index finance_movements_debt_idx
  on public.finance_movements (debt_id);

-- Bitacora interna de idempotencia por usuario + clientMutationId.
create table public.finance_operation_log (
  user_id uuid not null
    references public.profiles (id) on delete cascade,
  client_mutation_id uuid not null,
  operation text not null check (char_length(operation) between 1 and 80),
  result_id uuid,
  result_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, client_mutation_id)
);

-- updated_at automatico
create trigger finance_categories_set_updated_at
before update on public.finance_categories
for each row execute function public.set_updated_at();
create trigger finance_months_set_updated_at
before update on public.finance_months
for each row execute function public.set_updated_at();
create trigger finance_month_budgets_set_updated_at
before update on public.finance_month_budgets
for each row execute function public.set_updated_at();
create trigger finance_accounts_set_updated_at
before update on public.finance_accounts
for each row execute function public.set_updated_at();
create trigger finance_debts_set_updated_at
before update on public.finance_debts
for each row execute function public.set_updated_at();
create trigger finance_movements_set_updated_at
before update on public.finance_movements
for each row execute function public.set_updated_at();

-- Inmutabilidad de cierres y lineas
create function public.finance_forbid_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'finance_immutable_record' using errcode = 'P0001';
end;
$$;

create trigger finance_month_closures_immutable
before update or delete on public.finance_month_closures
for each row execute function public.finance_forbid_mutation();
create trigger finance_month_closure_lines_immutable
before update or delete on public.finance_month_closure_lines
for each row execute function public.finance_forbid_mutation();

-- Guarda de categorias: reservadas inmutables, sin borrado, archivo con uso.
create function public.finance_guard_category_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    if new.system_key is not null then
      raise exception 'finance_category_reserved' using errcode = 'P0001';
    end if;
    if new.is_expense is distinct from true or new.archived_at is not null then
      raise exception 'finance_category_invalid' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.system_key is not null then
    raise exception 'finance_category_reserved' using errcode = 'P0001';
  end if;

  if old.archived_at is not null then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  if new.id is distinct from old.id
    or new.is_expense is distinct from old.is_expense
    or new.system_key is distinct from old.system_key
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  if new.archived_at is not null then
    if exists (
      select 1
      from public.finance_months m
      where m.status = 'abierto'
        and (
          exists (
            select 1
            from public.finance_month_budgets b
            where b.month_start = m.month_start
              and b.category_id = old.id
              and (b.base_amount <> 0 or b.adjustment <> 0)
          )
          or exists (
            select 1
            from public.finance_movements mv
            where mv.month_start = m.month_start
              and mv.category_id = old.id
              and mv.voided_at is null
          )
        )
    ) then
      raise exception 'finance_category_in_use' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger finance_categories_guard_write
before insert or update or delete on public.finance_categories
for each row execute function public.finance_guard_category_write();

-- Guarda de meses: maximo una transicion abierto -> cerrado, sin borrado.
create function public.finance_guard_month_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'abierto' then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status = 'cerrado' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  if new.month_start is distinct from old.month_start
    or new.created_at is distinct from old.created_at then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  if new.status <> 'cerrado' then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger finance_months_guard_write
before insert or update or delete on public.finance_months
for each row execute function public.finance_guard_month_write();

-- Guarda de presupuesto: categorias de gasto activas, mes abierto y ajuste
-- automatico inmutable tras crear la fila.
create function public.finance_guard_budget_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    if not exists (
      select 1
      from public.finance_months m
      where m.month_start = new.month_start
        and m.status = 'abierto'
    ) then
      raise exception 'finance_month_closed' using errcode = 'P0001';
    end if;
    if not exists (
      select 1
      from public.finance_categories c
      where c.id = new.category_id
        and c.is_expense = true
        and c.archived_at is null
    ) then
      raise exception 'finance_category_invalid' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.month_start is distinct from old.month_start
    or new.category_id is distinct from old.category_id
    or new.created_at is distinct from old.created_at
    or new.adjustment is distinct from old.adjustment then
    raise exception 'finance_invalid_payload' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.finance_months m
    where m.month_start = old.month_start
      and m.status = 'abierto'
  ) then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.finance_categories c
    where c.id = old.category_id
      and c.is_expense = true
      and c.archived_at is null
  ) then
    raise exception 'finance_category_invalid' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger finance_month_budgets_guard_write
before insert or update or delete on public.finance_month_budgets
for each row execute function public.finance_guard_budget_write();

-- Guarda de cuentas: tipo inmutable, sin borrado, archivadas de solo lectura.
create function public.finance_guard_account_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    if new.archived_at is not null then
      raise exception 'finance_account_invalid' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.archived_at is not null then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  if new.id is distinct from old.id
    or new.kind is distinct from old.kind
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'finance_account_invalid' using errcode = 'P0001';
  end if;

  if new.archived_at is not null then
    if new.name is distinct from old.name
      or new.initial_balance is distinct from old.initial_balance then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger finance_accounts_guard_write
before insert or update or delete on public.finance_accounts
for each row execute function public.finance_guard_account_write();

-- Guarda de deudas: sin borrado, saldo inicial no puede bajar del capital pagado.
create function public.finance_guard_debt_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_paid bigint;
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  select coalesce(sum(m.principal_amount), 0)
  into v_paid
  from public.finance_movements m
  where m.debt_id = old.id
    and m.kind = 'pago_deuda'
    and m.voided_at is null;

  if new.initial_amount < v_paid then
    raise exception 'finance_debt_invalid' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger finance_debts_guard_write
before insert or update or delete on public.finance_debts
for each row execute function public.finance_guard_debt_write();

-- Guarda de movimientos: mes abierto, cuentas/categorias/deuda validas,
-- ajuste contra mes cerrado, capital pendiente, anulacion coherente e
-- inmutabilidad de autor/mes/anulados.
create function public.finance_guard_movement_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_month_status public.finance_month_status;
  v_source_status public.finance_month_status;
  v_account public.finance_accounts%rowtype;
  v_category public.finance_categories%rowtype;
  v_debt public.finance_debts%rowtype;
  v_self_id uuid;
  v_old_account_id uuid;
  v_old_destination_id uuid;
  v_paid bigint;
  v_remaining bigint;
begin
  if tg_op = 'DELETE' then
    raise exception 'finance_immutable_record' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    if new.voided_at is not null
      or new.voided_by is not null
      or new.voided_by_name is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
  else
    v_self_id := old.id;
    v_old_account_id := old.account_id;
    v_old_destination_id := old.destination_account_id;

    if old.voided_at is not null then
      raise exception 'finance_movement_voided' using errcode = 'P0001';
    end if;

    if new.id is distinct from old.id
      or new.month_start is distinct from old.month_start
      or new.created_by is distinct from old.created_by
      or new.created_by_name is distinct from old.created_by_name
      or new.created_at is distinct from old.created_at then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;

    if new.voided_at is not null then
      if new.kind is distinct from old.kind
        or new.amount is distinct from old.amount
        or new.occurred_on is distinct from old.occurred_on
        or new.description is distinct from old.description
        or new.account_id is distinct from old.account_id
        or new.destination_account_id is distinct from old.destination_account_id
        or new.category_id is distinct from old.category_id
        or new.debt_id is distinct from old.debt_id
        or new.principal_amount is distinct from old.principal_amount
        or new.interest_amount is distinct from old.interest_amount
        or new.is_adjustment is distinct from old.is_adjustment
        or new.source_month is distinct from old.source_month then
        raise exception 'finance_invalid_payload' using errcode = 'P0001';
      end if;
    elsif new.voided_by is not null or new.voided_by_name is not null then
      raise exception 'finance_invalid_payload' using errcode = 'P0001';
    end if;
  end if;

  select m.status
  into v_month_status
  from public.finance_months m
  where m.month_start = new.month_start;

  if v_month_status is null then
    raise exception 'finance_month_not_found' using errcode = 'P0001';
  end if;

  if v_month_status <> 'abierto' then
    raise exception 'finance_month_closed' using errcode = 'P0001';
  end if;

  -- En una anulacion pura no se revalidan cuentas/categorias/deuda.
  if tg_op = 'INSERT' or new.voided_at is null then
    select *
    into v_account
    from public.finance_accounts a
    where a.id = new.account_id;

    if not found or (
      v_account.archived_at is not null
      and (tg_op = 'INSERT' or new.account_id is distinct from v_old_account_id)
    ) then
      raise exception 'finance_account_invalid' using errcode = 'P0001';
    end if;

    if new.kind = 'transferencia' then
      select *
      into v_account
      from public.finance_accounts a
      where a.id = new.destination_account_id;

      if not found or new.destination_account_id = new.account_id or (
        v_account.archived_at is not null
        and (tg_op = 'INSERT' or new.destination_account_id is distinct from v_old_destination_id)
      ) then
        raise exception 'finance_account_invalid' using errcode = 'P0001';
      end if;
    end if;

    if new.category_id is not null then
      select *
      into v_category
      from public.finance_categories c
      where c.id = new.category_id;

      if not found or v_category.is_expense = false or v_category.archived_at is not null then
        raise exception 'finance_category_invalid' using errcode = 'P0001';
      end if;
    end if;

    if new.is_adjustment then
      if new.kind <> 'gasto' or new.source_month is null then
        raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
      end if;
      select m.status
      into v_source_status
      from public.finance_months m
      where m.month_start = new.source_month;
      if v_source_status is distinct from 'cerrado'
        or new.source_month >= new.month_start then
        raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
      end if;
    elsif new.source_month is not null then
      raise exception 'finance_adjustment_invalid' using errcode = 'P0001';
    end if;

    if new.kind = 'pago_deuda' then
      select *
      into v_debt
      from public.finance_debts d
      where d.id = new.debt_id;

      if not found then
        raise exception 'finance_debt_invalid' using errcode = 'P0001';
      end if;

      select coalesce(sum(m.principal_amount), 0)
      into v_paid
      from public.finance_movements m
      where m.debt_id = new.debt_id
        and m.kind = 'pago_deuda'
        and m.voided_at is null
        and (v_self_id is null or m.id <> v_self_id);

      v_remaining := v_debt.initial_amount - v_paid;

      if v_remaining <= 0 then
        raise exception 'finance_debt_paid' using errcode = 'P0001';
      end if;
      if new.principal_amount > v_remaining then
        raise exception 'finance_debt_invalid' using errcode = 'P0001';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create trigger finance_movements_guard_write
before insert or update or delete on public.finance_movements
for each row execute function public.finance_guard_movement_write();

-- RLS activo en todas las tablas
alter table public.finance_categories enable row level security;
alter table public.finance_months enable row level security;
alter table public.finance_month_budgets enable row level security;
alter table public.finance_month_closures enable row level security;
alter table public.finance_month_closure_lines enable row level security;
alter table public.finance_accounts enable row level security;
alter table public.finance_debts enable row level security;
alter table public.finance_movements enable row level security;
alter table public.finance_operation_log enable row level security;

-- Privilegios: clientes solo leen las tablas de datos; escrituras por RPCs.
revoke all on table public.finance_categories from public, anon, authenticated;
revoke all on table public.finance_months from public, anon, authenticated;
revoke all on table public.finance_month_budgets from public, anon, authenticated;
revoke all on table public.finance_month_closures from public, anon, authenticated;
revoke all on table public.finance_month_closure_lines from public, anon, authenticated;
revoke all on table public.finance_accounts from public, anon, authenticated;
revoke all on table public.finance_debts from public, anon, authenticated;
revoke all on table public.finance_movements from public, anon, authenticated;
revoke all on table public.finance_operation_log from public, anon, authenticated;

grant select on table public.finance_categories to authenticated;
grant select on table public.finance_months to authenticated;
grant select on table public.finance_month_budgets to authenticated;
grant select on table public.finance_month_closures to authenticated;
grant select on table public.finance_month_closure_lines to authenticated;
grant select on table public.finance_accounts to authenticated;
grant select on table public.finance_debts to authenticated;
grant select on table public.finance_movements to authenticated;

grant all on table public.finance_categories to service_role;
grant all on table public.finance_months to service_role;
grant all on table public.finance_month_budgets to service_role;
grant all on table public.finance_month_closures to service_role;
grant all on table public.finance_month_closure_lines to service_role;
grant all on table public.finance_accounts to service_role;
grant all on table public.finance_debts to service_role;
grant all on table public.finance_movements to service_role;
grant select on table public.finance_operation_log to service_role;

-- Politicas de lectura: cualquier nivel Lector o superior del modulo Finanzas.
create policy "finance_categories_select_module"
on public.finance_categories
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_months_select_module"
on public.finance_months
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_month_budgets_select_module"
on public.finance_month_budgets
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_month_closures_select_module"
on public.finance_month_closures
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_month_closure_lines_select_module"
on public.finance_month_closure_lines
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_accounts_select_module"
on public.finance_accounts
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_debts_select_module"
on public.finance_debts
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

create policy "finance_movements_select_module"
on public.finance_movements
for select
to authenticated
using (public.has_module_access('finanzas', 'lector'));

commit;
