-- Permite que las políticas RLS de escritura para administradores
-- sobre user_module_permissions sean efectivas para el rol authenticated.
-- La escritura sigue restringida por RLS a public.is_admin().

grant insert, update, delete on table public.user_module_permissions to authenticated;
