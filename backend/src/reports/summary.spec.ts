import type { ReportBlock } from './compute';
import { alerts, formatHM, periodTotals, previousRange } from './summary';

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

const profitRow = (client_id: string, client_name: string, margin: number) => ({
  client_id,
  client_name,
  margin,
  margin_pct: -10,
});

describe('periodo anterior', () => {
  it('lo que va del mes se compara con los mismos días del mes anterior', () => {
    expect(previousRange('2026-12-01', '2026-12-04')).toEqual({
      from: '2026-11-01',
      to: '2026-11-04',
    });
  });

  it('un mes completo se compara con el mes anterior completo', () => {
    expect(previousRange('2026-11-01', '2026-11-30')).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
    });
    expect(previousRange('2026-03-01', '2026-03-31')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });

  it('enero se compara con diciembre del año anterior', () => {
    expect(previousRange('2027-01-01', '2027-01-31')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('otro rango se compara con los mismos días justo antes', () => {
    expect(previousRange('2026-11-30', '2026-12-04')).toEqual({
      from: '2026-11-25',
      to: '2026-11-29',
    });
  });
});

describe('totales del periodo', () => {
  it('suma horas, reprocesos, dinero y jornada (lo registrado no pasa de la jornada)', () => {
    const totals = periodTotals(
      [block({}), block({ seconds: 1800, reworkCause: 'CLIENT' })],
      [
        { cost: 100, revenue: 300 },
        { cost: 50, revenue: 20 },
      ],
      [
        {
          user_id: 'u1',
          user_name: 'C1',
          registered_seconds: 10 * 3600,
          workday_seconds: 8 * 3600,
        },
        { user_id: 'u1', user_name: 'C1', registered_seconds: 4 * 3600, workday_seconds: 8 * 3600 },
      ],
    );
    expect(totals).toEqual({
      seconds: 5400,
      rework_count: 1,
      registered_seconds: 12 * 3600,
      workday_seconds: 16 * 3600,
      revenue: 320,
      cost: 150,
      margin: 170,
    });
  });

  it('sin dinero (OPERATOR y SUPERVISOR) ni jornada, esos campos van en null', () => {
    const totals = periodTotals([block({})], null, null);
    expect(totals.revenue).toBeNull();
    expect(totals.margin).toBeNull();
    expect(totals.registered_seconds).toBeNull();
  });
});

describe('alertas', () => {
  const none = {
    current: [],
    previous: [],
    profit: null,
    previousProfit: null,
    unregistered: null,
  };

  it('un cliente que ganaba y ahora pierde: "pasó a pérdida", primero', () => {
    const list = alerts({
      ...none,
      profit: [profitRow('ren', 'Renacido', -1200), profitRow('bs', 'BS Ecológico', 500)],
      previousProfit: [profitRow('ren', 'Renacido', 300)],
    });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'turned_loss', severity: 'high', client_id: 'ren' });
    expect(list[0].message).toContain('Renacido pasó a pérdida');
  });

  it('un cliente que ya perdía: "deja pérdida"', () => {
    const list = alerts({
      ...none,
      profit: [profitRow('pl', 'Planeta', -800)],
      previousProfit: [],
    });
    expect(list[0].kind).toBe('loss');
    expect(list[0].message).toMatch(/Planeta deja pérdida de \$800/);
  });

  it('sin dinero (OPERATOR y SUPERVISOR) no hay alertas de pérdida', () => {
    expect(alerts(none)).toEqual([]);
  });

  it('un contador con menos del 80 % de su jornada registrada', () => {
    const day = (registered: number) => ({
      user_id: 'u2',
      user_name: 'Contador 2',
      registered_seconds: registered * 3600,
      workday_seconds: 8 * 3600,
    });
    const list = alerts({ ...none, unregistered: [day(8), day(4)] });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'unregistered', user_id: 'u2' });
    expect(list[0].message).toBe('Contador 2 registró el 75 % de su jornada: faltan 4:00 h.');
    expect(alerts({ ...none, unregistered: [day(8), day(5)] })).toEqual([]);
  });

  it('más reprocesos que el periodo anterior (desde 2)', () => {
    const rework = block({ reworkCause: 'CLIENT' });
    const list = alerts({ ...none, current: [rework, rework], previous: [rework] });
    expect(list).toEqual([expect.objectContaining({ kind: 'rework_up', client_id: 'bs' })]);
    expect(alerts({ ...none, current: [rework], previous: [] })).toEqual([]);
  });

  it('un cliente con 50 % más horas, si antes tenía al menos 2 h', () => {
    const list = alerts({
      ...none,
      current: [block({ seconds: 3 * 3600 })],
      previous: [block({ seconds: 2 * 3600 })],
    });
    expect(list[0]).toMatchObject({ kind: 'hours_up', client_id: 'bs' });
    expect(list[0].message).toBe('BS Ecológico subió 50 % de horas: 3:00 h contra 2:00 h.');
    expect(
      alerts({
        ...none,
        current: [block({ seconds: 3600 })],
        previous: [block({ seconds: 1800 })],
      }),
    ).toEqual([]);
  });

  it('formatea las horas como la web', () => {
    expect(formatHM(3900)).toBe('1:05');
  });
});
