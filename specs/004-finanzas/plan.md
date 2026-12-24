# Plan Técnico — Spec 004: Finanzas del hogar (COP)

Estado: propuesta para aprobación · Basado en: `specs/004-finanzas/spec.md`
Implementación: **no iniciada**. Requiere aprobación explícita de `spec.md`, `plan.md` y `tasks.md`.

Incluye las decisiones confirmadas el 24-dic-2026: catálogo variable de categorías de gasto con `Imprevistos`/`Ahorro` reservadas y funcionamiento offline de Finanzas para consulta y registro con sincronización.

## 1. Arquitectura

- Next.js 16.5.3 App Router con `cacheComponents`; rutas nuevas bajo `src/app/(app)/finanzas/` dentro del shell autenticado existente (`src/app/(app)/layout.tsx`).
- Supabase Postgres con RLS. Lecturas con el cliente de sesión (`createClient()`); **todas** las escrituras con RPCs `security definer` invocadas desde Server Actions usando el cliente de sesión (no `service_role` en el flujo normal). La base de datos valida `auth.uid()`, `has_module_access('finanzas', 'editor')`, `public.is_admin()` para el cierre, mes abierto, catálogo e integridad. El service worker nunca llama a Supabase.
- **Sin dependencias nuevas:** React 19, Next 16, Zod 4, Lucide, componentes/patrones existentes (`Button`, `ErrorState`, formularios de `src/components/study/`, `BottomNav`), IndexedDB nativo y `crypto.randomUUID` del navegador.
- Montos en **COP enteros** (`bigint` en Postgres, `number` seguro en TS con tope operativo `999.999.999.999`), fechas de calendario `YYYY-MM-DD`, meses `YYYY-MM`, “hoy” en `America/Bogota` con `Intl.DateTimeFormat` (patrón de `src/lib/study/dates.ts`).
- **Offline de Finanzas:** caché de vistas en service worker (`panel-familiar-finance-v1`, network-first) + cola local de mutaciones en IndexedDB por usuario + vista optimista cliente + sincronización FIFO idempotente. El cierre de mes no se encola.

## 2. Base de datos (`supabase/migrations/0008_finanzas.sql` y `0009_finanzas_rpc.sql`)

### 2.1 Enums y tablas (`0008`)

- `public.finance_month_status`: `'abierto' | 'cerrado'`.
- `public.finance_account_kind`: `'cuenta' | 'ahorro'`.
- `public.finance_movement_kind`: `'ingreso' | 'gasto' | 'transferencia' | 'pago_deuda'`.
- **`finance_categories`** (catálogo variable + reservadas):
  - `id uuid pk default gen_random_uuid()`
  - `name text not null check (char_length(btrim(name)) between 1 and 60)`
  - `is_expense boolean not null default true`
  - `system_key text null unique check (system_key is null or system_key in ('imprevistos','ahorro'))`
  - `archived_at timestamptz null`
  - `created_by uuid references public.profiles(id) on delete set null`, `created_at`, `updated_at`
  - Checks: `system_key = 'imprevistos'` ⇒ `name = 'Imprevistos'`, `is_expense = true`, `archived_at is null`; `system_key = 'ahorro'` ⇒ `name = 'Ahorro'`, `is_expense = false`, `archived_at is null`.
  - Índice único `lower(name)` donde `archived_at is null` (nombres activos únicos sin distinguir mayúsculas).
  - Seed idempotente de `Imprevistos` (gasto) y `Ahorro` (no gasto) con UUID fijos o búsqueda por `system_key`.
  - Trigger `updated_at`; trigger que prohíbe modificar nombre/`is_expense`/`system_key`/archivar/borrar filas reservadas; trigger que prohíbe borrado físico de cualquier categoría.
