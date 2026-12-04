// Rentabilidad por cliente: horas, costo, ingreso y margen. Lo primero de la demo: qué cliente
// deja pérdida. Se ordena del peor margen al mejor; la pérdida va con ▼ y la palabra, no solo color.
// Con IA y rol ADMIN o SUPERUSER (decisión 010), cada cliente y el periodo se pueden explicar.
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { ProfitabilityRow, ReportRange } from '../../api/types';
import { getSession } from '../../auth/session';
import { useAiEnabled } from '../../lib/ai';
import { formatHM } from '../../lib/time';
import ProfitabilityExplanation, { type ExplainTarget } from '../ai/ProfitabilityExplanation';
import Button from '../ui/Button';
import { cx } from '../ui/cx';
import DataTable from '../ui/DataTable';
import IconButton from '../ui/IconButton';
import Stat from '../ui/Stat';
import { Empty, formatMoney } from './charts';

export default function ProfitabilityTab({
  rows,
  range,
}: {
  rows: ProfitabilityRow[];
  /** El periodo del reporte; sin él no se ofrece la explicación de la IA. */
  range?: ReportRange;
}) {
  const aiEnabled = useAiEnabled();
  const canExplain =
    aiEnabled && !!range && ['ADMIN', 'SUPERUSER'].includes(getSession()?.user.role ?? '');
  const [target, setTarget] = useState<ExplainTarget | null>(null);

  if (rows.length === 0) return <Empty />;
  const sorted = [...rows].sort((a, b) => a.margin - b.margin);
  const totals = rows.reduce(
    (t, r) => ({
      seconds: t.seconds + r.seconds,
      cost: t.cost + r.cost,
      revenue: t.revenue + r.revenue,
    }),
    { seconds: 0, cost: 0, revenue: 0 },
  );
  const margin = totals.revenue - totals.cost;
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.margin)), 1);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Horas" value={formatHM(totals.seconds)} />
        <Stat label="Ingreso" value={formatMoney(totals.revenue)} />
        <Stat label="Costo" value={formatMoney(totals.cost)} />
        <Stat
          label="Margen"
          value={formatMoney(margin)}
          tone={margin < 0 ? 'negative' : 'positive'}
        />
      </div>

      {canExplain && (
        <div className="flex justify-end">
          <Button
            size="sm"
            icon={Sparkles}
            onClick={() => setTarget({ label: 'todo el periodo' })}
            className="border-accent/30 text-accent"
          >
            Explicar el periodo con Conti
          </Button>
        </div>
      )}
      {canExplain && target && range && (
        <ProfitabilityExplanation range={range} target={target} onClose={() => setTarget(null)} />
      )}

      <DataTable>
        <thead>
          <tr>
            <th>Cliente</th>
            <th className="text-right">Horas</th>
            <th className="text-right">Costo</th>
            <th className="text-right">Ingreso</th>
            <th className="text-right">Margen</th>
            <th className="w-1/4">Ganancia o pérdida</th>
            {canExplain && <th className="w-10" />}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const loss = r.margin < 0;
            const width = `${(Math.abs(r.margin) / maxAbs) * 50}%`;
            return (
              <tr key={r.client_id} data-loss={loss || undefined}>
                <td className={cx('font-medium', loss && 'text-negative')}>{r.client_name}</td>
                <td className="text-right font-mono tabular-nums">{formatHM(r.seconds)}</td>
                <td className="text-right text-ink-2 tabular-nums">{formatMoney(r.cost)}</td>
                <td className="text-right text-ink-2 tabular-nums">{formatMoney(r.revenue)}</td>
                <td
                  className={cx(
                    'text-right font-medium tabular-nums',
                    loss ? 'text-negative' : 'text-positive',
                  )}
                >
                  {loss ? '▼' : '▲'} {formatMoney(r.margin)}
                  <span className="block font-normal text-ink-3 text-xs">
                    {loss ? 'Pérdida' : 'Ganancia'} · {r.margin_pct} %
                  </span>
                </td>
                <td>
                  <div
                    className="relative h-2"
                    title={`${r.client_name}: ${loss ? 'pérdida' : 'ganancia'} de ${formatMoney(Math.abs(r.margin))}`}
                  >
                    <span className="absolute inset-y-[-4px] left-1/2 w-px bg-line-strong" />
                    <span
                      className={cx(
                        'absolute inset-y-0 rounded-full',
                        loss ? 'right-1/2 bg-negative/80' : 'left-1/2 bg-positive/70',
                      )}
                      style={{ width }}
                    />
                  </div>
                </td>
                {canExplain && (
                  <td>
                    <IconButton
                      icon={Sparkles}
                      label={`Explicar ${r.client_name} con Conti`}
                      onClick={() => setTarget({ clientId: r.client_id, label: r.client_name })}
                      className="bg-accent/10 text-accent hover:bg-accent/20 hover:text-accent"
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <p className="text-ink-3 text-xs">
        Costo = horas × costo por hora del contador. Ingreso = horas × tarifa del cliente. Solo
        bloques confirmados.
      </p>
    </div>
  );
}
