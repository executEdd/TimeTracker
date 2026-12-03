// Reprocesos por cliente: cuántos causó el cliente y cuántos el despacho.
// Barra apilada de 2 colores (validados para daltonismo) con leyenda, separación de 2 px y los
// números también en columnas.
import type { ReworkRow } from '../../api/provisional';
import GlassTable from '../GlassTable';
import { Empty } from './charts';

const CAUSES = [
  { key: 'client_caused', label: 'Cliente', color: '#257de0' },
  { key: 'firm_caused', label: 'Despacho', color: '#f47230' },
] as const;

export default function ReworkTab({ rows }: { rows: ReworkRow[] }) {
  if (rows.length === 0) return <Empty />;
  const total = (r: ReworkRow) => r.client_caused + r.firm_caused;
  const sorted = [...rows].sort((a, b) => total(b) - total(a));
  const max = total(sorted[0]) || 1;

  return (
    <div className="space-y-3">
      <div className="flex gap-4 text-sm text-gray-700">
        {CAUSES.map((c) => (
          <span key={c.key} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ backgroundColor: c.color }} />
            Causado por {c.label.toLowerCase()}
          </span>
        ))}
      </div>
      <GlassTable>
        <thead>
          <tr>
            <th>Cliente</th>
            <th className="text-right">Cliente</th>
            <th className="text-right">Despacho</th>
            <th className="text-right">Total</th>
            <th className="w-2/5" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.client_id}>
              <td className="font-medium">{r.client_name}</td>
              <td className="text-right tabular-nums">{r.client_caused}</td>
              <td className="text-right tabular-nums">{r.firm_caused}</td>
              <td className="text-right font-medium tabular-nums">{total(r)}</td>
              <td>
                <div className="flex h-4 gap-0.5" style={{ width: `${(total(r) / max) * 100}%` }}>
                  {CAUSES.filter((c) => r[c.key] > 0).map((c, i, shown) => (
                    <span
                      key={c.key}
                      title={`${r.client_name}: ${r[c.key]} por ${c.label.toLowerCase()}`}
                      className={i === shown.length - 1 ? 'rounded-r' : ''}
                      style={{ flexGrow: r[c.key], backgroundColor: c.color }}
                    />
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </GlassTable>
    </div>
  );
}
