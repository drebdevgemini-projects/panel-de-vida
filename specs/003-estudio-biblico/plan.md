# Plan Técnico — Spec 003: Estudio bíblico

Estado: implementado (Fase 2) · Basado en: `specs/003-estudio-biblico/spec.md`

## 1. Arquitectura
- Next.js 16 App Router con `cacheComponents`; páginas de estudio bajo `src/app/(app)/estudio/` dentro del shell autenticado existente.
- Supabase Postgres con RLS. Lecturas con el cliente de sesión (`has_module_access('estudio','lector')`). Temas: escritura de `Editor`/`Admin` mediante el cliente de sesión con RLS y permisos por columna. Plan, sesiones y archivado: Server Actions que validan `requireAdmin()` y luego usan `createAdminClient()` (`service_role`).
- Sin librerías nuevas: se reutilizan React 19, Next 16, Zod 4, Lucide y los componentes actuales.

## 2. Base de datos (`supabase/migrations/0003_estudio_biblico.sql`)
- Enums: `study_category` (8 categorías fijas) y `study_section_type` (`discurso_video`, `preguntas`, `interactivo`).
- Tablas:
  - `study_topics`: título, categoría, lectura/cita, notas, `links jsonb`, `created_by`, `archived_at`, fechas.
  - `study_month_plans`: `month_start` único (día 1), autor y fechas.
  - `study_plan_weeks`: plan, número de semana, lunes (`week_start` único), categoría, `is_manual`; restricciones de semana 1–6, lunes y `JW Broadcasting` solo en semanas 1–2.
  - `study_sessions`: `plan_week_id` único, `topic_id` único, fecha, hora opcional, `completed_at`, fechas.
  - `study_session_sections`: sesión + tipo únicos, posición 1–3, cuerpo, `links jsonb`, responsable (`responsible_user_id` + `responsible_name` congelado para lectura de no-admin), fechas y check de contenido no vacío.
- RLS activo en todas las tablas. `SELECT` para `has_module_access('estudio','lector')`. En `study_topics`, `INSERT`/`UPDATE` solo para `has_module_access('estudio','editor')` con columnas acotadas; `archived_at` no se concede a clientes. Sin `DELETE`. El resto de escrituras solo por `service_role` después de validar admin en servidor.
- Índices por categoría, `archived_at`, `week_start`, `scheduled_date`, `completed_at`.
- Triggers `set_updated_at` reutilizando la función existente.

## 3. Lógica de dominio (`src/lib/study/`)
- `catalog.ts`: categorías, etiquetas, secciones, estados y orden.
- `dates.ts`: fechas ISO sin zona horaria, lunes del mes, semana del lunes, hoy en `America/Bogota` y formatos en español.
- `plan.ts`: propuesta de plan (JW en semana 1; semanas restantes por categoría con mayor tiempo sin verse), ajuste de categoría con intercambio de JW entre semanas 1/2.
- `types.ts`: modelos de vista y filas.
- `validators.ts`: Zod para tema, enlaces `jw.org`, plan y sesión/secciones.
- `state.ts` y `errors.ts`: estados de formularios y mensajes seguros en español.
- `data.ts`: consultas de dashboard, tema, plan, sesión y candidatos.
- `study-guard.ts`: guardas de servidor `requireStudyEditor()` y comprobación de admin reutilizada.

## 4. Server Actions (`src/app/actions/study/`)
- `create-topic`, `update-topic`: editor/admin; validan, filtran enlaces vacíos, comprueban tema no archivado y categoría sin sesión activa.
- `generate-plan`: admin; crea o regenera la propuesta del mes si no hay sesiones armadas.
- `update-plan-week`: admin; aplica cambio/intercambio de categoría, bloquea semanas con sesión y compensa si falla la segunda actualización.
- `save-session`: admin; crea/edita sesión, valida tema de la categoría, fecha dentro de la semana, responsables y al menos una sección con contenido; guarda solo secciones no vacías.
- `complete-session`: admin; marca `completed_at` y archiva el tema de forma idempotente.

## 5. Interfaz
- `/estudio`: cabecera, pestañas Programa / Biblioteca / Historial; selector de mes del plan por `?mes=YYYY-MM`; tarjeta durazno única para el próximo estudio; plan con avisos, cambio de categoría y regeneración; biblioteca con búsqueda, filtros, formulario de tema y tarjetas; historial.
- `/estudio/temas/[id]`: detalle y edición de tema; enlaces oficiales; archivados en solo lectura.
- `/estudio/sesion/nueva?semana=...` y `/estudio/sesion/[id]/editar`: constructor de sesión con tema, fecha/hora, tres secciones opcionales, responsables y enlaces.
- `/estudio/sesion/[id]`: programa de lectura limpio; solo secciones con contenido; acciones admin para editar y marcar abordado.
- Integración: tarjeta y barra inferior de `/hoy` enlazan a `/estudio`; las demás rutas futuras siguen como «Próximamente».
- Tokens en 3 capas, sin hex sueltos, controles de 44 px, estados de carga/error/vacío/éxito.

## 6. Sin conexión
- `public/sw.js`: además de activos estáticos, caché `panel-familiar-study-v1` con estrategia network-first para GET same-origin bajo `/estudio` (documento y RSC con clave separada). Nunca cachea POST, API ni Supabase.
- `LogoutForm` envía `CLEAR_STUDY_CACHE` al service worker al cerrar sesión.

## 7. Verificación
- `npm.cmd test` con pruebas de catálogo, fechas, validadores, rotación/ajuste, visibilidad de secciones y estados.
- `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build`.
- E2E Playwright/Edge 390×844 sobre producción: admin, editor, lector, sin acceso, archivado, historial, RLS y recarga offline del programa; limpieza de datos temporales.
