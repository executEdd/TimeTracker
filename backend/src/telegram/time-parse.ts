// Horas de una frase del bot: "de 4 a 5", "de 10 a 11:30", "hace 20 min", "una hora y media".
// Sin IA: patrones fijos, en la hora local del despacho. Lo que no se entiende se pregunta.
import { localDayRange, localToday } from '../common/local-day';

export type ParsedTime =
  | { ok: true; start: Date; end: Date }
  | { ok: false; reason: 'sin-hora' | 'futuro' | 'invalida' };

/** Minutos de tolerancia para un fin "en el futuro" (relojes desfasados, redondeos). */
const FUTURE_TOLERANCE_MIN = 5;

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const RANGE =
  /\bde(?:sde)?\s+(?:la\s+|las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.\s?m\.|p\.\s?m\.)?\s+(?:a|hasta)\s+(?:la\s+|las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.\s?m\.|p\.\s?m\.)?/;

const WORDS: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4 };
const DURATION =
  /\b(\d+|un|una|dos|tres|cuatro)\s*(h|hr|hrs|hora|horas|min|mins|minuto|minutos)\b(\s+y\s+media)?/;

/** Hora del día en minutos. Sin am/pm, de 1 a 6 se lee como la tarde (jornada de oficina). */
function minutesOfDay(hour: string, minute: string | undefined, suffix: string | undefined) {
  let h = Number(hour);
  const m = Number(minute ?? 0);
  if (h > 23 || m > 59) return null;
  const pm = suffix?.startsWith('p');
  const am = suffix?.startsWith('a');
  if (pm && h < 12) h += 12;
  else if (am && h === 12) h = 0;
  else if (!pm && !am && h >= 1 && h <= 6) h += 12;
  return h * 60 + m;
}

export function parseTime(text: string, now = new Date()): ParsedTime {
  const t = normalize(text);
  const latest = now.getTime() + FUTURE_TOLERANCE_MIN * 60_000;

  const range = RANGE.exec(t);
  if (range) {
    const start = minutesOfDay(range[1], range[2], range[3]);
    let end = minutesOfDay(range[4], range[5], range[6] ?? range[3]);
    if (start === null || end === null) return { ok: false, reason: 'invalida' };
    // "de 11 a 1": el fin cruza el mediodía.
    if (end <= start && end + 12 * 60 > start && end < 12 * 60) end += 12 * 60;
    if (end <= start) return { ok: false, reason: 'invalida' };
    const midnight = localDayRange(localToday(now)).start.getTime();
    const result = {
      start: new Date(midnight + start * 60_000),
      end: new Date(midnight + end * 60_000),
    };
    if (result.end.getTime() > latest) return { ok: false, reason: 'futuro' };
    return { ok: true, ...result };
  }

  const halfHour = /\bmedia\s+hora\b/.test(t);
  const duration = DURATION.exec(t);
  if (duration || halfHour) {
    let minutes = 30;
    if (duration) {
      const amount = WORDS[duration[1]] ?? Number(duration[1]);
      minutes = duration[2].startsWith('h') ? amount * 60 : amount;
      if (duration[3]) minutes += 30;
    }
    if (minutes <= 0 || minutes > 12 * 60) return { ok: false, reason: 'invalida' };
    return { ok: true, start: new Date(now.getTime() - minutes * 60_000), end: now };
  }

  return { ok: false, reason: 'sin-hora' };
}
