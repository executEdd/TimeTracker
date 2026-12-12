import { beforeEach, describe, expect, it } from 'vitest';
import { useMemoryStorage } from '../test/memory-storage';
import { mockPrivacy, updateMockSettings } from './mock';

const valid = {
  idle_threshold_minutes: 7,
  workday_hours: 7.5,
  capture_schedule: { days: [1, 6], start: '09:00', end: '00:00' },
  retention_days: 120,
  privacy_notice: {
    firm_name: 'Despacho',
    address: 'Calle 1',
    contact_email: 'privacidad@despacho.test',
    full_notice_url: '',
  },
  ai_shared: false,
  ai_daily_limit: 20,
};

describe('ajustes (simulación)', () => {
  it('guarda un umbral, una jornada y un horario válidos', () => {
    expect(updateMockSettings(valid)).toEqual({ data: valid });
  });

  it.each([0, 11, 4.5])('rechaza un umbral de %s minutos', (idle) => {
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

  it.each([29, 90.5, 1826])('rechaza conservar el detalle %s días', (retention_days) => {
    expect(updateMockSettings({ ...valid, retention_days })).toMatchObject({ status: 400 });
  });
});

describe('aviso de privacidad (simulación)', () => {
  beforeEach(() => useMemoryStorage());

  const status = (user: string, accept?: string) => {
    const result = mockPrivacy(user, accept);
    if (!('data' in result)) throw new Error(result.message);
    return result.data;
  };

  it('cada usuario lo acepta una vez y se vuelve a pedir si cambia', () => {
    updateMockSettings(valid);
    const { notice, accepted_at } = status('u1');
    expect(accepted_at).toBeNull();
    const version = notice?.version ?? '';
    expect(status('u1', version).accepted_at).not.toBeNull();
    expect(status('u2').accepted_at).toBeNull();

    const privacy_notice = { ...valid.privacy_notice, address: 'Calle 2' };
    updateMockSettings({ ...valid, privacy_notice });
    expect(status('u1').accepted_at).toBeNull();
    expect(mockPrivacy('u1', version)).toMatchObject({ status: 409 });
  });
});
