// Resumen de los reportes: totales del periodo, los del periodo anterior para comparar y las
// alertas. Todo con reglas fijas, sin IA: la IA solo redacta a partir de esto (parte 3).
// Funciones puras, para probarlas sin base.
import type { ReportBlock } from './compute';

type ProfitRow = { client_id: string; client_name: string; margin: number; margin_pct: number };
type ProfitTotalsRow = { cost: number; revenue: number };
type UnregisteredRow = {
  user_id: string;
  user_name: string;
  registered_seconds: number;
  workday_seconds: number;
};

export type PeriodTotals = {
  seconds: number;
  rework_count: number;
  /** Lo registrado (tope: la jornada de cada día) y la jornada, en días hábiles ya pasados. */
  registered_seconds: number | null;
  workday_seconds: number | null;
  /** Dinero: null si quien pide no es ADMIN ni SUPERUSER. */
  revenue: number | null;
  cost: number | null;
  margin: number | null;
};

export type AlertKind = 'turned_loss' | 'loss' | 'unregistered' | 'rework_up' | 'hours_up';

export type ReportAlert = {
  kind: AlertKind;
  severity: 'high' | 'medium';
  message: string;
  client_id: string | null;
  user_id: string | null;
};

/** Un contador con menos de esta parte de su jornada registrada genera alerta. */
export const MIN_REGISTERED_SHARE = 0.8;
/** Un cliente con este múltiplo de las horas del periodo anterior genera alerta… */
export const HOURS_UP_FACTOR = 1.5;
/** …si en el periodo anterior tuvo al menos estas horas (para no alertar por poco). */
export const HOURS_UP_MIN_PREVIOUS = 2 * 3600;
/** Más alertas que estas no se leen. */
export const MAX_ALERTS = 8;

const DAY_MS = 86_400_000;
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const lastDayOfMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/**
 * El periodo con el que se compara. Si empieza el día 1 y no sale del mes (mes completo o lo
 * que va del mes), los mismos días del mes anterior; si no, el mismo número de días justo antes.
 */
export function previousRange(from: string, to: string): { from: string; to: string } {
  const f = new Date(ms(from));
  const t = new Date(ms(to));
  const sameMonth =
    f.getUTCFullYear() === t.getUTCFullYear() && f.getUTCMonth() === t.getUTCMonth();
  if (f.getUTCDate() === 1 && sameMonth) {
    const year = f.getUTCMonth() === 0 ? f.getUTCFullYear() - 1 : f.getUTCFullYear();
    const month = (f.getUTCMonth() + 11) % 12;
    const last = lastDayOfMonth(year, month);
    const fullMonth = t.getUTCDate() === lastDayOfMonth(t.getUTCFullYear(), t.getUTCMonth());
    const day = fullMonth ? last : Math.min(t.getUTCDate(), last);
    return { from: iso(Date.UTC(year, month, 1)), to: iso(Date.UTC(year, month, day)) };
  }
  const days = (ms(to) - ms(from)) / DAY_MS + 1;
  return { from: iso(ms(from) - days * DAY_MS), to: iso(ms(from) - DAY_MS) };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);

