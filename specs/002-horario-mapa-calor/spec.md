# Spec 002 — Horario semanal y mapa de calor

Estado: aprobada · Implementación en curso (Fase 1): T1–T2 cerrados, T3 siguiente
Basado en: `docs/prd.md` §4, §5 y §8; `docs/constitution.md`; `docs/design/panel_de_vida_familiar_design_system.md`.

La numeración de requisitos continúa la secuencia usada por las specs 001 y 003 (`RF-1`–`RF-29`); no se renumeran specs ya implementadas. Aprobada por el administrador junto con `plan.md` el 24-dic-2026.

## Contexto y objetivo

La familia necesita un **único horario compartido** para organizar actividades fijas (que se repiten por días de la semana) y variables (de una fecha o sin fecha), consultarlo desde el celular, marcar lo cumplido, saltar o mover ocurrencias sin romper la serie y revisar el cumplimiento semestral en un mapa de calor. El horario también debe consultarse sin conexión y alimentar el resumen diario de **Hoy**.

Reglas cerradas que esta spec debe respetar:

- La semana va de **lunes a domingo** y todas las fechas se calculan en `America/Bogota`.
- Editar una actividad fija **solo afecta hacia adelante**; el historial del mapa de calor se conserva.
- Lo **saltado** no penaliza el cumplimiento: `cumplidas ÷ (programadas − saltadas)`.
- Una ocurrencia sin marcar durante **7 días** desde su fecha programada queda como `no cumplida`.
- Quien figure como **responsable** de una actividad puede marcarla como hecha aunque solo tenga nivel `Lector` en Horario. Esa es la única escritura permitida a un `Lector`.
- Un nivel `Sin acceso` no ve el módulo y el servidor/RLS bloquea toda lectura o escritura.
- El mapa de calor de esta fase es **solo tema claro** y solo para actividades fijas.
- No se adelantan notificaciones push, registro sin conexión con sincronización, tema oscuro ni Finanzas.

## Usuarios y permisos

- **Administrador:** ve y gestiona todo el horario (equivale a `Editor` en el módulo por el rol global): crea, edita, archiva, salta, reprograma y marca ocurrencias. También consulta el mapa y el resumen semanal.
- **Editor:** las mismas operaciones de escritura del Administrador dentro de Horario.
- **Lector:** consulta semana, pendientes, detalle y mapa. **Excepción explícita:** si figura como responsable de una actividad, puede marcar como hecha una ocurrencia elegible (ventana de 7 días, no saltada, no futura). No puede desmarcar, saltar, reprogramar, editar, archivar ni mover pendientes.
- **Sin acceso:** `/horario*` no aparece en la navegación, `Hoy` no muestra su resumen de horario y el servidor/RLS rechaza toda lectura o escritura de las tablas del módulo.

La validación vive en la base de datos y en las guardas de servidor; ocultar botones es solo reflejo de la UI.

## Requisitos funcionales

- **RF-30 (Vista Semana):** CUANDO un usuario con acceso al módulo abre `/horario`, EL SISTEMA muestra la semana seleccionada (por defecto la semana actual de lunes a domingo en `America/Bogota`) con navegación a semana anterior/siguiente, cambio entre vista `Semana` y vista `Día`, filtro por persona y actividades agrupadas por día. Cada ocurrencia muestra título, hora opcional (o `Sin hora`), tipo (`Fija`/`Variable`), responsables y estado. Fijas y variables se distinguen por color, icono y etiqueta (no solo color). `Sin acceso` es rechazado en servidor.
- **RF-31 (Filtro por persona y cruces de horario):** CUANDO el usuario elige una persona en el filtro, EL SISTEMA muestra solo las ocurrencias donde esa persona es responsable (o todas con `Todos`). SI dos ocurrencias visibles del mismo día local se superponen en su intervalo de tiempo (hora de inicio + duración opcional; sin duración se compara solo la hora de inicio) y comparten al menos un responsable, ENTONCES EL SISTEMA muestra un aviso visual de cruce con día, hora, títulos y responsables. El aviso es informativo (no bloquea guardar), se presenta en una sola tarjeta de acento por vista, no depende solo del color y también se previsualiza en el formulario de crear/editar para la semana en curso según los valores seleccionados.
- **RF-32 (Crear actividad):** CUANDO un `Editor` o `Administrador` completa una actividad válida, EL SISTEMA la crea y la muestra en la semana/detalle. Campos:
  - Título obligatorio (1–120 caracteres).
  - Tipo `Fija` (al menos un día de la semana, lunes–domingo, sin duplicados) o `Variable` (fecha opcional; si se deja `Sin fecha`, la actividad queda en Pendientes).
  - Hora opcional (`HH:MM`), duración opcional (`15`, `20`, `30`, `60` minutos o `Sin duración`) y notas opcionales (máx. 2000 caracteres).
  - Uno o más responsables, sin duplicados, elegidos entre perfiles activos con acceso `Lector` o `Editor` a Horario (o Administrador).
  - Una actividad fija empieza a regir en la fecha local de creación; una variable sin fecha no genera ocurrencia hasta que se le asigne un día. La validación se repite en servidor/base de datos con mensajes claros en español; `Lector` y `Sin acceso` son rechazados.
