import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PeriodTotals, ReportSummary as Summary } from '../../api/types';
import ReportSummary, { change } from './ReportSummary';

const totals = (over: Partial<PeriodTotals> = {}): PeriodTotals => ({
  seconds: 36_000,
  rework_count: 2,
  registered_seconds: 30 * 3600,
  workday_seconds: 40 * 3600,
  revenue: 10_000,
  cost: 12_000,
  margin: -2_000,
  ...over,
});

const summary = (over: Partial<Summary> = {}): Summary => ({
  from: '2026-12-01',
  to: '2026-12-04',
  previous_from: '2026-11-01',
  previous_to: '2026-11-04',
  current: totals(),
  previous: totals({ seconds: 30_000, rework_count: 1, margin: 500 }),
  alerts: [],
  ...over,
});

describe('comparación con el periodo anterior', () => {
  it('sube o baja en porcentaje, sin color si no es bueno ni malo', () => {
    expect(change(120, 100, 'percent', null)).toEqual({ text: '▲ 20 %', tone: undefined });
    expect(change(80, 100, 'percent', true)).toEqual({ text: '▼ 20 %', tone: 'negative' });
  });

  it('más reprocesos es malo; igual o desde cero se dice con palabras', () => {
    expect(change(3, 1, String, false)).toEqual({ text: '▲ 2', tone: 'negative' });
    expect(change(5, 5, 'percent', null)).toEqual({ text: 'Igual que antes' });
    expect(change(5, 0, 'percent', null).text).toBe('▲ antes en cero');
  });
});

describe('resumen del periodo', () => {
  it('administración ve horas, jornada, reprocesos y dinero, con el periodo comparado', () => {
    const html = renderToString(<ReportSummary summary={summary()} />);
    for (const label of [
      'Horas confirmadas',
      'Jornada registrada',
      'Reprocesos',
      'Ingreso',
      'Costo',
      'Margen',
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('75 %');
    expect(html).toContain('1 al 4 de nov');
  });

  it('supervisión o un contador (dinero en null) no ve ingreso, costo ni margen', () => {
    const noMoney = { revenue: null, cost: null, margin: null };
    const html = renderToString(
      <ReportSummary summary={summary({ current: totals(noMoney), previous: totals(noMoney) })} />,
    );
    expect(html).not.toContain('Ingreso');
    expect(html).not.toContain('Margen');
    expect(html).not.toMatch(/\$/);
  });

  it('muestra las alertas, o que no hay nada que revisar', () => {
    const html = renderToString(
      <ReportSummary
        summary={summary({
          alerts: [
            {
              kind: 'turned_loss',
              severity: 'high',
              message: 'Renacido pasó a pérdida: -$1,200.',
              client_id: 'c1',
              user_id: null,
            },
          ],
        })}
      />,
    );
    expect(html).toContain('Para revisar');
    expect(html).toContain('Renacido pasó a pérdida');
    expect(html).toContain('data-severity="high"');
    expect(renderToString(<ReportSummary summary={summary()} />)).toContain(
      'Nada que revisar en este periodo',
    );
  });
});
