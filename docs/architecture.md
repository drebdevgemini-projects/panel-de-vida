# Arquitectura — Panel de vida familiar

Estado verificado contra el repositorio el 25 de diciembre de 2026. Describe lo implementado y verificado en Acceso y permisos (`001`), Horario semanal y mapa de calor (`002`), Estudio bíblico (`003`) y Finanzas del hogar en COP (`004`). `estructura.txt` es el árbol objetivo inicial, no el estado actual; `MEMORY.md` es el resumen entre sesiones.

## 1. Visión general

PWA mobile-first para un solo hogar (~5 personas) con tres módulos:

| Módulo | Spec | Estado |
| --- | --- | --- |
| Acceso, usuarios y permisos | `specs/001-acceso-permisos/` | Fase 1 cerrada (T1–T10, migraciones `0001`–`0002`) |
| Estudio bíblico | `specs/003-estudio-biblico/` | Fase 2 cerrada (T1–T7, migraciones `0003`–`0005`) |
| Horario semanal y mapa de calor | `specs/002-horario-mapa-calor/` | Cerrada y verificada (T1–T9, migraciones `0006`–`0007`) |
| Finanzas (COP) | `specs/004-finanzas/` | Fase 3 cerrada y verificada (T1–T11, migraciones `0008`–`0009`) |

- Frontend y backend en un solo proyecto **Next.js 16.5.3 (App Router)** con React 19.3.1, TypeScript, Tailwind CSS v4, shadcn/ui y Zod 4.6.7.
- Persistencia y autenticación en **Supabase** (Postgres con RLS + Supabase Auth).
- Despliegue previsto en Vercel. No hay servicios de analítica ni integraciones de terceros.
- Sin dependencias nuevas: se reutilizan Next, React, Zod, Lucide y los componentes existentes.

## 2. Estructura del repositorio

```text
docs/                       PRD, constitución, design system y prototipos
specs/001…004/              spec.md, plan.md, tasks.md por fase
public/
├── sw.js                   Service Worker propio (sin dependencias)
└── icons/                  Iconos PWA
src/
├── app/
│   ├── layout.tsx          Fuentes Inter + Source Serif 4, manifest, SW
│   ├── manifest.ts         Manifiesto PWA
│   ├── globals.css         Tailwind v4 + tokens
│   ├── proxy.ts            Middleware de Next 16 (sesión + route guard)
│   ├── page.tsx            Portada pública
│   ├── (auth)/acceso/      Inicio de sesión
│   ├── cambiar-clave/      Primer ingreso (clave temporal)
│   ├── (app)/              Shell autenticado con BottomNav
│   │   ├── layout.tsx
│   │   ├── hoy/            Inicio, Saldo disponible, Actividades de hoy y tarjetas de módulos
│   │   ├── horario/        Semana, pendientes, mapa semestral, detalle y formularios
│   │   ├── estudio/        Programa, biblioteca e historial
│   │   ├── finanzas/       Resumen, presupuesto, categorías, movimientos, cuentas, deudas, cierre y reportes
│   │   ├── admin/usuarios/ Gestión de usuarios (solo Admin)
│   │   └── ajustes/        Perfil, clave, instalación PWA, cerrar sesión
│   └── actions/            Server Actions: auth, admin, schedule, study y finance
├── components/
│   ├── app/                BottomNav, LogoutForm, ErrorState
│   ├── auth/               Formularios de acceso y clave
│   ├── admin/              Usuarios y permisos
│   ├── schedule/           UI de Horario semanal y mapa de calor
│   ├── study/              UI de Estudio bíblico
│   ├── finance/            UI de Finanzas del hogar y proveedor/estado offline
│   ├── pwa/                Registro del Service Worker
│   └── ui/                 Button, PasswordField
├── lib/
│   ├── app/                Contexto del panel y fecha local
│   ├── auth/               Reglas puras de rutas, permisos y errores
│   ├── admin/              Guarda, reglas y errores de administración
│   ├── schedule/           Dominio, vistas, datos y guardas de Horario
│   ├── study/              Dominio, datos y guardas de Estudio
│   ├── finance/            Dominio puro, datos, guardas y cola offline IndexedDB de Finanzas
│   ├── supabase/           Clientes server/browser/admin/middleware
│   ├── validators/         Esquemas Zod de autenticación
│   └── utils.ts
└── styles/tokens.css       Tokens en 3 capas (primitivos → semánticos → componente)
supabase/migrations/        Migraciones 0001–0009
```