- **`finance_months`**: `month_start date pk` (día 1), `status finance_month_status not null default 'abierto'`, `closed_on date`, `closed_by uuid`, `closed_by_name text`, `created_at`, `updated_at`. Check de día 1 y coherencia de campos de cierre. Índice único parcial que garantiza **como máximo un mes abierto** (`where status = 'abierto'`). Trigger `updated_at` y guarda de transición `abierto → cerrado` única e irreversible; prohíbe borrar.
- **`finance_month_closures`**: `month_start date pk references finance_months`, `closed_on date`, `closed_by uuid`, `closed_by_name text`, `income_total bigint`, `expense_total bigint`, `available_total bigint`, `surplus_total bigint`, `savings_accumulated bigint`, `net_worth bigint`, `created_at`. Solo inserción; trigger que prohíbe `UPDATE`/`DELETE`.
- **`finance_month_closure_lines`**: pk `(month_start, category_id)`, `category_id uuid not null references finance_categories`, `category_name text not null` (nombre congelado al cierre), `budget_available bigint`, `spent bigint`, `surplus bigint`, `excess bigint`, `next_adjustment bigint` (`= -excess <= 0`), checks de no negatividad donde aplica. FK compuesta a `finance_month_closures`; solo inserción (trigger bloquea `UPDATE`/`DELETE`).
- **`finance_month_budgets`**: pk `(month_start, category_id)` con `category_id uuid references finance_categories`, `base_amount bigint not null default 0 check (base_amount between 0 and 999999999999)`, `adjustment bigint not null default 0 check (adjustment <= 0)`, `created_at`, `updated_at`. Al abrir un mes se insertan filas para **todas las categorías de gasto activas** (incluida `Imprevistos`, excluida `Ahorro`) con base `0` y ajuste `0`; al crear una categoría en mes abierto se agrega su fila base `0`/ajuste `0`. Trigger `updated_at`; guarda que exige categoría `is_expense = true`, prohíbe modificar/borrar filas de mes cerrado y prohíbe editar `month_start`, `category_id` o `adjustment`; el ajuste solo lo escribe la RPC de cierre al crear el mes siguiente.
- **`finance_accounts`**: `id uuid pk` (acepta UUID cliente en creación), `name text` (trim 1–60), `kind finance_account_kind`, `initial_balance bigint check (between 0 and 999999999999)`, `archived_at timestamptz`, `created_by uuid`, `created_at`, `updated_at`. Trigger `updated_at`, bloqueo de cambio de `kind` y de borrado físico.
- **`finance_debts`**: `id uuid pk` (acepta UUID cliente), `name text` (trim 1–60), `initial_amount bigint check (> 0 and <= 999999999999)`, `installment_amount bigint null check (> 0 and <= 999999999999)`, `due_date date null`, `notes text null check (char_length <= 500)`, `created_by uuid`, `created_at`, `updated_at`. Trigger `updated_at` y bloqueo de borrado físico.
- **`finance_movements`**: `id uuid pk` (acepta UUID cliente), `month_start date not null references finance_months`, `occurred_on date not null` (check: pertenece al mismo mes calendario que `month_start`), `kind finance_movement_kind`, `amount bigint check (> 0 and <= 999999999999)`, `description text` (trim 1–120), `account_id uuid references finance_accounts`, `destination_account_id uuid null references finance_accounts`, `category_id uuid null references finance_categories`, `debt_id uuid null references finance_debts`, `principal_amount bigint null`, `interest_amount bigint null`, `is_adjustment boolean not null default false`, `source_month date null references finance_months` (día 1 y anterior a `month_start`), `created_by uuid`, `created_by_name text` (snapshot 1–80), `created_at`, `updated_at`, `voided_at`, `voided_by uuid`, `voided_by_name text`.
  - Checks condicionales por tipo: ingreso (cuenta destino, sin categoría/deuda/ajuste); gasto (cuenta origen, categoría de gasto no reservada `Ahorro`, ajuste ⇔ `source_month` no nulo); transferencia (origen y destino no nulos y distintos, sin categoría/deuda/ajuste); pago de deuda (deuda, cuenta origen, `principal_amount >= 0`, `interest_amount >= 0`, `principal + interest = amount`, categoría obligatoria solo si interés `> 0` y de gasto activa, sin cuenta destino/ajuste). Void fields coherentes (todos nulos o todos presentes). La validación de categoría (`is_expense = true` y no archivada para nuevos movimientos) se refuerza con trigger/RPC.
  - Índices `(month_start, occurred_on)`, `(month_start, kind)`, `(month_start, category_id)`, `(account_id)`, `(destination_account_id)`, `(debt_id)`. Trigger `updated_at` y guardas: prohíbe `DELETE`; prohíbe insertar/editar/anular si el mes está cerrado; prohíbe editar un movimiento anulado o cambiar su marca de anulación; protege autor, mes y campos de anulación.
- **`finance_operation_log`** (idempotencia interna, sin acceso cliente): `user_id uuid not null references public.profiles(id)`, `client_mutation_id uuid not null`, `operation text not null`, `result_id uuid null`, `result_payload jsonb not null default '{}'::jsonb`, `created_at timestamptz not null default now()`, pk `(user_id, client_mutation_id)`. RLS activo sin políticas; `revoke all` a `public`, `anon`, `authenticated`; solo usada por RPCs `security definer`. Permite devolver el mismo resultado ante reintentos y detectar conflicto si el mismo `clientMutationId` se usa con otra operación.

### 2.2 RLS y privilegios (`0008`)

- RLS activo en las 8 tablas públicas de Finanzas (`finance_categories`, `finance_months`, `finance_month_closures`, `finance_month_closure_lines`, `finance_month_budgets`, `finance_accounts`, `finance_debts`, `finance_movements`) y en `finance_operation_log`.
- `revoke all` a `public`, `anon` y `authenticated`; `grant select` a `authenticated` en las 8 tablas de datos; `grant all` a `service_role` solo para soporte/pruebas (no sobre log de idempotencia salvo lectura de soporte).
- Política `SELECT` única por tabla de datos: `using (public.has_module_access('finanzas', 'lector'))`. `Sin acceso` no lee filas; no existen políticas de `INSERT`/`UPDATE`/`DELETE` para clientes.
- Todas las mutaciones pasan por RPCs `security definer`, `set search_path = ''`, con `auth.uid()` y comprobaciones internas. Ejecución revocada de `public`/`anon` y concedida a `authenticated` y `service_role`.

### 2.3 RPCs y reglas transaccionales (`0009`)

