// Rentabilidad por cliente: horas, costo, ingreso y margen. Lo primero de la demo: qué cliente
// deja pérdida. Se ordena del peor margen al mejor; la pérdida va con ▼ y la palabra, no solo rojo.
import type { ProfitabilityRow } from '../../api/provisional';
import { formatHM } from '../../lib/time';
import GlassTable from '../GlassTable';
import { GLASS } from '../glass';
import { Empty, formatMoney } from './charts';

export default function ProfitabilityTab({ rows }: { rows: ProfitabilityRow[] }) {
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
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Horas" value={formatHM(totals.seconds)} />
        <Tile label="Ingreso" value={formatMoney(totals.revenue)} />
        <Tile label="Costo" value={formatMoney(totals.cost)} />
        <Tile label="Margen" value={formatMoney(margin)} negative={margin < 0} />
      </div>

      <GlassTable>
        <thead>
          <tr>
            <th>Cliente</th>
            <th className="text-right">Horas</th>
            <th className="text-right">Costo</th>
            <th className="text-right">Ingreso</th>
            <th className="text-right">Margen</th>
            <th className="w-1/4">Ganancia o pérdida</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const loss = r.margin < 0;
            const width = `${(Math.abs(r.margin) / maxAbs) * 50}%`;
            return (
              <tr key={r.client_id} className={loss ? '[&>td]:bg-red-50/70' : undefined}>
                <td className="font-medium">{r.client_name}</td>
                <td className="text-right font-mono tabular-nums">{formatHM(r.seconds)}</td>
                <td className="text-right tabular-nums">{formatMoney(r.cost)}</td>
                <td className="text-right tabular-nums">{formatMoney(r.revenue)}</td>
                <td
                  className={`text-right font-medium tabular-nums ${
                    loss ? 'text-red-700' : 'text-green-800'
                  }`}
                >
                  {loss ? '▼' : '▲'} {formatMoney(r.margin)}
                  <span className="block text-xs font-normal">
                    {loss ? 'Pérdida' : 'Ganancia'} · {r.margin_pct} %
                  </span>
                </td>
                <td>
                  <div
                    className="relative h-4"
                    title={`${r.client_name}: ${loss ? 'pérdida' : 'ganancia'} de ${formatMoney(Math.abs(r.margin))}`}
                  >
                    <span className="absolute inset-y-0 left-1/2 w-px bg-gray-300" />
                    <span
                      className={`absolute inset-y-0 ${
                        loss
                          ? 'right-1/2 rounded-l bg-[#dc3c3d]'
                          : 'left-1/2 rounded-r bg-[#0aac23]'
                      }`}
                      style={{ width }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </GlassTable>
      <p className="text-xs text-gray-500">
        Costo = horas × costo por hora del contador. Ingreso = horas × tarifa del cliente. Solo
        bloques confirmados.
      </p>
    </div>
  );
}

function Tile({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className={`rounded-[16px] bg-white/55 px-4 py-3 ${GLASS}`}>
      <div className="text-xs text-gray-500">{label}</div>
      <div
        className={`text-2xl font-semibold tabular-nums ${negative ? 'text-red-700' : 'text-gray-900'}`}
      >
        {value}
      </div>
    </div>
  );
}
