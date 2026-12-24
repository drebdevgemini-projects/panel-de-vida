# Spec 003 — Estudio bíblico

Estado: aprobada para implementación (Fase 2)

## Contexto y objetivo
La familia necesita un solo programa de estudio bíblico compartido, consultable desde el celular y disponible sin conexión para leerlo durante la sesión. El módulo guarda una biblioteca de temas con enlaces al contenido oficial y notas propias, propone el plan mensual por categorías, permite al administrador armar las sesiones y archiva los temas abordados sin borrar historial.

## Usuarios y permisos
- **Administrador:** ve todo el módulo, genera/regenera y ajusta el plan del mes, arma y edita sesiones, asigna responsables y marca sesiones como abordadas. También puede crear y editar temas.
- **Editor:** consulta el programa, el plan, la biblioteca y el historial; agrega y edita temas y enlaces de la biblioteca. No gestiona el plan ni arma sesiones.
- **Lector:** consulta programa, plan, biblioteca e historial; no escribe.
- **Sin acceso:** el módulo no aparece y RLS bloquea toda lectura o escritura de sus tablas.

## Requisitos funcionales
- **RF-17 (Biblioteca de temas):** CUANDO un usuario con acceso al módulo abre la biblioteca, EL SISTEMA muestra los temas agrupables por categoría fija, con título, categoría, lectura o cita opcional, notas, enlaces y estado (`guardado`, `programado`, `abordado`), y permite buscar y filtrar por estado.
- **RF-18 (Agregar tema):** CUANDO un `Editor` o `Administrador` guarda un tema con título, categoría y al menos un enlace oficial de `jw.org`, EL SISTEMA crea el tema en estado `guardado`. La validación también se aplica en el servidor.
- **RF-19 (Categorías fijas):** EL SISTEMA usa exactamente las categorías `JW Broadcasting`, `Jehová`, `Jesús`, `Organización`, `Historia y ciencia`, `Cualidades`, `Servicio` y `Familia`.
- **RF-20 (Protección de contenido):** EL SISTEMA solo almacena enlaces `http(s)` a dominios de `jw.org` y notas propias; no copia textos, videos ni medios oficiales.
- **RF-21 (Plan mensual):** CUANDO el Administrador genera o regenera el plan de un mes, EL SISTEMA calcula las semanas por el lunes de cada semana (la semana pertenece al mes de su lunes) y propone una categoría por semana: `JW Broadcasting` en la semana 1 o 2 y las otras siete categorías rotando desde la que lleva más tiempo sin verse.
- **RF-22 (Ajuste del plan):** El Administrador puede cambiar la categoría de una semana del plan. `JW Broadcasting` debe permanecer en la semana 1 o 2; moverlo entre esas dos semanas intercambia la categoría de la otra. Una semana con sesión armada no cambia de categoría.
- **RF-23 (Aviso preventivo):** SI una semana del plan pertenece a una categoría sin temas disponibles en la biblioteca, EL SISTEMA muestra un aviso preventivo.
- **RF-24 (Armar sesión):** CUANDO el Administrador elige un tema disponible de la categoría de una semana y completa al menos una sección con texto o enlaces, EL SISTEMA crea la sesión con fecha dentro de esa semana y secciones opcionales `1. Discurso o video`, `2. Preguntas` y `3. Interactivo`, cada una con responsable opcional.
- **RF-25 (Secciones vacías):** EL SISTEMA no almacena ni muestra secciones vacías; toda sesión requiere al menos una sección con contenido (texto o enlaces).
- **RF-26 (Programa de lectura):** CUALQUIER usuario con acceso al módulo puede abrir el programa de una sesión y leer una vista limpia con tema, categoría, lectura, fecha, enlaces oficiales y solo las secciones con contenido. Los enlaces de sección solo admiten texto y enlaces.
- **RF-27 (Marcar abordado y archivar):** CUANDO el Administrador marca una sesión como abordada, EL SISTEMA la registra como realizada y archiva el tema asociado sin eliminarlo.
- **RF-28 (Historial):** EL SISTEMA muestra las sesiones realizadas y los temas abordados, conservando acceso de lectura a su programa.
- **RF-29 (Consulta sin conexión):** DESPUÉS de abrir el programa o el módulo en línea, EL SISTEMA permite volver a consultar las vistas de Estudio bíblico sin conexión mediante caché del service worker. Al cerrar sesión se limpia esa caché local.

## Requisitos no funcionales
- Mobile-first en `390×844`, sin desbordes horizontales, controles táctiles de al menos 44 px, textos en español y fechas en `America/Bogota`.
- Permisos aplicados en servidor y RLS; nunca solo ocultando botones.
- Estados explícitos de carga, vacío, error y éxito en español.
- Sin dependencias nuevas.

## Casos límite
- Mes con cinco lunes: el plan incluye las cinco semanas.
- Categoría sin temas guardados: la semana se muestra con aviso y no se puede armar sesión hasta agregar un tema.
- Semana con sesión armada: no se puede cambiar su categoría ni regenerar el plan completo del mes.
- Tema archivado o ya programado: no se ofrece para nuevas sesiones ni se edita.
- Enlace con dominio distinto de `jw.org`, URL inválida o sin enlace: rechazo con mensaje claro.
- Sesión sin ninguna sección con contenido: rechazo con mensaje claro.
- Usuario sin permiso de escritura que intenta invocar acciones de temas, plan o sesiones: rechazo en servidor.

## Fuera de alcance
- Copiar o alojar contenido oficial, descargar medios o transcripciones.
- Notificaciones push, recordatorios y edición/registro sin conexión (fases posteriores).
- Plan multi-hogar o más de un programa simultáneo.

## Criterios de finalización
- Migración aplicada en Supabase con RLS y privilegios verificados para `Sin acceso`, `Lector`, `Editor` y `Administrador`.
- Pruebas unitarias de validadores, fechas, rotación, ajuste de plan y secciones en verde.
- Flujo E2E móvil: admin genera plan, agrega tema, arma sesión, lee programa, marca abordado, consulta historial y biblioteca archivada; editor agrega tema; lector solo consulta; sin acceso queda bloqueado.
- Recarga del programa sin conexión sirve la vista desde caché; cerrar sesión la limpia.