Códigos estables con `raise exception ... using errcode = 'P0001'` (`finance_forbidden`, `finance_month_closed`, `finance_invalid_payload`, `finance_category_invalid`, `finance_category_reserved`, `finance_category_in_use`, `finance_account_invalid`, `finance_debt_invalid`, `finance_debt_paid`, `finance_adjustment_invalid`, `finance_movement_voided`, `finance_no_previous_month`, `finance_close_date_invalid`, `finance_month_already_closed`, `finance_duplicate_id`, `finance_idempotency_conflict`, etc.) traducidos en `src/lib/finance/errors.ts`.

**Convenciones de mutación offline-ready:**

- Toda RPC de escritura de datos recibe `p_client_mutation_id uuid default null` y, si la operación crea una entidad (categoría, cuenta, deuda, movimiento), `p_id uuid default null`.
- Al inicio, si `p_client_mutation_id` no es nulo: busca en `finance_operation_log` por `(auth.uid(), p_client_mutation_id)`. Si existe con la misma `operation`, devuelve el resultado guardado sin reejecutar (idempotencia). Si existe con otra operación, lanza `finance_idempotency_conflict`.
- Si `p_id` viene informado al crear, valida UUID y que no exista otra entidad con ese id; si existe sin registro de idempotencia previo → `finance_duplicate_id`.
- Al completar la operación, inserta la fila en `finance_operation_log` en la misma transacción con `operation`, `result_id` y `result_payload` (p. ej. `{ "next_month": "2027-01-01" }` para cierre). Los reintentos desde la cola offline usan siempre el mismo `client_mutation_id`.

RPCs:

- `public.finance_ensure_current_month()` → `date`: única función de ciclo de vida permitida a **Lector+**; calcula el mes calendario actual en Bogotá y, si no existe fila para ese mes y no hay ningún mes abierto, lo crea con estado `abierto` y las filas de presupuesto de todas las categorías de gasto activas en cero. Es idempotente; no modifica datos financieros ni abre meses futuros. Si ya existe un mes abierto distinto, no crea otro.
- **Categorías:**
  - `public.finance_create_category(p_name text, p_id uuid default null, p_client_mutation_id uuid default null)` → `uuid` (Editor/Admin): valida nombre 1–60, unicidad insensible a mayúsculas entre activas, no permite `system_key`; crea categoría de gasto variable; si existe mes abierto inserta su fila de presupuesto base `0`/ajuste `0`.
  - `public.finance_update_category(p_category_id uuid, p_name text, p_client_mutation_id uuid default null)` → `uuid` (Editor/Admin): rechaza categorías reservadas (`finance_category_reserved`), valida nombre/unicidad y actualiza solo `name`; no toca cierres ni nombres congelados.
  - `public.finance_archive_category(p_category_id uuid, p_client_mutation_id uuid default null)` → `uuid` (Editor/Admin): rechaza reservadas; rechaza si en el mes abierto la categoría tiene `base_amount <> 0`, `adjustment <> 0` o movimientos activos (gastos o intereses de pago de deuda) asociados (`finance_category_in_use`); marca `archived_at`. Conserva historial.
- **Presupuesto:**
  - `public.finance_set_budget(p_month date, p_items jsonb, p_client_mutation_id uuid default null)` (Editor/Admin): exige mes abierto; valida categorías activas de gasto (rechaza `Ahorro`, archivadas y desconocidas) y montos enteros `0..999999999999`; actualiza solo `base_amount` de las filas del mes, conservando `adjustment`.
  - `public.finance_copy_previous_budget(p_month date, p_client_mutation_id uuid default null)` (Editor/Admin): exige mes abierto y mes calendario anterior existente; copia los `base_amount` del mes anterior para las categorías que existían allí y deja en `0` las categorías nuevas, sin tocar `adjustment`. Si no hay mes anterior → `finance_no_previous_month`.
- **Cuentas y deudas:**
  - `public.finance_create_account(p_name, p_kind, p_initial_balance, p_id uuid default null, p_client_mutation_id uuid default null)`, `finance_update_account(p_id, p_name, p_initial_balance, p_client_mutation_id default null)`, `finance_archive_account(p_account_id, p_client_mutation_id default null)` (Editor/Admin): validan nombre, tipo, saldo inicial; tipo inmutable; archivar oculta para nuevos movimientos conservando historial y patrimonio. Sin borrado físico.
  - `public.finance_create_debt(p_name, p_initial_amount, p_installment_amount, p_due_date, p_notes, p_id uuid default null, p_client_mutation_id uuid default null)` / `finance_update_debt(p_debt_id, ..., p_client_mutation_id default null)` (Editor/Admin): validan rangos; al editar `initial_amount` exige `>=` suma de capital de pagos activos de la deuda.
