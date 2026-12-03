// Reprocesos por cliente: cuántos causó el cliente y cuántos el despacho. Barra apilada de dos
// tonos: lo causado por el despacho (lo que el despacho puede corregir) en dorado, lo del cliente
// en neutro, con leyenda y los números también en columnas.
import type { ReworkRow } from '../../api/provisional';
import DataTable from '../ui/DataTable';
import { Empty } from './charts';

const CAUSES = [
  { key: 'client_caused', label: 'Cliente', bar: 'bg-ink-3' },
  { key: 'firm_caused', label: 'Despacho', bar: 'bg-accent' },
] as const;

export default function ReworkTab({ rows }: { rows: ReworkRow[] }) {
  if (rows.length === 0) return <Empty />;
  const total = (r: ReworkRow) => r.client_caused + r.firm_caused;
  const sorted = [...rows].sort((a, b) => total(b) - total(a));
  const max = total(sorted[0]) || 1;

  return (
    <div className="space-y-4">
      <div className="flex gap-6 text-ink-2 text-sm">
        {CAUSES.map((c) => (
          <span key={c.key} className="flex items-center gap-2">
            <span className={`size-2 rounded-full ${c.bar}`} />
            Causado por {c.label.toLowerCase()}
          </span>
        ))}
      </div>
      <DataTable>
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
              <td className="text-right text-ink-2 tabular-nums">{r.client_caused}</td>
              <td className="text-right text-ink-2 tabular-nums">{r.firm_caused}</td>
              <td className="text-right font-medium tabular-nums">{total(r)}</td>
              <td>
                <div className="flex h-2 gap-0.5" style={{ width: `${(total(r) / max) * 100}%` }}>
                  {CAUSES.filter((c) => r[c.key] > 0).map((c) => (
                    <span
                      key={c.key}
                      title={`${r.client_name}: ${r[c.key]} por ${c.label.toLowerCase()}`}
                      className={`rounded-full ${c.bar}`}
                      style={{ flexGrow: r[c.key] }}
                    />
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}
