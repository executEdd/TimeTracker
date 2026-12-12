// Cálculo de los reportes (spec §7), en funciones puras para probarlas sin base.
// Costo = horas × costo por hora del usuario; ingreso = horas × tarifa del cliente vigente
// en la fecha del bloque. Los tiempos van en segundos y el dinero en MXN.
import type { AuthUser } from '../auth/roles';

export type ReportBlock = {
  userId: string;
  userName: string;
  date: string; // AAAA-MM-DD
  clientId: string;
  clientName: string;
  processId: string | null;
  processName: string;
  processColor: string;
  seconds: number;
  reworkCause: 'CLIENT' | 'FIRM' | null;
};

export type Rate = {
  clientId: string;
  hourlyRate: number;
  validFrom: string;
  validTo: string | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Tarifa del cliente vigente ese día; 0 si no hay. */
export function rateOn(rates: Rate[], clientId: string, date: string): number {
  const r = rates.find(
    (r) =>
      r.clientId === clientId && r.validFrom <= date && (r.validTo === null || r.validTo >= date),
  );
  return r?.hourlyRate ?? 0;
}

/** Quién ve la rentabilidad (costos, tarifas, ingreso y margen): solo ADMIN y SUPERUSER. */
export const canSeeProfitability = (user: AuthUser) =>
  user.role === 'ADMIN' || user.role === 'SUPERUSER';

export function profitability(blocks: ReportBlock[], rates: Rate[], costs: Map<string, number>) {
  const rows = new Map<
    string,
    { client_id: string; client_name: string; seconds: number; cost: number; revenue: number }
  >();
  for (const b of blocks) {
    const hours = b.seconds / 3600;
    const row = rows.get(b.clientId) ?? {
      client_id: b.clientId,
      client_name: b.clientName,
      seconds: 0,
      cost: 0,
      revenue: 0,
    };
    row.seconds += b.seconds;
    row.cost += hours * (costs.get(b.userId) ?? 0);
    row.revenue += hours * rateOn(rates, b.clientId, b.date);
    rows.set(b.clientId, row);
  }
  return [...rows.values()]
    .map((r) => ({
      ...r,
      cost: round2(r.cost),
      revenue: round2(r.revenue),
      margin: round2(r.revenue - r.cost),
      margin_pct: r.revenue ? round2(((r.revenue - r.cost) / r.revenue) * 100) : 0,
    }))
    .sort((a, b) => a.margin - b.margin);
}

export type HoursGroup = 'client' | 'process' | 'user';

export function hours(blocks: ReportBlock[], groupBy: HoursGroup) {
  const rows = new Map<string, { id: string; name: string; seconds: number }>();
  for (const b of blocks) {
    const [id, name] =
      groupBy === 'client'
        ? [b.clientId, b.clientName]
        : groupBy === 'user'
          ? [b.userId, b.userName]
          : [b.processId ?? '-', b.processName];
    const row = rows.get(id) ?? { id, name, seconds: 0 };
    row.seconds += b.seconds;
    rows.set(id, row);
  }
  return [...rows.values()].sort((a, b) => b.seconds - a.seconds);
}

export function topActivities(blocks: ReportBlock[]) {
  const rows = new Map<
    string,
    {
      process_id: string;
      process_name: string;
      process_color: string;
      seconds: number;
      users: Map<string, { user_id: string; user_name: string; seconds: number }>;
    }
  >();
  for (const b of blocks) {
    const id = b.processId ?? '-';
    const row = rows.get(id) ?? {
      process_id: id,
      process_name: b.processName,
      process_color: b.processColor,
      seconds: 0,
      users: new Map(),
    };
    row.seconds += b.seconds;
    const u = row.users.get(b.userId) ?? { user_id: b.userId, user_name: b.userName, seconds: 0 };
    u.seconds += b.seconds;
    row.users.set(b.userId, u);
    rows.set(id, row);
  }
  return [...rows.values()]
    .sort((a, b) => b.seconds - a.seconds)
    .map(({ users, ...r }) => ({
      ...r,
      by_user: [...users.values()].sort((a, b) => b.seconds - a.seconds),
    }));
}

export function rework(blocks: ReportBlock[]) {
  const rows = new Map<
    string,
    { client_id: string; client_name: string; client_caused: number; firm_caused: number }
  >();
  for (const b of blocks) {
    if (!b.reworkCause) continue;
    const row = rows.get(b.clientId) ?? {
      client_id: b.clientId,
      client_name: b.clientName,
      client_caused: 0,
      firm_caused: 0,
    };
    if (b.reworkCause === 'CLIENT') row.client_caused++;
    else row.firm_caused++;
    rows.set(b.clientId, row);
  }
  return [...rows.values()];
}

/** Días hábiles (lunes a viernes) entre dos fechas AAAA-MM-DD, ambas incluidas. */
export function workdays(from: string, to: string): string[] {
  const days: string[] = [];
  for (
    let d = new Date(`${from}T12:00:00Z`);
    d <= new Date(`${to}T12:00:00Z`);
    d = new Date(d.getTime() + 86_400_000)
  ) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

/** Tiempo registrado contra la jornada, por usuario y día hábil (también los días en cero). */
export function unregistered(
  users: { id: string; name: string }[],
  registered: { userId: string; date: string; seconds: number }[],
  days: string[],
  workdaySeconds: number,
) {
  const totals = new Map<string, number>();
  for (const r of registered) {
    const key = `${r.userId}|${r.date}`;
    totals.set(key, (totals.get(key) ?? 0) + r.seconds);
  }
  return users.flatMap((u) =>
    days.map((date) => ({
      user_id: u.id,
      user_name: u.name,
      date,
      registered_seconds: totals.get(`${u.id}|${date}`) ?? 0,
      workday_seconds: workdaySeconds,
    })),
  );
}