- **Movimientos:**
  - `public.finance_create_movement(p_id uuid default null, p_month date, p_kind, p_amount, p_occurred_on date, p_description text, p_account_id uuid, p_destination_account_id uuid default null, p_category_id uuid default null, p_debt_id uuid default null, p_principal_amount bigint default null, p_interest_amount bigint default null, p_is_adjustment boolean default false, p_source_month date default null, p_client_mutation_id uuid default null)` → `uuid`.
  - `public.finance_update_movement(p_movement_id uuid, p_kind, p_amount, p_occurred_on, p_description, p_account_id, p_destination_account_id, p_category_id, p_debt_id, p_principal_amount, p_interest_amount, p_is_adjustment, p_source_month, p_client_mutation_id default null)` → `uuid`.
  - `public.finance_void_movement(p_movement_id uuid, p_client_mutation_id uuid default null)` → `uuid`.
  - Todas Editor/Admin y con las reglas: exigen mes `abierto`, fecha dentro del mes, descripción 1–120, monto entero en rango y checks condicionales por tipo; cuentas existentes y no archivadas; transferencia con cuentas distintas; categoría de gasto activa (nunca `Ahorro`, ni archivada); deuda existente.
  - **Pago de deuda:** saldo pendiente = `initial_amount − Σ capital de pagos activos` (excluyendo el propio movimiento al editar); `principal <= saldo pendiente`; deuda saldada rechaza nuevos pagos; interés `> 0` exige categoría de gasto activa; categoría nula si interés `0`; `principal + interest = amount`.
  - **Ajuste:** solo gasto con `is_adjustment = true` y `source_month` de un mes **cerrado anterior**; no modifica el mes de origen; se cuenta como gasto del mes abierto.
  - Autor = `auth.uid()` y `created_by_name` leído de `profiles`; nunca se acepta un “registrado por” del cliente.
  - Editar: solo movimiento activo de mes abierto; no cambia de mes. Anular: solo activo de mes abierto; escribe `voided_at/by/name` y conserva el registro; no reversible.
- **Cierre:**
  - `public.finance_close_month(p_month date, p_close_date date, p_client_mutation_id uuid default null)` (solo `public.is_admin()`): exige mes abierto, `p_close_date` dentro del mes y `<= hoy` en Bogotá; rechaza doble cierre y si el mes siguiente ya existe. No tiene ruta offline (la UI deshabilita el envío sin conexión), pero acepta idempotencia para reintentos de red.
  - En una transacción calcula con movimientos activos: por cada categoría de gasto del mes (filas de presupuesto o movimientos activos), `disponible = base + adjustment`, `gastado = gastos activos (incluidos ajustes) + intereses de pagos de deuda`; `exceso = greatest(gastado - disponible, 0)`; `sobrante = greatest(disponible - gastado, 0)`; totales de ingresos, gastos, disponible del mes, sobrantes y patrimonio neto.
  - Inserta `finance_month_closures` y `finance_month_closure_lines` con `category_name` congelado por categoría; marca el mes `cerrado` (fecha/autor/nombre congelados); crea y abre el mes calendario siguiente con presupuesto base `0` para todas las categorías de gasto **activas** (excluye archivadas) y `adjustment = -exceso` de la misma categoría (0 si no hubo exceso). Los sobrantes se reflejan en `surplus_total` y `savings_accumulated` (suma histórica de sobrantes de cierres) **sin crear un ingreso**.
  - Precisión de patrimonio: `net_worth = Σ saldos actuales de finance_accounts (tipos Cuenta y Ahorro, incluidos archivados) − Σ saldos pendientes de deudas`; el `ahorro acumulado por cierres` se informa como asignación presupuestal separada y no se suma otra vez al patrimonio para evitar doble conteo.
- Triggers de inmutabilidad complementan las RPCs y bloquean escrituras directas de `service_role` sobre meses cerrados, categorías reservadas y tablas de cierre.

## 3. Lógica de dominio (`src/lib/finance/`)

Sin dependencias de Next/Supabase en módulos puros, probables con `node --test`.

