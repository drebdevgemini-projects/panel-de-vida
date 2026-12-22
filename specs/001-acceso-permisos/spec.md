# Spec 001 — Acceso, usuarios y permisos
Estado: aprobada

## Contexto y objetivo
La familia (~5 personas) necesita entrar de forma segura a un panel privado donde cada integrante vea y modifique únicamente los módulos que le corresponden. Esta especificación establece el acceso individual con cuentas gestionadas por el administrador, el cambio obligatorio de contraseña temporal, la matriz de permisos por módulo y la pantalla inicial adaptada a cada usuario, sirviendo como base antes de construir cualquier módulo funcional.

## Usuarios
- **Administrador:** gestiona cuentas (crear, desactivar, reactivar, restablecer contraseñas) y define los permisos por módulo. Aparece en la matriz como fila fija `Admin (fijo)`.
- **Usuario familiar (activo):** accede a su cuenta desde el celular, cambia su contraseña temporal en el primer ingreso, consulta la pantalla **Hoy** y usa únicamente los módulos autorizados.
- **Usuario desactivado:** pierde acceso a la aplicación sin que se pierda su historial previo, y puede ser reactivado por el administrador.

## Historias de usuario
- **HU-1.** Como **administrador**, quiero crear las cuentas de mis familiares y entregarles una contraseña temporal para controlar quién entra sin depender de invitaciones por correo.
- **HU-2.** Como **administrador**, quiero asignar un nivel de permiso independiente (`Sin acceso`, `Lector`, `Editor`) a cada persona en cada módulo para proteger la información familiar.
- **HU-3.** Como **administrador**, quiero restablecer la contraseña, desactivar o reactivar a un usuario para mantener el control de acceso sin borrar registros históricos.
- **HU-4.** Como **usuario familiar**, quiero iniciar sesión en mi celular y que la sesión se mantenga abierta para consultar el panel rápidamente todos los días.
- **HU-5.** Como **usuario familiar**, quiero ver en la pantalla **Hoy** únicamente los módulos a los que tengo acceso para no ver secciones vacías ni restringidas.
- **HU-6.** Como **usuario familiar**, quiero cambiar mi contraseña temporal al entrar por primera vez (y poder cambiarla después en **Ajustes**) para usar una clave personal.

## Definiciones
- **Módulos del sistema:** `Horario semanal`, `Estudio bíblico` y `Finanzas`.
- **Niveles de permiso por módulo:**
  - `Sin acceso`: el módulo no aparece en la interfaz y el sistema bloquea toda lectura o escritura de sus datos.
  - `Lector`: permite únicamente consultar datos del módulo (salvo excepciones explícitas definidas en la spec de cada módulo).
  - `Editor`: permite ver, crear, modificar y eliminar datos dentro de las reglas del módulo.
- **Administrador:** rol global independiente de la matriz de módulos; tiene control total de usuarios y permisos y se muestra como `Admin (fijo)`.
- **Identificador de acceso:** correo electrónico. Si algún familiar no tiene correo propio, el administrador usa un alias interno (p. ej. `nombre@familia.local`).
- **Política de contraseña:** mínimo **8 caracteres**.
- **Cuenta desactivada:** cuenta que conserva su identidad e historial en el sistema, pero no puede iniciar sesión ni mantener sesiones activas.

