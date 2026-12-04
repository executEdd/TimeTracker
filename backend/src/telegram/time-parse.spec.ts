import { parseTime } from './time-parse';

// 3 de diciembre de 2026, 18:00 en Ciudad de México (UTC-6).
const now = new Date('2026-12-04T00:00:00Z');

const range = (text: string) => {
  const r = parseTime(text, now);
  if (!r.ok) return r.reason;
  return [r.start.toISOString(), r.end.toISOString()];
};

describe('parseTime', () => {
  it('"de 4 a 5" es de 16:00 a 17:00 locales', () => {
    expect(range('Fui a reunión con Julio Casillas de 4 a 5')).toEqual([
      '2026-12-03T22:00:00.000Z',
      '2026-12-03T23:00:00.000Z',
    ]);
  });

  it('entiende minutos y "las"', () => {
    expect(range('junta de las 10 a las 11:30')).toEqual([
      '2026-12-03T16:00:00.000Z',
      '2026-12-03T17:30:00.000Z',
    ]);
  });

  it('"de 11 a 1" cruza el mediodía', () => {
    expect(range('papeles de 11 a 1')).toEqual([
      '2026-12-03T17:00:00.000Z',
      '2026-12-03T19:00:00.000Z',
    ]);
  });

  it('respeta am y pm', () => {
    expect(range('de 8 am a 9am')).toEqual([
      '2026-12-03T14:00:00.000Z',
      '2026-12-03T15:00:00.000Z',
    ]);
    expect(range('de 7 pm a 8 pm')).toBe('futuro');
  });

  it('una duración termina ahora', () => {
    expect(range('llamada con BS hace 20 min')).toEqual([
      '2026-12-03T23:40:00.000Z',
      '2026-12-04T00:00:00.000Z',
    ]);
    expect(range('reunión de una hora y media')).toEqual([
      '2026-12-03T22:30:00.000Z',
      '2026-12-04T00:00:00.000Z',
    ]);
    expect(range('media hora con Planeta')).toEqual([
      '2026-12-03T23:30:00.000Z',
      '2026-12-04T00:00:00.000Z',
    ]);
  });

  it('sin hora se pregunta', () => {
    expect(range('Fui a reunión con Julio Casillas')).toBe('sin-hora');
  });

  it('rechaza horas imposibles', () => {
    expect(range('de 25 a 26')).toBe('invalida');
    expect(range('de 5 a 4')).toBe('invalida');
  });
});