- `catalog.ts`: etiquetas de tipos de cuenta/movimiento, estados de mes, etiquetas de alertas/estados (`Activo`, `Anulado`, `Pendiente de sincronizar`, `Rechazado`, `Saldada`, `Archivada`, `Cerrado`), helpers de categorías reservadas (`isReservedCategory`, `canArchiveCategory`, `sortCategories`).
- `dates.ts`: parseo/validación `YYYY-MM`, inicio/fin de mes, mes anterior/siguiente, fecha larga (`diciembre 2026`), hoy en Bogotá, pertenencia de fecha al mes, validación de fecha de cierre. Pruebas propias.
- `money.ts`: validación entera y tope operativo, formato `$ 1.250.000`, porcentajes enteros, suma segura. Pruebas propias.
- `budget.ts`: disponible por categoría (`base + ajuste`), gastado por categoría (gastos activos + intereses), porcentaje usado, bandas `<80`, `80–99`, `>=100`/excedido, saldo disponible del mes, estado `Sin presupuesto`; etiquetas y filtros de categorías activas/archivadas. Pruebas de límites 79/80/99/100 y disponible 0/negativo.
- `balances.ts`: saldo de cuenta/ahorro con movimientos activos, saldo de deuda, patrimonio neto, validaciones de capital pendiente y transferencias; agrupación de historial de abonos. Pruebas propias.
- `closures.ts`: vista previa de cierre por categoría (sobrante/exceso), totales, ajustes del mes siguiente, validación de fecha de cierre, formateo de `Ajuste de [mes]`. Debe reflejar exactamente las fórmulas SQL; pruebas con fixtures.
- `reports.ts`: construcción del reporte en texto plano en español (encabezado del hogar, mes, resumen, categorías, cuentas/ahorros, deudas, historial de meses cerrados con nombres congelados) y nombre de archivo `finanzas-YYYY-MM.txt`. Pruebas de contenido.
- `validators.ts`: esquemas Zod para categorías (nombre, UUID), presupuesto, mover/copiar, cuentas, deudas, movimiento por tipo con campos condicionales, ajuste, cierre y sobre de mutación offline; mensajes en español. Pruebas de casos válidos e inválidos.
- `types.ts`, `errors.ts` (códigos SQL → mensajes en español) y `action-errors.ts` (estado de formulario).
- `offline-types.ts` y `offline-logic.ts` (puros): tipos de `PendingOperation` (`clientMutationId`, `userId`, `sequence`, `operation`, `payload`, `createdAt`, `status: 'pendiente' | 'rechazado'`, `errorMessage`), validación del sobre, orden FIFO, aplicación de operaciones pendientes sobre los modelos de vista (`applyPendingToSummary`, `applyPendingToBudget`, `applyPendingToMovements`, `applyPendingToAccounts`, `applyPendingToDebts`, `applyPendingToCategories`) usando las mismas fórmulas de dominio, y regla de operaciones no encolables (`close_month`). Pruebas de dependencias (crear categoría→presupuesto→gasto), edición/anulación pendiente y rechazo que se revierte.
- `data.ts` (server-only): `ensureCurrentFinanceMonth`, `getFinanceSummary(month)`, `getBudgetData`, `getCategoriesData`, `getMovementsData`, `getMovementFormData`, `getAccountsData`, `getDebtsData`, `getClosingData`, `getReportsData`, `getTodayFinanceSummary`. Usa `createClient()`, RLS y dominio; en mes cerrado lee el resumen congelado de `finance_month_closures` y nombres congelados; nunca consulta Finanzas si el módulo no está visible.
- `finance-guard.ts` y `page-access.ts`: guardas análogas a Estudio/Horario usando módulo `finanzas`; `requireFinanceAccess(min: 'lector' | 'editor' | 'admin')` para Server Actions (sesión activa, `must_change_password = false`, nivel y `is_admin` para cierre) y `requireFinancePage(min)` con redirección a `/hoy?aviso=sin-permiso` o `/finanzas?aviso=solo-editor|solo-admin`.

### 3.1 Capa offline cliente (`src/lib/finance/offline/`)

- `offline-store.ts` (client-only): abre IndexedDB `panel-familiar-finance-offline`, store `pending_ops` con `keyPath: 'clientMutationId'` e índice `userId_sequence`; operaciones `enqueue`, `listByUser`, `markRejected`, `remove`, `clearByUser`, `countByUser`. Guarda solo payload financiero serializable y `userId`/UUID; nunca tokens, claves ni sesión. Límite operativo de 200 pendientes por usuario con aviso en español al alcanzar el tope.
- `offline-sync.ts` (client-only): sincronización single-flight disparada al montar el layout de Finanzas, en evento `online`, al volver visible/enfocar la app y tras encolar si hay red. Lista pendientes del usuario ordenados por `sequence`; por cada uno ejecuta la Server Action correspondiente con el payload y `clientMutationId` (mismas validaciones/RPC, sin atajos), elimina al aceptar y marca `rechazado` con mensaje en español al recibir rechazo de negocio/permiso. Si la acción responde `unauthenticated`/clave temporal pendiente, pausa la cola y muestra aviso para iniciar sesión conservando las operaciones. Al vaciar la cola invalida/refresca las vistas (`router.refresh()`) y notifica al proveedor para actualizar overlay.
- `mutation-client.ts`: helper unificado para formularios. Genera `clientMutationId` (y UUID de entidad si crea) con `crypto.randomUUID`; si `navigator.onLine === false` o la petición falla por red/timeout de forma ambigua, encola la operación con el mismo `clientMutationId` y devuelve estado `queued` (“Guardado sin conexión. Se sincronizará cuando vuelvas a tener internet.”); si el servidor responde con error de validación/permiso, devuelve ese error sin encolar; si responde éxito, no encola. Un fallo ambiguo se puede reintentar con seguridad gracias a la idempotencia.
- Proveedor cliente `src/components/finance/finance-offline-provider.tsx`: recibe `userId`, datos base de la vista y expone cola/estado de sincronización; aplica `offline-logic.ts` para mostrar la vista optimista con insignias `Pendiente de sincronizar`, y renderiza `sync-status.tsx` (sin conexión / N pendientes / sincronizando / rechazados con `Descartar` y mensaje). En la página de cierre deshabilita la confirmación sin conexión o con pendientes que afecten el mes.
- Al cerrar sesión: `logout-form.tsx` consulta pendientes del usuario; si existen muestra confirmación explícita (“Tienes N cambios sin sincronizar. Si cierras sesión se descartarán en este dispositivo.”); al confirmar limpia IndexedDB (`clearByUser` o vacía el store) y envía los mensajes de limpieza de cachés (Estudio, Horario y Finanzas) al service worker. Si no hay pendientes, el cierre sigue directo. La cola está aislada por `userId`, así que otro usuario en el mismo dispositivo no la aplica ni la sincroniza.

## 4. Server Actions (`src/app/actions/finance/`)

