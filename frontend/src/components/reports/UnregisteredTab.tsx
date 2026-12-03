// Tiempo no registrado: por contador y día, lo registrado frente a la jornada.
import type { UnregisteredRow } from '../../api/provisional';
import { formatHM } from '../../lib/time';
import GlassTable from '../GlassTable';
import { BAR_COLOR, Empty } from './charts';

// Más de una hora sin registrar se marca con ⚠ y la palabra.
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
    <GlassTable>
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
              <td className="first-letter:uppercase">{dayLabel(r.date)}</td>
              <td className="text-right font-mono tabular-nums">
                {formatHM(r.registered_seconds)}
              </td>
              <td className={`text-right font-mono tabular-nums ${alert ? 'text-amber-800' : ''}`}>
                {alert && <span title="Más de una hora sin registrar">⚠ </span>}
                {formatHM(missing)}
              </td>
              <td>
                <div
                  className="h-2 w-full rounded-full bg-gray-200"
                  title={`${Math.round(share)} % de ${formatHM(r.workday_seconds)} h`}
                >
                  <div
                    className="h-2 rounded-full"
                    style={{ width: `${share}%`, backgroundColor: BAR_COLOR }}
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </GlassTable>
  );
}
