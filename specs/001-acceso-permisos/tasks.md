# Tareas — Spec 001: Acceso, usuarios y permisos
Basado en: `specs/001-acceso-permisos/spec.md` (aprobada) y `specs/001-acceso-permisos/plan.md`.
Regla: implementar **una tarea a la vez**, verificarla y actualizar `MEMORY.md` al cerrar.

- [x] **T1 · Inicializar proyecto Next.js, tokens visuales y configuración PWA base**
  - **Cubre:** requisitos no funcionales (mobile-first, idioma español, instalabilidad PWA).
  - **Descripción:** Configurar Next.js (App Router) + TypeScript + Tailwind CSS v4 + shadcn/ui, `src/styles/tokens.css` (tokens en 3 capas) y manifiesto PWA con iconos básicos (incluido `180×180` opaco para iOS) sin cachear llamadas de API.
  - **Hecho cuando:** `npx tsc --noEmit` y `npm run build` pasan sin errores, y la app se abre correctamente en vista móvil (`390×844`) sin desbordes horizontales.

- [x] **T2 · Migración SQL de perfiles, permisos y políticas RLS en Supabase**
  - **Cubre:** RF-6, RF-7, RF-12.
  - **Descripción:** Crear `supabase/migrations/0001_acceso_permisos.sql` con los enums (`app_module`, `module_permission`), tablas `profiles` y `user_module_permissions`, funciones auxiliares `SECURITY DEFINER` (`is_admin()`, `is_active_user()`, `has_module_access()`) y políticas RLS en todas las tablas.
  - **Hecho cuando:** la migración se aplica sin errores en Supabase, RLS aparece activo en ambas tablas y una consulta desde un usuario no-admin no puede leer ni modificar permisos ajenos.

- [x] **T3 · Clientes de Supabase y validadores Zod con pruebas unitarias**
  - **Cubre:** RF-2, RF-5, RF-8, RF-10, RF-15.
  - **Descripción:** Crear `src/lib/supabase/client.ts`, `server.ts` y `admin.ts` (solo servidor, usando `service_role` desde `.env.local`), más `src/lib/validators/auth.ts` (correo/alias válido, contraseña ≥ 8 caracteres, confirmación coincidente y distinta a la temporal) y sus pruebas unitarias.
  - **Hecho cuando:** `node --test` (o el runner configurado) pasa en verde para todos los casos válidos e inválidos de los validadores, y ninguna variable `service_role` lleva prefijo `NEXT_PUBLIC_`.

- [x] **T4 · Middleware de protección de rutas y cambio obligatorio de clave**
  - **Cubre:** RF-1, RF-7, RF-9, RF-15, RF-16.
  - **Descripción:** Implementar `src/middleware.ts` para refrescar la sesión SSR, bloquear usuarios sin sesión o desactivados (`is_active = false`), forzar `/cambiar-clave` si `must_change_password = true`, y bloquear `/admin/*` a no-administradores. Incluir helper `handlePermissionDenied` para redirigir a `/hoy` con aviso ante errores `403`.
  - **Hecho cuando:** un usuario sin sesión es redirigido a `/acceso`, uno con `must_change_password = true` no puede entrar a `/hoy`, y un no-admin es redirigido fuera de `/admin/usuarios`.

- [ ] **T5 · Pantalla de Acceso y cierre de sesión**
  - **Cubre:** RF-1, RF-2, RF-3, RF-4.
  - **Descripción:** Construir `src/app/(auth)/acceso/page.tsx` y acciones `auth/login` y `auth/logout` con mensajes de error genéricos en español, sesión recordada, aviso para contactar al administrador si se olvida la clave y controles táctiles ≥ 44 px.
  - **Hecho cuando:** un usuario activo inicia sesión y entra a `/hoy` (o `/cambiar-clave`), credenciales inválidas muestran un mensaje genérico sin revelar si el correo existe, y cerrar sesión invalida el acceso local.

- [ ] **T6 · Pantalla de cambio obligatorio de contraseña temporal**
  - **Cubre:** RF-15.
  - **Descripción:** Construir `src/app/cambiar-clave/page.tsx` y la acción `auth/change-password` para exigir una nueva contraseña personal (≥ 8 caracteres, confirmada y distinta a la temporal) y actualizar `must_change_password = false`.
  - **Hecho cuando:** un usuario recién creado completa el cambio, deja de ser redirigido a `/cambiar-clave` y puede entrar a `/hoy`; si ingresa la misma clave temporal o menos de 8 caracteres, el sistema lo rechaza con mensaje claro.

- [ ] **T7 · Shell móvil y pantalla Hoy filtrada por permisos**
  - **Cubre:** RF-11, RF-16.
  - **Descripción:** Crear `src/app/(app)/layout.tsx` (barra de navegación inferior adaptada a permisos) y `src/app/(app)/hoy/page.tsx` mostrando únicamente los módulos con nivel `Lector` o `Editor`, además del estado vacío amable cuando no hay módulos asignados.
  - **Hecho cuando:** un usuario con `Sin acceso` en los tres módulos ve el estado vacío amable; uno con `Lector` en Horario ve únicamente ese módulo y el acceso a `/admin/usuarios` solo aparece para el administrador.

- [ ] **T8 · Acciones de servidor de administración (crear, permisos, clave, estado)**
  - **Cubre:** RF-5, RF-6, RF-7, RF-8, RF-9, RF-14.
  - **Descripción:** Implementar `admin/create-user`, `admin/update-permission`, `admin/reset-password` y `admin/set-user-active` validando `is_admin()` en el servidor antes de usar `service_role`. Impedir que el admin se desactive a sí mismo o modifique su fila fija, rechazar correos duplicados y revocar sesiones al desactivar.
  - **Hecho cuando:** un usuario no-admin que invoca cualquiera de estas acciones recibe rechazo en el servidor, crear un duplicado devuelve error claro y el admin no puede desactivarse a sí mismo.

- [ ] **T9 · Pantalla de Usuarios y permisos (solo Administrador)**
  - **Cubre:** RF-5, RF-6, RF-7, RF-8, RF-9, RF-14.
  - **Descripción:** Construir `src/app/(app)/admin/usuarios/page.tsx` con formulario para crear cuenta con clave temporal, matriz usuario × módulo (mostrando al administrador como `Admin (fijo)`), modal de restablecimiento de clave y botones de desactivar/reactivar con estados de carga, error y éxito.
  - **Hecho cuando:** en vista móvil el admin puede crear un familiar, cambiar sus permisos por módulo, restablecer su clave temporal, desactivarlo y reactivarlo sin errores ni desbordes visuales.

- [ ] **T10 · Pantalla de Ajustes y verificación integral E2E**
  - **Cubre:** RF-4, RF-10, RF-13 (y verificación de RF-1 a RF-16).
  - **Descripción:** Construir `src/app/(app)/ajustes/page.tsx` con cambio de propia contraseña, botón de cierre de sesión y guía breve de instalación PWA en Android y iPhone. Ejecutar verificación completa del flujo en móvil (`390×844`) y actualizar `MEMORY.md`.
  - **Hecho cuando:** todos los pasos del criterio de finalización de `spec.md` (login admin → crear usuario → cambio obligatorio → `Sin acceso`/`Lector` bloqueados por servidor → desactivar → reactivar → Ajustes) están probados y registrados en verde.