- **RF-33 (Editar actividad y edición hacia adelante):** CUANDO un `Editor` o `Administrador` guarda cambios de una actividad activa, EL SISTEMA aplica la edición según su tipo:
  - **Fija:** los cambios rigen desde la fecha local de edición `T` hacia adelante. Las ocurrencias con fecha original anterior a `T`, las ya cumplidas o saltadas, y su historial del mapa de calor no se modifican. Si la ocurrencia de hoy ya está marcada (cumplida o saltada), se conserva y el nuevo patrón empieza en `T + 1`. Las ocurrencias futuras no marcadas del patrón anterior se reemplazan por el nuevo patrón. La edición nunca crea dos ocurrencias de la misma actividad en la misma fecha. Solo se permite cambiar el tipo (`Fija` ↔ `Variable`) mientras la actividad no tenga ocurrencias marcadas ni ocurrencias con fecha original anterior a `T`; si ya tiene historial, se rechaza con un mensaje que invita a crear una actividad nueva.
  - **Variable:** se puede editar mientras su ocurrencia esté pendiente o futura sin marcar, o vencida aún dentro de los 7 días de gracia. Se puede cambiar la fecha o dejarla `Sin fecha` (volviendo a Pendientes) solo si la ocurrencia no está marcada. Una vez cumplida, saltada o cerrada por regla de 7 días, queda en solo lectura. Una actividad archivada no se edita.
- **RF-34 (Eliminar/archivar actividad):** CUANDO un `Editor` o `Administrador` confirma `Eliminar actividad`, EL SISTEMA la archiva (no hay borrado físico): deja de generar o mostrar ocurrencias no cerradas desde la fecha local de edición en adelante, la oculta de Semana y Pendientes y conserva intactas las ocurrencias históricas y su aporte al mapa de calor. Si una ocurrencia de hoy ya estaba marcada, se conserva. La actividad archivada no admite nuevas ediciones.
- **RF-35 (Detalle de actividad):** CUANDO el usuario abre `/horario/[id]` (con `?fecha=YYYY-MM-DD` opcional), EL SISTEMA muestra título, tipo, días o fecha, hora, duración, notas, responsables y la ocurrencia correspondiente (la de la fecha indicada o, si falta, la de hoy o la más cercana de la semana) con su estado (`Pendiente`, `Cumplida`, `Saltada`, `No cumplida`, `Futura` o `Sin fecha`). Muestra un resumen de cumplimiento semestral de esa actividad (porcentaje, fórmula con conteos y mini tira de últimas 8 semanas, recientes primero) con enlace al mapa completo, y solo las acciones permitidas al rol y al estado de la ocurrencia. Una fecha inválida o sin ocurrencia muestra un aviso claro y un enlace a la semana, no un error del servidor.
- **RF-36 (Marcar como hecha):** CUANDO un usuario autorizado marca una ocurrencia elegible como hecha, EL SISTEMA registra `completed_at`, quién la marcó y su nombre, sin alterar la serie ni las demás ocurrencias. Basta una persona responsable (o un `Editor`/`Administrador`) para darla por cumplida. Son elegibles las ocurrencias no saltadas, con fecha programada `<= hoy` y `hoy <= fecha_programada + 7 días` (hora local). Un `Lector` solo puede marcar si figura como responsable; no puede desmarcar. Un `Editor`/`Administrador` puede desmarcar dentro de la misma ventana. Una ocurrencia futura, saltada o cerrada por el plazo de 7 días se rechaza en servidor con mensaje claro.
- **RF-37 (Saltar una sola ocurrencia):** CUANDO un `Editor` o `Administrador` elige `Saltar esta semana`, EL SISTEMA marca solo esa ocurrencia como saltada sin modificar el patrón de la serie. Se permite en ocurrencias no cumplidas, no cerradas y de actividad activa (futuras o vencidas dentro de los 7 días). `Saltada` se excluye del denominador del cumplimiento y no castiga. Se puede deshacer el salto mientras la ocurrencia siga dentro de la ventana y no esté cumplida. `Lector` no puede saltar ni deshacer.
- **RF-38 (Reprogramar una sola ocurrencia):** CUANDO un `Editor` o `Administrador` mueve una ocurrencia no marcada y no cerrada a otra fecha local `>= hoy`, EL SISTEMA cambia solo su `scheduled_date`; conserva `original_date` y el patrón de la serie. Se rechaza si la actividad está archivada, si la ocurrencia está cumplida, saltada o cerrada, o si la fecha destino ya tiene otra ocurrencia de la misma actividad. La ocurrencia movida cuenta en la semana de su nueva fecha. Para una actividad variable pendiente, asignar fecha crea su única ocurrencia en esa fecha. `Lector` no puede reprogramar.
- **RF-39 (Pendientes):** CUANDO un usuario con acceso abre `/horario/pendientes`, EL SISTEMA muestra dos grupos:
  - **Sin cumplir:** ocurrencias activas no cumplidas, no saltadas, con fecha programada anterior a hoy y aún dentro de los 7 días de gracia (`hoy <= fecha_programada + 7 días`).
  - **Sin fecha:** actividades variables activas que todavía no tienen ocurrencia/fecha.
  Cada ítem muestra título, fecha de vencimiento o `Variable`, y responsables. Un `Editor`/`Administrador` ve un selector de día destino entre hoy y los siguientes 6 días locales y el botón `Pasar`, que reprograma la ocurrencia (fija o variable vencida) o asigna fecha a la variable sin fecha. Un `Lector` solo consulta. Sin pendientes se muestra estado vacío en español.
