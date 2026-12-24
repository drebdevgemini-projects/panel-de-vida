# Tareas — Spec 002: Horario semanal y mapa de calor

Basado en: `specs/002-horario-mapa-calor/spec.md` y `plan.md` (aprobados el 24-dic-2026).
Regla: implementar **una tarea a la vez**, verificarla y actualizar `MEMORY.md` al cerrar.

- [x] **T1 · Migraciones de Horario (esquema, RLS, RPCs) y verificación de permisos**
  - **Cubre:** RF-30, RF-32–RF-40, RF-46; NFR de persistencia y seguridad.
  - **Descripción:** Crear `supabase/migrations/0006_horario_semanal.sql` (enums, `schedule_activities`, `schedule_activity_patterns`, `schedule_activity_assignees`, `schedule_occurrences`, índices, checks, triggers, RLS de solo lectura y privilegios revocados) y `0007_horario_rpc.sql` (`schedule_list_assignable_profiles`, `schedule_ensure_occurrences`, `schedule_create_activity`, `schedule_update_activity`, `schedule_archive_activity`, `schedule_set_occurrence_completed`, `schedule_set_occurrence_skipped`, `schedule_move_occurrence`, `schedule_assign_variable`). Aplicar en Supabase remoto.
  - **Hecho cuando:** las migraciones se aplican sin errores y se verifica en servidor/REST que `Sin acceso` no lee ni escribe, `Lector` solo lee y solo puede marcar ocurrencias donde es responsable dentro de la ventana de 7 días, `Editor`/`Administrador` ejecutan todas las operaciones y `authenticated` no puede hacer DML directo en las tablas.

- [x] **T2 · Dominio puro, validadores y pruebas unitarias**
  - **Cubre:** RF-30, RF-31, RF-32, RF-33, RF-36–RF-43, RF-46.
  - **Descripción:** Implementar `src/lib/schedule/` (`catalog.ts`, `dates.ts`, `masks.ts`, `occurrences.ts`, `conflicts.ts`, `heatmap.ts`, `validators.ts`, `errors.ts`, `types.ts`) con funciones puras: fechas/semanas/semestres en Bogotá, máscara de días, estados y ventana de 7 días, regla de edición hacia adelante, cruces por solapamiento y responsables compartidos, fórmula de cumplimiento, celdas por actividad/general y validadores Zod. Agregar `*.test.ts`.
  - **Hecho cuando:** `npm.cmd test` pasa en verde con pruebas de límites de 7 días, semana que cruza mes/año, semestre con semana cuyo lunes cae en el semestre, denominador cero → `Sin datos`, saltadas, futuras, cruces con/sin duración y validaciones inválidas; `npx.cmd tsc --noEmit` sin errores.

- [ ] **T3 · Guardas y Server Actions de Horario**
  - **Cubre:** RF-32–RF-34, RF-36–RF-39, RF-46.
  - **Descripción:** Crear `src/lib/schedule/schedule-guard.ts`, `page-access.ts` y `data.ts` (lecturas + `schedule_ensure_occurrences`); crear `src/app/actions/schedule/` con `create-activity.ts`, `update-activity.ts`, `archive-activity.ts`, `set-completed.ts`, `set-skipped.ts`, `move-occurrence.ts`, `assign-variable.ts`. Todas validan sesión, cambio de clave, rol y Zod; invocan RPC con cliente de sesión, revalidan rutas y traducen errores a mensajes en español.
  - **Hecho cuando:** las acciones compilan, el servidor rechaza intentos no autorizados aunque se salte la UI, la RPC de marcado acepta al `Lector` responsable elegible y rechaza fuera de ventana/futuro/saltado, y `npx.cmd tsc --noEmit` pasa.

- [ ] **T4 · Vista Semana, navegación del módulo e integración con Hoy**
  - **Cubre:** RF-30, RF-31, RF-44; NFR mobile-first/tokens.
  - **Descripción:** Construir `/horario` con cabecera, `module-tabs`, controles prev/next, Semana/Día, filtro por persona, leyenda fija/variable, tarjeta única de cruces, grupos por día y tarjetas de ocurrencia enlazadas al detalle; añadir `loading.tsx`/`error.tsx`. Integrar `href: "/horario"` en `BottomNav`/`layout`, añadir `/horario` a `route-guard.ts` (y sus pruebas), tarjeta de Horario en `Hoy` y sección `Actividades de hoy` con estado vacío y marcado autorizado. Añadir tokens de componente necesarios en `src/styles/tokens.css` (capa 3, sin hex sueltos).
  - **Hecho cuando:** en 390×844 no hay scroll horizontal de página, controles ≥ 44 px, se distinguen fija/variable por color+icono+etiqueta, los cruces se muestran sin bloquear, `Hoy` muestra actividades de hoy solo con acceso y `npx.cmd tsc --noEmit` / `npm.cmd run lint` pasan.