## 3. Flujo de una petición

1. **`src/proxy.ts`** ejecuta `updateSession()` (`src/lib/supabase/middleware.ts`): refresca la sesión con `@supabase/ssr`, obtiene `userId` con `getClaims()` y lee el perfil (`is_active`, `is_admin`, `must_change_password`).
2. **`decideRoute()`** (`src/lib/auth/route-guard.ts`, función pura con pruebas) decide:
   - sin sesión y ruta protegida (`/hoy`, `/ajustes`, `/cambiar-clave`, `/admin`, `/estudio`, `/horario`, `/finanzas`) → `/acceso`;
   - sesión sin perfil o perfil inactivo → cierre de sesión local y `/acceso`;
   - `must_change_password` → `/cambiar-clave`;
   - `/admin/*` sin rol admin → `/hoy?aviso=sin-permiso`.
3. **Layout raíz** (`src/app/layout.tsx`) carga `Inter` y `Source_Serif_4` con `next/font/google`, fija `lang="es"` y registra el Service Worker solo en producción (`src/components/pwa/service-worker-register.tsx`).
4. **Shell autenticado** (`src/app/(app)/layout.tsx`) envuelve el contenido en `<Suspense>`, obtiene `getPanelContext()` y pinta cabecera, avatar y `BottomNav` fijo. Solo los módulos visibles tienen enlace; los no implementados aparecen deshabilitados.
5. **`getPanelContext()`** (`src/lib/app/panel-context.ts`, memoizado con `cache()`):
   - llama `await io()` antes de leer datos dependientes del tiempo (compatible con `cacheComponents`);
   - valida sesión y perfil, redirige a `/acceso` o `/cambiar-clave`;
   - filtra los módulos visibles con `getVisibleModules()` (`src/lib/auth/module-access.ts`): el Admin ve los tres; el resto solo niveles `lector`/`editor`.
6. **Next 16 con `cacheComponents: true`** (`next.config.ts`): todo dato dinámico (cookies, `searchParams`, `new Date()`, perfil) vive bajo `<Suspense>`; antes de `new Date()` se usa `await io()` cuando aplica. Los Server Components leen con `createClient()` de `src/lib/supabase/server.ts`.

## 4. Clientes de Supabase y secretos

| Archivo | Cliente | Uso |
| --- | --- | --- |
| `src/lib/supabase/server.ts` | `createServerClient` con cookies | Server Components y Server Actions; respeta RLS y la sesión del usuario. Opción `rememberSession` controla si la cookie expira al cerrar el navegador. |
| `src/lib/supabase/client.ts` | `createBrowserClient` | Cliente de navegador (publishable key). |
| `src/lib/supabase/middleware.ts` | `createServerClient` para el proxy | Refresco de sesión; conserva la temporalidad de la cookie (`src/lib/auth/session-cookie.ts`). |
| `src/lib/supabase/admin.ts` | `createClient` con `service_role` | Solo en servidor y solo después de validar la operación; omite RLS. |

Variables de entorno (los valores viven en `.env.local`, no versionado, y nunca se imprimen):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (solo servidor; usada por `createAdminClient()`)

El Service Worker nunca llama a Supabase ni a `/api`.

## 5. Base de datos y seguridad

Proyecto remoto `panel-de-vida` (`wblgdcmobiyovfuptjer`), migraciones aplicadas del `0001` al `0009`:

