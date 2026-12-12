import type { AuthUser } from '../auth/roles';
import type { Rate, ReportBlock } from './compute';
import {
  canSeeProfitability,
  hours,
  profitability,
  rateOn,
  rework,
  topActivities,
  unregistered,
  workdays,
} from './compute';

const block = (over: Partial<ReportBlock>): ReportBlock => ({
  userId: 'u1',
  userName: 'Contador 1',
  date: '2026-11-02',
  clientId: 'bs',
  clientName: 'BS Ecológico',
  processId: 'p3',
  processName: 'Nómina',
  processColor: '#000000',
  seconds: 3600,
  reworkCause: null,
  ...over,
});

const rates: Rate[] = [
  { clientId: 'bs', hourlyRate: 600, validFrom: '2026-01-01', validTo: '2026-11-15' },
  { clientId: 'bs', hourlyRate: 700, validFrom: '2026-11-16', validTo: null },
  { clientId: 'ren', hourlyRate: 150, validFrom: '2026-01-01', validTo: null },
];

describe('reportes', () => {
  it('usa la tarifa vigente en la fecha del bloque', () => {
    expect(rateOn(rates, 'bs', '2026-11-15')).toBe(600);
    expect(rateOn(rates, 'bs', '2026-11-16')).toBe(700);
    expect(rateOn(rates, 'otro', '2026-11-16')).toBe(0);
  });

  it('rentabilidad: un cliente con tarifa baja sale con pérdida y va primero', () => {
    const costs = new Map([['u1', 250]]);
    const rows = profitability(
      [block({}), block({ clientId: 'ren', clientName: 'Renacido', seconds: 7200 })],
      rates,
      costs,
    );
    expect(rows).toEqual([
      {
        client_id: 'ren',
        client_name: 'Renacido',
        seconds: 7200,
        cost: 500,
        revenue: 300,
        margin: -200,
        margin_pct: -66.67,
      },
      {
        client_id: 'bs',
        client_name: 'BS Ecológico',
        seconds: 3600,
        cost: 250,
        revenue: 600,
        margin: 350,
        margin_pct: 58.33,
      },
    ]);
  });

  it('la rentabilidad solo la ven ADMIN y SUPERUSER; SUPERVISOR y OPERATOR no', () => {
    const as = (role: AuthUser['role']): AuthUser => ({
      sub: 'u1',
      email: 'u1@x.test',
      role,
      ver: 0,
    });
    expect(canSeeProfitability(as('ADMIN'))).toBe(true);
    expect(canSeeProfitability(as('SUPERUSER'))).toBe(true);
    expect(canSeeProfitability(as('SUPERVISOR'))).toBe(false);
    expect(canSeeProfitability(as('OPERATOR'))).toBe(false);
  });

  it('horas por usuario y actividades con su desglose', () => {
    const blocks = [block({}), block({ userId: 'u2', userName: 'Contador 2', seconds: 1800 })];
    expect(hours(blocks, 'user').map((r) => r.seconds)).toEqual([3600, 1800]);
    expect(topActivities(blocks)[0]).toMatchObject({
      seconds: 5400,
      by_user: [{ user_id: 'u1' }, { user_id: 'u2' }],
    });
  });

  it('reprocesos por causa', () => {
    expect(
      rework([block({ reworkCause: 'CLIENT' }), block({ reworkCause: 'FIRM' }), block({})]),
    ).toEqual([{ client_id: 'bs', client_name: 'BS Ecológico', client_caused: 1, firm_caused: 1 }]);
  });

  it('sin registrar: días hábiles, también los que quedaron en cero', () => {
    const days = workdays('2026-11-06', '2026-11-09'); // viernes a lunes
    expect(days).toEqual(['2026-11-06', '2026-11-09']);
    const rows = unregistered(
      [{ id: 'u1', name: 'C1' }],
      [{ userId: 'u1', date: '2026-11-06', seconds: 600 }],
      days,
      28800,
    );
    expect(rows.map((r) => r.registered_seconds)).toEqual([600, 0]);
  });
});
