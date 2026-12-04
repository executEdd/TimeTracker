import { describe, expect, it } from 'vitest';
import { mockBlocks } from '../../api/mock';
import type { Block } from '../../api/types';
import { clockOf, layoutHours, minutesOf } from './HourTimeline';

const base = mockBlocks('2026-12-03')[0];
const block = (id: string, seconds: number): Block => ({
  ...base,
  id,
  measured_seconds: seconds,
  adjusted_seconds: null,
  status: 'PENDING',
});
// Hora del despacho (UTC-6) → ISO en UTC.
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2026, 11, 3, h + 6, m)).toISOString().replace('.000Z', 'Z');
};
const span = (id: string, from: string, to: string) => ({
  block_id: id,
  started_at: at(from),
  ended_at: at(to),
});

describe('línea de la jornada por hora', () => {
  it('lee la hora en la zona del despacho', () => {
    expect(minutesOf('2026-12-03T15:05:00Z')).toBe(9 * 60 + 5);
    expect(clockOf(9 * 60 + 5)).toBe('9:05');
  });

  it('el eje va de la primera a la última hora con registro, en horas completas', () => {
    const { segments, ticks, first, last } = layoutHours(
      [span('a', '9:15', '10:00'), span('b', '10:00', '11:00'), span('a', '12:30', '12:45')],
      [block('a', 3600), block('b', 3600)],
    );
    expect(ticks.map((t) => t.label)).toEqual(['9:00', '10:00', '11:00', '12:00', '13:00']);
    expect(segments[0]).toMatchObject({ start: 6.25, width: 18.75 });
    expect(segments[2]).toMatchObject({ start: 87.5, width: 6.25 });
    expect([clockOf(first), clockOf(last)]).toEqual(['9:15', '12:45']);
  });

  it('lista aparte los bloques sin hora e ignora tramos de bloques que ya no están', () => {
    const { segments, withoutHours } = layoutHours(
      [span('a', '9:00', '10:00'), span('borrado', '10:00', '11:00')],
      [block('a', 3600), block('manual', 1800)],
    );
    expect(segments.map((s) => s.block.id)).toEqual(['a']);
    expect(withoutHours.map((b) => b.id)).toEqual(['manual']);
  });

  it('un día de más de 12 horas marca cada dos, y el eje termina en una marca', () => {
    const { ticks } = layoutHours([span('a', '6:00', '18:30')], [block('a', 3600)]);
    expect(ticks.map((t) => t.label)).toEqual([
      '6:00',
      '8:00',
      '10:00',
      '12:00',
      '14:00',
      '16:00',
      '18:00',
      '20:00',
    ]);
    expect(ticks.at(-1)?.at).toBe(100);
  });
});
