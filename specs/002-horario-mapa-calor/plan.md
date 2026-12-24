# Plan Técnico — Spec 002: Horario semanal y mapa de calor

Estado: implementado · Basado en: `specs/002-horario-mapa-calor/spec.md` (aprobada y cerrada el 24-dic-2026)
Implementación completada: T1–T9 cerrados y verificados.

## 1. Arquitectura

- Next.js 16.5.3 App Router con `cacheComponents`; rutas nuevas dentro de `src/app/(app)/horario/` bajo el shell autenticado existente (`src/app/(app)/layout.tsx`).
- Supabase Postgres con RLS. Lecturas con el cliente de sesión (`createClient()`); mutaciones con RPCs `security definer` invocadas desde Server Actions usando el cliente de sesión (no `service_role` en el flujo normal), para que la base de datos valide `auth.uid()`, `has_module_access('horario', ...)` y las reglas de ventana/estado. El service worker nunca llama a Supabase.
- Sin dependencias nuevas: React 19, Next 16, Zod 4, Lucide, componentes actuales (`Button`, patrones de formularios/estados de `src/components/study/`, `BottomNav`, `ErrorState`).
- Fechas de calendario como `YYYY-MM-DD` en UTC para aritmética; “hoy” y ventana de 7 días con `America/Bogota` reutilizando el enfoque de `src/lib/study/dates.ts` (`Intl.DateTimeFormat` con `timeZone: "America/Bogota"`). Horas de Postgres (`HH:MM:SS`) se normalizan con `toTimeInputValue` antes de `<input type="time">`.

## 2. Base de datos (`supabase/migrations/0006_horario_semanal.sql` y `0007_horario_rpc.sql`)

### 2.1 Enums y tablas (`0006`)

