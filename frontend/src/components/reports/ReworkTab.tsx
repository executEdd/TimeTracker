// Reprocesos por cliente: cuántos causó el cliente y cuántos el despacho.
// Barra apilada de 2 colores (validados para daltonismo) con leyenda, separación de 2 px y los
// números también en columnas.
import type { ReworkRow } from '../../api/provisional';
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
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase text-gray-500">
            <th className="py-2">Cliente</th>
            <th className="py-2 text-right">Cliente</th>
            <th className="py-2 text-right">Despacho</th>
            <th className="py-2 text-right">Total</th>
            <th className="w-2/5 py-2 pl-6" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.client_id} className="border-b">
              <td className="py-2 font-medium">{r.client_name}</td>
              <td className="py-2 text-right tabular-nums">{r.client_caused}</td>
              <td className="py-2 text-right tabular-nums">{r.firm_caused}</td>
              <td className="py-2 text-right font-medium tabular-nums">{total(r)}</td>
              <td className="py-2 pl-6">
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
      </table>
    </div>
  );
}