| Migración | Contenido |
| --- | --- |
| `0001_acceso_permisos.sql` | Enums `app_module` (`horario`, `estudio`, `finanzas`) y `module_permission` (`sin_acceso`, `lector`, `editor`); tablas `profiles` y `user_module_permissions`; `set_updated_at`; funciones `security definer` `is_admin()`, `is_active_user()` y `has_module_access(module, min)`; RLS y privilegios base. |
| `0002_permisos_escritura_admin.sql` | Grant de `insert/update/delete` en `user_module_permissions` a `authenticated`; RLS limita la escritura a `is_admin()`. |
| `0003_estudio_biblico.sql` | Enums de categorías y secciones; tablas `study_topics`, `study_month_plans`, `study_plan_weeks`, `study_sessions`, `study_session_sections`; checks, triggers, RLS de lectura para `Lector` y de escritura de temas para `Editor`/Admin. |
| `0004_estudio_biblico_rpc.sql` | RPCs `security definer` solo para `service_role`: `study_replace_month_plan`, `study_update_plan_week`, `study_save_session`, `study_complete_session`; trigger `guard_study_topic_update` (tema archivado inmutable y categoría bloqueada si hay sesión). |
| `0005_estudio_enlaces_oficiales.sql` | Función `study_links_are_official` y checks en `study_topics.links` y `study_session_sections.links`: solo URLs `http(s)` de `jw.org`/subdominios, máx. 8. |
| `0006_horario_semanal.sql` | Enum `schedule_activity_kind` (`fija`, `variable`); tablas `schedule_activities`, `schedule_activity_patterns`, `schedule_activity_assignees` y `schedule_occurrences`; checks, triggers y RLS de solo lectura para `Lector`+. |
| `0007_horario_rpc.sql` | 9 RPCs `security definer` invocadas con cliente de sesión (`schedule_list_assignable_profiles`, `schedule_ensure_occurrences`, `schedule_create_activity`, `schedule_update_activity`, `schedule_archive_activity`, `schedule_set_occurrence_completed`, `schedule_set_occurrence_skipped`, `schedule_move_occurrence`, `schedule_assign_variable`) y trigger `schedule_guard_occurrence_update`. |
| `0008_finanzas.sql` | Enums `finance_month_status`, `finance_account_kind` y `finance_movement_kind`; tablas `finance_categories` (con reservadas `Imprevistos` y `Ahorro`), `finance_months`, `finance_month_closures`, `finance_month_closure_lines`, `finance_month_budgets`, `finance_accounts`, `finance_debts`, `finance_movements` y `finance_operation_log`; triggers de inmutabilidad, RLS de solo lectura (`Lector`+) y DML directo revocado. |
| `0009_finanzas_rpc.sql` | 15 RPCs `security definer` con soporte de UUID cliente e idempotencia `(user_id, client_mutation_id)`: `finance_ensure_current_month` (`Lector`+), CRUD de categorías variables, presupuesto y copiar mes anterior, cuentas, deudas, movimientos (crear/editar/anular) y `finance_close_month` (solo `is_admin()`). |
| `0010_pago_deuda_categoria_total.sql` | Ajuste en `finance_movements` y `finance_validate_movement`/`finance_close_month`: el pago de deuda (`capital + interés`) consume una categoría de gasto por el total y solo el capital reduce el saldo de la deuda. |
| `0011_horario_rango_estudio.sql` | Rango libre en el mismo día (`duration_minutes` `1`–`1439`) en `schedule_activities`, `scheduled_end_time` en `study_sessions` y vínculo `schedule_activities.study_session_id` con sincronización automática desde `study_save_session`/`study_complete_session` y triggers de temas/perfiles/permisos. |

Patrones de seguridad:

- **Lecturas del cliente:** RLS activo en todas las tablas; `has_module_access('estudio','lector')` concede `SELECT`; `Sin acceso` no obtiene filas. `profiles` solo permite la fila propia o todo al admin.
- **Escrituras de admin:** `requireAdmin()` (`src/lib/admin/admin-guard.ts`) valida sesión, perfil activo, `is_admin()` y cambio de clave pendiente antes de usar `createAdminClient()` en `src/app/actions/admin/*`. El cliente de `service_role` nunca se importa en componentes cliente.
- **Escrituras de Estudio:** temas por `INSERT`/`UPDATE` con cliente de sesión y grants por columna; plan, sesiones y archivado vía RPC `service_role` tras `requireAdmin()`. `requireStudyAccess()` (`src/lib/study/study-guard.ts`) repite la validación en cada Server Action.
- **Privacidad:** `profiles` no es legible entre usuarios; los nombres de responsables en Estudio se guardan como snapshot.
- **Horario:** tablas con RLS de solo lectura para `Lector`+ y DML directo revocado; escrituras únicamente por RPCs `security definer` concedidas a `authenticated` que validan `auth.uid()`, `has_module_access('horario', …)` y las reglas de estado/ventana en base de datos, respaldadas por `requireScheduleAccess`/`requireSchedulePage`. La excepción del `Lector` responsable se valida dentro de `schedule_set_occurrence_completed`.
- **Finanzas:** tablas con RLS de solo lectura (`has_module_access('finanzas','lector')`) y DML directo revocado; escrituras únicamente por RPCs `security definer` invocadas con cliente de sesión y validadas además con `requireFinanceAccess`/`requireFinancePage`. `finance_operation_log` (sin acceso cliente) garantiza idempotencia por `(user_id, client_mutation_id)`; el cierre de mes exige `is_admin()` y bloquea de forma irreversible toda escritura sobre el mes cerrado.

