// Simulación de los reportes (B8 de Dev 3) para trabajar sin backend (VITE_MOCK=1).
// Arma un historial de bloques confirmados de contador1 y contador2 en días hábiles y calcula
// cada reporte como lo pide docs/tareas/dev3-backend.md: costo = horas × costo del usuario,
// ingreso = horas × tarifa del cliente. Las tarifas están puestas para que Planeta dé pérdida.
// Como en el backend, el dinero solo lo ven ADMIN y SUPERUSER.
import type { Middleware } from 'openapi-fetch';
import { canSeeProfitability } from '../auth/session';
import { mockClients, mockProcesses, mockUsers } from './mock';
import type {
  HoursGroup,
  HoursRow,
  PeriodTotals,
  ProfitabilityRow,
  ReportRange,
  ReportSummary,
  ReworkRow,
  TopActivityRow,
  UnregisteredRow,
} from './types';

// Tarifa que cobra el despacho por hora, por cliente (MXN).
export const mockClientRates: Record<string, number> = {
  'c-bs': 650,
  'c-planeta': 260,
  'c-renacido': 520,
  'c-luis': 700,
  'c-veronica': 480,
};

// Lo que le cuesta al despacho una hora de cada contador (MXN).
export const mockUserCosts: Record<string, number> = {
  'u-contador1': 280,
  'u-contador2': 340,
};

export const WORKDAY_SECONDS = 8 * 3600;

interface HistoryBlock {
  user_id: string;
  date: string;
  client_id: string;
  process_id: string;
  seconds: number;
  rework_cause: 'CLIENT' | 'FIRM' | null;
}

type Template = [client: string, process: string, minutes: number, rework?: 'CLIENT' | 'FIRM'];

// Un día típico de cada contador. Planeta se lleva muchas horas y paga poco.
const dayTemplates: Record<string, Template[]> = {
  'u-contador1': [
    ['c-bs', 'p-nominas', 65],
    ['c-planeta', 'p-facturacion', 20],
    ['c-bs', 'p-impuestos', 50],
    ['c-bs', 'p-diot', 15],
    ['c-renacido', 'p-nominas', 40],
    ['c-luis', 'p-atencion', 60],
    ['c-veronica', 'p-impuestos', 40],
    ['c-renacido', 'p-impuestos', 25],
    ['c-planeta', 'p-nominas', 30, 'CLIENT'],
    ['c-luis', 'p-atencion', 10],
  ],
  'u-contador2': [
    ['c-planeta', 'p-nominas', 90],
    ['c-planeta', 'p-facturacion', 60],
    ['c-planeta', 'p-diot', 25],
    ['c-veronica', 'p-facturacion', 45],
    ['c-bs', 'p-defensa', 70],
    ['c-renacido', 'p-diot', 20],
    ['c-planeta', 'p-atencion', 15],
    ['c-luis', 'p-atencion', 50],
  ],
};

// Días hábiles entre dos fechas YYYY-MM-DD, ambas incluidas.
export function workdays({ from, to }: ReportRange): string[] {
  const days: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d <= new Date(`${to}T12:00:00Z`); ) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.push(d.toISOString().slice(0, 10));
    d = new Date(d.getTime() + 86400_000);
  }
  return days;
}

// Bloques confirmados del rango. Cada día varía un poco (±20 %) para que no se vea plano.
export function historyBlocks(range: ReportRange): HistoryBlock[] {
  return workdays(range).flatMap((date) => {
    const day = Number(date.replaceAll('-', ''));
    return Object.entries(dayTemplates).flatMap(([user_id, template]) =>
      template.map(([client_id, process_id, minutes, rework], i) => {
        const factor = 0.8 + ((day * 3 + i * 7) % 5) * 0.1;
        // contador2 rehace una defensa fiscal de BS un día de cada tres (causa del despacho).
        const firmRework = user_id === 'u-contador2' && process_id === 'p-defensa' && day % 3 === 0;
        return {
          user_id,
          date,
          client_id,
          process_id,
          seconds: Math.round(minutes * factor) * 60,
          rework_cause: rework ?? (firmRework ? 'FIRM' : null),
        };
      }),
    );
  });
}

const nameOf = (list: { id: string; name: string }[], id: string) =>
  list.find((x) => x.id === id)?.name ?? id;

const round2 = (n: number) => Math.round(n * 100) / 100;

function sumBy<K extends string>(blocks: HistoryBlock[], key: (b: HistoryBlock) => K) {
  const totals = new Map<K, number>();
  for (const b of blocks) totals.set(key(b), (totals.get(key(b)) ?? 0) + b.seconds);
  return totals;
}

export function profitability(range: ReportRange): ProfitabilityRow[] {
  const rows = new Map<string, ProfitabilityRow>();
  for (const b of historyBlocks(range)) {
    const hours = b.seconds / 3600;
    const row = rows.get(b.client_id) ?? {
      client_id: b.client_id,
      client_name: nameOf(mockClients, b.client_id),
      seconds: 0,
      cost: 0,
      revenue: 0,
      margin: 0,
      margin_pct: 0,
    };
    row.seconds += b.seconds;
    row.cost += hours * mockUserCosts[b.user_id];
    row.revenue += hours * mockClientRates[b.client_id];
    rows.set(b.client_id, row);
  }
  return [...rows.values()].map((r) => ({
    ...r,
    cost: round2(r.cost),
    revenue: round2(r.revenue),
    margin: round2(r.revenue - r.cost),
    margin_pct: r.revenue ? round2(((r.revenue - r.cost) / r.revenue) * 100) : 0,
  }));
}

