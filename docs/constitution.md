# Constitución — Panel de vida familiar

Principios innegociables que aplican a todas las fases, specs y decisiones técnicas del proyecto. Cualquier cambio a este documento requiere aprobación explícita del administrador del proyecto.

## 1. Construcción por fases y uso real
- No se inicia la implementación de un módulo nuevo hasta que la familia esté usando de verdad la fase anterior en sus celulares.
- Cada fase se define en su propia carpeta dentro de `specs/` (`spec.md`, `plan.md`, `tasks.md`) antes de escribir código.
- Prohibido adelantar funcionalidades de fases futuras que no estén en la spec activa.

## 2. Mobile-first y PWA real
- Toda pantalla se diseña y prueba primero para celular (uso diario con una mano, controles táctiles de al menos 44 px).
- La app debe ser instalable como PWA en Android y iPhone.
- En la primera versión, el horario semanal y el programa de estudio deben poder consultarse sin conexión.

## 3. Seguridad y permisos en el servidor
- Los permisos (`Sin acceso`, `Lector`, `Editor`) y el rol `Administrador` se validan siempre en la base de datos (p. ej. políticas RLS), nunca únicamente ocultando botones en la interfaz.
- Las claves, tokens y archivos `.env*` nunca se suben al repositorio ni se exponen en el cliente.
- Las excepciones de permiso deben ser explícitas (ej. quien es responsable de una actividad puede marcarla como hecha aunque tenga rol `Lector` en Horario).

## 4. Integridad de datos e historial
- En **Horario semanal**, editar una actividad recurrente solo afecta hacia adelante; el historial del mapa de calor se conserva. Lo saltado no penaliza el cumplimiento.
- En **Finanzas**, un mes cerrado no se reabre. Los gastos olvidados entran como ajuste en el mes abierto indicando el mes original.
- Pasar dinero a un ahorro es una transferencia, no un gasto. Un pago de deuda separa capital (reduce deuda) e interés (gasto).
- En **Estudio bíblico**, los temas abordados se archivan en lugar de borrarse.

## 5. Respeto a fuentes externas y privacidad familiar
- El módulo de Estudio bíblico guarda únicamente enlaces al contenido oficial, sin copiar ni duplicar textos, videos o publicaciones.
- Los datos pertenecen únicamente a la familia (sin analíticas de terceros ni integraciones externas innecesarias).

## 6. Idioma, moneda y simplicidad
- Toda la interfaz, mensajes de error y documentación del proyecto están en español.
- Todos los montos de Finanzas se manejan en pesos colombianos (`COP`).
- Antes de añadir una dependencia o librería nueva, se justifica por qué no basta con las herramientas ya elegidas.