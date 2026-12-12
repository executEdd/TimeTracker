// Eventos de un bloque, del más reciente al más antiguo: a qué hora, con qué programa y en qué
// archivo o página.
import type { ActivityEvent } from '../../api/types';

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  });

export default function TraceList({ events }: { events: ActivityEvent[] | null }) {
  if (!events) return <p className="text-ink-3 text-xs">Cargando…</p>;
  if (events.length === 0)
    return (
      <p className="text-ink-3 text-xs">
        Sin detalle: no tiene eventos o ya se borró por antigüedad
      </p>
    );
  const recentFirst = [...events].sort((a, b) => b.started_at.localeCompare(a.started_at));
  return (
    <ul className="space-y-1.5 py-1 text-xs">
      {recentFirst.map((e) => (
        <li key={e.event_id} className="flex gap-4">
          <span className="w-24 shrink-0 font-mono text-ink-3 tabular-nums">
            {timeOf(e.started_at)}–{timeOf(e.ended_at)}
          </span>
          <span className="w-24 shrink-0 text-ink-2">{e.window?.process_name ?? e.kind}</span>
          <span className="truncate font-mono text-ink-3">
            {e.window?.file_path ?? e.window?.url ?? e.window?.window_title ?? e.note}
          </span>
        </li>
      ))}
    </ul>
  );
}
