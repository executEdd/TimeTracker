// Atajos de periodo de los reportes ("Esta semana", "Este mes", "Mes pasado") y cómo se escribe
// un rango. Las fechas son días locales AAAA-MM-DD; se calculan en UTC para no depender de la
// zona del navegador.
import type { ReportRange } from '../api/types';

export type Preset = 'week' | 'month' | 'last_month';

export const PRESETS: readonly { id: Preset; label: string }[] = [
  { id: 'week', label: 'Esta semana' },
  { id: 'month', label: 'Este mes' },
  { id: 'last_month', label: 'Mes pasado' },
];

const DAY_MS = 86_400_000;
const at = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** El rango de un atajo, hasta `today` (semana de lunes a hoy; mes del día 1 a hoy). */
export function presetRange(preset: Preset, today: string): ReportRange {
  const t = at(today);
  switch (preset) {
    case 'week': {
      const sinceMonday = (t.getUTCDay() + 6) % 7;
      return { from: iso(new Date(t.getTime() - sinceMonday * DAY_MS)), to: today };
    }
    case 'month':
      return { from: `${today.slice(0, 8)}01`, to: today };
    case 'last_month': {
      const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1));
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0));
      return { from: iso(first), to: iso(last) };
    }
  }
}

/** El atajo que corresponde a un rango, o null si es uno personalizado. */
export function presetOf(range: ReportRange, today: string): Preset | null {
  const match = PRESETS.find((p) => {
    const r = presetRange(p.id, today);
    return r.from === range.from && r.to === range.to;
  });
  return match?.id ?? null;
}

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  at(day).toLocaleDateString('es-MX', { ...options, timeZone: 'UTC' });

/** "1 al 4 de dic" o "28 de nov al 4 de dic". */
export function rangeLabel({ from, to }: ReportRange): string {
  const month = (day: string) => part(day, { month: 'short' }).replace('.', '');
  const dayOf = (day: string) => Number(day.slice(8));
  if (from === to) return `${dayOf(from)} de ${month(from)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${dayOf(from)} al ${dayOf(to)} de ${month(to)}`;
  }
  return `${dayOf(from)} de ${month(from)} al ${dayOf(to)} de ${month(to)}`;
}
