-- Spec 001 · Acceso, usuarios y permisos
-- Enums, tablas, funciones auxiliares SECURITY DEFINER y políticas RLS.

begin;

-- Enumeraciones
create type public.app_module as enum ('horario', 'estudio', 'finanzas');
create type public.module_permission as enum ('sin_acceso', 'lector', 'editor');

-- Perfiles (1:1 con auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null,
  is_admin boolean not null default false,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Permisos por usuario y módulo
create table public.user_module_permissions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  module public.app_module not null,
  level public.module_permission not null default 'sin_acceso',
  updated_at timestamptz not null default now(),
  primary key (user_id, module)
);

-- Actualización automática de updated_at
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger user_module_permissions_set_updated_at
before update on public.user_module_permissions
for each row execute function public.set_updated_at();

-- Funciones auxiliares SECURITY DEFINER (evitan recursión en RLS)
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.is_admin = true
  );
$$;

create function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create function public.has_module_access(
  p_module public.app_module,
  p_min public.module_permission
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then true
    when p_min = 'sin_acceso' or not public.is_active_user() then false
    else exists (
      select 1
      from public.user_module_permissions ump
      where ump.user_id = (select auth.uid())
        and ump.module = p_module
        and (
          ump.level = 'editor'
          or (p_min = 'lector' and ump.level = 'lector')
        )
    )
  end;
$$;

-- Permisos de ejecución de funciones
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_active_user() from public, anon;
revoke execute on function public.has_module_access(public.app_module, public.module_permission) from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_active_user() to authenticated, service_role;
grant execute on function public.has_module_access(public.app_module, public.module_permission) to authenticated, service_role;

-- RLS activo desde el inicio
alter table public.profiles enable row level security;
alter table public.user_module_permissions enable row level security;

-- Perfiles: el cliente solo puede leer su propia fila (o todas si es admin).
-- Las escrituras las hace el servidor con service_role tras validar is_admin().
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

create policy "profiles_select_own_or_admin"
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or (select public.is_admin())
);

-- Permisos por módulo: lectura propia o admin; escritura solo admin.
revoke all on table public.user_module_permissions from anon, authenticated;
grant select on table public.user_module_permissions to authenticated;
grant all on table public.user_module_permissions to service_role;

create policy "user_module_permissions_select_own_or_admin"
on public.user_module_permissions
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_admin())
);

create policy "user_module_permissions_insert_admin"
on public.user_module_permissions
for insert
to authenticated
with check (
  (select public.is_admin())
  and level is not null
);

create policy "user_module_permissions_update_admin"
on public.user_module_permissions
for update
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "user_module_permissions_delete_admin"
on public.user_module_permissions
for delete
to authenticated
using ((select public.is_admin()));

commit;
