import { describe, expect, it } from 'vitest';
import { updateMockSettings } from './mock';

describe('ajustes (simulación)', () => {
  it('guarda un umbral y una jornada válidos', () => {
    expect(updateMockSettings({ idle_threshold_minutes: 7, workday_hours: 7.5 })).toEqual({
      data: { idle_threshold_minutes: 7, workday_hours: 7.5 },
    });
  });

  it.each([2, 11, 4.5])('rechaza un umbral de %s minutos', (idle) => {
    expect(updateMockSettings({ idle_threshold_minutes: idle, workday_hours: 8 })).toMatchObject({
      status: 400,
    });
  });

  it.each([0, 13])('rechaza una jornada de %s horas', (hours) => {
    expect(updateMockSettings({ idle_threshold_minutes: 5, workday_hours: hours })).toMatchObject({
      status: 400,
    });
  });
});
