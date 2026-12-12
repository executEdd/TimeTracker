import { describe, expect, it } from 'vitest';
import { updateMockSettings } from './mock';

const valid = {
  idle_threshold_minutes: 7,
  workday_hours: 7.5,
  capture_schedule: { days: [1, 6], start: '09:00', end: '00:00' },
};

describe('ajustes (simulación)', () => {
  it('guarda un umbral, una jornada y un horario válidos', () => {
    expect(updateMockSettings(valid)).toEqual({ data: valid });
  });

  it.each([2, 11, 4.5])('rechaza un umbral de %s minutos', (idle) => {
    expect(updateMockSettings({ ...valid, idle_threshold_minutes: idle })).toMatchObject({
      status: 400,
    });
  });

  it.each([0, 13])('rechaza una jornada de %s horas', (hours) => {
    expect(updateMockSettings({ ...valid, workday_hours: hours })).toMatchObject({ status: 400 });
  });

  it.each([
    { days: [], start: '08:00', end: '19:00' },
    { days: [1], start: '19:00', end: '08:00' },
  ])('rechaza el horario %o', (capture_schedule) => {
    expect(updateMockSettings({ ...valid, capture_schedule })).toMatchObject({ status: 400 });
  });
});
