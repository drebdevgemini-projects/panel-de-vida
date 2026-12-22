# PRD — Panel de vida familiar

**Versión:** 1.0 · **Fecha:** 22 de diciembre de 2026 · **Propietario:** David

## 1. Resumen y objetivo
Aplicación web progresiva (PWA) para una familia de ~5 personas que centraliza tres módulos en un solo lugar: **horario semanal compartido**, **estudio bíblico familiar** y **finanzas del hogar en pesos colombianos (COP)**.

El mayor riesgo es el alcance (tres apps en una). Se construye por fases estrictas y no se avanza al siguiente módulo hasta que la familia utilice de verdad el anterior en sus celulares.

## 2. Stack técnico y arquitectura base
- **Frontend / Fullstack:** Next.js (App Router), React, TypeScript, Tailwind CSS y shadcn/ui.
- **Base de datos y autenticación:** Supabase (Postgres con **Row Level Security / RLS** activo en todas las tablas + Auth).
- **Despliegue:** Vercel.
- **PWA / Offline v1:** Instalable en Android y iPhone. En la v1 permite **consultar sin conexión** el horario semanal y el programa de estudio (caché local). El registro offline con sincronización queda para la Fase 4.
- **Seguridad:** Los permisos se validan siempre en servidor/RLS (nunca solo ocultando botones). Las llaves de servicio (`service_role`) y tokens viven exclusivamente en variables de entorno del servidor (`.env.local` / Vercel).

## 3. Usuarios, acceso y permisos

### 3.1 Gestión de usuarios (decisión confirmada)
- **El administrador crea manualmente las cuentas** de los familiares (correo o identificador + contraseña temporal) y les entrega la clave. No hay registro abierto ni flujo obligatorio de invitación por correo.
- El usuario inicia sesión con su propia cuenta y mantiene la sesión recordada.
- El administrador puede **desactivar** cuentas (conservando el historial) y **restablecer contraseñas** cuando alguien la olvide.
- *(Supuesto explícito)* Para que el admin cree usuarios y cambie contraseñas desde el panel sin exponer privilegios, se usa un Route Handler / Server Action protegido que valida primero que el llamante es `admin` antes de usar el cliente de servidor con `service_role`.

### 3.2 Niveles de permiso por módulo
Cada usuario tiene un nivel independiente por módulo:

| Nivel | Puede |
| --- | --- |
| **Sin acceso** | El módulo no aparece en la UI y RLS bloquea lecturas y escrituras |
| **Lector** | Solo consultar datos del módulo |
| **Editor** | Ver, crear, modificar y eliminar dentro de las reglas del módulo |

El **Administrador** es un rol aparte: crea/desactiva usuarios, asigna la matriz usuario × módulo, arma el programa de Estudio bíblico y ejecuta el cierre de mes en Finanzas.

### 3.3 Excepciones explícitas de permiso
- **Horario semanal:** Quien sea asignado como responsable de una actividad puede **marcarla como hecha** aunque solo tenga nivel `Lector` en Horario. No puede saltarla, reprogramarla ni editarla (eso requiere `Editor` o `Admin`).
- **Estudio bíblico:** Solo `Admin` arma la sesión y gestiona el plan del mes. `Editores` pueden agregar/editar temas y enlaces en la biblioteca.
- **Finanzas:** El **cierre de mes** es **100 % manual** y **solo el Administrador** puede ejecutarlo.

## 4. Pantallas generales

| Pantalla | Funcionalidades |
| --- | --- |
| **Acceso** | Inicio de sesión, sesión recordada, aviso para contactar al admin en caso de olvidar la clave |
| **Hoy (inicio)** | Resumen diario: actividades del día, saldo disponible del mes y próximo estudio (solo muestra módulos con acceso) |
| **Usuarios y permisos** | Solo Admin: crear usuario, asignar clave temporal, desactivar, matriz usuario × módulo |
| **Ajustes** | Perfil (cambio de propia clave), preferencias de notificaciones (Fase 4), guía de instalación PWA, exportar datos |

## 5. Módulo 1: Horario semanal (Fase 1)
Un solo horario compartido por toda la familia. Actividades y tareas son una sola entidad.

### 5.1 Pantallas y funcionalidades
- **Semana:** Vista por día o semana, distinción visual (color) entre actividades **fijas** (recurrentes) y **variables** (fecha única), filtro por persona y aviso visual de cruces de horario.
- **Crear / editar:** Título, hora opcional, tipo fija (días de repetición) o variable (una fecha), responsables (uno o varios), recordatorio opcional.
- **Detalle:** Marcar como hecha (basta una persona), reprogramar, cambiar o **saltar solo esta semana** sin modificar la serie.
- **Pendientes:** Lista de actividades sin fecha o sin cumplir para arrastrarlas (o moverlas en móvil) a un día.
- **Resumen semanal:** Lo cumplido y lo que pasa a la semana siguiente.

### 5.2 Mapa de calor semestral
- Selector de semestre: **Enero–Junio** y **Julio–Diciembre**.
- **Vista general:** Filas = actividades recurrentes; columnas = semanas; intensidad del color = porcentaje cumplido esa semana.
- **Vista por actividad:** Columnas = semanas; filas = días programados; cada casilla = `cumplida`, `no cumplida`, `saltada` o `futura`.
- **Fórmula:** `cumplimiento = cumplidas ÷ (programadas − saltadas)`. Lo saltado no castiga.
- **Reglas temporales:**
  - Lo que no se marque en **7 días** desde su fecha programada pasa automáticamente a `no cumplida`.
  - Editar una actividad recurrente solo afecta hacia adelante; el historial se conserva intacto.
  - En celular, la cuadrícula tiene desplazamiento horizontal y muestra primero las semanas recientes.

