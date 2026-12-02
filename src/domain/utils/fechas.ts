const ZONA_HORARIA_ARGENTINA = 'America/Argentina/Buenos_Aires';

/**
 * Retorna la fecha local actual en Argentina en formato ISO corto (YYYY-MM-DD),
 * evitando desfases de día después de las 21:00 ART por conversión a UTC.
 */
export function obtenerFechaHoyLocal(fecha: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA_ARGENTINA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}

/**
 * Retorna el mes local actual en Argentina en formato YYYY-MM.
 */
export function obtenerMesActualLocal(fecha: Date = new Date()): string {
  return obtenerFechaHoyLocal(fecha).slice(0, 7);
}

/**
 * Formatea una fecha YYYY-MM-DD (o timestamp ISO) a formato argentino DD/MM/YYYY
 * sin instanciar Date en UTC para evitar desplazamientos de día.
 */
export function formatearFechaArgentina(fechaIso: string): string {
  if (!fechaIso) return '';
  const soloFecha = fechaIso.trim().split(/[T ]/)[0];
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(soloFecha);
  if (coincidencia) {
    return `${coincidencia[3]}/${coincidencia[2]}/${coincidencia[1]}`;
  }
  return fechaIso;
}
