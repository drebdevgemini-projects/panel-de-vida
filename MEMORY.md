# MEMORY.md — Panel de vida familiar

Memoria entre sesiones (máx. ~50 líneas). No guardar claves, tokens ni datos personales.

## Estado actual
- **Fase 1 cerrada (`001-acceso-permisos`):** T1–T10, E2E `53/53` en `390×844`. Stack: Next.js 16.5.3 (App Router, Turbopack, Cache Components) + React 19.3 + TS + Tailwind v4 + shadcn/ui (`base-nova`) + Supabase (`@supabase/supabase-js`, `@supabase/ssr`, CLI `supabase.cmd`) + Zod 4.6.7.
- **Fase 2 cerrada (`003-estudio-biblico`):** T1–T7, E2E `150/150` en `390×844` sobre `next start -p 3100` (permisos, RLS, archivo, historial, offline + limpieza).
- **Spec 002 cerrada (`002-horario-mapa-calor`):** T1–T9, E2E `77/77` en `390×844` (patrones versionados, pendientes, mapa semestral, offline).
- **Fase 3 cerrada (`004-finanzas`):** T1–T11 completados y verificados (25-dic-2026). `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd test` (**255/255** en 56 suites) y `npm.cmd run build` (32 rutas) en verde. E2E móvil `390×844` en producción (`next start -p 3100`) **95/95 en verde** (`72/72` en línea + `23/23` offline con Service Worker, cola IndexedDB, sincronización FIFO, idempotencia, rechazo con reversión de overlay y limpieza al cerrar sesión). Datos y usuarios de prueba `t13-fin-*` limpiados y verificados en **0** en Supabase remoto (`panel-de-vida`, `wblgdcmobiyovfuptjer`, migraciones `0001`–`0009`).
- `AGENTS.md`, `docs/architecture.md`, `README.md` y encabezados de `specs/004-finanzas/` sincronizados con el estado real (25-dic-2026). `.env.local` existe en local (nunca se lee ni imprime).

## Decisiones (y por qué)
- **Orden de fases:** Acceso (001) + Estudio (003) + Horario (002) + Finanzas con offline (004) cerradas sin dependencias nuevas. Prohibido adelantar Fase 4 (notificaciones push, tema oscuro, exportaciones externas) antes del uso real familiar en celulares (`docs/constitution.md`).
- **Usuarios/permisos:** admin crea cuentas y restablece claves; niveles exactos `Sin acceso`/`Lector`/`Editor` + rol `Administrador` fijo. Permisos validados siempre en servidor/BD (RLS + guardas + RPCs `security definer`), nunca solo en UI.
- **Diseño y localización:** tokens en 3 capas en `src/styles/tokens.css`, sin hex sueltos; Source Serif 4 + Inter (titulares dentro de `<span>` para que `tailwind-merge` no pise `text-body-*`); solo tema claro; móvil `390×844`, controles ≥ 44 px. Zona `America/Bogota`, semanas lunes–domingo, montos COP enteros (`$ 1.250.000`).
- **Next 16 (`cacheComponents`):** middleware en `src/proxy.ts`; datos dinámicos y `new Date()` bajo `<Suspense>` con `await io()`.
- **PWA/offline:** SW propio `public/sw.js` solo en producción; cachea estáticos y GET de `/estudio*`, `/horario*` y `/finanzas*` (network-first; nunca POST/API/Supabase). Finanzas encola mutaciones en IndexedDB `panel-familiar-finance-offline` por `userId` (FIFO, máx. 200), aplica overlay optimista (`src/lib/finance/offline-logic.ts`), sincroniza single-flight al reconectar y revierte operaciones rechazadas mostrando aviso en español. `LogoutForm` advierte si hay pendientes y limpia cola + las 3 cachés (`CLEAR_MODULE_CACHES`).
- **Estudio (003):** 8 categorías fijas; JW Broadcasting semana 1 o 2; enlaces solo `jw.org`; temas/sesiones abordados se archivan de forma inmutable.
- **Horario (002):** RLS solo lectura + 9 RPCs `security definer` con cliente de sesión; patrones `valid_from`/`valid_to`; `Lector` responsable puede marcar cumplimiento en ventana de 7 días.
- **Finanzas (004):** catálogo variable de gasto + reservadas `Imprevistos` y `Ahorro` (no presupuestable/gastable); RLS solo lectura + 15 RPCs `security definer` con `p_client_mutation_id` y UUID cliente `p_id`; transferencia a cuenta `Ahorro` no es gasto; pago de deuda consume una categoría de gasto por el total (`capital + interés`) y solo el capital reduce la deuda (migración `0010`); cierre manual solo Admin y solo en línea. Portada `/finanzas` muestra movimientos recientes; `/` redirige a `/hoy` o `/acceso`; `/hoy` no muestra "Tus módulos". Extracción pura de `FormData` en `src/lib/finance/form-payloads.ts` sin valores por defecto silenciosos para `kind`.

## Aprendizajes y errores a evitar
- PowerShell bloquea `.ps1`: usar `npm.cmd`, `npx.cmd`, `supabase.cmd`. No editar archivos con tildes desde PowerShell (`Set-Content` los corrompe). `next dev` puede tocar `AGENTS.md`: revisar `git diff AGENTS.md` antes de commitear. No hacer `git push` sin aprobación.
- Formularios React 19 con `useActionState` y radios personalizados (`role="radio"` con `<button type="button">`): incluir siempre `<input type="hidden" name="kind" value={kind} />` y no ocultar ausencias con `?? "gasto"`/`?? "cuenta"` (corregido en T11 en `MovementForm` y `AccountFormDialog`).
- Diálogos de archivo/anulación (`ArchiveCategoryDialog`, `ArchiveAccountDialog`, `VoidMovementDialog`) se desmontan automáticamente al revalidar cuando la tarjeta pasa a `Archivada`/`Anulado`.
- Playwright E2E (`playwright-core` global, Edge headless, `390×844`): acotar selectores a `main:visible`; no pasar `Promise` dentro de `page.waitForFunction` (es evaluado como objeto truthy inmediato; usar bucle en Node con `page.evaluate`); usar regex `/\/finanzas\/movimientos(\?.*)?$/` para no coincidir con `/nuevo`; para limpiar pruebas en `finance_*`, deshabilitar temporalmente `trigger user` en `finance_categories`, truncar tablas, resembrar `Imprevistos`/`Ahorro` y borrar usuarios `t13-*`.

## Próximos pasos
- Desplegar la v1 en Vercel configurando `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY`, crear cuentas reales desde `/admin/usuarios`, instalar la PWA en los celulares de la familia y operar al menos un ciclo real (criterio constitucional previo a cualquier spec de Fase 4).