- `public.schedule_activity_kind`: `'fija' | 'variable'`.
- **`schedule_activities`** (identidad lógica de la actividad; nunca se borra físicamente):
  - `id uuid pk default gen_random_uuid()`
  - `kind public.schedule_activity_kind not null`
  - `title text not null check (char_length(btrim(title)) between 1 and 120)`
  - `time time without time zone` (opcional, hora de inicio)
  - `duration_minutes smallint` con `check (duration_minutes is null or duration_minutes in (15, 20, 30, 60))`
  - `notes text` con `check (notes is null or char_length(notes) <= 2000)`
  - `archived_at timestamptz`
  - `created_by uuid references public.profiles(id) on delete set null`
  - `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
- **`schedule_activity_patterns`** (solo fijas; versiones que preservan el historial):
  - `id uuid pk default gen_random_uuid()`
  - `activity_id uuid not null references public.schedule_activities(id) on delete cascade`
  - `weekday_mask smallint not null check (weekday_mask between 1 and 127)` — bits 0–6 = lunes–domingo (ISO 1–7).
  - `valid_from date not null`, `valid_to date null check (valid_to is null or valid_to >= valid_from)`
  - `created_at`
  - Índice único parcial `unique (activity_id) where valid_to is null` (un solo patrón abierto por actividad). Índice `(activity_id, valid_from, valid_to)`.
- **`schedule_activity_assignees`** (responsables; guarda nombre congelado porque `profiles` no es legible entre usuarios):
  - `activity_id uuid not null references public.schedule_activities(id) on delete cascade`
  - `profile_id uuid not null references public.profiles(id) on delete cascade`
  - `display_name text not null check (char_length(btrim(display_name)) between 1 and 80)`
  - `created_at`; PK `(activity_id, profile_id)`; índice por `profile_id`.
- **`schedule_occurrences`** (una fila por ocurrencia materializada):
  - `id uuid pk default gen_random_uuid()`
  - `activity_id uuid not null references public.schedule_activities(id) on delete cascade`
  - `pattern_id uuid null references public.schedule_activity_patterns(id) on delete cascade` (null en variables)
  - `original_date date not null` (fecha del patrón o fecha inicial de la variable)
  - `scheduled_date date not null` (fecha efectiva; cambia al reprogramar)
  - `completed_at timestamptz`, `completed_by uuid references public.profiles(id) on delete set null`, `completed_by_name text` (snapshot, 1–80 si existe)
  - `skipped_at timestamptz`, `skipped_by uuid references public.profiles(id) on delete set null`, `skipped_by_name text`
  - `created_at`, `updated_at`
  - Checks: no puede estar cumplida y saltada a la vez; pares `*_at`/`*_by`/`*_by_name` coherentes (o ambos nulos).
  - `unique (activity_id, original_date)` (generador idempotente; una ocurrencia por fecha original) y `unique (activity_id, scheduled_date)` (nunca dos ocurrencias de la misma actividad en un día).
  - Índices `(scheduled_date)`, `(activity_id, scheduled_date)`, `(pattern_id)`.
- Triggers `updated_at` con `public.set_updated_at()` en `schedule_activities` y `schedule_occurrences`.
- `schedule_ensure_occurrences` y generación: al crear/editar patrón se crean/eliminan ocurrencias según corresponda; en lectura de un rango (semana/semestre/pendientes) se llama a `public.schedule_ensure_occurrences(p_from, p_to)` para completar ocurrencias faltantes de patrones abiertos/cerrados dentro de su `valid_from..valid_to`, usando `generate_series` por día, bit de `weekday_mask` e `insert ... on conflict do nothing` (tolera fechas ya ocupadas por una ocurrencia reprogramada). Rango máximo permitido 400 días por llamada. No crea ocurrencias fuera del rango válido del patrón ni para actividades archivadas fuera de su vigencia.

### 2.2 RLS y privilegios

- RLS activo en las cuatro tablas.
- `revoke all` a `anon`, `authenticated` y `public`; `grant select` a `authenticated`; `grant all` a `service_role` (solo soporte/pruebas).
- Política `SELECT` única en cada tabla: `using (public.has_module_access('horario', 'lector'))`. `Sin acceso` no lee nada; `Lector` lee todo el horario (incluye nombres congelados de responsables y responsables de completado); no hay políticas de `INSERT`/`UPDATE`/`DELETE` para clientes.
- Todas las escrituras pasan por RPCs `security definer`, `set search_path = ''`, con `auth.uid()` y comprobaciones internas; ejecución revocada de `public`/`anon` y concedida a `authenticated` y `service_role`.

### 2.3 RPCs y reglas transaccionales (`0007`)

Todas calculan `v_hoy := (now() at time zone 'America/Bogota')::date`; `v_actor := auth.uid()`. Cada mutación de editor exige `has_module_access('horario', 'editor')`; el marcado admite la excepción de responsable. Errores con `errcode = 'P0001'` y códigos estables (`schedule_forbidden`, `schedule_occurrence_closed`, `schedule_occurrence_skipped`, `schedule_assignee_invalid`, `schedule_weekday_invalid`, `schedule_duplicate_date`, `schedule_activity_archived`, `schedule_type_locked`, etc.), traducidos en `src/lib/schedule/errors.ts`.

- `public.schedule_list_assignable_profiles()` → `(id uuid, display_name text)` de perfiles activos con acceso `lector`/`editor` a Horario o `is_admin`, para el formulario; no expone correo ni otros datos. Ejecutable por `authenticated` con nivel `editor` (o admin).
- `public.schedule_ensure_occurrences(p_from date, p_to date)` → completa ocurrencias del rango para patrones vigentes; exige nivel `lector`, rango válido y máximo 400 días.
- `public.schedule_create_activity(p_kind, p_title, p_weekday_mask smallint|null, p_scheduled_date date|null, p_time text|null, p_duration_minutes smallint|null, p_notes text|null, p_assignee_ids uuid[])` → `uuid`:
  - Valida título/hora (`HH:MM` opcional)/duración/notas; fija exige máscara 1–127 y `p_scheduled_date` nulo; variable exige máscara nula y fecha opcional ISO válida.
  - Valida 1+ responsables únicos, activos, con acceso a Horario; inserta `schedule_activity_assignees` con `display_name` leído de `profiles` (no confía en nombres del cliente).
  - Inserta actividad. Si es fija: inserta patrón abierto con `valid_from = v_hoy` y genera ocurrencias hasta fin del semestre actual + siguiente (luego `schedule_ensure_occurrences` amplía rangos al navegar). Si es variable con fecha: inserta ocurrencia con `original_date = scheduled_date = fecha`; si es sin fecha no crea ocurrencia.
- `public.schedule_update_activity(p_activity_id, p_kind, ...campos, p_assignee_ids)` → `uuid`:
  - Rechaza actividad archivada. Valida responsables igual que creación.
  - **Fija:** toma `T = v_hoy`; si existe ocurrencia con `original_date = T` y `completed_at` o `skipped_at` no nulo, `effective = T + 1`; si no, `effective = T`. Verifica que no haya ocurrencias marcadas (cumplida/saltada) con `original_date >= effective` que se perderían (no debería haber futuras marcadas; se conservan); cierra el patrón abierto con `valid_to = effective - 1` si su `valid_from < effective`; si el patrón abierto empezó en `effective` o después, lo actualiza en sitio (evita rango invertido al crear y editar el mismo día) actualizando `weekday_mask`; en otro caso inserta patrón nuevo con `valid_from = effective` y `weekday_mask` nuevo. Elimina las ocurrencias no marcadas con `original_date >= effective` del patrón/actividad (nunca toca `original_date < effective` ni marcadas) y regenera para el rango hasta fin del semestre actual + siguiente con `on conflict do nothing`. Actualiza campos comunes y responsables.
  - **Variable:** busca su ocurrencia; si existe y está marcada (cumplida/saltada) o cerrada (`v_hoy > scheduled_date + 7`), rechaza `schedule_activity_locked`. Si no existe (sin fecha), crea ocurrencia si se envió fecha; si existe no marcada, actualiza la fila: si se envía nueva fecha, cambia `scheduled_date` y `original_date` de esa única fila (valida duplicado por `unique`); si se deja sin fecha, elimina la ocurrencia no marcada y deja la actividad pendiente. Actualiza campos comunes y responsables.
  - **Cambio de tipo:** permitido solo si no existe ocurrencia alguna con `completed_at`/`skipped_at` ni con `original_date < v_hoy`; convierte según corresponda (fija→variable: cierra patrones desde `effective`, elimina futuras no marcadas, inserta ocurrencia variable si hay fecha; variable→fija: elimina ocurrencia variable no marcada y crea patrón desde `effective`). Si hay historial/marcas rechaza `schedule_type_locked`.
- `public.schedule_archive_activity(p_activity_id)` → `uuid`: marca `archived_at = now()`; para fija cierra patrón abierto con `valid_to = effective - 1` (misma regla de conservar ocurrencia marcada de hoy) y elimina ocurrencias futuras no marcadas desde `effective`; para variable elimina su ocurrencia no marcada si existe (pendiente/futura) o la conserva si ya marcada/histórica. Historial y marcas se conservan.
- `public.schedule_set_occurrence_completed(p_occurrence_id uuid, p_completed boolean)` → `uuid` (ejecutable por `authenticated`; valida en BD):
  - Carga ocurrencia + actividad; exige actividad no archivada, ocurrencia no saltada y dentro de la ventana `scheduled_date <= v_hoy <= scheduled_date + 7`; rechaza futura/cerrada.
  - Si `p_completed = true`: permite si `has_module_access('horario','editor')` o si `has_module_access('horario','lector')` y existe fila en `schedule_activity_assignees(activity_id, auth.uid())`. Registra `completed_at = now()`, `completed_by = auth.uid()`, `completed_by_name` del perfil. Idempotente si ya estaba cumplida (no reescribe). Cubre RF-36 y la excepción del `Lector`.
  - Si `p_completed = false`: solo `editor`/admin; limpia campos de completado. (Un `Lector` no desmarca.)
  - Si el cambio no es posible responde código de error; la UI traduce.
- `public.schedule_set_occurrence_skipped(p_occurrence_id uuid, p_skipped boolean)` → `uuid` (solo `editor`): exige actividad activa, ocurrencia no cumplida y no cerrada (`v_hoy <= scheduled_date + 7` o futura); marca/desmarca `skipped_at/by/name`. `skip` sobre no cerrada; `unskip` solo si sigue en ventana y no cumplida.
- `public.schedule_move_occurrence(p_occurrence_id uuid, p_new_date date)` → `uuid` (solo `editor`): exige actividad activa, ocurrencia no marcada (ni cumplida ni saltada) y no cerrada, `p_new_date >= v_hoy`; valida `p_new_date` ISO; actualiza solo `scheduled_date` (mantiene `original_date`); el `unique (activity_id, scheduled_date)` impide colisión y se traduce a `schedule_duplicate_date`.
- `public.schedule_assign_variable(p_activity_id uuid, p_date date)` → `uuid` (solo `editor`): para actividad variable activa sin ocurrencia; exige fecha `>= v_hoy`; inserta ocurrencia con `original_date = scheduled_date = p_date`. Si ya tiene ocurrencia no marcada futura se puede usar el mismo camino que update; la acción de Pendientes usa `schedule_move_occurrence` para ocurrencias existentes y `schedule_assign_variable` para “Sin fecha”.
- Trigger `schedule_guard_occurrence_update` o validaciones en funciones: defensa adicional para no modificar `completed_*`/`skipped_*`/`scheduled_date` de ocurrencias cerradas por SQL directo de `service_role`; las RPCs ya lo garantizan. Pruebas SQL verifican que `authenticated` no puede `INSERT/UPDATE/DELETE` directo en tablas.

## 3. Lógica de dominio (`src/lib/schedule/`)

- `catalog.ts`: tipos (`fija`/`variable`), etiquetas en español, días ISO 1–7 (`Lun`…`Dom`), estados (`cumplida`, `no_cumplida`, `saltada`, `pendiente`, `futura`), etiquetas de intensidad del mapa y opciones de duración.
- `dates.ts`: parseo/validación `YYYY-MM-DD`, suma de días, lunes de la semana, fin de semana, número de semana del año (para etiqueta `Sxx`), límites y semanas de semestre (`YYYY-1` = ene–jun, `YYYY-2` = jul–dic; una semana pertenece al semestre/mes de su lunes), `getBogotaTodayIso`, formato de rango `Lun 22 – Dom 28 dic`, fecha larga/corta, `formatTimeLabel`, `toTimeInputValue`, `addDaysIso`. Pruebas propias en `dates.test.ts`.
- `masks.ts`: conversión `weekdays: number[]` ↔ `weekday_mask`; validación de días únicos 1–7.
- `occurrences.ts`: `getOccurrenceStatus(occurrence, todayIso)` según RF-40; ventana de gracia y cierre; `isEditableOccurrence`, `canMarkDone`, `canSkip`, `canMove`; `groupOccurrencesByDay` (orden por hora, sin hora al final), `sortOccurrencesForDay`; `getEffectiveEditDate` (regla de hoy marcado → mañana) y reglas de tipo. Sin dependencias de Next/Supabase para probar con `node --test`.
- `conflicts.ts`: intervalos `[inicio, inicio+duración)` (duración 0 si no hay duración; sin hora no genera cruce), solapamiento por día local y al menos un responsable compartido; devuelve cruces con títulos, hora, día y nombres. `findConflicts(occurrences, assigneesByActivity, {dateFrom,dateTo})`.
- `heatmap.ts`: semanas del semestre (lunes dentro del rango, recientes primero); agrupación por actividad/semana/día; `calculateCompliance(occurrences, todayIso)` → `{cumplidas, programadas, saltadas, denominador, porcentaje|null}` con `programadas = scheduled_date <= today` (incluye pendientes/no cumplidas/saltadas) y `denominador = programadas - saltadas`; porcentaje entero o `null` si denominador 0; `getComplianceBand(porcentaje)`; `getActivityHeatmapCells` (filas por día ISO con ocurrencias en el semestre, columnas semanas recientes primero) y `getGeneralHeatmap`.
- `validators.ts`: Zod para crear/editar actividad (`title` 1–120, kind, weekdays array único 1–7 si fija, scheduledDate ISO opcional si variable, time `HH:MM` opcional, duration en `[15,20,30,60]` o null, notes ≤ 2000, assigneeIds uuid[] mínimo 1 sin duplicados, `activityId` uuid en update), completar/descompletar, saltar, mover ocurrencia (fecha ISO ≥?), asignar variable. Preprocesa `""` → null y normaliza hora a `HH:MM:SS` para RPC; pruebas `validators.test.ts`.
- `types.ts`: filas de tablas, modelos de vista (`WeekOccurrence`, `ActivityDetail`, `PendingItem`, `HeatmapActivityRow`, etc.).
- `errors.ts`: mapa de códigos SQL/errores a mensajes en español (`schedule_duplicate_date` → “Esa actividad ya tiene una ocurrencia en ese día.”, etc.) y `action-errors.ts` con estado de formulario.
- `state.ts`: `useActionState` types (éxito, error, valores controlados) para formularios.
- `data.ts` (server-only): consultas con `createClient()` y `schedule_ensure_occurrences` para los rangos solicitados; `getWeekData({ mondayIso, personId })`, `getOccurrenceForDetail`, `getPendingData`, `getHeatmapData`, `getTodaySchedule`, `getAssignableProfiles`; combina con dominio; nunca expone datos de otros módulos.
- `schedule-guard.ts` y `page-access.ts`: guardas análogas a `study-guard.ts`/`study/page-access.ts` usando módulo `horario`; `requireScheduleAccess(min)` para Server Actions (valida sesión activa, `must_change_password = false`, `has_module_access('horario', min)`), `requireSchedulePage(min)` con `redirect` a `/hoy?aviso=sin-permiso` o `/horario?aviso=solo-editor` según nivel.

## 4. Server Actions (`src/app/actions/schedule/`)

Todas con `"use server"`, validación Zod, guarda `requireScheduleAccess` (la BD vuelve a validar en la RPC), manejo de errores en español, `revalidatePath("/horario")`, `/horario/pendientes`, `/horario/mapa`, `/horario/[id]` y `/hoy`; devuelven/redirigen con `aviso` de éxito cuando aplica y no exponen errores crudos.

- `create-activity.ts`: `createScheduleActivityAction` (editor/admin) → RPC `schedule_create_activity`; éxito redirige a `/horario/[id]?aviso=guardada` (o semana con aviso).
- `update-activity.ts`: `updateScheduleActivityAction` (editor/admin) → `schedule_update_activity`.
- `archive-activity.ts`: `archiveScheduleActivityAction` → `schedule_archive_activity`; redirige a `/horario?aviso=archivada`.
- `set-completed.ts`: `setOccurrenceCompletedAction` → `schedule_set_occurrence_completed`; accesible a `Lector` (la RPC decide si es responsable y si está en ventana). Éxito con `aria-busy`, error de permiso/ventana en español.
- `set-skipped.ts`: `setOccurrenceSkippedAction` (editor/admin) → `schedule_set_occurrence_skipped`.
- `move-occurrence.ts`: `moveOccurrenceAction` (editor/admin) → `schedule_move_occurrence`.
- `assign-variable.ts`: `assignVariableAction` (editor/admin) → `schedule_assign_variable` para Pendientes.

Los componentes cliente usan `useActionState` con campos controlados (lección de Estudio: React 19 reinicia campos no controlados) y `form.requestSubmit()` cuando corresponda; para `Lector` responsable el botón de marcar se muestra solo si la ocurrencia es elegible, pero el servidor/BD rechaza igual si no cumple.

## 5. Rutas y componentes

### 5.1 Rutas

| Ruta | Acceso | Contenido |
| --- | --- | --- |
| `/horario` | Lector+ | Semana (`?semana=YYYY-MM-DD&vista=semana\|dia&persona=<uuid>`) con pestañas del módulo a Pendientes y Mapa. Semana inválida se normaliza a la semana actual. |
| `/horario/pendientes` | Lector+ | Grupos Sin cumplir / Sin fecha, resumen semanal y destino de día para editores/admin. |
| `/horario/mapa` | Lector+ | Mapa semestral (`?semestre=YYYY-1\|2&modo=general\|actividad&actividad=<uuid>`), summary card, vistas general y por actividad. |
| `/horario/nueva` | Editor/Admin | Formulario crear actividad; `Lector` redirige con aviso `solo-editor`. |
| `/horario/[id]` | Lector+ | Detalle y acciones de ocurrencia (`?fecha=YYYY-MM-DD` opcional; `aviso` de éxito/error). |
| `/horario/[id]/editar` | Editor/Admin | Formulario editar actividad; valida que exista/activa. |

Se agregan `loading.tsx` y `error.tsx` del segmento `/horario` con skeletons y estado de error en español (botón de reintento con `reset`), siguiendo el patrón de `src/app/(app)/estudio/`.

### 5.2 Componentes (`src/components/schedule/`)

- `schedule-header.tsx`: título editorial `Horario semanal`, rango de semana, botón `+ Nueva` solo para editor/admin.
- `module-tabs.tsx`: pestañas Semana / Pendientes / Mapa con `aria-current` y preservación de `semana`/`semestre` cuando aplique.
- `week-controls.tsx`: cliente, navegación anterior/siguiente, toggle Semana/Día, chips de filtro por persona (scroll horizontal de chips) y leyenda fija/variable (color + icono + etiqueta).
- `occurrence-card.tsx`: tarjeta de ocurrencia (fija: fondo neutro + icono repetir; variable: borde primario + icono evento; estados cumplida/saltada visuales con icono/etiqueta), enlaza al detalle con `fecha`.
- `conflict-notice.tsx`: tarjeta única de acento (`bg-card-accent text-card-accent-fg`) con icono de alerta y lista de cruces; si no hay cruces no renderiza.
- `activity-form.tsx` (cliente): campos controlados; título, tipo (tabs), días de semana (botones `L`, `M`, `X`, `J`, `V`, `S`, `D` de 44 px), fecha o `Sin fecha`, hora, duración (select), responsables (chips multi-select), notas; aviso de cruces en vivo usando `conflicts.ts` con las ocurrencias de la semana actual provistas por el servidor; estados de error/éxito; botones Guardar/Cancelar. En edición muestra la nota de que los cambios aplican hacia adelante.
- `occurrence-actions.tsx` (cliente): botones Marcar como hecha / Desmarcar (según rol/estado), Saltar esta semana / Deshacer salto, reprogramar (formulario fecha), Eliminar actividad (confirmación) y editar enlace; manejo de estados pendientes/errores.
- `pending-list.tsx` (cliente): selector de día destino (hoy a +6 días, chips con scroll horizontal), botones `Pasar`, formularios de acción para variables sin fecha/ocurrencias vencidas; resumen semanal; estados vacíos.
- `heatmap-general.tsx` y `heatmap-activity.tsx`: contenedores con `overflow-x-auto` y `min-w-max`, headers `Sxx`, celdas con `aria-label`/`title` textual, colores de intensidad/estado con tokens existentes o tokens nuevos de componente en `tokens.css` (capa 3) sin hex en componentes; escala/leyenda con etiquetas (no solo color); selector de actividad para vista por actividad; enlace desde fila a vista por actividad; estado vacío.
- `detail-summary.tsx`: tarjeta de cumplimiento semestral + mini tira de 8 semanas (últimas 8 con ocurrencias o semanas recientes terminando en la actual, recientes primero) con enlace `Ver mapa completo →`; notas, chips de responsables.
- `today-activities.tsx` (server/cliente): sección de `Hoy` con ocurrencias de hoy y acción de marcar como hecha para autorizados; estado vacío.
- Se reutilizan `Button`, `ErrorState` y estilos de formulario existentes; los textos y `aria-label` en español.

### 5.3 Integraciones

- `src/app/(app)/hoy/page.tsx` / componente de Horario: si `horario` está en `modules`, obtener y mostrar `Actividades de hoy` (RF-44) conservando las tarjetas actuales y el enlace de Estudio; la tarjeta de Horario cambia `Próximamente` por enlace `Abrir horario` a `/horario` (o el resumen de hoy cumple el rol de acceso). No consultar datos de Horario si el módulo no está visible.
- `src/app/(app)/layout.tsx`: añadir `href: "/horario"` para el módulo Horario en `navItems`; Finanzas sigue sin ruta (`Próximamente`). Actualizar comentario de shell.
- `src/lib/auth/route-guard.ts` y `route-guard.test.ts`: incluir `/horario` y sus subrutas como rutas protegidas (sin sesión redirige a `/acceso`; sesión pendiente de clave va a `/cambiar-clave`), manteniendo `/admin` solo para admin.
- Tokens: añadir en `src/styles/tokens.css` capa 3 (y alias en `@theme inline` si se usan clases) tokens de estado del horario/mapa si hacen falta (p. ej. `--heatmap-empty-bg`, `--heatmap-low-bg`, `--heatmap-mid-bg`, `--heatmap-high-bg`, `--heatmap-skipped-bg`, `--occurrence-fixed-bg`, `--occurrence-variable-border`) referenciando primitivos/semánticos existentes; nunca hex en componentes. Máximo una tarjeta durazno por vista.

## 6. Service worker y sin conexión

- `public/sw.js`: añadir `SCHEDULE_CACHE = "panel-familiar-schedule-v1"` e `isSchedulePath(pathname)` (`/horario` o `/horario/...`). En `activate` conservar `STATIC_CACHE`, `STUDY_CACHE` y `SCHEDULE_CACHE`. En `fetch` GET same-origin: mismas reglas network-first que Estudio para `/horario*` (documento y RSC, clave por request URL+query; no cachear redirecciones a `/acceso`, respuestas no ok, ni peticiones con origen distinto; respaldo offline con HTML 503 en español si no hay caché). Nunca cachear `POST`, `/api/*` ni Supabase.
- `message`: atender `CLEAR_SCHEDULE_CACHE` y `CLEAR_STUDY_CACHE` (o mensaje combinado) borrando la caché correspondiente.
- `src/components/app/logout-form.tsx`: al enviar el formulario, borrar ambas cachés (`panel-familiar-study-v1`, `panel-familiar-schedule-v1`) y notificar al SW ambos mensajes; mantener tolerancia a errores para no impedir el cierre de sesión.

## 7. Orden de implementación sugerido y verificación

1. Aplicar migraciones `0006` y `0007` en Supabase y verificar RLS/RPCs con usuarios de prueba y REST/SQL directo (lector bloqueado en escrituras, lector responsable permitido solo en `set_completed`, editor/admin completos, sin acceso lecturas 0 filas).
2. Implementar dominio puro (`src/lib/schedule/`) con pruebas unitarias `node --test` (fechas, semestres, 7 días, fórmula, cruces, validadores, edición forward).
3. Implementar RPC/Server Actions y guardas; probar llamadas directas y a través de UI.
4. Construir Semana, detalle, crear/editar y acciones de ocurrencia.
5. Construir Pendientes + resumen semanal y mapa general/por actividad.
6. Integrar Hoy/BottomNav y tokens visuales.
7. Extender service worker y limpieza de caché en logout.
8. Verificación integral:
   - `npx.cmd tsc --noEmit`
   - `npm.cmd run lint`
   - `npm.cmd test` (todas las suites, incluidas las existentes de 001 y 003)
   - `npm.cmd run build`
   - E2E Playwright/Edge con `playwright-core` global en `390×844` sobre `node node_modules/next/dist/bin/next start -p 3100` (producción) y `node --env-file=.env.local`:
     - admin crea actividad fija/variable/sin fecha, edita serie hacia adelante y verifica que el mapa conserva semanas pasadas;
     - lector responsable marca como hecha y no puede saltar/editar; lector no responsable es rechazado; sin acceso bloqueado en rutas y RPC;
     - editor salta, deshace salto, reprograma, mueve pendiente a un día y verifica fórmula/casillas del mapa (incluido denominador cero y saltadas);
     - archivar conserva historial y oculta de Semana/Pendientes;
     - resumen semanal y cruces visibles; Hoy y barra inferior enlazan correctamente;
     - recarga offline de `/horario` en producción tras abrirla en línea; escritura offline muestra error; cerrar sesión limpia cachés;
     - sin desbordes horizontales de página en 390×844 (solo scroll intencional del mapa) y controles ≥ 44 px.
   - Limpiar usuarios/actividades/ocurrencias temporales de prueba (`t12-*` o prefijo acordado) y verificar que no queden datos de prueba.
9. Actualizar `docs/architecture.md` y `MEMORY.md` al cerrar cada tarea/fase según corresponda.

## 8. Archivos previstos

```text
supabase/migrations/
├── 0006_horario_semanal.sql
└── 0007_horario_rpc.sql
src/lib/schedule/
├── catalog.ts, dates.ts, masks.ts, occurrences.ts, conflicts.ts, heatmap.ts
├── validators.ts, types.ts, state.ts, errors.ts, action-errors.ts
├── data.ts, schedule-guard.ts, page-access.ts
└── *.test.ts
src/app/actions/schedule/
├── create-activity.ts, update-activity.ts, archive-activity.ts
├── set-completed.ts, set-skipped.ts, move-occurrence.ts, assign-variable.ts
src/app/(app)/horario/
├── page.tsx, loading.tsx, error.tsx
├── pendientes/page.tsx
├── mapa/page.tsx
├── nueva/page.tsx
└── [id]/page.tsx, [id]/editar/page.tsx
src/components/schedule/
└── schedule-header.tsx, module-tabs.tsx, week-controls.tsx, occurrence-card.tsx,
    conflict-notice.tsx, activity-form.tsx, occurrence-actions.tsx, pending-list.tsx,
    heatmap-general.tsx, heatmap-activity.tsx, detail-summary.tsx, today-activities.tsx
modificados:
├── public/sw.js
├── src/components/app/logout-form.tsx
├── src/components/app/bottom-nav.tsx (solo si hace falta)
├── src/app/(app)/layout.tsx
├── src/app/(app)/hoy/page.tsx
├── src/lib/auth/route-guard.ts
├── src/lib/auth/route-guard.test.ts
└── src/styles/tokens.css
```
