// Selector de cliente. Sin cliente se ve en ámbar como "Sin clasificar". Al escribir con el
// selector enfocado, el navegador salta al cliente que empieza con esas letras.
import type { Client } from '../api/provisional';

interface Props {
  clients: Client[];
  value: string | null;
  disabled?: boolean;
  onChange: (clientId: string) => void;
}

export default function ClientSelect({ clients, value, disabled, onChange }: Props) {
  const unclassified = value === null;
  return (
    <select
      aria-label="Cliente"
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full rounded border px-2 py-1 text-sm ${
        unclassified ? 'border-amber-400 bg-amber-50 font-medium text-amber-800' : 'bg-white'
      }`}
    >
      {unclassified && (
        <option value="" disabled>
          Sin clasificar
        </option>
      )}
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
