# Brief: PWA Panel de vida familiar

David · 22 de diciembre de 2026 · Borrador

## Resumen

Una PWA para unas 5 personas de una familia, con tres módulos: horario semanal, finanzas personales y estudio bíblico. El administrador define qué ve y qué puede hacer cada usuario en cada módulo.

El mayor riesgo es el tamaño: son tres aplicaciones en una. Conviene construirla por fases y no pasar a la siguiente hasta que la familia use de verdad la anterior.

## Decisiones confirmadas

- El horario semanal es uno solo, compartido por la familia.
- El presupuesto es un solo presupuesto del hogar, en pesos colombianos, con cuentas, ahorros y deudas.
- El programa de estudio es uno solo para toda la familia y siempre lo arma el admin.
- Cada usuario entra con su propia cuenta y usa sobre todo el celular.

## Usuarios y permisos

Propongo tres niveles por módulo, no dos. Con solo editor y lector, todos verían al menos Estudio bíblico.

| Nivel | Puede |
| --- | --- |
| Sin acceso | El módulo no aparece |
| Lector | Ver |
| Editor | Ver, crear, modificar y eliminar |

El administrador es aparte: invita usuarios, asigna permisos y arma el programa de estudio. Propuesta: quien es responsable de una actividad puede marcarla como hecha aunque solo sea lector.

## Pantallas generales

| Pantalla | Funcionalidades |
| --- | --- |
| Acceso | Invitación del admin, inicio de sesión, recuperar contraseña, sesión recordada |
| Hoy (inicio) | Actividades y tareas del día, saldo disponible del mes, próximo estudio; solo muestra los módulos permitidos |
| Usuarios y permisos | Invitar, desactivar, matriz usuario por módulo |
| Ajustes | Perfil, notificaciones, instalar la app, exportar datos |

## Módulo 1: Horario semanal

| Pantalla | Funcionalidades |
| --- | --- |
| Semana | Horario compartido por día o semana, fijas y variables con distinto color, filtro por persona, aviso de cruces |
| Crear o editar | Título, hora opcional, fija (se repite) o variable (una fecha), responsables, recordatorio opcional |
| Detalle | Marcar como hecha (basta una persona), reprogramar, cambiar o saltar solo esta semana sin tocar la serie |
| Pendientes | Actividades sin fecha o sin cumplir, para arrastrarlas a un día |
| Mapa de calor | Cumplimiento semestral de las actividades recurrentes, con vista general y por actividad |

Actividades y tareas son lo mismo: un solo tipo, que se puede marcar como hecho. Un resumen semanal muestra lo cumplido y lo que pasa a la semana siguiente.

### Mapa de calor semestral

- Vista general: una fila por actividad recurrente y una columna por semana. La intensidad del color es el porcentaje cumplido esa semana.
- Vista por actividad: columnas por semana y filas por día programado. Cada casilla es cumplida, no cumplida, saltada o futura.
- Cumplimiento = cumplidas ÷ (programadas − saltadas). Lo saltado no castiga.
- Semestres de enero a junio y de julio a diciembre, con selector.
- Lo que no se marque en 7 días queda como no cumplido.
- Cambiar una actividad solo afecta hacia adelante; el historial se conserva.
- En celular la cuadrícula se desliza de lado y muestra primero las semanas recientes.

## Módulo 2: Finanzas

| Pantalla | Funcionalidades |
| --- | --- |
| Resumen del mes | Ingresos, gastos, saldo, disponible por categoría y alerta al 80 % y 100 % |
| Presupuesto | Montos por categoría, descuento por excesos del mes anterior, disponible total, copiar el mes anterior |
| Registrar movimiento | Ingreso, gasto, transferencia o pago de deuda; monto, categoría, fecha, cuenta, nota |
| Movimientos | Lista con búsqueda y filtros, editar o anular en el mes abierto |
| Cuentas y ahorros | Saldo de cada cuenta y ahorro, transferencias entre ellas |
| Deudas | Saldo pendiente, cuota, fecha de pago, historial de abonos |
| Cerrar mes | Elegir fecha de cierre, pasar los sobrantes a Ahorro, confirmar y abrir el siguiente |
| Reportes | Resumen de movimientos, estado financiero (cuentas + ahorros − deudas), historial, exportar a texto plano. |

Reglas:

- Al cerrar el mes, lo no gastado en cada categoría pasa a la categoría Ahorro. No cuenta como ingreso nuevo.
- Lo gastado de más se descuenta de la misma categoría el mes siguiente.
- Un mes cerrado no se reabre. Un gasto olvidado entra como ajuste en el mes abierto, indicando el mes original.
- Pasar dinero a un ahorro es una transferencia, no un gasto.
- En un pago de deuda, el capital reduce la deuda y el interés es un gasto.
- Debe existir una categoría de imprevistos para lo no presupuestado.

## Módulo 3: Estudio bíblico

Categorías: JW Broadcasting, Jehová, Jesús, Organización, Historia y ciencia, Cualidades, Servicio y Familia.

| Pantalla | Funcionalidades |
| --- | --- |
| Biblioteca de temas | Temas y enlaces por categoría, buscador, estado (guardado, programado, abordado) |
| Agregar tema | Título, categoría, enlaces, notas |
| Plan del mes | La app propone una categoría por semana; el admin puede cambiar o regenerar |
| Armar sesión | Solo admin: elegir un tema de la categoría y completar las secciones deseadas |
| Programa | Vista limpia para usar durante la sesión: 1. Discurso o video, 2. Preguntas, 3. Interactivo |
| Historial | Sesiones realizadas y temas abordados |

Reglas de la propuesta:

- JW Broadcasting cae siempre en la semana 1 o 2.
- Las demás semanas rotan entre las otras siete categorías, empezando por la que lleva más tiempo sin verse. Cada una saldrá aproximadamente cada dos meses.
- Una semana pertenece al mes en que cae su lunes; algunos meses tendrán cinco.
- Las secciones vacías no aparecen, pero el programa necesita al menos una.
- Si una categoría no tiene temas guardados, la app avisa con anticipación.

Los editores pueden agregar temas y enlaces. El Interactivo es solo texto y enlaces, por ejemplo las instrucciones de Quién soy o Quién dijo. Mejoras: archivar los temas abordados en lugar de borrarlos y asignar un responsable a cada sección. La app guarda enlaces al contenido oficial, sin copiarlo.

## Aspectos técnicos

- PWA instalable, con una base de datos en la nube que aplique los permisos en el servidor, por ejemplo Supabase o Firebase. Ocultar botones no protege los datos.
- Apps Script no es buena base para esta app: sus aplicaciones web no permiten instalarse bien como PWA ni trabajar sin conexión.
- Sin conexión en la primera versión: consultar el horario y el programa. Registrar sin conexión y sincronizar puede venir después.
- Las notificaciones en iPhone solo funcionan si la app está instalada en la pantalla de inicio.

## Fases

1. Acceso, permisos, horario semanal y mapa de calor.
2. Estudio bíblico.
3. Finanzas con presupuesto, movimientos, cuentas, deudas y cierre.
4. Notificaciones, reportes avanzados y registro sin conexión.

Si las finanzas son la necesidad más urgente, pueden ir de primeras.