- [ ] **T5 · Crear/editar actividad y detalle con acciones de ocurrencia**
  - **Cubre:** RF-32–RF-38, RF-31; NFR de estados y formularios.
  - **Descripción:** Construir `/horario/nueva`, `/horario/[id]/editar` con `activity-form.tsx` controlado (validación, días, fecha/Sin fecha, hora, duración, responsables, notas, aviso de cruces en vivo) y `/horario/[id]` con `detail-summary.tsx`, estado de la ocurrencia, acciones por rol/estado (marcar/desmarcar, saltar/deshacer, reprogramar, eliminar con confirmación) y resumen semestral con mini tira de 8 semanas. Manejar `aviso` de éxito/error y fecha inválida sin ocurrencia.
  - **Hecho cuando:** editor/admin crean y editan ambos tipos, la edición fija conserva historial y aplica desde hoy/mañana si hoy está marcada, variable cerrada queda en solo lectura, `Lector` no ve crear/editar y solo puede marcar donde es responsable; estados de carga/error/éxito funcionan.

- [ ] **T6 · Pendientes, resumen semanal y reprogramación/asignación**
  - **Cubre:** RF-37, RF-38, RF-39, RF-40, RF-41.
  - **Descripción:** Construir `/horario/pendientes` con tarjeta de resumen de la semana anterior, grupos `Sin cumplir` y `Sin fecha`, selector de día destino (hoy a +6 días), acción `Pasar` para ocurrencias vencidas en gracia y variables sin fecha, estados vacíos y solo lectura para `Lector`.
  - **Hecho cuando:** mover un pendiente cambia solo esa ocurrencia (o asigna fecha a la variable), evita duplicados del mismo día, actualiza la semana y el resumen, y una ocurrencia fuera de los 7 días ya no aparece como pendiente; `npm.cmd test` y `tsc` siguen verdes.

- [ ] **T7 · Mapa de calor semestral (vista general y por actividad)**
  - **Cubre:** RF-42, RF-43; RF-33/RF-34 en lo relativo a historial.
  - **Descripción:** Construir `/horario/mapa` con selector de semestre, tarjeta resumen, vista general (filas fijas incluidas archivadas con historial, columnas semanas recientes primero, intensidad por banda y `Sin datos`), vista por actividad (filas días programados, columnas semanas, estados cumplida/no cumplida/saltada/futura/pendiente con aria/texto) y nota de fórmula con conteos. Scroll horizontal solo dentro de la cuadrícula en móvil.
  - **Hecho cuando:** mapa general y por actividad respetan la fórmula `cumplidas ÷ (programadas − saltadas)`, no dividen por cero, no usan el color como única señal, muestran semanas recientes primero y el historial de una actividad editada/archivada se conserva.

- [ ] **T8 · Caché offline de Horario y limpieza al cerrar sesión**
  - **Cubre:** RF-45; NFR PWA/offline.
  - **Descripción:** Extender `public/sw.js` con `panel-familiar-schedule-v1`, estrategia network-first para GET `/horario*` (documento y RSC), fallback offline en español y mensajes de limpieza; actualizar `src/components/app/logout-form.tsx` para borrar las cachés de Estudio y Horario y notificar al SW. Mantener la regla de no cachear POST/API/Supabase.
  - **Hecho cuando:** en build de producción, tras abrir `/horario` en línea y pasar a offline, una recarga de la vista abierta responde desde caché; una escritura offline muestra error y no simula éxito; cerrar sesión elimina `panel-familiar-study-v1` y `panel-familiar-schedule-v1`.

- [ ] **T9 · Verificación E2E integral, limpieza y cierre de documentación**
  - **Cubre:** criterios de finalización completos.
  - **Descripción:** Compilar (`npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`) y ejecutar E2E Playwright/Edge en 390×844 sobre `next start -p 3100` con usuarios admin/editor/lector responsable/lector no responsable/sin acceso; validar crear, editar hacia adelante, archivar, marcar, saltar, reprogramar, pendientes, mapa/fórmula, Hoy/navegación, offline y limpieza de caché. Limpiar datos temporales de prueba (`t12-*` o prefijo acordado), actualizar `MEMORY.md` y, si cambió algún detalle, `docs/architecture.md`.
  - **Hecho cuando:** todos los comandos y el E2E pasan en verde sin desbordes horizontales ni controles menores a 44 px, no quedan usuarios/actividades/ocurrencias de prueba y `MEMORY.md` refleja el estado real.
