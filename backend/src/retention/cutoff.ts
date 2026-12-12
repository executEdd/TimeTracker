// Desde cuándo se conserva el detalle. Aparte del servicio para probarlo sin Nest.
import { localDayRange, localToday } from '../common/local-day';

/** Inicio del día local más viejo que se conserva: hoy y los `days` días anteriores. */
export function cutoff(days: number, today = localToday()): Date {
  const oldest = new Date(`${today}T00:00:00Z`);
  oldest.setUTCDate(oldest.getUTCDate() - days);
  return localDayRange(oldest.toISOString().slice(0, 10)).start;
}
