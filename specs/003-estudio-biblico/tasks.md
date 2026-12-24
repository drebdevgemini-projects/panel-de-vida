# Tareas — Spec 003: Estudio bíblico

Basado en `specs/003-estudio-biblico/spec.md` y `plan.md`. Implementar una tarea a la vez, verificar y actualizar `MEMORY.md` al cerrar.

- [x] **T1 · Migración de datos, RLS y privilegios de Estudio bíblico**
  - Crear `supabase/migrations/0003_estudio_biblico.sql`, aplicarla en Supabase remoto y verificar RLS con usuarios de prueba (`Sin acceso` bloqueado, `Lector` solo lectura, `Editor` temas, `Admin` plan/sesiones/archivado).
  - Hecho cuando: migración aplicada sin errores y matriz de permisos comprobada en servidor.

- [x] **T2 · Dominio, validadores y pruebas unitarias**
  - Implementar catálogo, fechas Bogotá, rotación/ajuste de plan, validadores Zod, estados y errores; agregar pruebas en `src/lib/study/*.test.ts`.
  - Hecho cuando: `npm.cmd test` pasa completo y `npx.cmd tsc --noEmit` no reporta errores.

- [x] **T3 · Server Actions de temas, plan y sesiones**
  - Implementar `src/app/actions/study/` con guardas de servidor y validación; acciones de alta/edición de temas, generación/ajuste de plan, guardado y cierre de sesión.
  - Hecho cuando: acciones compilan, validan permisos y entradas, y revalidan las vistas.

- [x] **T4 · Pantalla principal `/estudio`**
  - Construir cabecera/pestañas, Programa con plan mensual, avisos y próximo estudio; Biblioteca con búsqueda, filtros y alta de tema; Historial; integrar navegación desde Hoy y barra inferior.
  - Hecho cuando: se cumplen estados vacío/carga/error/éxito y no hay scroll horizontal en 390×844.

- [x] **T5 · Detalle/edición de tema y constructor de sesión**
  - Construir `/estudio/temas/[id]`, `/estudio/sesion/nueva` y `/estudio/sesion/[id]/editar` con enlaces oficiales, secciones opcionales y responsables.
  - Hecho cuando: editor/admin guardan temas y solo admin arma/edita sesiones; temas archivados quedan en solo lectura.

- [x] **T6 · Programa de lectura y consulta sin conexión**
  - Construir `/estudio/sesion/[id]`, ocultar secciones vacías, botón de marcar abordado y caché del service worker para `/estudio*` más limpieza al cerrar sesión.
  - Hecho cuando: el programa se lee en móvil y se recarga sin conexión después de abrirlo una vez; cerrar sesión limpia la caché de estudio.

- [x] **T7 · Verificación E2E integral y cierre**
  - Ejecutar E2E Playwright en 390×844 con admin, editor, lector y sin acceso; validar archivado, historial, RLS, offline, `tsc`, `lint`, `build` y `test`; limpiar datos temporales y actualizar `MEMORY.md`.
  - Hecho cuando: todas las pruebas pasan y no quedan usuarios ni registros de prueba.