## 6. Permisos

- Niveles por módulo: `Sin acceso`, `Lector`, `Editor` (etiquetas exactas en UI). El **Administrador** es un rol global (`profiles.is_admin`) que equivale a acceso total y se muestra como `Administrador`; en `has_module_access` un admin activo siempre pasa.
- Usuarios inactivos: `has_module_access` devuelve `false`, el proxy cierra su sesión y no pueden operar.
- La UI refleja los permisos (`getVisibleModules`, botones ocultos), pero la decisión real vive en RLS/RPC y en las guardas de servidor (`requireAdmin`, `requireStudyAccess`, `requireScheduleAccess`/`requireSchedulePage`, `requireFinanceAccess`/`requireFinancePage`).
- Excepciones explícitas: en Horario, un responsable puede marcar como hecha su ocurrencia aunque sea `Lector`; no puede saltar, reprogramar ni editar. En Estudio, solo el Admin arma plan/sesiones y archiva; los Editores gestionan temas. En Finanzas, el cierre de mes es 100 % manual, requiere conexión y solo el Admin puede ejecutarlo.

## 7. Rutas y módulos implementados

| Ruta | Acceso | Contenido |
| --- | --- | --- |
| `/` | Público | Portada estática. |
| `/acceso` | Público | Login; sesión recordada opcional y aviso para pedir clave al admin. |
| `/cambiar-clave` | Sesión con clave temporal | Cambio obligatorio de contraseña en primer ingreso. |
| `/hoy` | Sesión activa | Fecha local larga, tarjeta de `Saldo disponible del mes` (si tiene acceso a Finanzas), sección `Actividades de hoy` (si tiene acceso a Horario), tarjetas de módulos visibles con enlaces a Horario, Estudio y Finanzas, y acceso admin a usuarios. |
| `/admin/usuarios` | Admin (proxy + `requireAdmin`) | Crear cuentas con clave temporal, editar matriz usuario × módulo, desactivar/reactivar y restablecer claves (diálogo con `PasswordField`). |
| `/ajustes` | Sesión activa | Perfil, resumen de módulos, guía de instalación PWA, cambio de clave propia y cierre de sesión con advertencia de cambios offline pendientes y limpieza de cola IndexedDB + las 3 cachés de módulos. |
| `/horario` | `Lector`+ | Vista Semana/Día (`?semana=YYYY-MM-DD&vista=semana\|dia&dia=YYYY-MM-DD&persona=<uuid>`), filtro por persona, leyenda y aviso de cruces. |
| `/horario/pendientes` | `Lector`+ | Resumen de semana anterior, grupos `Sin cumplir` (en ventana de 7 días) y `Sin fecha`, y botón `Pasar` a día destino (`Editor`+). |
| `/horario/mapa` | `Lector`+ | Mapa semestral (`?semestre=YYYY-1\|2&modo=general\|actividad&actividad=<uuid>`), resumen global, vista general y vista por actividad con fórmula exacta. |
| `/horario/nueva`, `/horario/[id]/editar` | `Editor`+ | Alta y edición controlada de actividades fijas/variables con previsualización en vivo de cruces y edición hacia adelante. |
| `/horario/[id]` | `Lector`+ | Detalle de actividad (`?fecha=YYYY-MM-DD`), estado y acciones por rol/ventana, mini tira de 8 semanas y archivado sin borrado físico. |
| `/estudio` | `Lector`+ | Pestañas Programa / Biblioteca / Historial (`?mes=YYYY-MM&tab=programa\|biblioteca\|historial`), plan mensual, temas y sesiones. |
| `/estudio/temas/nuevo`, `/estudio/temas/[id]` | `Editor`+ | Alta y edición de temas y enlaces oficiales. |
| `/estudio/sesion/nueva`, `/estudio/sesion/[id]`, `/estudio/sesion/[id]/editar` | Admin | Armar, consultar y editar sesiones; marcar abordado archiva sesión y tema. |
| `/finanzas` | `Lector`+ | Resumen del mes (`?mes=YYYY-MM`), tarjetas de disponible/ingresos/gastos/patrimonio/ahorro acumulado, presupuesto por categoría con alertas 80 %/100 % y banner de sincronización offline. |
| `/finanzas/categorias`, `/finanzas/presupuesto` | `Lector`+ (edita `Editor`+) | Catálogo variable con `Imprevistos` y `Ahorro` reservadas (archivo bloqueado por uso en mes abierto); presupuesto base en COP, ajuste automático y `Copiar mes anterior`. |
| `/finanzas/movimientos`, `/finanzas/movimientos/nuevo`, `/finanzas/movimientos/[id]/editar` | `Lector`+ lista; `Editor`+ formularios | Lista con búsqueda/filtros y anulación; formularios controlados para `Ingreso`, `Gasto` (incluido ajuste de mes cerrado), `Transferencia` y `Pago de deuda` (capital e interés). |
| `/finanzas/cuentas`, `/finanzas/deudas` | `Lector`+ (edita `Editor`+) | Cuentas y ahorros con tipo inmutable, advertencia de saldo negativo y archivo; deudas con capital pendiente, estado `Saldada` e historial de abonos. |
| `/finanzas/cierre`, `/finanzas/reportes` | `Lector`+ (cierra solo Admin) | Resumen y confirmación manual de cierre solo Admin con conexión (sobrantes → `Ahorro` sin ingreso, excesos → ajuste negativo al mes siguiente, nombres congelados); reportes, historial y exportación `.txt`. |

