# Plan Técnico — Spec 001: Acceso, usuarios y permisos
Estado: borrador · Basado en: `specs/001-acceso-permisos/spec.md` (aprobada)

## 1. Arquitectura general
- **Frontend / Fullstack:** Next.js (App Router) + React + TypeScript + Tailwind CSS v4 + shadcn/ui.
- **Autenticación y datos:** Supabase (Auth + Postgres con **RLS activo desde el inicio**).
- **Conexión del agente a Supabase:** usar **Personal Access Token (PAT)** en `.env.local` atado únicamente a este proyecto (en lugar de MCP, para evitar conectarse al proyecto equivocado).
- **Seguridad en servidor:** toda validación de rol `admin`, permisos por módulo y operaciones sobre cuentas se ejecuta en **Server Actions / Route Handlers** y políticas **RLS** de Postgres. Nunca se confía en redirecciones o botones ocultos del cliente[cite: 12].
- **PWA base:** manifiesto web, iconos reales (incluido `180×180` opaco para iOS) y guía de instalación en Ajustes[cite: 3]. El Service Worker nunca cachea peticiones de API, `POST` ni llamadas a Supabase[cite: 3].

## 2. Esquema de base de datos (Supabase / Postgres)

### Enumeraciones (`enums`)
- `app_module`: `'horario' | 'estudio' | 'finanzas'`
- `module_permission`: `'sin_acceso' | 'lector' | 'editor'`

### Tablas
1. **`public.profiles`** (1:1 con `auth.users`)
   - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `email text NOT NULL UNIQUE`
   - `display_name text NOT NULL`
   - `is_admin boolean NOT NULL DEFAULT false`
   - `is_active boolean NOT NULL DEFAULT true`
   - `must_change_password boolean NOT NULL DEFAULT true`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`

2. **`public.user_module_permissions`**
   - `user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
   - `module app_module NOT NULL`
   - `level module_permission NOT NULL DEFAULT 'sin_acceso'`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
   - `PRIMARY KEY (user_id, module)`

*(Nota: la cuenta del administrador se marca con `is_admin = true` y en la UI de la matriz aparece como fila fija `Admin (fijo)`.)*

### Funciones auxiliares SQL (`SECURITY DEFINER`)
Para evitar recursión en RLS y reutilizar lógica en futuras fases:
- `public.is_admin() returns boolean`: verifica que `auth.uid()` tenga `is_active = true` y `is_admin = true` en `public.profiles`.
- `public.is_active_user() returns boolean`: verifica que `auth.uid()` tenga `is_active = true` en `public.profiles`.
- `public.has_module_access(p_module app_module, p_min module_permission) returns boolean`: devuelve `true` si el usuario es `is_admin()` o si está activo y tiene nivel suficiente (`lector` permite `lector`; `editor` permite `lector` y `editor`).

## 3. Políticas RLS (Row Level Security)
Se habilita `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` en todas las tablas desde la migración inicial.

- **`public.profiles`**
  - `SELECT`: el propio usuario puede leer su fila (`id = auth.uid()`); el admin (`public.is_admin()`) puede leer todas.
  - `INSERT` / `UPDATE` / `DELETE`: bloqueados directamente para clientes (`anon` y `authenticated`). Solo el admin opera mediante **Server Actions / Route Handlers** que validan `is_admin()` primero y luego usan el cliente de servidor con `service_role`.
- **`public.user_module_permissions`**
  - `SELECT`: el propio usuario puede leer sus permisos (`user_id = auth.uid()`); el admin puede leer todos.
  - `INSERT` / `UPDATE` / `DELETE`: solo `public.is_admin()`.

*(Nota de seguridad: la clave `service_role` vive exclusivamente en variables de entorno del servidor y jamás lleva prefijo `NEXT_PUBLIC_`.)*

## 4. Rutas de Next.js (App Router) y flujo de acceso

### Páginas
| Ruta | Acceso | Propósito |
| --- | --- | --- |
| `/acceso` | Pública (redirige a `/hoy` si ya hay sesión válida) | Inicio de sesión (`RF-1`, `RF-2`) y aviso de contactar al admin (`RF-3`) |
| `/cambiar-clave` | Autenticada (`must_change_password = true`) | Cambio obligatorio de contraseña temporal (`RF-15`) |
| `/hoy` | Autenticada, activa y sin cambio pendiente | Resumen diario filtrado por módulos permitidos (`RF-11`), estado vacío amable si no tiene módulos |
| `/admin/usuarios` | Solo `is_admin = true` | Crear usuario (`RF-5`), matriz usuario × módulo con fila `Admin (fijo)` (`RF-6`), restablecer clave (`RF-8`), desactivar (`RF-9`) y reactivar (`RF-14`) |
| `/ajustes` | Autenticada, activa y sin cambio pendiente | Cambio de clave propia (`RF-10`), cerrar sesión (`RF-4`) y guía de instalación PWA en Android y iPhone (`RF-13`) |

