import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mockBlocks } from '../../api/mock';
import type { Block } from '../../api/types';
import DayTimeline, { layoutTimeline } from './DayTimeline';

const HOUR = 3600;
const base = mockBlocks('2026-12-03')[0];
const block = (id: string, seconds: number, extra: Partial<Block> = {}): Block => ({
  ...base,
  id,
  measured_seconds: seconds,
  adjusted_seconds: null,
  status: 'PENDING',
  ...extra,
});

describe('línea de la jornada', () => {
  it('pone un tramo por bloque, de mayor a menor, contra la jornada', () => {
    const { segments, remainingSeconds } = layoutTimeline(
      [block('a', HOUR), block('b', 2 * HOUR), block('c', 0)],
      8 * HOUR,
    );
    expect(segments.map((s) => s.block.id)).toEqual(['b', 'a']);
    expect(segments[0]).toMatchObject({ start: 0, width: 25, percent: 25 });
    expect(segments[1]).toMatchObject({ start: 25, width: 12.5, percent: 13 });
    expect(remainingSeconds).toBe(5 * HOUR);
  });

  it('usa el tiempo ajustado y no cuenta los descartados', () => {
    const { segments, totalSeconds } = layoutTimeline(
      [block('a', HOUR, { adjusted_seconds: 2 * HOUR }), block('b', HOUR, { status: 'DISCARDED' })],
      8 * HOUR,
    );
    expect(segments).toHaveLength(1);
    expect(totalSeconds).toBe(2 * HOUR);
  });

  it('si el día pasa de la jornada, la barra llega al total y marca dónde terminó la jornada', () => {
    const { segments, workdayAt, remainingSeconds } = layoutTimeline(
      [block('a', 6 * HOUR), block('b', 4 * HOUR)],
      8 * HOUR,
    );
    expect(segments[1].start + segments[1].width).toBe(100);
    expect(workdayAt).toBe(80);
    expect(remainingSeconds).toBe(0);
  });

  it('alterna las filas entre los tramos visibles y no etiqueta los que casi no se ven', () => {
    const { segments } = layoutTimeline(
      [block('a', 4 * HOUR), block('b', 1800), block('c', 1200), block('d', 60)],
      8 * HOUR,
    );
    expect(segments.map((s) => s.row)).toEqual([0, 1, 0, 0]);
    // "d" mide 0.2 % de la barra: sin etiqueta.
    expect(segments[3].labelWidth).toBe(0);
    // "a" tiene hasta donde empieza "c", la siguiente de su fila.
    expect(segments[0].labelWidth).toBeCloseTo(segments[2].start - 1);
    expect(segments[2].labelWidth).toBeGreaterThan(0);
  });

  it('muestra cliente y proceso, y lo sin cliente como "Sin clasificar"', () => {
    const html = renderToString(
      <DayTimeline
        blocks={[
          block('a', 3 * HOUR, { client_name: 'Planeta', process_name: 'Nómina' }),
          block('b', 2 * HOUR, {
            client_id: null,
            client_name: null,
            process_name: 'Contabilidad',
          }),
        ]}
        workdaySeconds={8 * HOUR}
        date="2026-12-03"
        mode="activity"
      />,
    );
    expect(html).toContain('Planeta · Nómina');
    expect(html).toContain('Sin clasificar · Contabilidad');
    expect(html).toContain('Faltan <!-- -->3:00');
    expect(html).toContain('Jornada');
  });
});