- **RF-40 (Regla automática de 7 días):** EL SISTEMA deriva el estado de cada ocurrencia con la fecha local de Bogotá, sin trabajos programados ni cron: `futura` si `scheduled_date > hoy`; `cumplida` si tiene `completed_at`; `saltada` si tiene `skipped_at`; `pendiente` si no está marcada y `fecha_programada <= hoy <= fecha_programada + 7 días`; `no cumplida` si no está marcada y `hoy > fecha_programada + 7 días`. Una ocurrencia `no cumplida`, o cualquier ocurrencia cuyo plazo de 7 días ya venció, queda cerrada e inmutable: no se puede marcar, saltar, reprogramar ni desmarcar. El historial se conserva.
- **RF-41 (Resumen semanal):** LA VISTA Pendientes muestra un resumen de la semana anterior (lunes–domingo inmediatamente anterior a la semana actual) con la cantidad de ocurrencias cumplidas y la cantidad de ocurrencias no cumplidas/no saltadas que todavía están dentro de su ventana y pueden pasar a la semana actual. Si no hay datos, muestra un texto claro en español.
- **RF-42 (Mapa de calor — vista general):** CUANDO un usuario con acceso abre `/horario/mapa`, EL SISTEMA muestra un selector de semestre (`Enero–Junio` o `Julio–Diciembre`, por año; por defecto el semestre actual en Bogotá), una tarjeta resumen con el porcentaje global y conteos (`cumplidas · saltadas`), y la vista general: filas = actividades fijas con ocurrencias o historial en el semestre (incluidas archivadas), columnas = semanas del semestre cuyo lunes cae dentro del semestre, con las más recientes primero. La intensidad de cada casilla refleja el cumplimiento de esa actividad en esa semana (0 %, 1–66 %, 67–99 %, 100 %); una semana sin ocurrencias programadas o con denominador cero se muestra como `Sin datos` (no como 0 %). La cuadrícula permite desplazamiento horizontal en celular, muestra primero las semanas recientes y no depende solo del color (incluye etiqueta/aria). Sin actividades fijas en el semestre se muestra estado vacío.
- **RF-43 (Mapa de calor — vista por actividad y fórmula):** CUANDO el usuario elige una actividad fija en el mapa, EL SISTEMA muestra columnas = semanas del semestre (recientes primero) y filas = días de la semana programados con ocurrencias en el semestre (lunes–domingo, incluidas fechas reprogramadas), y cada casilla en estado `cumplida`, `no cumplida`, `saltada`, `futura` o `pendiente` (vencida aún en gracia) con texto/aria accesible. Muestra la fórmula con conteos: `cumplidas ÷ (programadas − saltadas) = %`. Para el cálculo, `programadas` cuenta las ocurrencias con `scheduled_date <= hoy` (incluye cumplidas, pendientes, no cumplidas y saltadas; excluye futuras) y `saltadas` se resta del denominador. Si el denominador es cero se muestra `Sin datos` (`—`). Las ocurrencias futuras se muestran como `futura` sin afectar el porcentaje. La edición de la serie nunca altera casillas pasadas.
- **RF-44 (Integración con Hoy y navegación):** CUANDO el usuario tiene acceso a Horario, EL SISTEMA enlaza la barra inferior `Horario` a `/horario` (activo en rutas hijas) y la tarjeta del módulo en `Hoy` a `/horario` (sin `Próximamente`). `Hoy` muestra la sección `Actividades de hoy` con las ocurrencias de la fecha local actual (título, hora, tipo, responsables y estado), enlace `Ver semana →`, estado vacío `Sin actividades para hoy.` y permite marcar como hecha solo a quien cumpla RF-36. Si el usuario no tiene acceso a Horario, la sección no se renderiza. Los módulos restantes conservan su comportamiento actual.
- **RF-45 (Consulta sin conexión):** DESPUÉS de abrir vistas de `/horario` en línea, EL SISTEMA permite volver a consultar las vistas GET ya abiertas sin conexión mediante una caché propia del service worker (`panel-familiar-schedule-v1`, estrategia network-first para documento y RSC por URL+query). Nunca cachea `POST`, API ni llamadas a Supabase. En modo offline las escrituras fallan con mensaje claro en español y no simulan éxito. Al cerrar sesión se limpian las cachés locales de Horario y Estudio.
- **RF-46 (Autorización y validación en servidor/base de datos):** TODA lectura o mutación de datos de Horario valida en la base de datos al usuario activo, su nivel del módulo (`has_module_access`) y las reglas de estado/ventana, mediante RLS de solo lectura y RPC `security definer` con `auth.uid()`; las escrituras directas de clientes están revocadas. Las Server Actions validan además con Zod y guardas de servidor, revalidan las rutas afectadas y devuelven mensajes seguros en español sin exponer errores crudos. Un intento directo de un usuario `Lector`/`Sin acceso` a una RPC o tabla no autorizada se rechaza.