Todas con `"use server"`, guarda `requireFinanceAccess`, validación Zod, invocación de RPC con cliente de sesión incluyendo `clientMutationId`/UUID cliente, errores traducidos en español, `revalidatePath` de `/finanzas`, subrutas afectadas y `/hoy`; éxito con `redirect`/aviso cuando corresponda. No exponen errores crudos. Devuelven estados tipados que distinguen error de validación/permiso, falta de sesión y éxito para la capa offline.

- `create-category.ts`, `update-category.ts`, `archive-category.ts`.
- `save-budget.ts`, `copy-previous-budget.ts`.
- `create-movement.ts`, `update-movement.ts`, `void-movement.ts`.
- `create-account.ts`, `update-account.ts`, `archive-account.ts`.
- `create-debt.ts`, `update-debt.ts`.
- `close-month.ts`: solo admin; `finance_close_month`; rechaza o no se ofrece si no hay conexión; redirige a `/finanzas/cierre?aviso=cerrado` (o mes siguiente con aviso).
- La exportación `.txt` es cliente (genera `Blob` con `buildFinanceReportText` a partir de los datos visibles, incluida la vista optimista); no requiere acción de escritura.
- Los formularios cliente usan `useActionState`/transición con campos controlados y `aria-busy`; se apoyan en `mutation-client.ts` para el flujo online/offline.

## 5. Rutas y componentes

### 5.1 Rutas

| Ruta | Acceso | Contenido |
| --- | --- | --- |
| `/finanzas` | Lector+ | Resumen del mes (`?mes=YYYY-MM`; por defecto mes abierto), estado, navegación entre meses existentes, tarjetas de resumen, presupuesto por categoría con alertas, estados vacíos y estado de sincronización. |
| `/finanzas/categorias` | Lector+ (edita Editor/Admin) | Catálogo: reservadas fijas y categorías de gasto variables; crear, renombrar y archivar para Editor/Admin; Lector solo consulta. |
| `/finanzas/presupuesto` | Lector+ (edita Editor/Admin) | Presupuesto base por categoría de gasto activa del mes, disponible con ajuste, restante, `Copiar mes anterior`; solo lectura en cerrado. |
| `/finanzas/movimientos` | Lector+ | Lista del mes con búsqueda por descripción, filtros por tipo/categoría, estado activo/anulado/pendiente y acciones editar/anular para Editor/Admin en mes abierto. |
| `/finanzas/movimientos/nuevo` | Editor/Admin | Formulario de movimiento con los 4 tipos y campos condicionales (categorías activas); acceso directo con `?tipo=pago_deuda&deuda=<id>` opcional. |
| `/finanzas/movimientos/[id]/editar` | Editor/Admin | Edición de movimiento activo de mes abierto; rechaza anulados/cerrados. |
| `/finanzas/cuentas` | Lector+ (edita Editor/Admin) | Cuentas y ahorros con saldo actual, creación/edición/archivo; estado negativo visible; Lector solo consulta. |
| `/finanzas/deudas` | Lector+ (edita Editor/Admin) | Deudas con saldo pendiente, cuota, fecha, estado `Saldada`, alta/edición e historial de abonos (incluye anulados). |
| `/finanzas/cierre` | Lector+ (cierra solo Admin) | Resumen de cierre, detalle por categoría con sobrante/exceso, fecha de cierre y confirmación solo para Administrador con conexión; meses cerrados muestran el resumen congelado; sin red se deshabilita confirmar con aviso. |
| `/finanzas/reportes` | Lector+ | Reporte del mes seleccionado, estado financiero, historial mensual e `Exportar reporte (.txt)`. |

Se agregan `layout.tsx` (proveedor offline y encabezado común del módulo), `loading.tsx` y `error.tsx` del segmento `/finanzas` con skeletons y error en español (reintento con `reset`), siguiendo el patrón de Estudio/Horario. `?mes` inválido o inexistente se normaliza al mes abierto/más reciente disponible.

### 5.2 Componentes (`src/components/finance/`)

