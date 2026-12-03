// Actividad top: horas por proceso, de todo el despacho o de un contador (su especialidad).
import { useState } from 'react';
import type { TopActivityRow } from '../../api/provisional';
import { BarList } from './charts';

export default function TopActivitiesTab({ rows }: { rows: TopActivityRow[] }) {
  const [userId, setUserId] = useState('');
  const users = new Map(rows.flatMap((r) => r.by_user.map((u) => [u.user_id, u.user_name])));

  const items = rows
    .map((r) => ({
      id: r.process_id,
      label: r.process_name,
      dot: r.process_color,
      seconds: userId ? (r.by_user.find((u) => u.user_id === userId)?.seconds ?? 0) : r.seconds,
    }))
    .filter((i) => i.seconds > 0);

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-gray-600">Contador</span>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="rounded border bg-white px-2 py-1"
        >
          <option value="">Todos</option>
          {[...users].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <BarList items={items} />
    </div>
  );
}
