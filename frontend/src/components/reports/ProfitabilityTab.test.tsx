import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { profitability } from '../../api/mock-reports';
import ProfitabilityTab from './ProfitabilityTab';

const html = renderToString(
  <ProfitabilityTab rows={profitability({ from: '2026-11-30', to: '2026-12-04' })} />,
);
const rows = html.split('<tr').slice(2);

describe('rentabilidad', () => {
  it('el cliente con pérdida va primero, marcado, con ▼ y la palabra "Pérdida"', () => {
    expect(rows[0]).toContain('Planeta');
    expect(rows[0]).toContain('data-loss="true"');
    expect(rows[0]).toContain('▼');
    expect(rows[0]).toContain('Pérdida');
  });

  it('los demás clientes muestran ganancia con ▲', () => {
    for (const row of rows.slice(1)) {
      expect(row).toContain('▲');
      expect(row).toContain('Ganancia');
    }
  });

  it('muestra los montos en pesos', () => {
    expect(html).toMatch(/\$[\d,]+/);
  });
});
