# AGENTS.md — Panel de vida familiar

Guía breve de trabajo para agentes de código en este repositorio. Para los principios innegociables del proyecto, lee `docs/constitution.md`. Para el estado actual y decisiones entre sesiones, lee `MEMORY.md`.

## Contexto del proyecto
PWA familiar para ~5 personas con 3 módulos: **Horario semanal**, **Finanzas (COP)** y **Estudio bíblico**. Permisos por usuario y módulo (`Sin acceso`, `Lector`, `Editor`) más rol `Administrador`. Uso principal en celular.

## Estado real (verificar antes de asumir)
- Proyecto Next.js 16.5.3 (App Router) + React 19 + TypeScript + Tailwind v4 + shadcn/ui inicializado. T1 completado; T2–T10 pendientes en `specs/001-acceso-permisos/tasks.md`.
- Estructura actual: `src/app/` (layout, page, manifest, icon), `src/styles/tokens.css`, `src/lib/supabase/` (client, server, middleware), `src/components/` (ui/button, pwa), `src/proxy.ts` (Next 16 renombró `middleware.ts` a `proxy.ts`) y `public/` (iconos, `sw.js`).
- Solo `specs/001-acceso-permisos/` tiene `spec.md`, `plan.md` y `tasks.md`. `specs/002-horario-mapa-calor/`, `003-estudio-biblico/` y `004-finanzas/` están vacías: no implementar sin spec aprobada.
- `docs/architecture.md` aún no existe. `estructura.txt` es el árbol objetivo, no el estado actual.
- `.env.local` no se versiona y debe existir en cada máquina con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `MEMORY.md` es un resumen entre sesiones y puede estar desfasado; si contradice un archivo o una spec, gana el archivo verificado.

## Dónde está cada cosa
- `docs/constitution.md` — Reglas innegociables (leer antes de planear o implementar).
- `docs/prd.md` — Requisitos completos, roles, reglas de negocio y casos límite.
- `docs/brief.md` — Brief inicial; contexto histórico, no fuente de verdad si contradice el PRD o la spec.
- `docs/design/panel_de_vida_familiar_design_system.md` — Tokens, tipografía, formas, tono y componentes visuales.
- `docs/design/design_77baec.md` — Referencia visual original (Steep); no copiar literal.
- `docs/design/pantallas/<pantalla>/code.html` y `screen.png` — Prototipos por pantalla. Leer solo la pantalla de la tarea antes de implementarla.
- `specs/001-acceso-permisos/spec.md` — Qué y por qué (EARS, aprobada).
- `specs/001-acceso-permisos/plan.md` — Cómo técnico.
- `specs/001-acceso-permisos/tasks.md` — Orden de tareas; una a la vez.
- `MEMORY.md` — Estado actual, decisiones recientes y próximos pasos (máx. ~50 líneas).

## Orden de lectura
1. `docs/constitution.md` y `MEMORY.md`.
2. La spec activa: `spec.md` → `plan.md` → `tasks.md`.
3. Si la tarea toca interfaz: `panel_de_vida_familiar_design_system.md` y el `code.html`/`screen.png` de esa pantalla.
4. `docs/prd.md` cuando la decisión afecte reglas de negocio o cruce módulos.
No leer todo el repo por rutina.

## Diseño y prototipos
- Los `code.html` son prototipos con Tailwind CDN; no son código de producción ni se copian a `src/`.
- El design system manda en tokens y tipografía; `plan.md` §6 exige tokens en 3 capas y sin hex sueltos en componentes.
- El design system menciona `components/*.html`, pero esa carpeta no existe; usa los `code.html` de `docs/design/pantallas/`.
- Los prototipos incluyen pantallas y flujos de fases futuras (notificaciones, exportación, variante oscura). No implementarlos si la spec o tarea activa no los pide.
- Reglas cerradas confirmadas: el admin crea cuentas y restablece claves (sin invitaciones ni recuperación por correo); cierre de mes con sobrantes por categoría → Ahorro y excesos al mes siguiente; admin como `Admin (fijo)` y solo tres niveles; mapa de calor solo en tema claro en fase 1.
- Si un prototipo contradice una regla cerrada, no lo implementes: señala la discrepancia y sigue `spec.md`/PRD.

## Convenciones
- Carpetas, archivos y ramas en minúsculas con guiones medios (`mi-modulo`).
- Interfaz, validaciones, fechas y mensajes en español; fechas en hora local (`America/Bogota`, no UTC) y semanas de lunes a domingo.
- Montos monetarios en pesos colombianos (`COP`) sin decimales.
- Terminología fija: `actividad` (no tarea/evento), `movimiento`, `ahorro`, `sesión`, `tema`; niveles exactos `Sin acceso`, `Lector`, `Editor`.
- No crear copias divergentes si usas otra herramienta que lea `CLAUDE.md`; haz que apunte a este archivo o mantén las reglas sincronizadas.

## Reglas de trabajo
- **Siempre:** respetar `docs/constitution.md`, trabajar solo sobre la tarea y spec activa, y verificar los cambios antes de reportar que están listos. No declarar aprobada una prueba que no se ejecutó.
- **Preguntar antes:** agregar dependencias nuevas, cambiar el esquema de base de datos, modificar políticas de seguridad/RLS o alterar reglas de negocio cerradas.
- **Nunca:** leer o subir `.env*` o secretos, hacer `git push` sin aprobación, reabrir meses cerrados, copiar contenido oficial en Estudio bíblico o adelantar código de fases futuras.

## Comandos y verificación
- Scripts: `npm.cmd run dev`, `npm.cmd run build`, `npm.cmd run start`, `npm.cmd run lint`, `npm.cmd test`. Verificación de cada tarea: `npx.cmd tsc --noEmit`, `npm.cmd test` y `npm.cmd run build` (`specs/001-acceso-permisos/tasks.md`). No inventes otros scripts.
- En esta máquina PowerShell bloquea `npm.ps1`; usa `npm.cmd` y `npx.cmd`.
- Verifica la UI en viewport móvil `390×844`, sin scroll horizontal y con controles de al menos 44 px.

## Cierre de sesión
Al terminar una tarea o fase relevante, actualiza `MEMORY.md` con: estado actual, decisiones tomadas (con su porqué), errores a evitar y el próximo paso concreto.