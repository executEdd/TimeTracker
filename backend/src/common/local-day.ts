// Día local del despacho (America/Mexico_City) ↔ instantes UTC.
export const TIME_ZONE = 'America/Mexico_City';

/** Minutos que la zona está adelantada a UTC en ese instante (México: -360). */
function offsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((local - at.getTime()) / 60_000);
}

/** Medianoche local de `day` (AAAA-MM-DD) como instante UTC. */
function localMidnight(day: string): Date {
  const guess = new Date(`${day}T00:00:00Z`);
  return new Date(guess.getTime() - offsetMinutes(guess) * 60_000);
}

/** [inicio, fin) del día local `day`, en UTC. */
export function localDayRange(day: string): { start: Date; end: Date } {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { start: localMidnight(day), end: localMidnight(next.toISOString().slice(0, 10)) };
}

/** Hoy en la zona del despacho, AAAA-MM-DD. */
export function localToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}