### Middleware (`src/middleware.ts`)
En cada navegación protegida:
1. Refresca la sesión de Supabase SSR.
2. Si no hay sesión → redirige a `/acceso`.
3. Si `profiles.is_active === false` → cierra sesión y redirige a `/acceso?estado=desactivado`.
4. Si `profiles.must_change_password === true` y la ruta no es `/cambiar-clave` → redirige a `/cambiar-clave` (`RF-15`).
5. Si intenta entrar a `/admin/*` sin `is_admin === true` → redirige a `/hoy?aviso=sin-permiso` (`RF-7`).

### Acciones de servidor / Route Handlers (`src/app/actions/` o `src/app/api/`)
Todas validan primero la sesión del llamante y el esquema de entrada con **Zod**:
- `auth/login`: inicia sesión con correo/alias y contraseña; devuelve error genérico en español si falla (`RF-2`).
- `auth/logout`: cierra sesión local y redirige a `/acceso` (`RF-4`).
- `auth/change-password`: valida mínimo 8 caracteres, confirmación coincidente y distinta a la temporal; actualiza contraseña vía Supabase Auth y cambia `must_change_password = false` (`RF-10`, `RF-15`).
- `admin/create-user` (solo admin): crea usuario en `auth.users` con `email_confirm: true` y clave temporal, inserta en `profiles` con `must_change_password = true`, y crea sus 3 filas en `user_module_permissions` en `'sin_acceso'` (`RF-5`). Rechaza duplicados con mensaje claro.
- `admin/update-permission` (solo admin): actualiza `user_module_permissions` para un usuario no-admin (`RF-6`).
- `admin/reset-password` (solo admin): asigna nueva clave temporal vía Admin API y marca `must_change_password = true` (`RF-8`).
- `admin/set-user-active` (solo admin): impide que el admin se desactive a sí mismo. Al desactivar (`RF-9`), marca `is_active = false`, revoca sesiones activas y banea temporalmente en Auth para bloquear nuevos inicios de sesión. Al reactivar (`RF-14`), revierte el bloqueo y marca `is_active = true`.

## 5. Manejo de pérdida de permiso en sesión abierta (`RF-16`)
- Crear un helper de cliente/servidor (`handlePermissionDenied`) que, ante un error `403` / `PGRST301` o código de acceso denegado de Supabase, dispare `router.refresh()` para recargar el estado de permisos del usuario y redirija a `/hoy` con un mensaje breve (*"Tus permisos fueron actualizados."*).

## 6. Diseño visual móvil y tokens
- Diseño *mobile-first* con barra de navegación inferior al alcance del pulgar y controles táctiles de al menos **44 px** de alto[cite: 3].
- Sistema de tokens en 3 capas (primitivos → semánticos → componente) usando Tailwind v4 con `@theme`, sin colores hex sueltos en los componentes[cite: 11].
- Estados explícitos de carga, vacío, error y éxito en español en todas las pantallas.

## 7. Estructura de archivos inicial para esta spec
```text
src/
├── app/
│   ├── (auth)/acceso/page.tsx
│   ├── cambiar-clave/page.tsx
│   ├── (app)/
│   │   ├── layout.tsx          # Shell móvil + navegación inferior según permisos
│   │   ├── hoy/page.tsx
│   │   ├── ajustes/page.tsx
│   │   └── admin/usuarios/page.tsx
│   └── api/                    # (o src/actions/ para Server Actions)
├── lib/
│   ├── supabase/
│   │   ├── client.ts           # Cliente navegador (anon key)
│   │   ├── server.ts           # Cliente SSR con cookies
│   │   └── admin.ts            # Cliente service_role (solo servidor)
│   └── validators/auth.ts      # Esquemas Zod (correo/alias, clave >= 8)
├── middleware.ts
└── styles/tokens.css           # Tokens en 3 capas (@theme Tailwind v4)
supabase/
└── migrations/0001_acceso_permisos.sql