## Requisitos no funcionales

- **Mobile-first:** vista principal en `390×844`, una mano, controles táctiles de al menos 44 px. Sin desbordes horizontales de página; solo la cuadrícula del mapa tiene desplazamiento horizontal intencional. Estado, tipo y cumplimiento no se comunican solo con color.
- **Diseño:** tokens en tres capas (`src/styles/tokens.css`), sin hex sueltos en componentes; Source Serif 4 (400) para titulares e Inter para cuerpo; máximo una tarjeta de acento durazno por vista; radios y espaciados del design system; tema claro.
- **Idioma y fechas:** toda la interfaz, validaciones y mensajes en español; fechas y horas en `America/Bogota`; semanas de lunes a domingo; horas mostradas en formato de 12 horas con `a. m.`/`p. m.`; fechas `YYYY-MM-DD` internamente.
- **Estados de interfaz:** carga (skeleton), vacío, error y éxito explícitos y en español en todas las vistas y formularios.
- **Persistencia y RLS:** RLS activo en todas las tablas de Horario; permisos aplicados en base de datos; sin `service_role` en cliente; variables de entorno nunca expuestas.
- **PWA/offline:** consulta offline de vistas ya abiertas; limpieza al cerrar sesión; service worker propio sin dependencias nuevas.
- **Dependencias:** sin librerías nuevas; se reutilizan Next 16, React 19, Zod 4, Lucide y los componentes existentes.

## Casos límite

