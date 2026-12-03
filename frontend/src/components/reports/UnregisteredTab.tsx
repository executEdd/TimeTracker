// Tiempo no registrado: por contador y día, lo registrado frente a la jornada.
import { TriangleAlert } from 'lucide-react';
import type { UnregisteredRow } from '../../api/provisional';
import { formatHM } from '../../lib/time';
import { cx } from '../ui/cx';
import DataTable from '../ui/DataTable';
import { Empty } from './charts';

// Más de una hora sin registrar se marca con un ícono de aviso.
const ALERT_SECONDS = 3600;

const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export default function UnregisteredTab({ rows }: { rows: UnregisteredRow[] }) {
  if (rows.length === 0) return <Empty />;
  const sorted = [...rows].sort(
    (a, b) => a.user_name.localeCompare(b.user_name) || a.date.localeCompare(b.date),
  );

  return (
    <DataTable>
      <thead>
        <tr>
          <th>Contador</th>
          <th>Día</th>
          <th className="text-right">Registrado</th>
          <th className="text-right">Sin registrar</th>
          <th className="w-1/3">De la jornada</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((r) => {
          const missing = Math.max(0, r.workday_seconds - r.registered_seconds);
          const share = Math.min(100, (r.registered_seconds / r.workday_seconds) * 100);
          const alert = missing > ALERT_SECONDS;
          return (
            <tr key={`${r.user_id}-${r.date}`}>
              <td>{r.user_name}</td>
              <td className="text-ink-2 first-letter:uppercase">{dayLabel(r.date)}</td>
              <td className="text-right font-mono tabular-nums">
                {formatHM(r.registered_seconds)}
              </td>
              <td
                className={cx(
                  'text-right font-mono tabular-nums',
                  alert ? 'text-warn' : 'text-ink-2',
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  {alert && (
                    <TriangleAlert
                      size={14}
                      strokeWidth={1.75}
                      aria-label="Más de una hora sin registrar"
                    />
                  )}
                  {formatHM(missing)}
                </span>
              </td>
              <td>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-raised"
                  title={`${Math.round(share)} % de ${formatHM(r.workday_seconds)} h`}
                >
                  <div className="h-full rounded-full bg-ink-3" style={{ width: `${share}%` }} />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}