export function periodTotals(
  blocks: ReportBlock[],
  profit: ProfitTotalsRow[] | null,
  unregistered: UnregisteredRow[] | null,
): PeriodTotals {
  const revenue = profit && round2(sum(profit, (r) => r.revenue));
  const cost = profit && round2(sum(profit, (r) => r.cost));
  return {
    seconds: sum(blocks, (b) => b.seconds),
    rework_count: blocks.filter((b) => b.reworkCause).length,
    registered_seconds:
      unregistered && sum(unregistered, (r) => Math.min(r.registered_seconds, r.workday_seconds)),
    workday_seconds: unregistered && sum(unregistered, (r) => r.workday_seconds),
    revenue,
    cost,
    margin: revenue === null || cost === null ? null : round2(revenue - cost),
  };
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

/** 3900 → "1:05" (como en la web). */
export function formatHM(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

function byClient(blocks: ReportBlock[]) {
  const rows = new Map<string, { name: string; seconds: number; rework: number }>();
  for (const b of blocks) {
    const row = rows.get(b.clientId) ?? { name: b.clientName, seconds: 0, rework: 0 };
    row.seconds += b.seconds;
    if (b.reworkCause) row.rework++;
    rows.set(b.clientId, row);
  }
  return rows;
}

/** Lo que hay que mirar en el periodo, de lo más grave a lo menos. */
export function alerts(input: {
  current: ReportBlock[];
  previous: ReportBlock[];
  /** Rentabilidad por cliente; null si quien pide no ve dinero (solo ADMIN y SUPERUSER lo ven). */
  profit: ProfitRow[] | null;
  previousProfit: ProfitRow[] | null;
  /** Tiempo no registrado por contador y día; null si no aplica al periodo. */
  unregistered: UnregisteredRow[] | null;
}): ReportAlert[] {
  const list: ReportAlert[] = [];
  const alert = (a: Omit<ReportAlert, 'client_id' | 'user_id'> & Partial<ReportAlert>) =>
    list.push({ client_id: null, user_id: null, ...a });

  for (const r of input.profit ?? []) {
    if (r.margin >= 0) continue;
    const before = input.previousProfit?.find((p) => p.client_id === r.client_id);
    if (before && before.margin >= 0) {
      alert({
        kind: 'turned_loss',
        severity: 'high',
        client_id: r.client_id,
        message: `${r.client_name} pasó a pérdida: ${money.format(r.margin)} (en el periodo anterior dejó ${money.format(before.margin)}).`,
      });
    } else {
      alert({
        kind: 'loss',
        severity: 'high',
        client_id: r.client_id,
        message: `${r.client_name} deja pérdida de ${money.format(-r.margin)} (margen de ${r.margin_pct} %).`,
      });
    }
  }

  const users = new Map<string, { name: string; registered: number; workday: number }>();
  for (const r of input.unregistered ?? []) {
    const u = users.get(r.user_id) ?? { name: r.user_name, registered: 0, workday: 0 };
    u.registered += Math.min(r.registered_seconds, r.workday_seconds);
    u.workday += r.workday_seconds;
    users.set(r.user_id, u);
  }
  for (const [userId, u] of users) {
    if (u.workday === 0 || u.registered / u.workday >= MIN_REGISTERED_SHARE) continue;
    alert({
      kind: 'unregistered',
      severity: 'medium',
      user_id: userId,
      message: `${u.name} registró el ${Math.round((u.registered / u.workday) * 100)} % de su jornada: faltan ${formatHM(u.workday - u.registered)} h.`,
    });
  }

  const now = byClient(input.current);
  const before = byClient(input.previous);
  for (const [clientId, c] of now) {
    const b = before.get(clientId);
    if (c.rework >= 2 && c.rework > (b?.rework ?? 0)) {
      alert({
        kind: 'rework_up',
        severity: 'medium',
        client_id: clientId,
        message: `${c.name} tuvo ${c.rework} reprocesos (en el periodo anterior, ${b?.rework ?? 0}).`,
      });
    }
    if (b && b.seconds >= HOURS_UP_MIN_PREVIOUS && c.seconds >= b.seconds * HOURS_UP_FACTOR) {
      alert({
        kind: 'hours_up',
        severity: 'medium',
        client_id: clientId,
        message: `${c.name} subió ${Math.round((c.seconds / b.seconds - 1) * 100)} % de horas: ${formatHM(c.seconds)} h contra ${formatHM(b.seconds)} h.`,
      });
    }
  }

  const order: AlertKind[] = ['turned_loss', 'loss', 'unregistered', 'rework_up', 'hours_up'];
  return list.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, MAX_ALERTS);
}