- `finance-header.tsx`: título editorial, etiqueta de mes y estado (`Mes abierto` / `Mes cerrado`), botón contextual (`Registrar movimiento` para Editor/Admin en mes abierto).
- `month-switcher.tsx`: navegación anterior/siguiente entre meses existentes y selector de mes; conserva la sección actual y usa controles ≥ 44 px.
- `finance-tabs.tsx`: pestañas Resumen / Presupuesto / Movimientos / Cuentas / Deudas / Cierre / Reportes / Categorías con `aria-current`; en 390 px usa tira desplazable horizontal controlada o patrón equivalente sin desborde de página; acceso a Categorías solo visible/activo según rol (ruta protegida).
- `summary-cards.tsx`: ingresos, gastos, presupuesto total, saldo disponible, ahorro acumulado por cierres y patrimonio neto; jerarquía tipográfica serif/sans con `tabular-nums`; estado vacío con siguiente paso.
- `category-budget-list.tsx`: por categoría asignado, gastado, disponible, porcentaje y barra/indicador; alertas 80 %/100 %/excedido con icono, etiqueta y forma, no solo color.
- `categories-panel.tsx` y `category-form-dialog.tsx`: catálogo con reservadas identificadas, alta/renombrado/archivo con confirmación y explicación de bloqueo; estados de solo lectura y offline.
- `budget-form.tsx` (cliente): inputs controlados de montos COP, guardar por categoría o lote, `Copiar mes anterior`, solo lectura para Lector/mes cerrado/ajuste automático; estados pendientes/error/éxito/encolado.
- `movement-form.tsx` (cliente): tipo (Ingreso/Gasto/Transferencia/Pago de deuda), monto, fecha, descripción, cuenta origen/destino, categoría activa, deuda, capital/interés, ajuste y `mes_origen` cerrado; campos condicionales según tipo; errores de servidor; estados pendientes/encolados.
- `movement-filters.tsx` y `movement-list.tsx`: búsqueda y filtros controlados, tarjetas de movimiento con fecha, descripción, tipo, cuentas/categoría/deuda, monto y estado (`Activo`, `Anulado`, `Pendiente de sincronizar`); acciones editar/anular con confirmación para Editor/Admin en mes abierto; solo lectura en cerrado/Lector.
- `accounts-panel.tsx`, `account-form-dialog.tsx`: lista con saldos, etiqueta de saldo negativo con icono/texto, alta/edición/archivo con confirmación; tipo fijo tras crear.
- `debts-panel.tsx`, `debt-form-dialog.tsx`, `debt-payment-history.tsx`: lista con saldo pendiente, cuota, fecha, estado `Saldada`, alta/edición e historial de abonos con anulados marcados; enlace a registrar pago.
- `close-month-panel.tsx` y `closure-summary.tsx`: resumen y detalle por categoría; formulario de fecha/confirmación exclusivo Admin con conexión; estado cerrado inmutable; aviso de que los movimientos quedarán en solo lectura.
- `report-summary.tsx`, `report-history.tsx`, `report-export-button.tsx`: reporte del mes, historial de cierres y descarga de texto plano.
- `finance-offline-provider.tsx`, `sync-status.tsx`: contexto de cola/estado de sincronización, banner de sin conexión/pendientes/sincronizando, lista de rechazados con `Descartar` y aviso de sesión expirada; insignia `Pendiente de sincronizar` reutilizable.
- `today-finance-summary.tsx`: tarjeta de `Hoy` con `Saldo disponible del mes` y enlace a `/finanzas`, cargada solo si el módulo está visible.
- Se reutilizan `Button`, `ErrorState` y estilos de formulario existentes; todos los textos/`aria-label` en español.

### 5.3 Integración y tokens

- `src/app/(app)/layout.tsx`: añadir `href: "/finanzas"` en `navItems` para el módulo Finanzas (deja de ser destino no interactivo). Actualizar el comentario del shell.
- `src/app/(app)/hoy/page.tsx`: si `finanzas` está en `modules`, consultar y mostrar `Saldo disponible del mes` con enlace a `/finanzas`; si no hay acceso, no consultar ni mostrar datos de Finanzas. Conservar las tarjetas de Horario y Estudio.
- `src/lib/auth/route-guard.ts` y `route-guard.test.ts`: proteger `/finanzas` y todas sus subrutas (sin sesión → `/acceso`; clave temporal pendiente → `/cambiar-clave`).
- `src/styles/tokens.css`: agregar en capa 3 solo los tokens necesarios para estados/alertas de Finanzas (p. ej. disponible positivo, alerta 80, alerta 100/excedido, estado cerrado/anulado/pendiente/rechazado), referenciando primitivos/semánticos existentes; sin hex sueltos en componentes. Máximo una tarjeta de acento durazno por vista.
- **Service worker y logout:**
  - `public/sw.js`: añadir `FINANCE_CACHE = "panel-familiar-finance-v1"`, `isFinancePath(pathname)` (`/finanzas` o `/finanzas/...`), incluirla en `activate`, extender `getModuleCacheConfig` para cachear GET same-origin de Finanzas con network-first (documento y RSC por URL+query; nunca POST/API/Supabase ni redirecciones a `/acceso`/respuestas no ok; fallback HTML 503 en español con aviso de abrir una vez en línea), atender `CLEAR_FINANCE_CACHE` y ampliar `CLEAR_MODULE_CACHES` a las tres cachés de módulos.
  - `src/components/app/logout-form.tsx`: además de las cachés existentes, avisar/limpiar cola IndexedDB de Finanzas y borrar `panel-familiar-finance-v1` notificando al SW (`CLEAR_MODULE_CACHES` o mensajes individuales), con tolerancia a errores. Sin pendientes, el cierre no cambia de comportamiento.

## 6. Orden de implementación y verificación