- Semana que cruza mes o año: pertenece a su lunes; el parámetro `semana` inválido se normaliza a la semana actual y el `semestre` inválido al semestre actual.
- Límite de 7 días en Bogotá: una ocurrencia del lunes puede marcarse hasta el final del lunes siguiente (23:59:59 local); un segundo después ya es `no cumplida` y cerrada. No hay horario de verano en Bogotá.
- Edición de serie fija el mismo día en que la ocurrencia de hoy ya está cumplida o saltada: se conserva esa ocurrencia y el nuevo patrón empieza al día siguiente.
- Reprogramar una ocurrencia a un día donde el patrón ya genera la misma actividad: se rechaza para evitar duplicados; la generación automática tampoco duplica fechas ya ocupadas por una ocurrencia movida.
- Ocurrencia pasada reprogramada a fecha futura: conserva su fecha original para el historial y el generador no recrea la fecha original.
- Actividad fija sin ocurrencias cumplidas/saltadas ni historial pasado: se permite cambiar tipo; una vez hay historial o marcas, se bloquea el cambio de tipo.
- Actividad variable con ocurrencia cumplida, saltada o vencida fuera de gracia: queda en solo lectura.
- Actividad archivada: no aparece en Semana ni Pendientes nuevas, no genera ocurrencias futuras, pero sus ocurrencias históricas siguen en el mapa.
- Una semana/semestre cuyas ocurrencias están todas saltadas o no tiene programadas: denominador cero → `Sin datos`, nunca división por cero ni 0 % engañoso.
- Responsable desactivado o que pierde acceso a Horario: conserva la fila histórica de asignación, pero no puede marcar ocurrencias; un editor puede editar la actividad para reasignar mientras sea editable.
- Responsable duplicado en el formulario: se rechaza o deduplica antes de guardar; nunca se crean filas duplicadas.
- Título muy largo, notas > 2000, hora inválida, duración fuera de las opciones, semana sin días o fecha variable inválida: rechazo con mensaje claro en español.
- Dos actividades simultáneas de responsables distintos: no se marcan como cruce; sí cuando comparten al menos un responsable. Actividades sin hora no generan cruce horario.
- Actividad fija sin hora, o variable sin fecha: se muestran correctamente en semana/pendientes; sin fecha no aparece en mapa hasta tener ocurrencia.
- Fecha de detalle sin ocurrencia para esa actividad: aviso amigable con enlace a la semana; nunca error 500.
- Usuario `Lector` responsable intenta desmarcar, saltar, reprogramar, editar, archivar o mover: rechazo en servidor/base de datos.
- Usuario `Sin acceso` intenta abrir `/horario`, `/horario/mapa`, `/horario/pendientes` o invocar RPC directamente: rechazo y redirección/aviso según corresponda.
- Escritura sin conexión: error visible en español, sin cambios optimistas falsos; la vista cacheada sigue siendo de solo lectura.
- Cierre de sesión con vistas de Horario y Estudio abiertas: ambas cachés locales se eliminan.

## Fuera de alcance

- Notificaciones push y el campo/entrega de recordatorios del PRD (queda para Fase 4); no se muestra un campo de recordatorio inactivo.
- Registro, edición o sincronización sin conexión (solo lectura offline).
- Tema oscuro o variante oscura del mapa de calor.
- Recurrencia por intervalos, mensual, fechas de fin personalizadas o excepciones masivas; esta fase solo maneja días de la semana, una fecha variable, saltos y reprogramaciones por ocurrencia.
- Arrastrar y soltar táctil avanzado; en celular se usa seleccionar día destino + `Pasar` (el arrastre con ratón es opcional y no requisito).
- Varios horarios, multi-hogar, integraciones de calendario externo, analíticas o exportación.
- Módulos Finanzas y Estudio bíblico (sus reglas viven en sus specs; solo se mantiene la integración de navegación y Hoy ya existente).

## Criterios de finalización

- `spec.md`, `plan.md` y `tasks.md` aprobados por el administrador antes de escribir código.
- Migraciones de Horario aplicadas en Supabase remoto con RLS activo y RPCs probadas para `Sin acceso`, `Lector`, `Lector` responsable, `Editor` y `Administrador`.
- Pruebas unitarias en verde para fechas/semanas/semestres en Bogotá, regla de 7 días, fórmula y estados del mapa, cruces de horario, validadores Zod y reglas de edición hacia adelante.
- `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build` en verde.
- E2E móvil `390×844` sobre build de producción: crear fija/variable/sin fecha, editar serie conservando mapa, archivar conservando historial, marcar como `Lector` responsable, rechazar `Lector`/`Sin acceso`, saltar, reprogramar, mover pendientes, resumen semanal, mapa general y por actividad con fórmula, integración en `Hoy` y barra inferior, recarga offline de una vista de Horario y limpieza de cachés al cerrar sesión.
- Datos temporales de prueba eliminados y `MEMORY.md` actualizado al cerrar.