## 6. Módulo 2: Estudio bíblico (Fase 2)
Un solo programa familiar. Categorías fijas: `JW Broadcasting`, `Jehová`, `Jesús`, `Organización`, `Historia y ciencia`, `Cualidades`, `Servicio` y `Familia`.

### 6.1 Pantallas y funcionalidades
- **Biblioteca de temas:** Temas y enlaces por categoría, buscador, estado (`guardado`, `programado`, `abordado`). Los temas abordados se **archivan** (no se borran).
- **Agregar tema:** Título, categoría, enlaces al contenido oficial (sin copiar texto ni medios), notas.
- **Plan del mes:** La app propone una categoría por semana; el admin puede cambiar o regenerar la propuesta.
- **Armar sesión (solo Admin):** Elegir un tema de la categoría y completar secciones: `1. Discurso o video`, `2. Preguntas`, `3. Interactivo` (solo texto y enlaces, p. ej. instrucciones de *Quién soy* o *Quién dijo*). Permite asignar un responsable por sección.
- **Programa:** Vista limpia de lectura para usar durante la sesión.
- **Historial:** Sesiones realizadas y temas abordados.

### 6.2 Reglas del plan
- `JW Broadcasting` cae siempre en la semana **1 o 2** del mes.
- Las demás semanas rotan entre las otras 7 categorías, empezando por la que lleva más tiempo sin verse (~cada 2 meses).
- Una semana pertenece al mes en que cae su **lunes** (algunos meses tendrán 5 semanas).
- Las secciones vacías se ocultan en la vista de programa, pero toda sesión requiere al menos una sección.
- Si una categoría no tiene temas `guardados`, la app muestra un aviso preventivo.

## 7. Módulo 3: Finanzas (Fase 3)
Un solo presupuesto del hogar en **COP** (enteros, sin centavos), con cuentas, ahorros y deudas.

### 7.1 Pantallas y funcionalidades
- **Resumen del mes:** Ingresos, gastos, saldo, disponible por categoría y alertas visuales al **80 %** y **100 %**.
- **Presupuesto:** Montos por categoría, descuento por excesos del mes anterior, disponible total, acción de copiar el mes anterior.
- **Registrar movimiento:** Tipo (`ingreso`, `gasto`, `transferencia`, `pago de deuda`), monto, categoría, fecha, cuenta(s) y nota.
- **Movimientos:** Lista con búsqueda y filtros; editar o anular únicamente en el **mes abierto**.
- **Cuentas y ahorros:** Saldo actual de cada cuenta y ahorro, transferencias entre ellas.
- **Deudas:** Saldo pendiente, cuota, fecha de pago e historial de abonos.
- **Cerrar mes (solo Admin, 100 % manual):** Elegir fecha de cierre, revisar resumen de sobrantes que pasarán a `Ahorro`, confirmar cierre y abrir el mes siguiente.
- **Reportes:** Resumen de movimientos, estado financiero (`cuentas + ahorros − deudas`), historial mensual y exportación a texto plano.

### 7.2 Reglas contables obligatorias
- Al cerrar el mes, lo no gastado en cada categoría pasa a la categoría `Ahorro`. **No cuenta como ingreso nuevo.**
- Lo gastado de más en una categoría se descuenta automáticamente de esa misma categoría en el mes siguiente.
- **Un mes cerrado no se reabre.** Un gasto olvidado entra como ajuste en el mes abierto indicando el `mes_origen`.
- Pasar dinero a un ahorro es una **transferencia**, no un gasto.
- En un pago de deuda, el **capital** reduce la deuda y el **interés** se registra como gasto.
- Debe existir una categoría fija de **`Imprevistos`** para gastos no presupuestados.

## 8. Orden de fases y criterios de salida

1. **Fase 1 — Acceso, permisos, Horario semanal y mapa de calor.**
   - *Criterio para avanzar:* las cuentas familiares están creadas, la app está instalada en sus celulares y usan el horario real durante al menos 1–2 semanas.
2. **Fase 2 — Estudio bíblico.**
   - *Criterio para avanzar:* al menos 1–2 sesiones familiares realizadas usando la vista de programa (incluyendo lectura offline).
3. **Fase 3 — Finanzas.**
   - *Criterio para avanzar:* al menos un ciclo mensual completo registrado y cerrado manualmente por el administrador.
4. **Fase 4 — Mejoras futuras.**
   - Notificaciones push (recordando que en iPhone requieren instalar la PWA en pantalla de inicio), reportes avanzados y registro sin conexión con sincronización.

## 9. Fuera de alcance en v1 (no adelantar)
- Multi-hogar o multi-familia (la app es para un único hogar).
- Integraciones bancarias automáticas o importación de extractos.
- Copiar, descargar o alojar contenido protegido en Estudio bíblico.
- Registro y edición offline con resolución de conflictos (solo lectura offline en v1).
- Auto-registro de usuarios o invitaciones automáticas por correo.

## 10. Supuestos explícitos
- **Zona horaria:** Todas las fechas y la regla de los 7 días del mapa de calor usan la hora local (`America/Bogota`).
- **Formato de moneda:** Pesos colombianos (`COP`) sin decimales (`$ 1.250.000`).
- **Arreglo de semanas:** La semana inicia el **lunes** y termina el **domingo** en todos los módulos.
- **Inicio de pruebas:** Antes de cargar datos reales, el administrador crea al menos una cuenta de prueba con rol `Lector` para validar que las políticas RLS bloquean escrituras no autorizadas.