1. Aplicar `0008` y `0009` en Supabase remoto y verificar con usuarios/roles de prueba y REST/SQL directo: `Sin acceso` lee 0 filas y RPCs lo rechazan; `Lector` lee pero no escribe datos financieros (solo `finance_ensure_current_month`); `Editor` opera categorías/presupuesto/movimientos/cuentas/deudas y no cierra; `Admin` cierra; mes cerrado bloquea toda escritura; DML directo de `authenticated` falla; inmutabilidad de cierres, categorías reservadas, archivo bloqueado con uso, límites de deuda/ajuste e idempotencia (dos llamadas con mismo `clientMutationId` no duplican) se cumplen.
2. Implementar dominio puro `src/lib/finance/` con pruebas `node --test` (meses/fechas Bogotá, COP, categorías variables/reservadas, alertas 80/100, saldos, deudas, cierre/sobrantes/excesos, reporte, validadores, lógica pura de cola/overlay).
3. Implementar guardas, `data.ts` y Server Actions de Finanzas con `clientMutationId`/UUID cliente.
4. Construir Resumen del mes, navegación del módulo, `layout.tsx`, `loading/error`; integrar `BottomNav`/`/hoy`/`route-guard` y tokens.
5. Construir Categorías variables y Presupuesto mensual con `Copiar mes anterior`.
6. Construir Movimientos: formulario de los 4 tipos con categorías activas, ajuste de mes cerrado, lista con búsqueda/filtros, edición y anulación.
7. Construir Cuentas/Ahorros y Deudas con historial de abonos.
8. Construir Cierre de mes (vista y acción solo Admin, con conexión) con detalle de sobrantes/excesos y bloqueo visual de mes cerrado.
9. Construir Reportes, historial y exportación `.txt`.
10. Implementar offline de Finanzas: extender `public/sw.js` y `logout-form.tsx`; crear `offline-store.ts`, `offline-sync.ts`, `mutation-client.ts`, `finance-offline-provider.tsx`/`sync-status.tsx`; conectar formularios y vistas a la cola/overlay optimista; probar en build de producción sin red y con reconexión.
11. Verificación integral:
    - `npx.cmd tsc --noEmit`
    - `npm.cmd run lint`
    - `npm.cmd test`
    - `npm.cmd run build`
    - E2E Playwright/Edge en `390×844` sobre `node node_modules/next/dist/bin/next start -p 3100` con `node --env-file=.env.local` y usuarios admin/editor/lector/sin acceso (`t13-*`): categorías variables (crear/renombrar/archivar/reservadas bloqueadas), presupuesto y copiar, 4 tipos de movimiento, transferencia a ahorro sin gasto, pago de deuda (capital vs interés), alertas 80/100, edición/anulación, cuentas/archivo, deuda saldada, ajuste de mes cerrado, cierre admin con sobrante a `Ahorro` y exceso al mes siguiente, inmutabilidad del cerrado, reportes/exportación, `Hoy`/barra inferior, rechazos de permisos. Offline: recarga de `/finanzas*` cacheada sin red; registrar movimiento/categoría/cuenta sin red y ver `Pendiente de sincronizar` + overlay; reconectar y verificar sincronización y persistencia; reintento idempotente; operación rechazada por mes cerrado/permiso revocado con aviso y descarte; cierre deshabilitado sin red; cierre de sesión con pendientes avisa y limpia cola/caché; sin scroll horizontal de página y controles ≥ 44 px.
    - Limpiar usuarios y filas de Finanzas temporales (`t13-*` y datos de prueba), verificar 0 restos y actualizar `MEMORY.md` y `docs/architecture.md`.

## 7. Archivos previstos

```text
supabase/migrations/
├── 0008_finanzas.sql
└── 0009_finanzas_rpc.sql
src/lib/finance/
├── catalog.ts, dates.ts, money.ts, budget.ts, balances.ts, closures.ts, reports.ts
├── validators.ts, types.ts, errors.ts, action-errors.ts
├── offline-types.ts, offline-logic.ts
├── offline/offline-store.ts, offline/offline-sync.ts, offline/mutation-client.ts
├── data.ts, finance-guard.ts, page-access.ts
└── *.test.ts
src/app/actions/finance/
├── create-category.ts, update-category.ts, archive-category.ts
├── save-budget.ts, copy-previous-budget.ts
├── create-movement.ts, update-movement.ts, void-movement.ts
├── create-account.ts, update-account.ts, archive-account.ts
├── create-debt.ts, update-debt.ts
└── close-month.ts
src/app/(app)/finanzas/
├── layout.tsx, page.tsx, loading.tsx, error.tsx
├── categorias/page.tsx
├── presupuesto/page.tsx
├── movimientos/page.tsx, movimientos/nuevo/page.tsx, movimientos/[id]/editar/page.tsx
├── cuentas/page.tsx
├── deudas/page.tsx
├── cierre/page.tsx
└── reportes/page.tsx
src/components/finance/
└── finance-header.tsx, month-switcher.tsx, finance-tabs.tsx, summary-cards.tsx,
    category-budget-list.tsx, categories-panel.tsx, category-form-dialog.tsx, budget-form.tsx,
    movement-form.tsx, movement-filters.tsx, movement-list.tsx,
    accounts-panel.tsx, account-form-dialog.tsx, debts-panel.tsx,
    debt-form-dialog.tsx, debt-payment-history.tsx, close-month-panel.tsx,
    closure-summary.tsx, report-summary.tsx, report-history.tsx,
    report-export-button.tsx, today-finance-summary.tsx,
    finance-offline-provider.tsx, sync-status.tsx
modificados:
├── public/sw.js
├── src/components/app/logout-form.tsx
├── src/app/(app)/layout.tsx
├── src/app/(app)/hoy/page.tsx
├── src/lib/auth/route-guard.ts
├── src/lib/auth/route-guard.test.ts
└── src/styles/tokens.css
```
