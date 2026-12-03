import { localDayRange, localToday } from './local-day';

describe('día local (America/Mexico_City)', () => {
  it('el 2 de diciembre va de las 06:00 UTC a las 06:00 UTC del día siguiente', () => {
    const { start, end } = localDayRange('2026-12-02');
    expect(start.toISOString()).toBe('2026-12-02T06:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-03T06:00:00.000Z');
  });

  it('a las 02:00 UTC todavía es el día anterior en México', () => {
    expect(localToday(new Date('2026-12-03T02:00:00Z'))).toBe('2026-12-02');
  });
});