## Requisitos funcionales
- **RF-1 (Inicio de sesión):** CUANDO un usuario activo ingresa su correo/alias y contraseña correctos, EL SISTEMA inicia su sesión, mantiene la sesión recordada en el dispositivo y lo redirige a **Hoy** (o al cambio obligatorio de contraseña si aplica `RF-15`).
- **RF-2 (Credenciales inválidas):** SI un usuario ingresa credenciales incorrectas o vacías, ENTONCES EL SISTEMA rechaza el acceso y muestra un mensaje claro y genérico en español sin revelar si el usuario existe.
- **RF-3 (Recuperación de clave):** EL SISTEMA muestra en la pantalla de **Acceso** un aviso indicando que, en caso de olvidar la contraseña, debe contactar al administrador para su restablecimiento.
- **RF-4 (Cierre de sesión):** CUANDO un usuario cierra sesión desde **Ajustes**, EL SISTEMA invalida su sesión en el dispositivo y lo redirige a **Acceso**.
- **RF-5 (Creación manual de cuentas):** CUANDO el administrador crea un usuario con nombre visible, correo/alias y contraseña temporal (mínimo 8 caracteres), EL SISTEMA registra la cuenta como activa, marca pendiente el cambio obligatorio de clave y le asigna `Sin acceso` en todos los módulos por defecto.
- **RF-6 (Asignación de permisos):** CUANDO el administrador modifica el nivel de un usuario en un módulo (`Sin acceso`, `Lector` o `Editor`), EL SISTEMA guarda el cambio y lo aplica tanto en la interfaz como en las validaciones del servidor. En la matriz, la cuenta del administrador se muestra como `Admin (fijo)`.
- **RF-7 (Protección del rol administrador):** SI un usuario sin rol de administrador intenta acceder a la pantalla o a las acciones de **Usuarios y permisos**, ENTONCES EL SISTEMA deniega el acceso y la operación.
- **RF-8 (Restablecimiento de contraseña por admin):** CUANDO el administrador asigna una nueva contraseña temporal a un usuario (mínimo 8 caracteres), EL SISTEMA actualiza sus credenciales y vuelve a marcar pendiente el cambio obligatorio de clave en el siguiente inicio de sesión.
- **RF-9 (Desactivación de usuario):** CUANDO el administrador desactiva una cuenta, EL SISTEMA bloquea nuevos inicios de sesión de esa persona, invalida sus sesiones activas y conserva íntegros todos sus registros históricos.
- **RF-10 (Cambio de contraseña propia):** CUANDO un usuario autenticado cambia su contraseña en **Ajustes** confirmando la nueva clave (mínimo 8 caracteres), EL SISTEMA actualiza sus credenciales sin cerrar las sesiones de otros familiares.
- **RF-11 (Pantalla Hoy filtrada por permisos):** MIENTRAS un usuario navegue la pantalla **Hoy**, EL SISTEMA muestra únicamente los resúmenes y accesos directos de los módulos donde tenga nivel `Lector` o `Editor`.
- **RF-12 (Validación de acceso en servidor):** EL SISTEMA rechaza en el servidor cualquier consulta o modificación de un módulo para el cual el usuario no posea el nivel de permiso requerido, independientemente de lo que se envíe desde el cliente.
- **RF-13 (Guía de instalación):** EL SISTEMA muestra en **Ajustes** instrucciones breves para instalar la aplicación en la pantalla de inicio en Android y iPhone.
- **RF-14 (Reactivación de usuario):** CUANDO el administrador reactiva una cuenta previamente desactivada, EL SISTEMA habilita nuevamente su inicio de sesión conservando su historial y manteniendo los permisos que tenga configurados en la matriz.
- **RF-15 (Cambio obligatorio de contraseña temporal):** MIENTRAS un usuario tenga marcada una contraseña temporal pendiente de cambio, EL SISTEMA impide acceder a **Hoy** y a cualquier módulo, y lo dirige únicamente a la pantalla de creación de contraseña personal (mínimo 8 caracteres y distinta de la temporal).
- **RF-16 (Reacción ante pérdida de permiso en sesión abierta):** SI durante una sesión abierta una petición al servidor devuelve acceso denegado (`403` / permiso revocado), ENTONCES EL SISTEMA refresca los permisos actuales del usuario y lo redirige a **Hoy** con un aviso breve.

## Requisitos no funcionales
- **Seguridad:** los permisos y el rol de administrador se hacen cumplir siempre en el servidor; las contraseñas nunca se muestran en texto plano tras ser guardadas ni se exponen errores crudos del servidor en la interfaz.
- **Estados de interfaz:** las pantallas manejan explícitamente estados de carga, vacío, error y éxito en español.
- **Usabilidad móvil:** diseño *mobile-first* pensado para uso con una mano, con controles táctiles de al menos 44 px de alto.
- **Instalabilidad:** la aplicación debe poder instalarse como PWA en Android y iPhone.

## Casos límite
- El administrador intenta desactivar su propia cuenta o quitarse el rol de administrador: el sistema lo impide para evitar que el hogar quede sin administrador.
- Se intenta crear un usuario con un correo/alias ya existente (incluso si está desactivado): el sistema rechaza el duplicado e indica cómo reactivarlo o elegir otro.
- Un usuario con nivel `Sin acceso` en los tres módulos inicia sesión (y ya cambió su clave temporal): el sistema muestra **Hoy** con un estado vacío amable indicando que aún no tiene módulos asignados.
- Un usuario es desactivado o baja de permiso mientras tiene la sesión abierta: en su siguiente solicitud al servidor se aplica la nueva restricción (`RF-16`).
- Cambio de clave con menos de 8 caracteres, confirmación distinta o igual a la contraseña temporal: el sistema valida antes de guardar y muestra un mensaje claro.
- Pérdida de conexión durante el inicio de sesión: el sistema informa que se requiere internet para iniciar sesión y no borra una sesión válida ya existente.

## Fuera de alcance
- Registro abierto de usuarios o invitaciones automáticas por correo electrónico.
- Recuperación de contraseña autoservicio por correo o SMS.
- Funcionalidades internas de **Horario semanal**, **Estudio bíblico** y **Finanzas** (sus reglas y excepciones viven en sus propias specs).
- Notificaciones push y edición/registro sin conexión.
- Soporte para múltiples hogares o familias.

## Criterios de finalización
- Cada requisito funcional (`RF-1` a `RF-16`) cuenta con verificación automatizada o prueba manual documentada en verde.
- Una cuenta de prueba con nivel `Lector` y una con `Sin acceso` confirman que el servidor rechaza operaciones no autorizadas.
- El flujo completo de crear usuario con clave temporal → cambio obligatorio de clave (`RF-15`) → desactivar → reactivar (`RF-14`) funciona correctamente en pantalla de celular.
- Ninguna acción de administrador puede ejecutarse desde una sesión no administradora.