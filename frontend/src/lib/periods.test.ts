import { describe, expect, it } from 'vitest';
import { presetOf, presetRange, rangeLabel } from './periods';

// Viernes 4 de diciembre de 2026.
const today = '2026-12-04';

describe('atajos de periodo', () => {
  it('esta semana va del lunes a hoy', () => {
    expect(presetRange('week', today)).toEqual({ from: '2026-11-30', to: today });
    // Un domingo, la semana empezó el lunes anterior.
    expect(presetRange('week', '2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });

  it('este mes va del día 1 a hoy', () => {
    expect(presetRange('month', today)).toEqual({ from: '2026-12-01', to: today });
  });

  it('el mes pasado es el mes completo (también en enero)', () => {
    expect(presetRange('last_month', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(presetRange('last_month', '2027-01-15')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('reconoce el atajo de un rango, o null si es personalizado', () => {
    expect(presetOf({ from: '2026-12-01', to: today }, today)).toBe('month');
    expect(presetOf({ from: '2026-12-02', to: today }, today)).toBeNull();
  });
});

describe('rango escrito', () => {
  it('mismo mes, meses distintos y un solo día', () => {
    expect(rangeLabel({ from: '2026-12-01', to: '2026-12-04' })).toBe('1 al 4 de dic');
    expect(rangeLabel({ from: '2026-11-28', to: '2026-12-04' })).toBe('28 de nov al 4 de dic');
    expect(rangeLabel({ from: '2026-12-04', to: '2026-12-04' })).toBe('4 de dic');
  });
});
