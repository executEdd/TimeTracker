import { cutoff } from './cutoff';

describe('desde cuándo se conserva el detalle', () => {
  it('cuenta días completos en hora de México', () => {
    // 90 días antes del 12 de diciembre: el 13 de septiembre a las 0:00 (06:00 UTC).
    expect(cutoff(90, '2026-12-12').toISOString()).toBe('2026-09-13T06:00:00.000Z');
  });

  it('cruza el cambio de año', () => {
    expect(cutoff(30, '2027-01-10').toISOString()).toBe('2026-12-11T06:00:00.000Z');
  });
});
