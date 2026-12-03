import { describe, expect, it } from 'vitest';
import {
  historyBlocks,
  hours,
  profitability,
  rework,
  topActivities,
  unregistered,
  WORKDAY_SECONDS,
  workdays,
} from './mock-reports';

// Del lunes 30 de noviembre al domingo 6 de diciembre de 2026: 5 días hábiles.
const week = { from: '2026-11-30', to: '2026-12-06' };
const totalSeconds = historyBlocks(week).reduce((sum, b) => sum + b.seconds, 0);

describe('reportes simulados', () => {
  it('solo cuenta días hábiles', () => {
    expect(workdays(week)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
  });

  it('rentabilidad: Planeta es el único cliente con pérdida', () => {
    const rows = profitability(week);
    const losing = rows.filter((r) => r.margin < 0).map((r) => r.client_name);
    expect(losing).toEqual(['Planeta']);
  });

  it('rentabilidad: margen = ingreso − costo', () => {
    for (const r of profitability(week)) {
      expect(r.margin).toBeCloseTo(r.revenue - r.cost, 1);
    }
  });

  it('las horas suman lo mismo agrupadas por cliente, proceso o contador', () => {
    for (const group of ['client', 'process', 'user'] as const) {
      expect(hours(week, group).reduce((sum, r) => sum + r.seconds, 0)).toBe(totalSeconds);
    }
  });

  it('actividad top: el desglose por contador suma el total del proceso', () => {
    for (const row of topActivities(week)) {
      expect(row.by_user.reduce((sum, u) => sum + u.seconds, 0)).toBe(row.seconds);
    }
  });

  it('tiempo no registrado: una fila por contador y día, frente a 8 h', () => {
    const rows = unregistered(week);
    expect(rows).toHaveLength(2 * 5);
    expect(rows.every((r) => r.workday_seconds === WORKDAY_SECONDS)).toBe(true);
  });

  it('reprocesos: Planeta por causa del cliente cada día', () => {
    const planeta = rework(week).find((r) => r.client_name === 'Planeta');
    expect(planeta).toMatchObject({ client_caused: 5, firm_caused: 0 });
  });

  it('un rango sin días hábiles no trae datos', () => {
    expect(profitability({ from: '2026-12-05', to: '2026-12-06' })).toEqual([]);
  });
});
