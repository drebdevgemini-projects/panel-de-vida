# MEMORY.md — Panel de vida familiar

Memoria del proyecto entre sesiones. Máximo ~50 líneas: resume o elimina lo que ya no aporte. No guardar claves, tokens ni datos personales.

## Estado actual
- Fase 1 en ejecución: **T1–T4 completados**; T5–T10 pendientes en `specs/001-acceso-permisos/tasks.md`.
- Stack instalado: Next.js 16.5.3 (App Router, Turbopack, Cache Components) + React 19.3 + TypeScript + Tailwind v4 + shadcn/ui (`base-nova`) + `@supabase/supabase-js` + `@supabase/ssr` + Zod 4.6.7 + Supabase CLI global (`supabase.cmd`).
- Supabase remoto: proyecto `panel-de-vida` (ref `wblgdcmobiyovfuptjer`) vinculado; migraciones `0001_acceso_permisos.sql` y `0002_permisos_escritura_admin.sql` aplicadas. RLS verificado en remoto con 12 aserciones (usuario no-admin no lee ni modifica datos ajenos; admin sí).
- `.env.local` ya existe (creado por el usuario) con `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY`; valores nunca se imprimen y el entorno bloquea escribir `.env*`.
- `docs/architecture.md` sigue pendiente. `specs/002-horario-mapa-calor/`, `003-estudio-biblico/` y `004-finanzas/` siguen vacías.

## Decisiones (y por qué)
- **Orden de fases:** 1. Acceso y Horario semanal (con mapa de calor) → 2. Estudio bíblico → 3. Finanzas → 4. Notificaciones y offline. Se valida primero lo más liviano.
- **Gestión de usuarios:** el admin crea cuentas manualmente y restablece claves; sin invitaciones ni recuperación por correo.
- **Diseño:** tokens en 3 capas en `src/styles/tokens.css` (`@theme inline`), sin hex sueltos en componentes; Source Serif 4 e Inter con `next/font/google`; solo tema claro en fase 1.
- **PWA:** `src/app/manifest.ts`, iconos de casa generados en `public/icons/` (192, 512, maskable 512, apple 180 opaco); SW propio `public/sw.js` sin dependencias, solo cachea `/_next/static/` e `/icons/`, nunca API/POST/Supabase; se registra solo en producción.
- **Next 16:** el middleware se llama `src/proxy.ts` (no `src/middleware.ts`) y usa `updateSession` con `auth.getClaims()`. Helpers Supabase en `src/lib/supabase/` (`client.ts`, `server.ts`, `middleware.ts`, `admin.ts`). `createAdminClient()` usa `SUPABASE_SECRET_KEY`, sin persistencia de sesión y con guard contra uso en navegador; solo tras validar `is_admin()`.
- **Validadores (`src/lib/validators/auth.ts`):** Zod 4 con `z.email({ pattern: z.regexes.html5Email })` para aceptar alias `@familia.local`; contraseña 8–72 caracteres (límite bcrypt); `changePasswordSchema` exige la contraseña temporal actual y que la nueva sea distinta y coincida con la confirmación; también `loginSchema`, `createUserSchema` y `resetPasswordSchema`.
- **Middleware T4:** `src/proxy.ts` refresca sesión (`updateSession` devuelve `{ supabase, userId, getResponse }`; `getResponse()` incluye cookies borradas al hacer `signOut({ scope: "local" })`), consulta `profiles` y decide con `decideRoute` puro en `src/lib/auth/route-guard.ts`: sin sesión en ruta protegida → `/acceso`; perfil ausente → cierra sesión; inactivo → `/acceso?estado=desactivado`; `must_change_password` → `/cambiar-clave`; no-admin en `/admin/*` → `/hoy?aviso=sin-permiso`; con sesión en `/acceso` o `/cambiar-clave` sin pendiente → `/hoy`. Helper `handlePermissionDenied` en `src/lib/auth/permission-denied.ts` (403/42501/PGRST301 → replace a `/hoy?aviso=sin-permiso` + refresh).
- **Base UI + shadcn:** `components.json` usa estilo `base-nova`; `Button` ajustado a píldora y alto mínimo 44 px.
- **RLS:** `profiles` solo SELECT propio o admin; escrituras solo por servidor con `service_role` tras validar `is_admin()`. `user_module_permissions` SELECT propio o admin y escritura solo admin vía RLS (privilegios en `0002`). Funciones `SECURITY DEFINER` con `search_path = ''`; `has_module_access` devuelve `false` para `sin_acceso`, usuarios inactivos y niveles insuficientes.
- **Git:** se agregó `safe.directory` global para `D:/cliente/Documents/Proyectos/Estrada`. Repo `main` con commits locales por tarea (T1–T3 y T4); no hacer `git push` sin aprobación. `configuraci_n_de_supabase.md` queda sin versionar (revisar si contiene secretos).
- **Excepción en Horario:** el responsable puede marcar hecha su actividad aunque sea `Lector`. **Cierre de mes:** manual, solo admin; sobrantes por categoría → `Ahorro` y excesos al mes siguiente; no se reabre.
- **Localización:** `America/Bogota`, semanas lunes–domingo, montos `COP` sin decimales.

## Aprendizajes y errores a evitar
- `create-next-app` falla si la carpeta se llama `Estrada` (mayúsculas); se generó en temp y se movió. `Move-Item` a un `src/` existente anida `src/src/`: cuidar al mover.
- `LayoutProps<"/">` depende de tipos generados por Next; en layouts usar `ReactNode` para que `tsc --noEmit` pase sin build previo.
- PowerShell bloquea `.ps1` de npm y de la CLI de Supabase; usar `npm.cmd`, `npx.cmd` y `supabase.cmd`.
- `supabase.cmd db query --remote` solo devuelve el último result set del script: acumular aserciones en una tabla temporal y hacer un SELECT final. Un error de permisos aborta toda la transacción (sirve para rollback de pruebas).
- Pruebas unitarias: `npm.cmd test` ejecuta `node --test "src/**/*.test.ts"` (Node 26 corre TS nativo). Los imports de tests usan extensión `.ts`, por lo que `tsconfig.json` tiene `allowImportingTsExtensions: true`. Usar `--disable-warning=MODULE_TYPELESS_PACKAGE_JSON` para silenciar el aviso de ESM.
- Nunca validar permisos solo ocultando botones; RLS y validación de admin en servidor. No pegar claves en el chat; el PAT de Supabase usado para configurar quedó expuesto y conviene revocarlo.

## Próximos pasos
- T5: pantalla `src/app/(auth)/acceso/page.tsx` y acciones `auth/login` y `auth/logout` (mensajes genéricos, sesión recordada, aviso de contactar al admin, controles ≥ 44 px).
- T6: `/cambiar-clave` con `changePasswordSchema` (pedir clave temporal actual, nueva y confirmación).
- Pruebas con Supabase Auth real: crear usuarios temporales con `auth.admin.createUser`, probar y borrarlos; verificar que no queden residuos. `node --env-file=.env.local` sirve para scripts de verificación sin imprimir valores.