Los avisos de redirección viajan como `?aviso=solo-admin|solo-editor|sin-permiso` y se muestran en español.

## 8. Reglas de dominio y localización

- Zona horaria `America/Bogota` en todas las fechas y en la regla de 7 días. Semanas de lunes a domingo; una semana pertenece al mes/semestre de su lunes.
- Fechas de calendario como `YYYY-MM-DD` manipuladas en UTC para evitar corrimientos (`src/lib/study/dates.ts`). Horas de Postgres (`HH:MM:SS`) se normalizan a `HH:MM` para `input[type=time]`.
- Montos de Finanzas en pesos colombianos (`COP`) enteros sin decimales (`$ 1.250.000`).
- Terminología fija: `actividad`, `movimiento`, `ahorro`, `sesión`, `tema`.
- Estudio bíblico: 8 categorías fijas; plan mensual con JW Broadcasting en semana 1 o 2 y rotación por categoría menos reciente; sesiones con 3 secciones fijas (`discurso_video`, `preguntas`, `interactivo`), secciones vacías ocultas; temas abordados se archivan, nunca se borran; enlaces solo oficiales de `jw.org` (Zod + checks DB).
- Horario: actividades fijas recurrentes o variables de fecha única/sin fecha; estados derivados sin cron (`futura`, `cumplida`, `saltada`, `pendiente`, `no cumplida`); cumplimiento `cumplidas ÷ (programadas − saltadas)`; edición de serie solo hacia adelante conservando historial; cruces por solapamiento horario con responsable compartido.
- Finanzas: catálogo variable de gasto + reservadas `Imprevistos` y `Ahorro` (no presupuestable ni gastable); transferencia a cuenta `Ahorro` no es gasto; pago de deuda separa capital e interés; al cerrar el mes los sobrantes pasan a `Ahorro` acumulado sin contarse como ingreso y los excesos abren el mes siguiente como ajuste negativo de la misma categoría; mes cerrado inmutable (gastos olvidados entran como ajuste en el mes abierto con `source_month`).

## 9. Interfaz y diseño

- Tokens en tres capas en `src/styles/tokens.css` (primitivos → semánticos → componente); los componentes consumen tokens, sin hexadecimales sueltos.
- Tipografía: Source Serif 4 (400) para titulares e Inter para cuerpo/UI; el texto de titulares va dentro de `<span>` para que `tailwind-merge` no pise `text-body-*`.
- Solo tema claro en esta versión; una tarjeta de acento durazno por pantalla como máximo.
- Objetivo móvil `390×844`, sin scroll horizontal de página, controles táctiles de al menos 44 px y estados de carga (skeleton), vacío, error y éxito en español.
- El mapa de calor (fase 2) tendrá scroll horizontal intencional y mostrará primero las semanas recientes.