export function hours(range: ReportRange, groupBy: HoursGroup): HoursRow[] {
  const key = { client: 'client_id', process: 'process_id', user: 'user_id' } as const;
  const list = { client: mockClients, process: mockProcesses, user: mockUsers }[groupBy];
  const totals = sumBy(historyBlocks(range), (b) => b[key[groupBy]]);
  return [...totals].map(([id, seconds]) => ({ id, name: nameOf(list, id), seconds }));
}

export function topActivities(range: ReportRange): TopActivityRow[] {
  const blocks = historyBlocks(range);
  return [...sumBy(blocks, (b) => b.process_id)].map(([process_id, seconds]) => {
    const process = mockProcesses.find((p) => p.id === process_id);
    const byUser = sumBy(
      blocks.filter((b) => b.process_id === process_id),
      (b) => b.user_id,
    );
    return {
      process_id,
      process_name: process?.name ?? process_id,
      process_color: process?.color ?? '#999999',
      seconds,
      by_user: [...byUser].map(([user_id, s]) => ({
        user_id,
        user_name: nameOf(mockUsers, user_id),
        seconds: s,
      })),
    };
  });
}

export function unregistered(range: ReportRange): UnregisteredRow[] {
  const totals = sumBy(historyBlocks(range), (b) => `${b.user_id}|${b.date}`);
  return [...totals].map(([key, seconds]) => {
    const [user_id, date] = key.split('|');
    return {
      user_id,
      user_name: nameOf(mockUsers, user_id),
      date,
      registered_seconds: seconds,
      workday_seconds: WORKDAY_SECONDS,
    };
  });
}

export function rework(range: ReportRange): ReworkRow[] {
  const rows = new Map<string, ReworkRow>();
  for (const b of historyBlocks(range)) {
    if (!b.rework_cause) continue;
    const row = rows.get(b.client_id) ?? {
      client_id: b.client_id,
      client_name: nameOf(mockClients, b.client_id),
      client_caused: 0,
      firm_caused: 0,
    };
    if (b.rework_cause === 'CLIENT') row.client_caused++;
    else row.firm_caused++;
    rows.set(b.client_id, row);
  }
  return [...rows.values()];
}

// Sin `withMoney` (quien no es ADMIN ni SUPERUSER), el dinero va en null.
function totals(range: ReportRange, withMoney: boolean): PeriodTotals {
  const blocks = historyBlocks(range);
  const money = profitability(range);
  const days = unregistered(range);
  const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
  const revenue = round2(sum(money, (r) => r.revenue));
  const cost = round2(sum(money, (r) => r.cost));
  return {
    seconds: sum(blocks, (b) => b.seconds),
    rework_count: blocks.filter((b) => b.rework_cause).length,
    registered_seconds: sum(days, (d) => Math.min(d.registered_seconds, d.workday_seconds)),
    workday_seconds: sum(days, (d) => d.workday_seconds),
    revenue: withMoney ? revenue : null,
    cost: withMoney ? cost : null,
    margin: withMoney ? round2(revenue - cost) : null,
  };
}

// La simulación compara con los mismos días justo antes y no arma alertas (esas reglas están
// en el backend, backend/src/reports/summary.ts).
export function summary(range: ReportRange, withMoney: boolean): ReportSummary {
  const day = 86400_000;
  const from = Date.parse(`${range.from}T00:00:00Z`);
  const days = (Date.parse(`${range.to}T00:00:00Z`) - from) / day + 1;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const previous = { from: iso(from - days * day), to: iso(from - day) };
  return {
    from: range.from,
    to: range.to,
    previous_from: previous.from,
    previous_to: previous.to,
    current: totals(range, withMoney),
    previous: totals(previous, withMoney),
    alerts: [],
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Responde las rutas /reports/*; las demás pasan al siguiente middleware.
export const mockReportsMiddleware: Middleware = {
  onRequest({ request, schemaPath }) {
    if (request.method !== 'GET' || !schemaPath.startsWith('/reports/')) return undefined;
    const query = new URL(request.url, 'http://localhost').searchParams;
    const range = { from: query.get('from') ?? '', to: query.get('to') ?? '' };
    const token = request.headers.get('Authorization')?.replace('Bearer ', '');
    const withMoney = canSeeProfitability(mockUsers.find((u) => `mock-${u.id}` === token));

    switch (schemaPath) {
      case '/reports/summary':
        return json(summary(range, withMoney));
      case '/reports/profitability':
        return withMoney
          ? json(profitability(range))
          : json({ message: 'Solo administración' }, 403);
      case '/reports/hours':
        return json(hours(range, (query.get('group_by') ?? 'client') as HoursGroup));
      case '/reports/top-activities':
        return json(topActivities(range));
      case '/reports/unregistered':
        return json(unregistered(range));
      case '/reports/rework':
        return json(rework(range));
      default:
        return undefined;
    }
  },
};
