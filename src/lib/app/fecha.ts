const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "America/Bogota",
});

/**
 * Fecha larga en español y hora local de Bogotá, p. ej.
 * "Martes 22 de diciembre", con la inicial en mayúscula.
 */
export function formatFechaLarga(fecha: Date = new Date()): string {
  const texto = formatoFecha.format(fecha).replace(",", "");
  return texto.charAt(0).toLocaleUpperCase("es-CO") + texto.slice(1);
}