## 10. PWA y sin conexión

- `src/app/manifest.ts`: nombre, iconos 192/512/maskable, `display: standalone`, `start_url: /`, `lang: es`.
- `public/sw.js` es propio y sin dependencias; se registra solo en producción (`NODE_ENV === "production"`).
- Cachés actuales:
  - `panel-familiar-static-v1`: `/_next/static/`, `/icons/`, `/manifest.webmanifest` (cache-first con respaldo de red).
  - `panel-familiar-today-v1`, `panel-familiar-study-v1`, `panel-familiar-schedule-v1` y `panel-familiar-finance-v1`: GET de `/hoy*`, `/estudio*`, `/horario*` y `/finanzas*` (separando claves de documento HTML y payload Flight RSC por URL+query) con estrategia network-first y respaldo en caché; nunca cachean POST, API ni Supabase.
- **Cola offline de Finanzas:** IndexedDB `panel-familiar-finance-offline` (store `pending_ops`, aislada por `userId`, tope de 200 operaciones) + overlay optimista puro (`src/lib/finance/offline-logic.ts`) + sincronización FIFO single-flight (`src/lib/finance/offline/offline-sync.ts`) con `clientMutationId` y UUID de entidad generados en cliente. Las operaciones rechazadas al reconectar muestran el motivo en español, revierten el overlay y permiten `Descartar`. El cierre de mes nunca se encola y se bloquea sin conexión o con cambios pendientes.
- `LogoutForm` advierte si existen operaciones pendientes/rechazadas de Finanzas antes de salir y, al confirmar, limpia la cola IndexedDB del usuario y elimina las tres cachés de módulos (`CLEAR_MODULE_CACHES`).
- Las escrituras de Horario envueltas con `wrapOfflineSafeAction` muestran error claro en español cuando no hay red sin desmontar la vista cacheada de solo lectura.

## 11. Server Actions y estado de formularios

- Acciones en `src/app/actions/` con `"use server"`, validación Zod y guardas de servidor; devuelven estados tipados en español o redirigen con `redirect()`/`revalidatePath()`.
- Componentes cliente usan `useActionState` con campos controlados (React 19 reinicia los no controlados al terminar la acción), `useFormStatus` y `aria-busy` para estados pendientes.
- Los errores crudos de Supabase/Auth se traducen con mapas en `src/lib/*/*-errors.ts`; nunca se muestran mensajes internos.
- Para acciones que revalidan la ruta actual y hacen desaparecer el formulario, la Server Action redirige ella misma al destino con `aviso`.

## 12. Pruebas y verificación

- **Unitarias:** `npm.cmd test` con runner nativo de Node (`node --test "src/**/*.test.ts"`); los imports usan extensión `.ts` (`allowImportingTsExtensions`). Cubren reglas puras de rutas, permisos, validadores, fechas, errores y dominio de Estudio.
- **Tipos y lint:** `npx.cmd tsc --noEmit` y `npm.cmd run lint`.
- **Build:** `npm.cmd run build` y `npm.cmd run start` (o `node node_modules/next/dist/bin/next start -p 3100`).
- **E2E:** Playwright/Edge (`playwright-core` global) en viewport `390×844` sobre build de producción, con `node --env-file=.env.local`; se acotan selectores a `main:visible`, se esperan respuestas POST + `aria-busy="false"` y se limpian datos temporales de prueba.
- En PowerShell usar `npm.cmd`, `npx.cmd` y `supabase.cmd` (los `.ps1` están bloqueados). No editar archivos con acentos desde PowerShell.
- No se hace `git push` sin aprobación. Al cerrar una tarea o fase se actualiza `MEMORY.md`.

## 13. Pendientes conocidos

- Los tres módulos principales de la v1 (`001` Acceso/permisos, `002` Horario semanal, `003` Estudio bíblico y `004` Finanzas COP con offline y sincronización) están cerrados y verificados.
- Conforme a `docs/constitution.md`, el siguiente paso es desplegar en Vercel y completar el uso real familiar en celulares (incluyendo el primer ciclo mensual cerrado por el Administrador) antes de abrir cualquier especificación de Fase 4 (notificaciones push, tema oscuro o mejoras futuras).
