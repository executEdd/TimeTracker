import { planNewRate, type RateSpan } from './rates';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const rate = (id: string, from: string, to: string | null): RateSpan => ({
  id,
  validFrom: d(from),
  validTo: to ? d(to) : null,
});

describe('alta de tarifas', () => {
  it('sin tarifas del cliente, se da de alta tal cual', () => {
    expect(planNewRate([], d('2027-01-01'), null)).toEqual({ conflict: false });
  });

  it('una nueva que empieza después de la vigente la cierra el día anterior', () => {
    const plan = planNewRate([rate('r1', '2026-01-01', null)], d('2027-01-01'), null);
    expect(plan).toEqual({ conflict: false, close: { id: 'r1', validTo: d('2026-12-31') } });
  });

  it('las tarifas ya cerradas antes de la nueva no estorban', () => {
    const existing = [rate('r0', '2025-01-01', '2025-12-31'), rate('r1', '2026-01-01', null)];
    expect(planNewRate(existing, d('2027-01-01'), null)).toMatchObject({ close: { id: 'r1' } });
  });

  it('rechaza una que empieza el mismo día que la vigente o antes', () => {
    const existing = [rate('r1', '2026-01-01', null)];
    expect(planNewRate(existing, d('2026-01-01'), null)).toEqual({ conflict: true });
    expect(planNewRate(existing, d('2025-06-01'), d('2026-03-01'))).toEqual({ conflict: true });
  });

  it('rechaza una que se cruza con una tarifa cerrada', () => {
    const existing = [rate('r1', '2026-01-01', '2026-06-30')];
    expect(planNewRate(existing, d('2026-06-01'), null)).toEqual({ conflict: true });
    expect(planNewRate(existing, d('2026-07-01'), null)).toEqual({ conflict: false });
  });
});
